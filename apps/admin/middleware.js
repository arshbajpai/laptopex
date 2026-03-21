import { NextResponse } from "next/server";
import { isAdminRole } from "@/config/user-access";

function base64UrlDecode(base64Url) {
  const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(base64 + padding);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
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

function isStaticAsset(pathname) {
  return pathname === "/favicon.ico" || /\.[a-zA-Z0-9]+$/.test(pathname);
}

function isBypassPath(pathname) {
  return pathname.startsWith("/api") || pathname.startsWith("/_next") || isStaticAsset(pathname);
}

function redirectToLogin(request) {
  const loginUrl = new URL("/login", request.url);
  const nextPath = `${request.nextUrl.pathname}${request.nextUrl.search || ""}`;
  loginUrl.searchParams.set("next", nextPath);
  return NextResponse.redirect(loginUrl);
}

function redirectLegacyAdminPath(request) {
  const nextPath = request.nextUrl.pathname.replace(/^\/admin(?=\/|$)/, "") || "/";
  const targetUrl = new URL(nextPath, request.url);
  targetUrl.search = request.nextUrl.search;
  return NextResponse.redirect(targetUrl, 301);
}

export async function middleware(request) {
  const { pathname } = request.nextUrl;

  if (isBypassPath(pathname)) {
    return NextResponse.next();
  }

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return redirectLegacyAdminPath(request);
  }

  if (pathname === "/login" || pathname.startsWith("/login/")) {
    return NextResponse.next();
  }

  const token = request.cookies.get("admin_token")?.value;
  const decoded = await verifyAdminToken(token);

  if (!decoded || !isAdminRole(decoded.role)) {
    return redirectToLogin(request);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next|favicon.ico|.*\\..*).*)"],
};
