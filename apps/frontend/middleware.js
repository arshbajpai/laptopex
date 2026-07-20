import { NextResponse } from "next/server";
import { consumeRateLimit } from "./utils/rateLimit";
import { getRequestIp } from "./utils/requestIp";

const MIDDLEWARE_REDIRECT_CACHE_TTL_MS = 20 * 1000;
const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const SECURITY_CSP = "base-uri 'self'; frame-ancestors 'self'; object-src 'none'";
const REDIRECT_LOOKUP_EXTENSION_ALLOWLIST = new Set(["html", "pdf"]);

function getAdminPublicBaseUrl() {
  const configured = String(process.env.ADMIN_PUBLIC_BASE_URL || "").trim().replace(/\/+$/, "");
  return configured || "https://www.admin.laptopex.com";
}

function rewriteToGonePage(request) {
  const goneUrl = new URL("/410", request.url);
  goneUrl.searchParams.set("gonePath", request.nextUrl.pathname);
  return NextResponse.rewrite(goneUrl);
}

function redirectToAdminApp(request) {
  const strippedPath = request.nextUrl.pathname.replace(/^\/admin(?=\/|$)/, "") || "/";
  const targetUrl = new URL(strippedPath, getAdminPublicBaseUrl());
  targetUrl.search = request.nextUrl.search;
  return NextResponse.redirect(targetUrl, 301);
}

function normalizeOriginValue(value) {
  const text = String(value || "").trim();
  if (!text) {
    return "";
  }

  try {
    const parsed = new URL(text);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "";
    }
    return parsed.origin;
  } catch {
    return "";
  }
}

function addHostOriginCandidates(set, hostValue) {
  const host = String(hostValue || "")
    .trim()
    .split(",")[0]
    .trim()
    .toLowerCase();
  if (!host) {
    return;
  }
  set.add(`https://${host}`);
  set.add(`http://${host}`);
}

function getTrustedOrigins(request) {
  const trusted = new Set();
  const directOrigins = [
    request.nextUrl.origin,
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.SITE_URL,
    process.env.APP_URL,
    process.env.ADMIN_PUBLIC_BASE_URL,
  ];

  for (const origin of directOrigins) {
    const normalized = normalizeOriginValue(origin);
    if (normalized) {
      trusted.add(normalized);
    }
  }

  const envTrustedOrigins = String(process.env.TRUSTED_ORIGINS || "")
    .split(",")
    .map((item) => normalizeOriginValue(item))
    .filter(Boolean);
  for (const origin of envTrustedOrigins) {
    trusted.add(origin);
  }

  addHostOriginCandidates(trusted, request.headers.get("host"));
  addHostOriginCandidates(trusted, request.headers.get("x-forwarded-host"));

  return trusted;
}

function isCrossSiteApiWriteRequest(request) {
  const method = String(request.method || "").toUpperCase();
  if (!WRITE_METHODS.has(method)) {
    return false;
  }

  const pathname = request.nextUrl.pathname || "";
  if (!pathname.startsWith("/api/")) {
    return false;
  }

  const origin = normalizeOriginValue(request.headers.get("origin"));
  if (!origin) {
    return false;
  }

  const trustedOrigins = getTrustedOrigins(request);
  return !trustedOrigins.has(origin);
}

function getApiRateLimitPolicy(pathname, method) {
  if (!pathname.startsWith("/api/")) {
    return null;
  }

  if (pathname.startsWith("/api/auth/") && WRITE_METHODS.has(method)) {
    return { key: "api-auth", limit: 50, windowMs: 60_000 };
  }

  if (
    WRITE_METHODS.has(method) &&
    (pathname.startsWith("/api/contact") ||
      pathname.startsWith("/api/orders") ||
      pathname.startsWith("/api/reviews") ||
      pathname.startsWith("/api/support/") ||
      pathname.startsWith("/api/account/support-tickets") ||
      /^\/api\/blogs\/[^/]+\/comments(?:\/)?$/i.test(pathname))
  ) {
    return { key: "api-lead-submit", limit: 30, windowMs: 60_000 };
  }

  if (
    pathname.startsWith("/api/visitor/track") ||
    pathname.startsWith("/api/track") ||
    pathname.startsWith("/api/whatsapp-click") ||
    pathname.startsWith("/api/seo/404-log")
  ) {
    return { key: "api-telemetry", limit: 600, windowMs: 60_000 };
  }

  if (pathname.startsWith("/api/payments/phonepe/callback") && WRITE_METHODS.has(method)) {
    return { key: "api-phonepe-callback", limit: 120, windowMs: 60_000 };
  }

  if (pathname.startsWith("/api/payments/phonepe/verify") && WRITE_METHODS.has(method)) {
    return { key: "api-phonepe-verify", limit: 40, windowMs: 60_000 };
  }

  if (!WRITE_METHODS.has(method)) {
    return null;
  }

  return { key: "api-write", limit: 120, windowMs: 60_000 };
}

