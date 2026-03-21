export const PASSWORD_RULES_TEXT =
  "Password must be at least 8 characters and include 1 uppercase letter and 1 number.";

function getRandomBytes(length) {
  const size = Math.max(1, Number(length) || 1);
  const cryptoApi = globalThis?.crypto;
  if (cryptoApi?.getRandomValues) {
    const bytes = new Uint8Array(size);
    cryptoApi.getRandomValues(bytes);
    return bytes;
  }

  const bytes = new Uint8Array(size);
  for (let index = 0; index < size; index += 1) {
    bytes[index] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

export function generateRandomPassword(length = 12) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#%";
  const targetLength = Math.max(8, Number(length) || 12);
  const bytes = getRandomBytes(targetLength * 2);
  let password = "";

  for (let index = 0; index < bytes.length && password.length < targetLength; index += 1) {
    password += chars[bytes[index] % chars.length];
  }

  if (!/[A-Z]/.test(password)) {
    password = `A${password.slice(1)}`;
  }
  if (!/\d/.test(password)) {
    password = `${password.slice(0, Math.max(0, password.length - 1))}7`;
  }

  return password.slice(0, targetLength);
}

export function isStrongPassword(value) {
  const password = String(value || "");
  if (password.length < 8) {
    return false;
  }
  if (!/[A-Z]/.test(password)) {
    return false;
  }
  if (!/\d/.test(password)) {
    return false;
  }
  return true;
}

export function getPasswordStrength(value) {
  const password = String(value || "");
  if (!password) {
    return { score: 0, label: "Very weak" };
  }

  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[A-Z]/.test(password)) score += 1;
  if (/[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 2) {
    return { score, label: "Weak" };
  }
  if (score <= 4) {
    return { score, label: "Medium" };
  }
  return { score, label: "Strong" };
}
