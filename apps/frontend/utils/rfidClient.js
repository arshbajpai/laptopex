export const RFID_COOKIE_NAME = "rfid";
export const RFID_COOKIE_DAYS = 365;

function normalizeText(value) {
  return String(value || "").trim();
}

function getCookieValue(name) {
  if (typeof document === "undefined") {
    return "";
  }
  const escaped = String(name).replace(/[-[\]/{}()*+?.\\^$|]/g, "\\$&");
  const pattern = new RegExp(`(?:^|; )${escaped}=([^;]*)`);
  const match = document.cookie.match(pattern);
  return match ? decodeURIComponent(match[1]) : "";
}

function setCookieValue(name, value, days) {
  if (typeof document === "undefined") {
    return;
  }
  const maxAge = Math.max(1, Number(days) || RFID_COOKIE_DAYS) * 24 * 60 * 60;
  document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${maxAge}; Path=/; SameSite=Lax`;
}

function randomAlphaNumeric(length) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const size = Math.max(6, Number(length) || 10);

  const cryptoApi = globalThis?.crypto;
  if (cryptoApi?.getRandomValues) {
    const bytes = new Uint8Array(size);
    cryptoApi.getRandomValues(bytes);
    let value = "";
    for (let index = 0; index < size; index += 1) {
      value += chars[bytes[index] % chars.length];
    }
    return value;
  }

  let value = "";
  for (let index = 0; index < size; index += 1) {
    value += chars[Math.floor(Math.random() * chars.length)];
  }
  return value;
}

export function generateRfid() {
  return `LAPX-${randomAlphaNumeric(10)}`;
}

export function readRfidCookie() {
  const value = normalizeText(getCookieValue(RFID_COOKIE_NAME)).toUpperCase();
  if (!value) {
    return "";
  }
  if (!/^LAPX-[A-Z0-9]{6,32}$/.test(value)) {
    return "";
  }
  return value;
}

export function ensureRfidCookie() {
  const existing = readRfidCookie();
  if (existing) {
    return existing;
  }

  const next = generateRfid();
  setCookieValue(RFID_COOKIE_NAME, next, RFID_COOKIE_DAYS);
  return next;
}
