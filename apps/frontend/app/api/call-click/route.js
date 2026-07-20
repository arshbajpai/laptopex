import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";
import { normalizeCrmTrackingContext, recordVisitorEvent } from "@/utils/visitorTrackingServer";

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizePageUrl(value) {
  const text = normalizeText(value);
  if (!text) {
    return "";
  }
  return text.slice(0, 1024);
}

function normalizeRfid(value) {
  const text = normalizeText(value).toUpperCase();
  if (!text) {
    return "";
  }
  if (!/^LAPX-[A-Z0-9]{6,32}$/.test(text)) {
    return "";
  }
  return text;
}

function normalizeTimestamp(value) {
  const text = normalizeText(value);
  if (!text) {
    return "";
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) {
    return "";
  }
  return parsed.toISOString();
}

export async function POST(request) {
  try {
    const ip = getRequestIp(request);
    const body = await request.json().catch(() => ({}));
    const pageUrl = normalizePageUrl(body?.page_url);
    const rfid = normalizeRfid(body?.rfid);
    const timestamp = normalizeTimestamp(body?.timestamp) || new Date().toISOString();
    const trackingPayload =
      body?.tracking && typeof body.tracking === "object" ? body.tracking : {};

    const limiter = consumeRateLimit({
      key: `call-click:${ip}:${rfid || "unknown"}`,
      limit: 45,
      windowMs: 60_000,
    });

    if (!limiter.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many requests." },
        {
          status: 429,
          headers: { "Retry-After": String(limiter.retryAfterSeconds) },
        },
      );
    }

    await connectToDatabase();
    const trackingContext = normalizeCrmTrackingContext(
      {
        ...trackingPayload,
        rfid,
        sessionId: body?.sessionId || trackingPayload?.sessionId || "",
        pageUrl,
        timestamp,
        location: body?.location || trackingPayload?.location || {},
      },
      request,
    );

    try {
      await recordVisitorEvent({
        request,
        eventType: "call_click",
        payload: {
          ...trackingPayload,
          rfid: trackingContext.rfid || rfid,
          sessionId: trackingContext.sessionId,
          pageUrl: trackingContext.pageUrl || pageUrl,
          timestamp,
          location: trackingContext.location,
          tracking: trackingContext.attribution,
        },
      });
    } catch {
      // Do not block on tracking failures.
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch {
    return NextResponse.json({ success: true }, { status: 200 });
  }
}
