import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";
import { recordVisitorEvent } from "@/utils/visitorTrackingServer";
import { isTrackingIpExcluded } from "@/utils/trackingIpExclusions";

function normalizeText(value) {
  return String(value || "").trim();
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const ip = getRequestIp(request);

    if (await isTrackingIpExcluded(ip)) {
      return NextResponse.json(
        { success: true, queued: false, skipped: true, reason: "excluded_ip" },
        { status: 202 },
      );
    }

    const limiter = consumeRateLimit({
      key: `visitor-track:${ip}:${normalizeText(body?.sessionId || body?.session_id) || "unknown"}`,
      limit: 200,
      windowMs: 60_000,
    });

    if (!limiter.allowed) {
      return NextResponse.json(
        { success: false, message: "Rate limited" },
        { status: 429, headers: { "Retry-After": String(limiter.retryAfterSeconds) } },
      );
    }

    const eventType = normalizeText(body?.eventType || body?.event_type).toLowerCase() || "page_view";
    const sessionIdHint = normalizeText(body?.sessionId || body?.session_id).toUpperCase();

    if (eventType !== "landing_page_view") {
      return NextResponse.json(
        {
          success: true,
          queued: false,
          skipped: true,
          reason: "landing_page_only",
          sessionId: sessionIdHint || "",
        },
        { status: 202 },
      );
    }

    // Non-blocking tracking write: respond immediately, persist in background.
    setImmediate(async () => {
      try {
        await connectToDatabase();
        await recordVisitorEvent({
          request,
          eventType,
          payload: body,
        });
      } catch (error) {
        console.error("[visitor-track] Background persist failed:", error);
      }
    });

    return NextResponse.json(
      {
        success: true,
        queued: true,
        sessionId: sessionIdHint || "",
      },
      { status: 202 },
    );
  } catch (error) {
    console.error("[visitor-track] Failed to record tracking event:", error);
    return NextResponse.json(
      {
        success: false,
      },
      { status: 200 },
    );
  }
}