function applyApiGuards(request) {
  const pathname = request.nextUrl.pathname || "";
  const method = String(request.method || "").toUpperCase();

  if (!pathname.startsWith("/api/")) {
    return null;
  }

  if (isCrossSiteApiWriteRequest(request)) {
    return NextResponse.json(
      {
        success: false,
        message: "Request origin is not allowed.",
      },
      { status: 403 },
    );
  }

  const policy = getApiRateLimitPolicy(pathname, method);
  if (!policy) {
    return null;
  }

  const ip = getRequestIp(request);
  const fallbackIdentity = String(request.headers.get("user-agent") || "unknown")
    .trim()
    .slice(0, 120);
  const identity = ip !== "unknown" ? ip : fallbackIdentity || "unknown";

  const limiter = consumeRateLimit({
    key: `${policy.key}:${method}:${identity}`,
    limit: policy.limit,
    windowMs: policy.windowMs,
  });

  if (limiter.allowed) {
    return null;
  }

  return NextResponse.json(
    {
      success: false,
      message: "Too many requests. Please slow down and try again shortly.",
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(limiter.retryAfterSeconds),
      },
    },
  );
}

function isSecureRequest(request) {
  const forwardedProto = String(request.headers.get("x-forwarded-proto") || "")
    .trim()
    .toLowerCase();
  if (forwardedProto === "https") {
    return true;
  }
  return request.nextUrl.protocol === "https:";
}

function withSecurityHeaders(request, response) {
  if (!response) {
    return response;
  }

  response.headers.set("Content-Security-Policy", SECURITY_CSP);
  response.headers.set("X-Frame-Options", "SAMEORIGIN");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-Permitted-Cross-Domain-Policies", "none");
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), usb=(), interest-cohort=()",
  );
  response.headers.set("Origin-Agent-Cluster", "?1");

  if (isSecureRequest(request)) {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains; preload",
    );
  }

  return response;
}

function shouldSkipSeoRedirectLookup(request) {
  const { pathname } = request.nextUrl;
  if (!pathname || pathname === "/" || pathname.startsWith("/admin")) {
    return true;
  }

  if (pathname === "/410" || pathname === "/410-gone") {
    return true;
  }

  if (pathname.startsWith("/api") || pathname.startsWith("/_next")) {
    return true;
  }

  if (pathname === "/favicon.ico") {
    return true;
  }

  const extensionMatch = pathname.match(/\.([a-zA-Z0-9]+)$/);
  if (extensionMatch) {
    const extension = extensionMatch[1].toLowerCase();
    if (!REDIRECT_LOOKUP_EXTENSION_ALLOWLIST.has(extension)) {
      return true;
    }
  }

  const method = request.method?.toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    return true;
  }

  return false;
}

function getMiddlewareRedirectCache() {
  if (!globalThis.__laptopexMiddlewareRedirectCache) {
    globalThis.__laptopexMiddlewareRedirectCache = new Map();
  }
  return globalThis.__laptopexMiddlewareRedirectCache;
}

function decodePathnameSafely(value) {
  let result = String(value || "");

  for (let index = 0; index < 2; index += 1) {
    try {
      const decoded = decodeURIComponent(result);
      if (decoded === result) {
        break;
      }
      result = decoded;
    } catch {
      break;
    }
  }

  return result;
}

function normalizeLookupPathname(pathname) {
  let normalized = String(pathname || "").trim();
  if (!normalized) {
    return "";
  }

  normalized = decodePathnameSafely(normalized);
  normalized = normalized.replace(/â‚¹/g, "₹");
  normalized = normalized.replace(/\/{2,}/g, "/");

  if (!normalized.startsWith("/")) {
    normalized = `/${normalized}`;
  }

  if (normalized.length > 1 && normalized.endsWith("/")) {
    normalized = normalized.slice(0, -1);
  }

  return normalized;
}

