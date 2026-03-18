import { NextResponse } from "next/server";
import { isAdminRole } from "@/config/user-access";

const MIDDLEWARE_REDIRECT_CACHE_TTL_MS = 20 * 1000;

function base64UrlDecode(base64Url) {
  const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(base64 + padding);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
}

async function verifyAdminToken(token) {
  try {
    const secret = process.env.JWT_SECRET;
    if (!token || !secret) {
      return null;
    }

    const parts = token.split(".");
    if (parts.length !== 3) {
      return null;
    }

    const [encodedHeader, encodedPayload, encodedSignature] = parts;
    const headerBytes = base64UrlDecode(encodedHeader);
    const payloadBytes = base64UrlDecode(encodedPayload);
    const signatureBytes = base64UrlDecode(encodedSignature);

    const header = JSON.parse(new TextDecoder().decode(headerBytes));
    const payload = JSON.parse(new TextDecoder().decode(payloadBytes));

    if (header.alg !== "HS256") {
      return null;
    }

    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );

    const validSignature = await crypto.subtle.verify(
      "HMAC",
      key,
      signatureBytes,
      new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`),
    );

    if (!validSignature) {
      return null;
    }

    if (payload.exp && Date.now() >= payload.exp * 1000) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

function redirectToLogin(request) {
  const loginUrl = new URL("/admin/login", request.url);
  loginUrl.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(loginUrl);
}

function rewriteToGonePage(request) {
  const goneUrl = new URL("/410", request.url);
  return NextResponse.rewrite(goneUrl);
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

  if (/\.[a-zA-Z0-9]+$/.test(pathname)) {
    return true;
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

  // In reverse-proxy deployments, self-fetching via public HTTPS host can fail.
  // Prefer loopback origin unless an explicit internal origin is configured.
  if (!isLoopbackHost) {
    const internalPort = String(process.env.SEO_REDIRECT_INTERNAL_PORT || process.env.PORT || "3002");
    return new URL(`/api/seo/resolve`, `http://127.0.0.1:${internalPort}`);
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

  if (pathname.startsWith("/admin")) {
    if (pathname === "/admin/login" || pathname.startsWith("/admin/login/")) {
      return NextResponse.next();
    }

    const token = request.cookies.get("admin_token")?.value;
    const decoded = await verifyAdminToken(token);

    if (!decoded || !isAdminRole(decoded.role)) {
      return redirectToLogin(request);
    }

    return NextResponse.next();
  }

  if (shouldSkipSeoRedirectLookup(request)) {
    return NextResponse.next();
  }

  const redirectMatch = await lookupSeoRedirect(request);
  if (redirectMatch?.redirectType === 410) {
    return rewriteToGonePage(request);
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
    return NextResponse.redirect(targetUrl, redirectMatch.redirectType);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next|favicon.ico|.*\\..*).*)"],
};
