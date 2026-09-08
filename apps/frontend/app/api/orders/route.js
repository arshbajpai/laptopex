import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Order from "@/models/Order";
import Product from "@/models/Product";
import Settings from "@/models/Settings";
import { isValidObjectId } from "@/utils/productPayload";
import { generateOrderNumber } from "@/utils/orderNumber";
import { toServerCheckoutSettings } from "@/utils/checkoutSettingsPayload";
import { isAllowedPaymentMethod, normalizePincode } from "@/utils/checkoutRules";
import { initiatePhonePePayment } from "@/utils/phonepe";
import { createCustomerAccountIfNeeded } from "@/utils/customerAccount";
import { getCustomerFromRequest } from "@/utils/customerAuth";
import { markRelatedLeadsConverted, upsertOrderCrmLead } from "@/utils/crmLead";
import { readConsentFromRequest } from "@/utils/consentState";
import { sendOrderConfirmationEmails } from "@/utils/orderNotificationEmail";
import { normalizeCrmTrackingContext, recordVisitorEvent } from "@/utils/visitorTrackingServer";
import { getSiteBaseUrl } from "@/utils/siteBaseUrl";
import { verifyRecaptchaToken } from "@/lib/recaptchaServer";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";

const VARIATION_MATCH_KEYS = ["combinationKey", "sku", "ram", "storage"];
const PAYMENT_METHODS = ["phonepe", "cod", "pay_after_delivery"];
const MAX_ORDER_ITEMS = 25;
const MAX_QUANTITY_PER_ITEM = 20;
const MAX_NAME_LENGTH = 120;
const MAX_CITY_LENGTH = 120;
const MAX_ADDRESS_LENGTH = 500;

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
  if (
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > MAX_QUANTITY_PER_ITEM
  ) {
    return {
      error: `products[${index}].quantity must be between 1 and ${MAX_QUANTITY_PER_ITEM}.`,
    };
  }

  return { value: quantity };
}

function normalizePhone(value) {
  const digits = String(value || "").replace(/\D+/g, "");
  if (!/^\d{10,15}$/.test(digits)) {
    return { error: "customerDetails.phone must be a valid phone number." };
  }
  return { value: digits };
}

