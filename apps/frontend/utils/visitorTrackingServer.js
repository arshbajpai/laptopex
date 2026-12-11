import mongoose from "mongoose";
import VisitorEvent from "@/models/VisitorEvent";
import { getRequestIp } from "@/utils/requestIp";
import { normalizePincode } from "@/utils/checkoutRules";
import { normalizeAttributionPayload } from "@/utils/visitorAttribution";
import { isTrackingIpExcluded } from "@/utils/trackingIpExclusions";

function normalizeText(value) {
  return String(value || "").trim();
}

const ALLOWED_EVENT_TYPES = new Set([
  "session_start",
  "page_view",
  "page_exit",
  "scroll",
  "click",
  "product_view",
  "category_view",
  "cart_view",
  "checkout_view",
  "add_to_cart",
  "buy_click",
  "video_call_click",
  "whatsapp_click",
  "call_click",
  "form_submit",
  "order_created",
  "sales_qualified",
  "search_query",
  "blog_read",
  "city_page_view",
  "landing_page_view",
  "exit_page_view",
]);
const PERSISTENT_EVENT_TYPES = new Set([
  "landing_page_view",
  "whatsapp_click",
  "form_submit",
  "order_created",
  "sales_qualified",
]);
const REDUNDANT_METADATA_KEYS = new Set(["ipAddress", "userAgent", "visitor", "location"]);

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

function normalizeSessionId(value) {
  const text = normalizeText(value).toUpperCase();
  if (!text) {
    return "";
  }
  if (!/^LAPXS-[A-Z0-9-]{8,64}$/.test(text)) {
    return "";
  }
  return text;
}

function buildFallbackSessionId(rfid) {
  const random = Math.random().toString(36).slice(2, 10).toUpperCase();
  const fromRfid = normalizeText(rfid).replace(/[^A-Z0-9]/gi, "").slice(-8).toUpperCase();
  return `LAPXS-${fromRfid || random}-${Date.now().toString(36).toUpperCase()}`;
}

function normalizeDate(value) {
  const text = normalizeText(value);
  if (!text) {
    return new Date();
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) {
    return new Date();
  }
  return parsed;
}

function normalizeUrl(value) {
  const text = normalizeText(value);
  if (!text) {
    return "";
  }
  try {
    return new URL(text).toString();
  } catch {
    return "";
  }
}

function normalizePagePath(value) {
  const text = normalizeText(value);
  if (!text) {
    return "";
  }
  try {
    const parsed = new URL(text);
    return `${parsed.pathname || "/"}${parsed.search || ""}`;
  } catch {
    return text.startsWith("/") ? text : "";
  }
}

function normalizeInteger(value, fallback = 0, min = 0, max = Number.MAX_SAFE_INTEGER) {
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, parsed));
}

function detectDeviceType(userAgent) {
  const ua = normalizeText(userAgent).toLowerCase();
  if (!ua) {
    return "";
  }
  if (/mobile|iphone|android|opera mini|windows phone/i.test(ua)) {
    return "mobile";
  }
  if (/ipad|tablet/i.test(ua)) {
    return "tablet";
  }
  return "desktop";
}

function detectBrowser(userAgent) {
  const ua = normalizeText(userAgent).toLowerCase();
  if (!ua) {
    return "";
  }
  if (ua.includes("edg/")) {
    return "Edge";
  }
  if (ua.includes("opr/") || ua.includes("opera")) {
    return "Opera";
  }
  if (ua.includes("chrome/")) {
    return "Chrome";
  }
  if (ua.includes("safari/") && !ua.includes("chrome/")) {
    return "Safari";
  }
  if (ua.includes("firefox/")) {
    return "Firefox";
  }
  return "Other";
}

function detectOs(userAgent) {
  const ua = normalizeText(userAgent).toLowerCase();
  if (!ua) {
    return "";
  }
  if (ua.includes("windows")) {
    return "Windows";
  }
  if (ua.includes("android")) {
    return "Android";
  }
  if (ua.includes("iphone") || ua.includes("ipad") || ua.includes("ios")) {
    return "iOS";
  }
  if (ua.includes("mac os") || ua.includes("macintosh")) {
    return "macOS";
  }
  if (ua.includes("linux")) {
    return "Linux";
  }
  return "Other";
}

