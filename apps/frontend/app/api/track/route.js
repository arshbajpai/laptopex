import { NextResponse } from "next/server";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";
import {
  isSuspiciousTrackingRequest,
  normalizeTrackPayload,
  validateAndNormalizeEvent,
} from "@/utils/trackingEventSchema";
import { enqueueTrackingEvents } from "@/lib/trackingSqsQueue";
import { isTrackingIpExcluded } from "@/utils/trackingIpExclusions";
import { readConsentFromRequest } from "@/utils/consentState";

const MAX_EVENTS_PER_REQUEST = 25;

function normalizeText(value) {
  return String(value || "").trim();
}

export const runtime = "nodejs";

export async function POST(request) {
  const ipAddress = getRequestIp(request);
  const userAgent = normalizeText(request.headers.get("user-agent"));

  if (await isTrackingIpExcluded(ipAddress)) {
    return NextResponse.json(
      {
        success: true,
        accepted: 0,
        rejected: 0,
        queued: 0,
        ignored: true,
        reason: "excluded_ip",
      },
      { status: 202 },
    );
  }

  const limiter = consumeRateLimit({
    key: `track:${ipAddress}`,
    limit: 400,
    windowMs: 60_000,
  });
  if (!limiter.allowed) {
    return NextResponse.json(
      {
        success: false,
        message: "Rate limit exceeded.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(limiter.retryAfterSeconds || 1),
        },
      },
    );
  }

  if (isSuspiciousTrackingRequest(userAgent)) {
    return NextResponse.json(
      {
        success: true,
        accepted: 0,
        rejected: 0,
        queued: 0,
        ignored: true,
      },
      { status: 202 },
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const rawEvents = normalizeTrackPayload(body).slice(0, MAX_EVENTS_PER_REQUEST);
    // Read once per request, not per event - it is the same cookie for all of
    // them, and parsing it in the loop would be work repeated up to
    // MAX_EVENTS_PER_REQUEST times for one answer.
    const requestConsent = readConsentFromRequest(request);

    const validEvents = [];
    let rejected = 0;

    for (const rawEvent of rawEvents) {
      const normalized = validateAndNormalizeEvent(rawEvent, {
        ipAddress,
        userAgent,
        consent: requestConsent,
      });
      if (!normalized.valid) {
        rejected += 1;
        continue;
      }
      validEvents.push(normalized.event);
    }

    const landingEvents = validEvents.filter((event) => event?.eventType === "landing_page_view");

    if (landingEvents.length === 0) {
      return NextResponse.json(
        {
          success: true,
          accepted: 0,
          rejected: rejected + validEvents.length,
          queued: 0,
          skipped: validEvents.length,
          reason: "landing_page_only",
        },
        { status: 202 },
      );
    }

    const enqueued = await enqueueTrackingEvents(landingEvents);
    const isQueueFailure = Number(enqueued.failedCount || 0) > 0;

    return NextResponse.json(
      {
        success: !isQueueFailure,
        accepted: landingEvents.length,
        rejected: rejected + (validEvents.length - landingEvents.length),
        queued: Number(enqueued.queuedCount) || 0,
        failed: Number(enqueued.failedCount) || 0,
      },
      { status: 202 },
    );
  } catch (error) {
    console.error("[api/track] Failed to enqueue tracking events:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Failed to enqueue tracking events.",
      },
      { status: 503 },
    );
  }
}
