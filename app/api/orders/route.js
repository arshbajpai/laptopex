import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Order from "@/models/Order";
import Product from "@/models/Product";
import { isValidObjectId } from "@/utils/productPayload";
import { generateOrderNumber } from "@/utils/orderNumber";

const VARIATION_KEYS = ["sku", "ram", "storage"];

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function normalizeStringField(value, fieldName) {
  if (typeof value !== "string" || !value.trim()) {
    return { error: `${fieldName} is required.` };
  }

  return { value: value.trim() };
}

function normalizeEmail(value) {
  const baseResult = normalizeStringField(value, "customerDetails.email");
  if (baseResult.error) {
    return baseResult;
  }

  const email = baseResult.value.toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return { error: "customerDetails.email must be a valid email address." };
  }

  return { value: email };
}

function normalizeQuantity(value, index) {
  const quantity = Number(value);
  if (!Number.isInteger(quantity) || quantity < 1) {
    return { error: `products[${index}].quantity must be a positive integer.` };
  }

  return { value: quantity };
}

function normalizeSelectedVariation(value, index) {
  if (value === undefined) {
    return { value: undefined };
  }

  if (!isPlainObject(value)) {
    return { error: `products[${index}].selectedVariation must be an object.` };
  }

  const selectedVariation = {};

  for (const key of VARIATION_KEYS) {
    if (value[key] !== undefined) {
      if (typeof value[key] !== "string" || !value[key].trim()) {
        return {
          error: `products[${index}].selectedVariation.${key} must be a non-empty string.`,
        };
      }
      selectedVariation[key] = value[key].trim();
    }
  }

  if (Object.keys(selectedVariation).length === 0) {
    return {
      error:
        `products[${index}].selectedVariation must include at least one of: ` +
        VARIATION_KEYS.join(", "),
    };
  }

  return { value: selectedVariation };
}

function normalizeProducts(products) {
  if (!Array.isArray(products) || products.length === 0) {
    return { error: "products must be a non-empty array." };
  }

  const normalized = [];

  for (let index = 0; index < products.length; index += 1) {
    const item = products[index];
    if (!isPlainObject(item)) {
      return { error: `products[${index}] must be an object.` };
    }

    const productId =
      typeof item.productId === "string" ? item.productId.trim() : item.productId;
    if (!isValidObjectId(productId)) {
      return { error: `products[${index}].productId must be a valid ObjectId.` };
    }

    const quantityResult = normalizeQuantity(item.quantity, index);
    if (quantityResult.error) {
      return quantityResult;
    }

    const selectedVariationResult = normalizeSelectedVariation(
      item.selectedVariation,
      index,
    );
    if (selectedVariationResult.error) {
      return selectedVariationResult;
    }

    normalized.push({
      productId: productId.toString(),
      quantity: quantityResult.value,
      selectedVariation: selectedVariationResult.value,
    });
  }

  return { value: normalized };
}

function normalizeCustomerDetails(customerDetails) {
  if (!isPlainObject(customerDetails)) {
    return { error: "customerDetails must be an object." };
  }

  const nameResult = normalizeStringField(customerDetails.name, "customerDetails.name");
  if (nameResult.error) {
    return nameResult;
  }

  const emailResult = normalizeEmail(customerDetails.email);
  if (emailResult.error) {
    return emailResult;
  }

  const phoneResult = normalizeStringField(customerDetails.phone, "customerDetails.phone");
  if (phoneResult.error) {
    return phoneResult;
  }

  const addressResult = normalizeStringField(
    customerDetails.address,
    "customerDetails.address",
  );
  if (addressResult.error) {
    return addressResult;
  }

  const cityResult = normalizeStringField(customerDetails.city, "customerDetails.city");
  if (cityResult.error) {
    return cityResult;
  }

  const pincodeResult = normalizeStringField(
    customerDetails.pincode,
    "customerDetails.pincode",
  );
  if (pincodeResult.error) {
    return pincodeResult;
  }

  return {
    value: {
      name: nameResult.value,
      email: emailResult.value,
      phone: phoneResult.value,
      address: addressResult.value,
      city: cityResult.value,
      pincode: pincodeResult.value,
    },
  };
}