function normalizeLocationPayload(raw = {}, requestCookies = null) {
  const cookieCity = normalizeText(requestCookies?.get?.("city")?.value);
  const cookieState = normalizeText(requestCookies?.get?.("state")?.value);
  const cookiePincode = normalizePincode(requestCookies?.get?.("pincode")?.value);
  const cookieSource = normalizeText(requestCookies?.get?.("location_source")?.value).toLowerCase();

  return {
    city: normalizeText(raw?.city || cookieCity),
    state: normalizeText(raw?.state || raw?.region || cookieState),
    country: normalizeText(raw?.country),
    pincode: normalizePincode(raw?.pincode || cookiePincode),
    locationSource: normalizeText(raw?.locationSource || raw?.location_source || cookieSource),
  };
}

function sanitizeMetadata(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  const entries = Object.entries(value).slice(0, 25);
  const output = {};
  entries.forEach(([key, entryValue]) => {
    const normalizedKey = normalizeText(key).slice(0, 80);
    if (!normalizedKey) {
      return;
    }
    if (typeof entryValue === "number") {
      output[normalizedKey] = Number.isFinite(entryValue) ? entryValue : 0;
      return;
    }
    if (typeof entryValue === "boolean") {
      output[normalizedKey] = entryValue;
      return;
    }
    output[normalizedKey] = normalizeText(entryValue).slice(0, 800);
  });
  return output;
}

function sanitizeMetadataForStorage(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  const output = {};
  Object.entries(value)
    .slice(0, 25)
    .forEach(([key, entryValue]) => {
      const normalizedKey = normalizeText(key);
      if (!normalizedKey || REDUNDANT_METADATA_KEYS.has(normalizedKey)) {
        return;
      }
      output[normalizedKey] = entryValue;
    });
  return output;
}

/** Compact form of the carried block that rides along on every stored event. */
function buildCarriedAttribution(attribution = {}) {
  return {
    gclid: normalizeText(attribution?.gclid),
    gbraid: normalizeText(attribution?.gbraid),
    wbraid: normalizeText(attribution?.wbraid),
    msclkid: normalizeText(attribution?.msclkid),
    campaignId: normalizeText(attribution?.campaignId),
    utmSource: normalizeText(attribution?.utmSource),
    utmMedium: normalizeText(attribution?.utmMedium),
    utmCampaign: normalizeText(attribution?.utmCampaign),
    trafficType: normalizeText(attribution?.trafficType),
    isPaid: Boolean(attribution?.isPaid),
    landingPage: normalizeText(attribution?.landingPage),
    referrerUrl: normalizeText(attribution?.referrerUrl),
  };
}

