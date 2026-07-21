export const CUSTOMER_FEED_ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

export const CUSTOMER_FEED_MAX_FILE_BYTES = 2 * 1024 * 1024;

export function normalizeText(value, { maxLength = 300 } = {}) {
  const stripped = String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!maxLength || stripped.length <= maxLength) {
    return stripped;
  }
  return stripped.slice(0, maxLength).trim();
}

export function normalizeInteger(value, fallback = 0) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return parsed;
}

export function normalizeStatus(value, fallback = "active") {
  const normalized = normalizeText(value, { maxLength: 20 }).toLowerCase();
  if (normalized === "active" || normalized === "inactive") {
    return normalized;
  }
  return fallback;
}

export function normalizeCustomerCity(value, options) {
  const city = normalizeText(value, options);
  if (city.toLowerCase() === "banglore") {
    return "Bangalore";
  }
  return city;
}

export function normalizeInstagramUrl(value) {
  const url = normalizeText(value, { maxLength: 600 });
  if (!url) {
    return "";
  }
  if (!/^https?:\/\/(www\.)?instagram\.com\/[^\s]+$/i.test(url)) {
    return null;
  }
  return url;
}

export function buildCustomerFeedAltText({ customerName, city, laptopModel, fallbackCaption }) {
  const name = normalizeText(customerName, { maxLength: 120 });
  const location = normalizeCustomerCity(city, { maxLength: 120 });
  const model = normalizeText(laptopModel, { maxLength: 160 });
  const caption = normalizeText(fallbackCaption, { maxLength: 220 });

  if (name && location && model) {
    return `${name} from ${location} with refurbished ${model} laptop from LaptopEx`;
  }
  if (location && model) {
    return `Happy customer in ${location} with refurbished ${model} laptop from LaptopEx`;
  }
  if (model) {
    return `Happy LaptopEx customer with refurbished ${model} laptop`;
  }
  if (caption) {
    return caption;
  }
  return "Happy LaptopEx customer with refurbished business laptop";
}
