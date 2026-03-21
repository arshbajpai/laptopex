const CHECKOUT_PAYMENT_METHODS = ["phonepe", "cod", "pay_after_delivery"];

export function normalizePincode(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.length !== 6) {
    return "";
  }
  return digits;
}

export function getPayAfterDeliveryEligibility({
  pincode,
  payAfterDeliveryPincodes,
}) {
  const normalizedPincode = normalizePincode(pincode);
  if (!normalizedPincode) {
    return false;
  }
  const allowed = new Set(
    Array.isArray(payAfterDeliveryPincodes)
      ? payAfterDeliveryPincodes.map((item) => normalizePincode(item)).filter(Boolean)
      : [],
  );
  return allowed.has(normalizedPincode);
}

export function getAvailablePaymentMethods({
  pincode,
  payAfterDeliveryPincodes,
  phonePeEnabled = true,
}) {
  const methods = [];
  if (phonePeEnabled) {
    methods.push("phonepe");
  }

  const normalizedPincode = normalizePincode(pincode);
  if (!normalizedPincode) {
    return methods;
  }

  const isPayAfterDeliveryEligible = getPayAfterDeliveryEligibility({
    pincode: normalizedPincode,
    payAfterDeliveryPincodes,
  });

  if (isPayAfterDeliveryEligible) {
    methods.push("pay_after_delivery");
  } else {
    methods.push("cod");
  }

  return methods;
}

export function isAllowedPaymentMethod({
  paymentMethod,
  pincode,
  payAfterDeliveryPincodes,
  phonePeEnabled = true,
}) {
  if (!CHECKOUT_PAYMENT_METHODS.includes(paymentMethod)) {
    return false;
  }
  const allowedMethods = getAvailablePaymentMethods({
    pincode,
    payAfterDeliveryPincodes,
    phonePeEnabled,
  });
  return allowedMethods.includes(paymentMethod);
}

export function getPaymentMethodLabel(paymentMethod) {
  if (paymentMethod === "phonepe") {
    return "PhonePe";
  }
  if (paymentMethod === "cod") {
    return "Cash on Delivery";
  }
  if (paymentMethod === "pay_after_delivery") {
    return "Pay After Delivery";
  }
  return paymentMethod;
}
