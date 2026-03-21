import { getSiteBaseUrl } from "@/utils/siteBaseUrl";

const LOCAL_HOSTNAME_PATTERN = /^(localhost|127\.0\.0\.1)$/i;
const LEGACY_LOCAL_PATH_PREFIX = "/laptopex";

function normalizePath(pathname = "/") {
  const value = typeof pathname === "string" ? pathname.trim() : "";
  if (!value || value === "/") {
    return "/";
  }

  const sanitized = value.replace(/^\/+|\/+$/g, "");
  return sanitized ? `/${sanitized}` : "/";
}

function normalizeLegacyLocalPath(pathname = "/") {
  const value = typeof pathname === "string" ? pathname.trim() : "";
  if (!value) {
    return "/";
  }

  const lowered = value.toLowerCase();
  if (lowered === LEGACY_LOCAL_PATH_PREFIX) {
    return "/";
  }

  if (lowered.startsWith(`${LEGACY_LOCAL_PATH_PREFIX}/`)) {
    return value.slice(LEGACY_LOCAL_PATH_PREFIX.length) || "/";
  }

  return value;
}

function appendSearchAndHash(url, search = "", hash = "") {
  return `${url}${search || ""}${hash || ""}`;
}

function resolveCustomCanonical(canonical = "") {
  const customCanonical = typeof canonical === "string" ? canonical.trim() : "";
  if (!customCanonical) {
    return "";
  }

  const siteUrl = getSiteUrl();

  if (/^https?:\/\//i.test(customCanonical)) {
    try {
      const parsed = new URL(customCanonical);
      if (LOCAL_HOSTNAME_PATTERN.test(parsed.hostname)) {
        const normalizedPath = normalizePath(normalizeLegacyLocalPath(parsed.pathname || "/"));
        const canonicalBase = normalizedPath === "/" ? siteUrl : `${siteUrl}${normalizedPath}`;
        return appendSearchAndHash(canonicalBase, parsed.search, parsed.hash);
      }

      return parsed.toString();
    } catch {
      return customCanonical;
    }
  }

  try {
    const parsed = new URL(customCanonical, `${siteUrl}/`);
    const normalizedPath = normalizePath(parsed.pathname || "/");
    const canonicalBase = normalizedPath === "/" ? siteUrl : `${siteUrl}${normalizedPath}`;
    return appendSearchAndHash(canonicalBase, parsed.search, parsed.hash);
  } catch {
    return buildAbsoluteUrl(customCanonical);
  }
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
  const normalizedCustomCanonical = resolveCustomCanonical(canonical);
  if (normalizedCustomCanonical) {
    return normalizedCustomCanonical;
  }

  return buildAbsoluteUrl(pathname);
}
