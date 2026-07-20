const DEFAULT_SITE_BASE_URL = "https://www.laptopex.com";
const DEFAULT_STOREFRONT_BASE_URL = "https://www.laptopex.com";

function normalizeBaseUrl(value) {
  return typeof value === "string" ? value.trim().replace(/\/+$/, "") : "";
}

function normalizePathname(pathname = "/") {
  const value = typeof pathname === "string" ? pathname.trim() : "";
  if (!value || value === "/") {
    return "/";
  }

  const cleaned = value.replace(/^\/+/, "");
  return cleaned ? `/${cleaned}` : "/";
}

export function getSiteBaseUrl() {
  const fromEnv = normalizeBaseUrl(
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.SITE_URL ||
    process.env.APP_BASE_URL,
  );

  return fromEnv || DEFAULT_SITE_BASE_URL;
}

export function buildSiteUrl(pathname = "/") {
  const baseUrl = getSiteBaseUrl();
  const normalizedPath = normalizePathname(pathname);
  return normalizedPath === "/" ? baseUrl : `${baseUrl}${normalizedPath}`;
}

export function getStorefrontBaseUrl() {
  const fromEnv = normalizeBaseUrl(
    process.env.NEXT_PUBLIC_STOREFRONT_URL ||
    process.env.STOREFRONT_URL ||
    process.env.FRONTEND_PUBLIC_BASE_URL,
  );

  return fromEnv || DEFAULT_STOREFRONT_BASE_URL;
}

export function buildStorefrontUrl(pathname = "/") {
  const baseUrl = getStorefrontBaseUrl();
  const normalizedPath = normalizePathname(pathname);
  return normalizedPath === "/" ? baseUrl : `${baseUrl}${normalizedPath}`;
}
