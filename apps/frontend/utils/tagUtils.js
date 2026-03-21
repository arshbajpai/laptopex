import slugify from "@/utils/slugify";

function normalizeText(value) {
  return String(value || "").trim();
}

export function toTagSlug(value) {
  return slugify(normalizeText(value));
}

export function normalizeTagArray(values) {
  if (!Array.isArray(values)) {
    return [];
  }

  const seen = new Set();
  const normalized = [];

  values.forEach((item) => {
    const name = normalizeText(item);
    const slug = toTagSlug(name);
    if (!name || !slug || seen.has(slug)) {
      return;
    }
    seen.add(slug);
    normalized.push(name);
  });

  return normalized;
}

export function buildTagSlugs(values) {
  const tags = normalizeTagArray(values);
  return tags.map((item) => toTagSlug(item)).filter(Boolean);
}

export function formatTagLabelFromSlug(value) {
  return normalizeText(value)
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
