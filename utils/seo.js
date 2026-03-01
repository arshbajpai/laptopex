function normalizePath(pathname = "/") {
  const value = typeof pathname === "string" ? pathname.trim() : "";
  if (!value || value === "/") {
    return "/";
  }

  const sanitized = value.replace(/^\/+|\/+$/g, "");
  return sanitized ? `/${sanitized}` : "/";
}

export function getSiteUrl() {
  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!fromEnv) {
    return "http://localhost:3000";
  }

  return fromEnv.replace(/\/+$/, "");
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