function normalizeVariationCode(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

function normalizeSelectedVariation(value, index) {
  if (value === undefined) {
    return { value: undefined };
  }

  if (!isPlainObject(value)) {
    return { error: `products[${index}].selectedVariation must be an object.` };
  }

  const selectedVariation = {};

  for (const key of VARIATION_MATCH_KEYS) {
    if (value[key] !== undefined) {
      if (typeof value[key] !== "string" || !value[key].trim()) {
        return {
          error: `products[${index}].selectedVariation.${key} must be a non-empty string.`,
        };
      }
      selectedVariation[key] = value[key].trim();
    }
  }

  if (value.options !== undefined) {
    if (!Array.isArray(value.options)) {
      return { error: `products[${index}].selectedVariation.options must be an array.` };
    }

    const options = [];
    const seen = new Set();
    for (let optionIndex = 0; optionIndex < value.options.length; optionIndex += 1) {
      const option = value.options[optionIndex];
      if (!isPlainObject(option)) {
        return {
          error: `products[${index}].selectedVariation.options[${optionIndex}] must be an object.`,
        };
      }
      const code = normalizeVariationCode(option.code);
      const optionValue = typeof option.value === "string" ? option.value.trim() : "";
      if (!code || !optionValue || seen.has(code)) {
        continue;
      }
      seen.add(code);
      options.push({
        code,
        name: typeof option.name === "string" && option.name.trim() ? option.name.trim() : code,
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
  if (products.length > MAX_ORDER_ITEMS) {
    return { error: `products cannot exceed ${MAX_ORDER_ITEMS} items.` };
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
  if (nameResult.value.length > MAX_NAME_LENGTH) {
    return { error: `customerDetails.name must be at most ${MAX_NAME_LENGTH} characters.` };
  }

  const emailResult = normalizeEmail(customerDetails.email);
  if (emailResult.error) {
    return emailResult;
  }

  const phoneResult = normalizePhone(customerDetails.phone);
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
  if (addressResult.value.length > MAX_ADDRESS_LENGTH) {
    return {
      error: `customerDetails.address must be at most ${MAX_ADDRESS_LENGTH} characters.`,
    };
  }

  const cityResult = normalizeStringField(customerDetails.city, "customerDetails.city");
  if (cityResult.error) {
    return cityResult;
  }
  if (cityResult.value.length > MAX_CITY_LENGTH) {
    return { error: `customerDetails.city must be at most ${MAX_CITY_LENGTH} characters.` };
  }

  const pincodeResult = normalizeStringField(
    customerDetails.pincode,
    "customerDetails.pincode",
  );
  if (pincodeResult.error) {
    return pincodeResult;
  }

  const normalizedPincode = normalizePincode(pincodeResult.value);
  if (!normalizedPincode) {
    return { error: "customerDetails.pincode must be a valid 6 digit pincode." };
  }

  return {
    value: {
      name: nameResult.value,
      email: emailResult.value,
      phone: phoneResult.value,
      address: addressResult.value,
      city: cityResult.value,
      pincode: normalizedPincode,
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

function normalizePaymentMethod(value) {
  const method = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!PAYMENT_METHODS.includes(method)) {
    return { error: `paymentMethod must be one of: ${PAYMENT_METHODS.join(", ")}.` };
  }
  return { value: method };
}

function normalizeCreateAccountFlag(value) {
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "string") {
    return value.trim().toLowerCase() === "true";
  }
  return false;
}

function normalizeTrackingPayload(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return value;
}

function normalizeRfid(value) {
  const text = typeof value === "string" ? value.trim().toUpperCase() : "";
  if (!text) {
    return "";
  }
  if (!/^LAPX-[A-Z0-9]{6,32}$/.test(text)) {
    return "";
  }
  return text;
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

function createMerchantTransactionId(orderNumber) {
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)
    .toString()
    .padStart(3, "0")}`;
  return `${orderNumber}-${suffix}`.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 70);
}

async function attachCheckoutAccount({ order, customerDetails, shouldCreateAccount }) {
  if (!shouldCreateAccount) {
    return {
      requested: false,
      created: false,
      alreadyExists: false,
      emailSent: false,
      message: "",
    };
  }

  try {
    const accountResult = await createCustomerAccountIfNeeded({
      name: customerDetails.name,
      email: customerDetails.email,
      phone: customerDetails.phone,
    });

    await Order.findByIdAndUpdate(
      order._id,
      {
        $set: {
          accountCreatedOnCheckout: Boolean(
            accountResult.created || accountResult.alreadyExists,
          ),
          customerUserId: accountResult.userId || null,
        },
      },
      { returnDocument: "before" },
    );

    let message = "";
    if (accountResult.created && accountResult.emailSent) {
      message = "Account created. Password has been sent to email.";
    } else if (accountResult.created && !accountResult.emailSent) {
      message = "Account created but email delivery failed.";
    } else if (accountResult.alreadyExists) {
      message = "Account already exists with this email.";
    }

    return {
      requested: true,
      created: Boolean(accountResult.created),
      alreadyExists: Boolean(accountResult.alreadyExists),
      emailSent: Boolean(accountResult.emailSent),
      message,
      emailError: accountResult.emailError || "",
    };
  } catch {
    return {
      requested: true,
      created: false,
      alreadyExists: false,
      emailSent: false,
      message: "Order placed, but account could not be created.",
      emailError: "",
    };
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const ip = getRequestIp(request);
    const rfid = normalizeRfid(body?.rfid);
    const recaptchaToken = typeof body?.recaptchaToken === "string" ? body.recaptchaToken.trim() : "";
    const trackingPayload = normalizeTrackingPayload(body?.tracking);
    const requestPageUrl =
      typeof body?.page_url === "string" ? body.page_url.trim() : "";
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
    const customerDetails = customerDetailsResult.value;

    const paymentMethodResult = normalizePaymentMethod(body?.paymentMethod);
    if (paymentMethodResult.error) {
      return NextResponse.json(
        { success: false, message: paymentMethodResult.error },
        { status: 400 },
      );
    }

    const limiter = consumeRateLimit({
      key: `order-submit:${ip}:${customerDetails.email}:${customerDetails.phone}`,
      limit: 12,
      windowMs: 60_000,
    });
    if (!limiter.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many checkout attempts. Please try again shortly." },
        {
          status: 429,
          headers: { "Retry-After": String(limiter.retryAfterSeconds) },
        },
      );
    }

    const captchaError = await verifyRecaptchaToken({
      request,
      token: recaptchaToken,
      action: "checkout_order_submit",
    });
    if (captchaError) {
      return captchaError;
    }

    const requestedCreateAccount = normalizeCreateAccountFlag(body?.createAccount);

    await connectToDatabase();
    const authUser = await getCustomerFromRequest(request);
    const trackingContext = normalizeCrmTrackingContext(
      {
        tracking: trackingPayload,
        rfid,
        pageUrl: requestPageUrl,
        location: body?.location || trackingPayload?.location || {},
      },
      request,
    );

    const settingsDoc = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();
    const checkoutSettings = toServerCheckoutSettings(settingsDoc);
    const paymentMethod = paymentMethodResult.value;
    const shouldCreateAccount = requestedCreateAccount && !authUser;

    if (authUser) {
      customerDetails.email = authUser.email || customerDetails.email;
      customerDetails.name = authUser.name || customerDetails.name;
      customerDetails.phone = authUser.phone || customerDetails.phone;
    }

    const isAllowedMethod = isAllowedPaymentMethod({
      paymentMethod,
      pincode: customerDetails.pincode,
      payAfterDeliveryPincodes: checkoutSettings.payAfterDeliveryPincodes,
      phonePeEnabled: checkoutSettings.phonePe.enabled,
    });

    if (!isAllowedMethod) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Selected payment method is not available for the entered pincode.",
        },
        { status: 400 },
      );
    }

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

        const variationStockStatus = normalizeStockStatus(matchedVariation);
        if (variationStockStatus !== "in_stock") {
          return NextResponse.json(
            {
              success: false,
              message: `Selected variation is out of stock for ${product.title}.`,
            },
            { status: 400 },
          );
        }

        unitPrice = Number(matchedVariation.price);
        selectedVariation = {
          combinationKey: matchedVariation.combinationKey || "",
          sku: matchedVariation.sku || "",
          ram: matchedVariation.ram || "",
          storage: matchedVariation.storage || "",
          options: Array.isArray(matchedVariation.options)
            ? matchedVariation.options
                .map((option) => ({
                  code: normalizeVariationCode(option?.code),
                  name:
                    typeof option?.name === "string" && option.name.trim()
                      ? option.name.trim()
                      : normalizeVariationCode(option?.code),
                  value: typeof option?.value === "string" ? option.value.trim() : "",
                }))
                .filter((option) => option.code && option.value)
            : [],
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
    const codConfirmationFee = 0;
    const payableNow =
      paymentMethod === "phonepe"
        ? totalAmount
        : 0;

    const order = await createOrderWithUniqueNumber({
      products: orderItems,
      subtotal,
      tax,
      totalAmount,
      payableNow,
      codConfirmationFee,
      paymentMethod,
      paymentStatus: "pending",
      orderStatus: "pending",
      customerDetails,
      customerUserId: authUser?._id || null,
      accountCreatedOnCheckout: Boolean(authUser?._id),
      rfid: trackingContext.rfid || rfid,
    });

    const normalizedTrackingPayload = {
      ...trackingPayload,
      rfid: trackingContext.rfid || rfid,
      sessionId: trackingContext.sessionId,
      pageUrl: trackingContext.pageUrl || requestPageUrl,
      location: trackingContext.location,
      tracking: trackingContext.attribution,
      metadata: {
        orderNumber: order.orderNumber,
        paymentMethod,
        totalAmount,
      },
    };

    const accountInfo = await attachCheckoutAccount({
      order,
      customerDetails,
      shouldCreateAccount,
    });

    try {
      await recordVisitorEvent({
        request,
        eventType: "order_created",
        payload: normalizedTrackingPayload,
      });
    } catch {
      // Do not block order flow on tracking failures.
    }

    async function persistCrmConversion() {
      try {
        await upsertOrderCrmLead({
          consent: readConsentFromRequest(request),
          orderId: order?._id?.toString?.() || "",
          orderNumber: order.orderNumber,
          orderValue: order.totalAmount,
          orderStatus: order.orderStatus,
          rfid: trackingContext.rfid || rfid,
          gclid: trackingContext.attribution?.gclid || "",
          sessionId: trackingContext.sessionId,
          name: customerDetails.name,
          mobile: customerDetails.phone,
          email: customerDetails.email,
          pageUrl: trackingContext.pageUrl || requestPageUrl,
          location: trackingContext.location,
          attribution: trackingContext.attribution,
          metadata: {
            paymentMethod,
            paymentStatus: "pending",
          },
        });
        await markRelatedLeadsConverted({
          rfid: trackingContext.rfid || rfid,
          mobile: customerDetails.phone,
          orderId: order?._id?.toString?.() || "",
          orderNumber: order.orderNumber,
          orderValue: order.totalAmount,
          orderStatus: order.orderStatus,
        });
      } catch {
        // Do not block order flow on CRM failures.
      }
    }

    if (paymentMethod === "phonepe") {
      const phonePeConfig = checkoutSettings.phonePe;
      if (
        !phonePeConfig.enabled ||
        !phonePeConfig.merchantId ||
        !phonePeConfig.saltKey ||
        !phonePeConfig.saltIndex
      ) {
        await Order.findByIdAndDelete(order._id);
        return NextResponse.json(
          {
            success: false,
            message:
              "PhonePe gateway is not configured. Please contact admin or choose another payment option.",
          },
          { status: 400 },
        );
      }

      const requestOrigin = getSiteBaseUrl();
      const merchantTransactionId = createMerchantTransactionId(order.orderNumber);
      const redirectUrl = `${requestOrigin}/checkout/phonepe-return?merchantTransactionId=${encodeURIComponent(merchantTransactionId)}&orderNumber=${encodeURIComponent(order.orderNumber)}`;
      const callbackUrl = `${requestOrigin}/api/payments/phonepe/callback`;

      const phonePeInit = await initiatePhonePePayment({
        merchantId: phonePeConfig.merchantId,
        saltKey: phonePeConfig.saltKey,
        saltIndex: phonePeConfig.saltIndex,
        environment: phonePeConfig.environment,
        merchantTransactionId,
        merchantUserId: customerDetails.email,
        amountInPaise: Math.round(totalAmount * 100),
        redirectUrl,
        callbackUrl,
      });

      if (!phonePeInit.success) {
        await Order.findByIdAndDelete(order._id);
        return NextResponse.json(
          {
            success: false,
            message:
              phonePeInit.message || "Unable to initiate PhonePe payment at the moment.",
          },
          { status: 502 },
        );
      }

      await Order.findByIdAndUpdate(order._id, {
        $set: { phonePeMerchantTransactionId: merchantTransactionId },
      });
      await persistCrmConversion();
      try {
        await sendOrderConfirmationEmails({
          ...order.toObject(),
          phonePeMerchantTransactionId: merchantTransactionId,
        });
      } catch {
        // Do not block order flow on email failures.
      }

      return NextResponse.json(
        {
          success: true,
          requiresRedirect: true,
          paymentMethod,
          orderNumber: order.orderNumber,
          totalAmount: order.totalAmount,
          payableNow,
          phonePeRedirectUrl: phonePeInit.redirectUrl,
          account: accountInfo,
        },
        { status: 201 },
      );
    }

    await persistCrmConversion();
    try {
      await sendOrderConfirmationEmails(order.toObject());
    } catch {
      // Do not block order flow on email failures.
    }

    return NextResponse.json(
      {
        success: true,
        paymentMethod,
        orderNumber: order.orderNumber,
        totalAmount: order.totalAmount,
        payableNow,
        account: accountInfo,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("[checkout] Failed to create order", {
      name: error?.name,
      message: error?.message,
      stack: error?.stack,
      code: error?.code,
    });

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