export function normalizeTrackingPayload(payload = {}, request) {
  const pageUrl = normalizeUrl(payload?.pageUrl || payload?.page_url);
  const pathFromUrl = normalizePagePath(pageUrl);
  const pagePath = normalizePagePath(payload?.pagePath || payload?.path || pathFromUrl);
  const referrerUrl = normalizeUrl(
    payload?.referrerUrl || payload?.referrer_url || payload?.referrer || request.headers.get("referer"),
  );
  // Carried forward across visits: this is what decides which campaign gets
  // paid, and it is what CRM leads are stamped with.
  const carriedAttribution = normalizeAttributionPayload(
    {
      ...(payload?.attribution || {}),
      ...(payload?.tracking || {}),
      pageUrl,
      referrerUrl,
    },
    pageUrl,
  );

  // How the visitor actually arrived THIS time. Sent by the client as its own
  // block; older clients and server-side callers do not send it, and for those
  // the carried block is the only thing available - the previous behaviour.
  const visitPayload = payload?.visitTracking || payload?.visit_tracking || null;
  const attribution = visitPayload
    ? normalizeAttributionPayload(
        {
          ...visitPayload,
          pageUrl,
          // Deliberately not falling back to the carried referrer: an empty
          // referrer on a repeat visit is a real signal (direct), not a gap to
          // be filled from the first visit.
          referrerUrl: normalizeUrl(visitPayload?.referrerUrl || visitPayload?.referrer_url),
        },
        pageUrl,
      )
    : carriedAttribution;
  const timestamp = normalizeDate(payload?.timestamp);
  const durationMs = normalizeInteger(payload?.durationMs || payload?.duration_ms, 0, 0, 600000);
  const scrollDepth = normalizeInteger(payload?.scrollDepth || payload?.scroll_depth, 0, 0, 100);
  const userAgent = normalizeText(request.headers.get("user-agent")).slice(0, 1024);
  const sessionId =
    normalizeSessionId(payload?.sessionId || payload?.session_id) ||
    buildFallbackSessionId(payload?.rfid);
  const rfid = normalizeRfid(payload?.rfid);
  const location = normalizeLocationPayload(payload?.location || {}, request.cookies);

  return {
    rfid,
    sessionId,
    pageUrl,
    pagePath,
    pageTitle: normalizeText(payload?.pageTitle || payload?.page_title).slice(0, 240),
    eventAt: timestamp,
    durationMs,
    scrollDepth,
    // No referrerUrl override here: normalizeAttributionPayload already resolved
    // it from the right source for each block, and forcing the request-level one
    // back in would overwrite this visit's real referrer with the carried one.
    attribution,
    carriedAttribution,
    carried: buildCarriedAttribution(carriedAttribution),
    location,
    visitor: {
      ipAddress: normalizeText(getRequestIp(request)),
      deviceType: detectDeviceType(userAgent),
      browser: detectBrowser(userAgent),
      os: detectOs(userAgent),
      userAgent,
    },
    metadata: sanitizeMetadata(payload?.metadata),
  };
}

function toObjectId(value) {
  const text = normalizeText(value);
  if (!text || !mongoose.Types.ObjectId.isValid(text)) {
    return null;
  }
  return new mongoose.Types.ObjectId(text);
}

const ROLLING_WINDOW_MS = 24 * 60 * 60 * 1000;

function buildRollingWindowBounds(referenceDate) {
  const referenceMs = referenceDate?.getTime?.();
  const safeReferenceMs = Number.isFinite(referenceMs) ? referenceMs : Date.now();
  return {
    start: new Date(safeReferenceMs - ROLLING_WINDOW_MS),
    end: new Date(safeReferenceMs + ROLLING_WINDOW_MS),
    reference: new Date(safeReferenceMs),
  };
}

async function hasFormOrOrderEventInPast24Hours(rfid, referenceDate) {
  if (!rfid) {
    return false;
  }
  const bounds = buildRollingWindowBounds(referenceDate);
  const blocker = await VisitorEvent.findOne({
    rfid,
    eventType: { $in: ["form_submit", "order_created"] },
    eventAt: { $gte: bounds.start, $lte: bounds.reference },
  })
    .select({ _id: 1 })
    .lean();
  return Boolean(blocker?._id);
}

async function hasCountableWhatsappClickInPast24Hours(rfid, referenceDate) {
  if (!rfid) {
    return false;
  }
  const bounds = buildRollingWindowBounds(referenceDate);
  const existingClick = await VisitorEvent.findOne({
    rfid,
    eventType: "whatsapp_click",
    eventAt: { $gte: bounds.start, $lte: bounds.reference },
    "metadata.whatsappCountable": { $ne: false },
  })
    .select({ _id: 1 })
    .lean();
  return Boolean(existingClick?._id);
}

async function markWhatsappClicksAsNonCountableForFormOrOrder({
  rfid = "",
  referenceDate = new Date(),
  blockerEventId = null,
} = {}) {
  if (!rfid) {
    return;
  }
  const bounds = buildRollingWindowBounds(referenceDate);
  const blockedByEventId = blockerEventId?.toString?.() || "";
  await VisitorEvent.updateMany(
    {
      rfid,
      eventType: "whatsapp_click",
      eventAt: { $gte: bounds.start, $lte: bounds.end },
      "metadata.whatsappCountable": { $ne: false },
    },
    {
      $set: {
        "metadata.whatsappCountable": false,
        "metadata.whatsappCountingReason": "form_or_order_within_24h",
        "metadata.whatsappBlockedByEventId": blockedByEventId,
        "metadata.whatsappBlockedAt": bounds.reference.toISOString(),
      },
    },
  );
}