function normalizeMatchValue(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function findMatchingVariation(variations, selectedVariation) {
  if (!selectedVariation) {
    return null;
  }

  const selectedKeys = VARIATION_KEYS.filter((key) => selectedVariation[key] !== undefined);
  if (selectedKeys.length === 0) {
    return null;
  }

  return variations.find((variation) =>
    selectedKeys.every(
      (key) => normalizeMatchValue(variation[key]) === normalizeMatchValue(selectedVariation[key]),
    ),
  );
}

function roundCurrency(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function normalizeStockStatus(product) {
  const rawStatus =
    typeof product?.stockStatus === "string" ? product.stockStatus.trim().toLowerCase() : "";
  if (rawStatus === "in_stock" || rawStatus === "out_of_stock") {
    return rawStatus;
  }
  return Number(product?.stock) > 0 ? "in_stock" : "out_of_stock";
}

async function createOrderWithUniqueNumber(orderData, maxAttempts = 5) {
  let lastError = null;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const orderNumber = await generateOrderNumber();

    try {
      return await Order.create({
        ...orderData,
        orderNumber,
      });
    } catch (error) {
      if (error?.code === 11000) {
        lastError = error;
        continue;
      }
      throw error;
    }
  }

  throw lastError || new Error("Could not generate unique order number.");
}

export async function POST(request) {
  try {
    const body = await request.json();
    const productsResult = normalizeProducts(body?.products);
    if (productsResult.error) {
      return NextResponse.json(
        { success: false, message: productsResult.error },
        { status: 400 },
      );
    }

    const customerDetailsResult = normalizeCustomerDetails(body?.customerDetails);
    if (customerDetailsResult.error) {
      return NextResponse.json(
        { success: false, message: customerDetailsResult.error },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const uniqueProductIds = [...new Set(productsResult.value.map((item) => item.productId))];
    const dbProducts = await Product.find({
      _id: { $in: uniqueProductIds },
      isActive: true,
      isDeleted: false,
    }).lean();

    const productMap = new Map(dbProducts.map((product) => [product._id.toString(), product]));

    if (productMap.size !== uniqueProductIds.length) {
      return NextResponse.json(
        { success: false, message: "One or more products are invalid or unavailable." },
        { status: 400 },
      );
    }

    const orderItems = [];
    let subtotal = 0;

    for (let index = 0; index < productsResult.value.length; index += 1) {
      const item = productsResult.value[index];
      const product = productMap.get(item.productId);
      const stockStatus = normalizeStockStatus(product);

      if (stockStatus !== "in_stock") {
        return NextResponse.json(
          {
            success: false,
            message: `${product.title} is currently out of stock.`,
          },
          { status: 400 },
        );
      }

      let unitPrice = Number(product.basePrice);
      let selectedVariation = {};

      if (item.selectedVariation) {
        const matchedVariation = findMatchingVariation(
          Array.isArray(product.variations) ? product.variations : [],
          item.selectedVariation,
        );

        if (!matchedVariation) {
          return NextResponse.json(
            {
              success: false,
              message: `Selected variation is invalid for product at index ${index}.`,
            },
            { status: 400 },
          );
        }

        unitPrice = Number(matchedVariation.price);
        selectedVariation = {
          sku: matchedVariation.sku || "",
          ram: matchedVariation.ram || "",
          storage: matchedVariation.storage || "",
        };
      }

      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        return NextResponse.json(
          {
            success: false,
            message: `Product pricing is invalid for product at index ${index}.`,
          },
          { status: 500 },
        );
      }

      const lineTotal = roundCurrency(unitPrice * item.quantity);
      subtotal = roundCurrency(subtotal + lineTotal);

      orderItems.push({
        productId: product._id,
        title: product.title,
        variation: selectedVariation,
        quantity: item.quantity,
        price: unitPrice,
      });
    }

    const tax = 0;
    const totalAmount = roundCurrency(subtotal + tax);

    const order = await createOrderWithUniqueNumber({
      products: orderItems,
      subtotal,
      tax,
      totalAmount,
      paymentStatus: "pending",
      orderStatus: "processing",
      customerDetails: customerDetailsResult.value,
    });

    return NextResponse.json(
      {
        success: true,
        orderNumber: order.orderNumber,
        totalAmount: order.totalAmount,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to create order." },
      { status: 500 },
    );
  }
}
