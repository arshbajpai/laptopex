export const HOME_PAGE_STATIC_TAG = "home-page-static";

function normalizeCacheTagPart(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9:_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export function getProductDetailCacheTag(slug) {
  const normalizedSlug = normalizeCacheTagPart(slug);
  return normalizedSlug ? `product-detail:${normalizedSlug}` : "product-detail";
}