export async function recordVisitorEvent({
  request,
  eventType = "page_view",
  payload = {},
} = {}) {
  const normalizedEventTypeRaw = normalizeText(eventType).toLowerCase();
  const normalizedEventType = ALLOWED_EVENT_TYPES.has(normalizedEventTypeRaw)
    ? normalizedEventTypeRaw
    : "page_view";
  const normalized = normalizeTrackingPayload(payload, request);
  if (await isTrackingIpExcluded(normalized?.visitor?.ipAddress)) {
    return {
      skipped: true,
      reason: "excluded_ip",
      rfid: normalized.rfid,
      sessionId: normalized.sessionId,
    };
  }

  const eventMetadata =
    normalized?.metadata && typeof normalized.metadata === "object" ? { ...normalized.metadata } : {};

  if (!PERSISTENT_EVENT_TYPES.has(normalizedEventType)) {
    return {
      eventId: "",
      skippedPersistence: true,
      reason: "landing_page_only",
      rfid: normalized.rfid,
      sessionId: normalized.sessionId,
      attribution: normalized.attribution,
      location: normalized.location,
      visitor: normalized.visitor,
    };
  }

  if (normalizedEventType === "whatsapp_click" && normalized.rfid) {
    const [blockedByFormOrOrder, duplicateInWindow] = await Promise.all([
      hasFormOrOrderEventInPast24Hours(normalized.rfid, normalized.eventAt),
      hasCountableWhatsappClickInPast24Hours(normalized.rfid, normalized.eventAt),
    ]);
    const whatsappCountable = !blockedByFormOrOrder && !duplicateInWindow;
    eventMetadata.whatsappCountable = whatsappCountable;
    eventMetadata.whatsappCountingReason = whatsappCountable
      ? "counted"
      : blockedByFormOrOrder
        ? "form_or_order_within_24h"
        : "duplicate_click_within_24h";
  }

  const storageVisitor = { ...normalized.visitor };
  delete storageVisitor.userAgent;

  const eventDoc = await VisitorEvent.create({
    rfid: normalized.rfid,
    sessionId: normalized.sessionId,
    eventType: normalizedEventType,
    eventAt: normalized.eventAt,
    pageUrl: normalized.pageUrl,
    pagePath: normalized.pagePath,
    pageTitle: normalized.pageTitle,
    durationMs: normalized.durationMs,
    scrollDepth: normalized.scrollDepth,
    attribution: normalized.attribution,
    carried: normalized.carried,
    location: normalized.location,
    visitor: storageVisitor,
    metadata: sanitizeMetadataForStorage(eventMetadata),
  });

  if (
    normalized.rfid &&
    (normalizedEventType === "form_submit" || normalizedEventType === "order_created")
  ) {
    await markWhatsappClicksAsNonCountableForFormOrOrder({
      rfid: normalized.rfid,
      referenceDate: normalized.eventAt,
      blockerEventId: eventDoc?._id || null,
    });
  }

  return {
    eventId: eventDoc?._id?.toString?.() || "",
    rfid: normalized.rfid,
    sessionId: normalized.sessionId,
    attribution: normalized.attribution,
    location: normalized.location,
    visitor: normalized.visitor,
  };
}

/**
 * A CRM lead is stamped with the CARRIED block, not this visit's own.
 *
 * The lead exists to be credited to a campaign, and a visitor who first arrived
 * on an ad still belongs to that ad when they come back organically to convert.
 * The per-visit truth is not lost - it stays on the VisitorEvent rows, which is
 * what the journey reads.
 */
export function normalizeCrmTrackingContext(raw = {}, request) {
  const normalized = normalizeTrackingPayload(raw, request);
  return {
    rfid: normalized.rfid,
    sessionId: normalized.sessionId,
    pageUrl: normalized.pageUrl,
    attribution: normalized.carriedAttribution,
    visitAttribution: normalized.attribution,
    location: normalized.location,
    visitor: normalized.visitor,
  };
}

export function normalizeObjectId(value) {
  return toObjectId(value);
}
