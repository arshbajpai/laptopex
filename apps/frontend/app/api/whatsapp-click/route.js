import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import {
  DEFAULT_WHATSAPP_PHONE,
  assignNextWhatsAppLead,
  normalizePhone,
} from "@/utils/whatsappDistribution";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";
import { normalizeCrmTrackingContext, recordVisitorEvent } from "@/utils/visitorTrackingServer";
import { upsertProvisionalWhatsappLead } from "@/utils/crmLead";
import { readConsentFromRequest } from "@/utils/consentState";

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
      key: `whatsapp-click:${ip}:${rfid || "unknown"}`,
      limit: 45,
      windowMs: 60_000,
    });

    if (!limiter.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many requests.", phone: DEFAULT_WHATSAPP_PHONE },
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

    const assignment = await assignNextWhatsAppLead({
      rfid: trackingContext.rfid || rfid,
      pageUrl: trackingContext.pageUrl || pageUrl,
      timestamp,
      location: trackingContext.location,
    });

    try {
      await recordVisitorEvent({
        request,
        eventType: "whatsapp_click",
        payload: {
          ...trackingPayload,
          rfid: trackingContext.rfid || rfid,
          sessionId: trackingContext.sessionId,
          pageUrl: trackingContext.pageUrl || pageUrl,
          timestamp,
          location: trackingContext.location,
          tracking: trackingContext.attribution,
          metadata: {
            assignedPhone: assignment?.phone || "",
            assignedUserId: assignment?.assignedUserId || "",
            assignedUserName: assignment?.assignedUserName || "",
          },
        },
      });
    } catch {
      // Do not block WhatsApp flow on tracking failures.
    }

    try {
      // Capture intent as a provisional CRM lead now, while the click id still
      // exists. Without this the lead only appears if an agent types it in
      // later, which historically happened for about 1 click in 4.
      await upsertProvisionalWhatsappLead({
        consent: readConsentFromRequest(request),
        rfid: trackingContext.rfid || rfid,
        sessionId: trackingContext.sessionId,
        pageUrl: trackingContext.pageUrl || pageUrl,
        attribution: trackingContext.attribution,
        location: trackingContext.location,
        assignedUserId: assignment?.assignedUserId || null,
        assignedUserName: assignment?.assignedUserName || "",
        assignedUserPhone: assignment?.phone || "",
        metadata: { assignedPhone: assignment?.phone || "" },
      });
    } catch {
      // Never block the WhatsApp redirect on CRM failures.
    }

    const phone = normalizePhone(assignment?.phone) || DEFAULT_WHATSAPP_PHONE;
    return NextResponse.json(
      {
        success: true,
        phone,
        assignedUserName: normalizeText(assignment?.assignedUserName),
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      { success: true, phone: DEFAULT_WHATSAPP_PHONE, assignedUserName: "" },
      { status: 200 },
    );
  }
}