function getTrailingSlashCanonicalPath(pathname) {
  if (typeof pathname !== "string" || pathname.length <= 1 || pathname.endsWith("/")) {
    return null;
  }

  const normalized = normalizeLookupPathname(pathname);
  if (!normalized || normalized === "/") {
    return null;
  }

  if (/\.[a-zA-Z0-9]+$/.test(normalized)) {
    return null;
  }

  return `${normalized}/`;
}

function getSeoResolveLookupUrl(request) {
  const configuredOrigin = String(process.env.SEO_REDIRECT_INTERNAL_ORIGIN || "").trim();
  if (configuredOrigin) {
    return new URL("/api/seo/resolve", configuredOrigin);
  }

  const host = String(request.headers.get("host") || "").toLowerCase();
  const isLoopbackHost =
    host.startsWith("localhost") ||
    host.startsWith("127.0.0.1") ||
    host.startsWith("[::1]");

  if (!isLoopbackHost) {
    const internalPort = String(process.env.SEO_REDIRECT_INTERNAL_PORT || process.env.PORT || "3006");
    return new URL("/api/seo/resolve", `http://127.0.0.1:${internalPort}`);
  }

  return new URL("/api/seo/resolve", request.url);
}

async function lookupSeoRedirect(request) {
  const pathname = normalizeLookupPathname(request.nextUrl.pathname);
  if (!pathname || pathname === "/") {
    return null;
  }

  const cache = getMiddlewareRedirectCache();
  const cached = cache.get(pathname);
  const now = Date.now();
  if (cached && cached.expiresAt > now) {
    return cached.value || null;
  }

  const lookupUrl = getSeoResolveLookupUrl(request);
  lookupUrl.searchParams.set("path", pathname);
  lookupUrl.searchParams.set("consume", "1");

  try {
    const response = await fetch(lookupUrl, {
      method: "GET",
      headers: {
        "x-laptopex-seo-redirect-check": "1",
      },
      cache: "no-store",
    });

    if (!response.ok) {
      cache.set(pathname, { expiresAt: now + 3_000, value: null });
      return null;
    }

    const payload = await response.json().catch(() => ({}));
    const redirect = payload?.found ? payload?.redirect : null;
    cache.set(pathname, {
      expiresAt: now + MIDDLEWARE_REDIRECT_CACHE_TTL_MS,
      value: redirect || null,
    });
    return redirect || null;
  } catch {
    cache.set(pathname, { expiresAt: now + 3_000, value: null });
    return null;
  }
}

export async function middleware(request) {
  const { pathname } = request.nextUrl;

  const guardResponse = applyApiGuards(request);
  if (guardResponse) {
    return withSecurityHeaders(request, guardResponse);
  }

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return withSecurityHeaders(request, redirectToAdminApp(request));
  }

  if (shouldSkipSeoRedirectLookup(request)) {
    return withSecurityHeaders(request, NextResponse.next());
  }

  const redirectMatch = await lookupSeoRedirect(request);
  if (redirectMatch?.redirectType === 410) {
    return withSecurityHeaders(request, rewriteToGonePage(request));
  }

  if (
    redirectMatch &&
    (redirectMatch.redirectType === 301 || redirectMatch.redirectType === 302) &&
    redirectMatch.newUrl &&
    redirectMatch.newUrl !== pathname
  ) {
    const targetUrl = new URL(redirectMatch.newUrl, request.url);
    if (!targetUrl.search && request.nextUrl.search) {
      targetUrl.search = request.nextUrl.search;
    }
    return withSecurityHeaders(
      request,
      NextResponse.redirect(targetUrl, redirectMatch.redirectType),
    );
  }

  // Enforce canonical trailing-slash URLs with permanent redirects.
  const canonicalPath = getTrailingSlashCanonicalPath(pathname);
  if (canonicalPath) {
    const targetUrl = new URL(request.url);
    targetUrl.pathname = canonicalPath;
    return withSecurityHeaders(request, NextResponse.redirect(targetUrl, 301));
  }

  return withSecurityHeaders(request, NextResponse.next());
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
