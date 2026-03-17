import { getSiteBaseUrl } from "@/utils/siteBaseUrl";

function normalizePath(pathname = "/") {
  const value = typeof pathname === "string" ? pathname.trim() : "";
  if (!value || value === "/") {
    return "/";
  }

  const sanitized = value.replace(/^\/+|\/+$/g, "");
  return sanitized ? `/${sanitized}` : "/";
}

export function getSiteUrl() {
  return getSiteBaseUrl();
}

export function buildAbsoluteUrl(pathname = "/") {
  const siteUrl = getSiteUrl();
  const normalizedPath = normalizePath(pathname);

  return normalizedPath === "/" ? siteUrl : `${siteUrl}${normalizedPath}`;
}

export function resolveCanonicalUrl({ canonical = "", pathname = "/" } = {}) {
  const customCanonical = typeof canonical === "string" ? canonical.trim() : "";
  if (customCanonical) {
    return customCanonical;
  }

  return buildAbsoluteUrl(pathname);
}
