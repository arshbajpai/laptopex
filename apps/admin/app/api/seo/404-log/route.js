import { NextResponse } from "next/server";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";
import { log404Hit, normalizeRedirectPath } from "@/utils/seoRedirects";

export async function POST(request) {
  try {
    const ip = getRequestIp(request);
    const limit = consumeRateLimit({
      key: `seo-404-log:${ip}`,
      limit: 120,
      windowMs: 60_000,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many requests." },
        {
          status: 429,
          headers: {
            "Retry-After": String(limit.retryAfterSeconds || 1),
          },
        },
      );
    }

    const body = await request.json().catch(() => ({}));
    const url = normalizeRedirectPath(body?.url);
    if (!url || url === "/") {
      return NextResponse.json(
        { success: false, message: "Invalid URL." },
        { status: 400 },
      );
    }

    await log404Hit(url);
    return NextResponse.json({ success: true }, { status: 200 });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to log 404 URL." },
      { status: 500 },
    );
  }
}
