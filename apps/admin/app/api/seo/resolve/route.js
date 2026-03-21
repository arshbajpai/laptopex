import { NextResponse } from "next/server";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";
import {
  getRedirectFromCache,
  incrementRedirectHits,
  normalizeRedirectPath,
} from "@/utils/seoRedirects";

function toBoolean(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes";
}

export async function GET(request) {
  try {
    const isMiddlewareLookup =
      String(request.headers.get("x-laptopex-seo-redirect-check") || "").trim() === "1";

    if (!isMiddlewareLookup) {
      const ip = getRequestIp(request);
      const limit = consumeRateLimit({
        key: `seo-redirect-resolve:${ip}`,
        limit: 600,
        windowMs: 60_000,
      });

      if (!limit.allowed) {
        return NextResponse.json(
          { success: false, message: "Too many redirect requests." },
          {
            status: 429,
            headers: {
              "Retry-After": String(limit.retryAfterSeconds || 1),
            },
          },
        );
      }
    }

    const searchParams = request.nextUrl.searchParams;
    const consumeHit = toBoolean(searchParams.get("consume"));
    const path = normalizeRedirectPath(searchParams.get("path"));

    if (!path || path === "/") {
      return NextResponse.json(
        {
          success: true,
          found: false,
        },
        { status: 200 },
      );
    }

    const match = await getRedirectFromCache(path);
    if (!match) {
      return NextResponse.json(
        {
          success: true,
          found: false,
        },
        { status: 200 },
      );
    }

    if (consumeHit && match.id) {
      await incrementRedirectHits(match.id);
    }

    return NextResponse.json(
      {
        success: true,
        found: true,
        redirect: {
          oldUrl: match.oldUrl,
          newUrl: match.newUrl,
          redirectType: match.redirectType,
        },
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to resolve redirect." },
      { status: 500 },
    );
  }
}
