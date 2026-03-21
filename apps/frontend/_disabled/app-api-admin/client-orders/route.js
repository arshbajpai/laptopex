import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Order from "@/models/Order";
import Product from "@/models/Product";
import User from "@/models/User";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { BUYER_ROLE_IDS, normalizeRoleId } from "@/config/user-access";
import { isValidObjectId } from "@/utils/productPayload";
import { generateOrderNumber } from "@/utils/orderNumber";
import { normalizePincode } from "@/utils/checkoutRules";
import { sendOrderConfirmationEmails } from "@/utils/orderNotificationEmail";

const PAYMENT_METHODS = ["cod", "pay_after_delivery"];
const VARIATION_MATCH_KEYS = ["combinationKey", "sku", "ram", "storage"];
const CLIENT_MANAGEMENT_PERMISSION_KEY = "admin.users";
const ORDER_PERMISSION_KEY = "commerce.orders";

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(value));
}

function normalizePhoneDigits(value) {
  return normalizeText(value).replace(/\D+/g, "");
}

function normalizeVariationCode(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasAdminPermission(admin, permissionKey, mode = "view") {
  if (admin?.isSuperAdmin) {
    return true;
  }

  const key = normalizeText(permissionKey);
  if (!key) {
    return true;
  }

  const tokens = Array.isArray(admin?.permissions) ? admin.permissions : [];
  if (mode === "edit") {
    return tokens.includes(`${key}:edit`);
  }

  return tokens.includes(`${key}:view`) || tokens.includes(`${key}:edit`);
}

function canCreateClientOrder(admin) {
  return (
    hasAdminPermission(admin, CLIENT_MANAGEMENT_PERMISSION_KEY, "edit") ||
    hasAdminPermission(admin, ORDER_PERMISSION_KEY, "edit")
  );
}

function normalizeSelectedVariation(value, index) {
  if (value === undefined || value === null) {
    return { value: undefined };
  }

  if (!isPlainObject(value)) {
    return { error: `products[${index}].selectedVariation must be an object.` };
  }

  const selectedVariation = {};
  for (const key of VARIATION_MATCH_KEYS) {
    if (value[key] !== undefined) {
      const input = normalizeText(value[key]);
      if (!input) {
        return {
          error: `products[${index}].selectedVariation.${key} must be a non-empty string.`,
        };
      }
      selectedVariation[key] = input;
    }
  }

  if (value.options !== undefined) {
    if (!Array.isArray(value.options)) {
      return { error: `products[${index}].selectedVariation.options must be an array.` };
    }

    const seen = new Set();
    const options = [];
    for (let optionIndex = 0; optionIndex < value.options.length; optionIndex += 1) {
      const option = value.options[optionIndex];
      if (!isPlainObject(option)) {
        return {
          error: `products[${index}].selectedVariation.options[${optionIndex}] must be an object.`,
        };
      }

      const code = normalizeVariationCode(option?.code);
      const optionValue = normalizeText(option?.value);
      const optionName = normalizeText(option?.name);
      if (!code || !optionValue || seen.has(code)) {
        continue;
      }
      seen.add(code);
      options.push({
        code,
        name: optionName || code,
        value: optionValue,
      });
    }

    if (options.length > 0) {
      selectedVariation.options = options;
    }
  }

  if (Object.keys(selectedVariation).length === 0) {
    return {
      error:
        `products[${index}].selectedVariation must include at least one of: ` +
        [...VARIATION_MATCH_KEYS, "options"].join(", "),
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

    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1) {
      return { error: `products[${index}].quantity must be a positive integer.` };
    }

    const selectedVariationResult = normalizeSelectedVariation(
      item.selectedVariation,
      index,
    );
    if (selectedVariationResult.error) {
      return selectedVariationResult;
    }

    normalized.push({
      productId: String(productId),
      quantity,
      selectedVariation: selectedVariationResult.value,
    });
  }

  return { value: normalized };
}

function normalizeMatchValue(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function findMatchingVariation(variations, selectedVariation) {
  if (!selectedVariation) {
    return null;
  }

  const selectedCombinationKey = normalizeMatchValue(selectedVariation.combinationKey);
  if (selectedCombinationKey) {
    const byKey = variations.find(
      (variation) => normalizeMatchValue(variation?.combinationKey) === selectedCombinationKey,
    );
    if (byKey) {
      return byKey;
    }
  }

  if (Array.isArray(selectedVariation.options) && selectedVariation.options.length > 0) {
    const selectedOptionMap = new Map(
      selectedVariation.options.map((item) => [
        normalizeVariationCode(item?.code),
        normalizeMatchValue(item?.value),
      ]),
    );

    const byOptions = variations.find((variation) => {
      const variationOptions = Array.isArray(variation?.options)
        ? variation.options
            .map((item) => ({
              code: normalizeVariationCode(item?.code),
              value: normalizeMatchValue(item?.value),
            }))
            .filter((item) => item.code && item.value)
        : [];
      if (variationOptions.length === 0) {
        return false;
      }
      return Array.from(selectedOptionMap.entries()).every(([code, value]) => {
        const found = variationOptions.find((option) => option.code === code);
        return found && found.value === value;
      });
    });

    if (byOptions) {
      return byOptions;
    }
  }

  const selectedKeys = VARIATION_MATCH_KEYS.filter((key) => selectedVariation[key] !== undefined);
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

function normalizeCustomerDetails(input, client) {
  const source = isPlainObject(input) ? input : {};
  const name = normalizeText(source.name) || normalizeText(client?.name);
  const email = normalizeEmail(source.email) || normalizeEmail(client?.email);
  const phone =
    normalizeText(source.phone) || normalizeText(client?.mobileNumber || client?.phone);
  const address = normalizeText(source.address);
  const city = normalizeText(source.city);
  const pincode = normalizePincode(source.pincode);

  if (!name) {
    return { error: "customerDetails.name is required." };
  }
  if (!email || !isValidEmail(email)) {
    return { error: "customerDetails.email must be a valid email address." };
  }

  const phoneDigits = normalizePhoneDigits(phone);
  if (phoneDigits.length < 10 || phoneDigits.length > 15) {
    return { error: "customerDetails.phone must be a valid mobile number." };
  }

  if (!address) {
    return { error: "customerDetails.address is required." };
  }
  if (!city) {
    return { error: "customerDetails.city is required." };
  }
  if (!pincode) {
    return { error: "customerDetails.pincode must be a valid 6 digit pincode." };
  }

  return {
    value: {
      name,
      email,
      phone,
      address,
      city,
      pincode,
    },
  };
}

function toOrderPayload(orderDoc) {
  return {
    id: orderDoc?._id?.toString?.() || "",
    orderNumber: normalizeText(orderDoc?.orderNumber),
    totalAmount: Number(orderDoc?.totalAmount) || 0,
    paymentMethod: normalizeText(orderDoc?.paymentMethod),
    paymentStatus: normalizeText(orderDoc?.paymentStatus),
    orderStatus: normalizeText(orderDoc?.orderStatus),
    createdAt: orderDoc?.createdAt ? new Date(orderDoc.createdAt).toISOString() : "",
  };
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canCreateClientOrder(auth.admin)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to create orders." },
      { status: 403 },
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const clientUserId = normalizeText(body?.clientUserId);
    if (!isValidObjectId(clientUserId)) {
      return NextResponse.json(
        { success: false, message: "clientUserId must be a valid user id." },
        { status: 400 },
      );
    }

    const paymentMethod = normalizeText(body?.paymentMethod || "cod").toLowerCase();
    if (!PAYMENT_METHODS.includes(paymentMethod)) {
      return NextResponse.json(
        { success: false, message: `paymentMethod must be one of: ${PAYMENT_METHODS.join(", ")}.` },
        { status: 400 },
      );
    }

    const productsResult = normalizeProducts(body?.products);
    if (productsResult.error) {
      return NextResponse.json({ success: false, message: productsResult.error }, { status: 400 });
    }

    await connectToDatabase();

    const client = await User.findById(clientUserId)
      .select("_id name email mobileNumber phone role status isActive")
      .lean();
    if (!client || !BUYER_ROLE_IDS.map((item) => normalizeRoleId(item)).includes(normalizeRoleId(client.role))) {
      return NextResponse.json(
        { success: false, message: "Client user not found." },
        { status: 404 },
      );
    }

    const customerDetailsResult = normalizeCustomerDetails(body?.customerDetails, client);
    if (customerDetailsResult.error) {
      return NextResponse.json(
        { success: false, message: customerDetailsResult.error },
        { status: 400 },
      );
    }
    const customerDetails = customerDetailsResult.value;

    const uniqueProductIds = [...new Set(productsResult.value.map((item) => item.productId))];
    const dbProducts = await Product.find({
      _id: { $in: uniqueProductIds },
      isActive: true,
      isDeleted: false,
    }).lean();
    const productMap = new Map(dbProducts.map((product) => [product._id.toString(), product]));

    if (productMap.size !== uniqueProductIds.length) {
      return NextResponse.json(
        { success: false, message: "One or more selected products are invalid or unavailable." },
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
          { success: false, message: `${product.title} is currently out of stock.` },
          { status: 400 },
        );
      }

      const productVariations = Array.isArray(product.variations) ? product.variations : [];
      let unitPrice = Number(product.basePrice);
      let selectedVariation = {};

      if (item.selectedVariation) {
        const matchedVariation = findMatchingVariation(productVariations, item.selectedVariation);
        if (!matchedVariation) {
          return NextResponse.json(
            {
              success: false,
              message: `Selected variation is invalid for product "${product.title}".`,
            },
            { status: 400 },
          );
        }

        const variationStockStatus = normalizeStockStatus(matchedVariation);
        if (variationStockStatus !== "in_stock") {
          return NextResponse.json(
            {
              success: false,
              message: `Selected variation is out of stock for "${product.title}".`,
            },
            { status: 400 },
          );
        }

        unitPrice = Number(matchedVariation.price);
        selectedVariation = {
          combinationKey: normalizeText(matchedVariation.combinationKey),
          sku: normalizeText(matchedVariation.sku),
          ram: normalizeText(matchedVariation.ram),
          storage: normalizeText(matchedVariation.storage),
          options: Array.isArray(matchedVariation.options)
            ? matchedVariation.options
                .map((option) => ({
                  code: normalizeVariationCode(option?.code),
                  name: normalizeText(option?.name) || normalizeVariationCode(option?.code),
                  value: normalizeText(option?.value),
                }))
                .filter((option) => option.code && option.value)
            : [],
        };
      } else if (product.productType === "variable" && productVariations.length > 0) {
        return NextResponse.json(
          {
            success: false,
            message: `Please select a variation for "${product.title}".`,
          },
          { status: 400 },
        );
      }

      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        return NextResponse.json(
          {
            success: false,
            message: `Pricing data is invalid for "${product.title}".`,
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
      payableNow: 0,
      codConfirmationFee: 0,
      paymentMethod,
      paymentStatus: "pending",
      orderStatus: "pending",
      customerDetails,
      customerUserId: client._id,
      accountCreatedOnCheckout: true,
      internalNotes: normalizeText(body?.internalNotes),
    });

    try {
      await sendOrderConfirmationEmails(order.toObject());
    } catch {
      // Do not block order creation when email delivery fails.
    }

    return NextResponse.json(
      {
        success: true,
        message: "Order created successfully.",
        order: toOrderPayload(order.toObject()),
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
