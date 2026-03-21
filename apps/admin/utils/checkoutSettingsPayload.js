import { DEFAULT_CHECKOUT_SETTINGS } from "@/config/checkout-settings-defaults";

const PHONEPE_ENVIRONMENT_VALUES = ["UAT", "PRODUCTION", "STAGE"];

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizePositiveNumber(value, fallback = 0) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return fallback;
  }
  return Math.round((parsed + Number.EPSILON) * 100) / 100;
}

function normalizeBoolean(value, fallback = false) {
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true") {
      return true;
    }
    if (normalized === "false") {
      return false;
    }
  }
  return fallback;
}

function normalizePincode(code) {
  const numeric = String(code || "").replace(/\D/g, "");
  if (numeric.length !== 6) {
    return "";
  }
  return numeric;
}

function toPincodeList(value) {
  const rawValues = Array.isArray(value)
    ? value
    : String(value || "")
        .split(/[\s,]+/g)
        .map((item) => item.trim())
        .filter(Boolean);

  const normalized = rawValues.map(normalizePincode).filter(Boolean);
  return Array.from(new Set(normalized)).sort();
}

function normalizePhonePeEnvironment(value) {
  const normalized = normalizeText(value).toUpperCase();
  if (!PHONEPE_ENVIRONMENT_VALUES.includes(normalized)) {
    return DEFAULT_CHECKOUT_SETTINGS.phonePe.environment;
  }
  return normalized;
}

function buildPhonePeConfigFromDoc(settingsDoc) {
  return {
    enabled: normalizeBoolean(
      settingsDoc?.checkoutPhonePeEnabled,
      DEFAULT_CHECKOUT_SETTINGS.phonePe.enabled,
    ),
    merchantId:
      normalizeText(settingsDoc?.checkoutPhonePeMerchantId) ||
      DEFAULT_CHECKOUT_SETTINGS.phonePe.merchantId,
    saltKey:
      normalizeText(settingsDoc?.checkoutPhonePeSaltKey) ||
      DEFAULT_CHECKOUT_SETTINGS.phonePe.saltKey,
    saltIndex:
      normalizeText(settingsDoc?.checkoutPhonePeSaltIndex) ||
      DEFAULT_CHECKOUT_SETTINGS.phonePe.saltIndex,
    environment: normalizePhonePeEnvironment(settingsDoc?.checkoutPhonePeEnvironment),
  };
}

export function toServerCheckoutSettings(settingsDoc) {
  const payAfterDeliveryPincodes = toPincodeList(
    settingsDoc?.checkoutPayAfterDeliveryPincodes,
  );

  return {
    codConfirmationFee: normalizePositiveNumber(
      settingsDoc?.checkoutCodConfirmationFee,
      DEFAULT_CHECKOUT_SETTINGS.codConfirmationFee,
    ),
    codMessage:
      normalizeText(settingsDoc?.checkoutCodMessage) ||
      DEFAULT_CHECKOUT_SETTINGS.codMessage,
    payAfterDeliveryMessage:
      normalizeText(settingsDoc?.checkoutPayAfterDeliveryMessage) ||
      DEFAULT_CHECKOUT_SETTINGS.payAfterDeliveryMessage,
    payAfterDeliveryPincodes:
      payAfterDeliveryPincodes.length > 0
        ? payAfterDeliveryPincodes
        : DEFAULT_CHECKOUT_SETTINGS.payAfterDeliveryPincodes,
    phonePe: buildPhonePeConfigFromDoc(settingsDoc),
  };
}

export function toPublicCheckoutSettings(settingsDoc) {
  const settings = toServerCheckoutSettings(settingsDoc);
  return {
    codConfirmationFee: settings.codConfirmationFee,
    codMessage: settings.codMessage,
    payAfterDeliveryMessage: settings.payAfterDeliveryMessage,
    payAfterDeliveryPincodes: settings.payAfterDeliveryPincodes,
    phonePe: {
      enabled: settings.phonePe.enabled,
      environment: settings.phonePe.environment,
    },
  };
}

export function toAdminCheckoutSettings(settingsDoc) {
  return toServerCheckoutSettings(settingsDoc);
}

export function buildCheckoutSettingsPayload(body) {
  const codConfirmationFee = normalizePositiveNumber(
    body?.codConfirmationFee,
    DEFAULT_CHECKOUT_SETTINGS.codConfirmationFee,
  );
  const codMessage = normalizeText(body?.codMessage);
  const payAfterDeliveryMessage = normalizeText(body?.payAfterDeliveryMessage);
  const payAfterDeliveryPincodes = toPincodeList(body?.payAfterDeliveryPincodes);
  const phonePeEnabled = normalizeBoolean(
    body?.phonePe?.enabled,
    DEFAULT_CHECKOUT_SETTINGS.phonePe.enabled,
  );
  const phonePeMerchantId = normalizeText(body?.phonePe?.merchantId);
  const phonePeSaltKey = normalizeText(body?.phonePe?.saltKey);
  const phonePeSaltIndex = normalizeText(body?.phonePe?.saltIndex);
  const phonePeEnvironment = normalizePhonePeEnvironment(body?.phonePe?.environment);

  if (!codMessage) {
    return { error: "COD message is required." };
  }
  if (!payAfterDeliveryMessage) {
    return { error: "Pay After Delivery message is required." };
  }
  if (payAfterDeliveryPincodes.length === 0) {
    return { error: "Add at least one Pay After Delivery pincode." };
  }
  if (phonePeEnabled && (!phonePeMerchantId || !phonePeSaltKey || !phonePeSaltIndex)) {
    return {
      error: "PhonePe merchant id, salt key and salt index are required when PhonePe is enabled.",
    };
  }

  return {
    value: {
      checkoutCodConfirmationFee: codConfirmationFee,
      checkoutCodMessage: codMessage,
      checkoutPayAfterDeliveryMessage: payAfterDeliveryMessage,
      checkoutPayAfterDeliveryPincodes: payAfterDeliveryPincodes,
      checkoutPhonePeEnabled: phonePeEnabled,
      checkoutPhonePeMerchantId: phonePeMerchantId,
      checkoutPhonePeSaltKey: phonePeSaltKey,
      checkoutPhonePeSaltIndex: phonePeSaltIndex,
      checkoutPhonePeEnvironment: phonePeEnvironment,
    },
  };
}

export function mapWordpressPhonePeSettingsToPayload(rawSettings) {
  if (!rawSettings || typeof rawSettings !== "object") {
    return null;
  }

  const envTypeRaw = normalizeText(rawSettings.envType);
  let environment = "PRODUCTION";
  if (envTypeRaw === "0") {
    environment = "UAT";
  } else if (envTypeRaw === "2") {
    environment = "STAGE";
  }

  const merchantId = normalizeText(rawSettings.merchantIdentifier);
  const saltKey = normalizeText(rawSettings.saltKey);
  const saltIndex = normalizeText(rawSettings.Index);
  const enabled = normalizeText(rawSettings.enabled).toLowerCase() === "yes";

  if (!merchantId || !saltKey || !saltIndex) {
    return null;
  }

  return {
    checkoutPhonePeEnabled: enabled,
    checkoutPhonePeMerchantId: merchantId,
    checkoutPhonePeSaltKey: saltKey,
    checkoutPhonePeSaltIndex: saltIndex,
    checkoutPhonePeEnvironment: environment,
  };
}
