import crypto from "node:crypto";

const PHONEPE_PAY_ENDPOINT = "/pg/v1/pay";
const PHONEPE_STATUS_ENDPOINT_PREFIX = "/pg/v1/status";

const PHONEPE_BASE_URLS = {
  PRODUCTION: "https://api.phonepe.com/apis/hermes",
  UAT: "https://api-preprod.phonepe.com/apis/pg-sandbox",
  STAGE: "https://api-testing.phonepe.com/apis/hermes",
};

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function safeJsonParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function toUpperCaseEnvironment(value) {
  const normalized = normalizeText(value).toUpperCase();
  if (!normalized) {
    return "PRODUCTION";
  }
  return PHONEPE_BASE_URLS[normalized] ? normalized : "PRODUCTION";
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function getPhonePeBaseUrl(environment) {
  return PHONEPE_BASE_URLS[toUpperCaseEnvironment(environment)];
}

export function generatePayXVerify({ base64Payload, saltKey, saltIndex }) {
  const checksum = sha256(`${base64Payload}${PHONEPE_PAY_ENDPOINT}${saltKey}`);
  return `${checksum}###${saltIndex}`;
}

export function generateStatusXVerify({
  merchantId,
  merchantTransactionId,
  saltKey,
  saltIndex,
}) {
  const endpoint = `${PHONEPE_STATUS_ENDPOINT_PREFIX}/${merchantId}/${merchantTransactionId}`;
  const checksum = sha256(`${endpoint}${saltKey}`);
  return `${checksum}###${saltIndex}`;
}

export function verifyPhonePeCallbackSignature({
  responseBase64,
  xVerifyHeader,
  saltKey,
  saltIndex,
}) {
  const expected = `${sha256(`${responseBase64}${saltKey}`)}###${saltIndex}`;
  return normalizeText(xVerifyHeader) === expected;
}

export function decodePhonePeCallbackPayload(responseBase64) {
  const decoded = Buffer.from(String(responseBase64 || ""), "base64").toString("utf8");
  return safeJsonParse(decoded);
}

export function mapPhonePeState(payload) {
  const code = normalizeText(payload?.code).toUpperCase();
  const state = normalizeText(payload?.state || payload?.data?.state).toUpperCase();
  const responseCode = normalizeText(payload?.data?.responseCode).toUpperCase();

  const successCodes = new Set([
    "PAYMENT_SUCCESS",
    "SUCCESS",
    "COMPLETED",
    "PAYMENT_COMPLETED",
    "PAYMENT_CAPTURED",
  ]);
  const pendingCodes = new Set([
    "PAYMENT_PENDING",
    "PENDING",
    "INITIATED",
    "IN_PROGRESS",
  ]);
  const failedCodes = new Set([
    "PAYMENT_FAILED",
    "FAILED",
    "PAYMENT_DECLINED",
    "PAYMENT_ERROR",
    "ERROR",
    "CANCELLED",
  ]);

  const matches = (...values) =>
    values.some((value) => successCodes.has(value)) ||
    values.some((value) => pendingCodes.has(value)) ||
    values.some((value) => failedCodes.has(value));

  const candidateValues = [code, state, responseCode].filter(Boolean);

  if (candidateValues.some((value) => successCodes.has(value))) {
    return "paid";
  }
  if (candidateValues.some((value) => pendingCodes.has(value))) {
    return "pending";
  }
  if (candidateValues.some((value) => failedCodes.has(value))) {
    return "failed";
  }

  if (!matches(...candidateValues)) {
    return "pending";
  }

  return "pending";
}

export async function initiatePhonePePayment({
  merchantId,
  saltKey,
  saltIndex,
  environment,
  merchantTransactionId,
  merchantUserId,
  amountInPaise,
  redirectUrl,
  callbackUrl,
}) {
  const baseUrl = getPhonePeBaseUrl(environment);
  const payload = {
    merchantId: normalizeText(merchantId),
    merchantTransactionId: normalizeText(merchantTransactionId),
    merchantUserId: normalizeText(merchantUserId),
    amount: Number(amountInPaise) || 0,
    redirectUrl: normalizeText(redirectUrl),
    redirectMode: "POST",
    callbackUrl: normalizeText(callbackUrl),
    paymentInstrument: {
      type: "PAY_PAGE",
    },
  };

  const payloadBase64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64");
  const xVerify = generatePayXVerify({
    base64Payload: payloadBase64,
    saltKey: normalizeText(saltKey),
    saltIndex: normalizeText(saltIndex),
  });

  const response = await fetch(`${baseUrl}${PHONEPE_PAY_ENDPOINT}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-VERIFY": xVerify,
      "X-MERCHANT-ID": normalizeText(merchantId),
    },
    body: JSON.stringify({ request: payloadBase64 }),
    cache: "no-store",
  });

  const text = await response.text();
  const data = safeJsonParse(text);
  const redirectInfo =
    data?.data?.instrumentResponse?.redirectInfo?.url ||
    data?.data?.redirectInfo?.url ||
    "";

  if (!response.ok || !data || data.success === false || !redirectInfo) {
    return {
      success: false,
      status: response.status,
      message: data?.message || "Failed to initialize PhonePe payment.",
      raw: text,
    };
  }

  return {
    success: true,
    redirectUrl: redirectInfo,
    providerResponse: data,
  };
}

export async function checkPhonePeStatus({
  merchantId,
  saltKey,
  saltIndex,
  environment,
  merchantTransactionId,
}) {
  const baseUrl = getPhonePeBaseUrl(environment);
  const normalizedMerchantId = normalizeText(merchantId);
  const normalizedTransactionId = normalizeText(merchantTransactionId);
  const endpoint = `${PHONEPE_STATUS_ENDPOINT_PREFIX}/${normalizedMerchantId}/${normalizedTransactionId}`;
  const xVerify = generateStatusXVerify({
    merchantId: normalizedMerchantId,
    merchantTransactionId: normalizedTransactionId,
    saltKey: normalizeText(saltKey),
    saltIndex: normalizeText(saltIndex),
  });

  const response = await fetch(`${baseUrl}${endpoint}`, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      "X-VERIFY": xVerify,
      "X-MERCHANT-ID": normalizedMerchantId,
    },
    cache: "no-store",
  });

  const text = await response.text();
  const data = safeJsonParse(text);

  if (!response.ok || !data) {
    return {
      success: false,
      status: response.status,
      message: data?.message || "Failed to fetch PhonePe payment status.",
      raw: text,
    };
  }

  return {
    success: true,
    paymentStatus: mapPhonePeState(data),
    providerResponse: data,
  };
}
