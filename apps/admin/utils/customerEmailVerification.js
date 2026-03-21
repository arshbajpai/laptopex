import crypto from "node:crypto";

export const CUSTOMER_EMAIL_VERIFICATION_OTP_MINUTES = 10;

function normalizeText(value) {
  return String(value || "").trim();
}

export function normalizeCustomerEmail(value) {
  return normalizeText(value).toLowerCase();
}

export function hashOtp(value) {
  return crypto.createHash("sha256").update(normalizeText(value)).digest("hex");
}

export function generateEmailVerificationOtp(length = 6) {
  const size = Math.max(4, Math.min(8, Number(length) || 6));
  let output = "";

  while (output.length < size) {
    output += crypto.randomInt(0, 10).toString();
  }

  return output.slice(0, size);
}

export function getEmailVerificationExpiryDate(minutes = CUSTOMER_EMAIL_VERIFICATION_OTP_MINUTES) {
  return new Date(Date.now() + Math.max(1, Number(minutes) || 10) * 60 * 1000);
}

export function isCustomerEmailVerified(user) {
  if (user?.emailVerifiedAt) {
    return true;
  }

  return !normalizeText(user?.emailVerificationOtpHash) && !user?.emailVerificationOtpExpiresAt;
}
