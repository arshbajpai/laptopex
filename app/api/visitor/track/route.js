import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";
import { recordVisitorEvent } from "@/utils/visitorTrackingServer";

function normalizeText(value) {
  return String(value || "").trim();
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const ip = getRequestIp(request);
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

    await connectToDatabase();
    const eventType = normalizeText(body?.eventType || body?.event_type).toLowerCase() || "page_view";
    const tracking = await recordVisitorEvent({
      request,
      eventType,
      payload: body,
    });

    return NextResponse.json(
      {
        success: true,
        eventId: tracking.eventId,
        sessionId: tracking.sessionId,
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      {
        success: true,
      },
      { status: 200 },
    );
  }
}
