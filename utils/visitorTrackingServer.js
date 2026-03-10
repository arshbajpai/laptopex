import mongoose from "mongoose";
import VisitorSession from "@/models/VisitorSession";
import VisitorEvent from "@/models/VisitorEvent";
import { getRequestIp } from "@/utils/requestIp";
import { normalizePincode } from "@/utils/checkoutRules";
import { normalizeAttributionPayload } from "@/utils/visitorAttribution";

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
  "whatsapp_click",
  "form_submit",
  "order_created",
  "search_query",
  "blog_read",
  "city_page_view",
  "landing_page_view",
  "exit_page_view",
]);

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
  const cookiePincode = normalizePincode(requestCookies?.get?.("pincode")?.value);
  const cookieSource = normalizeText(requestCookies?.get?.("location_source")?.value).toLowerCase();

  return {
    city: normalizeText(raw?.city || cookieCity),
    state: normalizeText(raw?.state),
    country: normalizeText(raw?.country),
    pincode: normalizePincode(raw?.pincode || cookiePincode),
    locationSource: normalizeText(raw?.locationSource || raw?.location_source || cookieSource),
  };
}

function isRoutableIp(value) {
  const ip = normalizeText(value).toLowerCase();
  if (!ip || ip === "::1" || ip === "127.0.0.1" || ip === "unknown") {
    return false;
  }
  if (ip.startsWith("10.") || ip.startsWith("192.168.")) {
    return false;
  }
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) {
    return false;
  }
  return true;
}

async function resolveLocationFromIp(ipAddress) {
  if (!isRoutableIp(ipAddress)) {
    return null;
  }

  const urls = [
    `https://ipwho.is/${encodeURIComponent(ipAddress)}`,
    `https://ipapi.co/${encodeURIComponent(ipAddress)}/json/`,
  ];

  for (const url of urls) {
    try {
      const response = await fetch(url, {
        method: "GET",
        cache: "no-store",
        headers: {
          Accept: "application/json",
          "User-Agent": "Laptopex/1.0",
        },
      });
      if (!response.ok) {
        continue;
      }
      const payload = await response.json().catch(() => ({}));
      if (payload?.success === false) {
        continue;
      }

      return {
        city: normalizeText(payload?.city || payload?.region || ""),
        state: normalizeText(payload?.region || payload?.region_name || ""),
        country: normalizeText(payload?.country || payload?.country_name || ""),
        pincode: normalizePincode(payload?.postal || payload?.zip || payload?.postal_code),
        locationSource: "ip",
      };
    } catch {
      // Try next provider.
    }
  }

  return null;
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

export function normalizeTrackingPayload(payload = {}, request) {
  const pageUrl = normalizeUrl(payload?.pageUrl || payload?.page_url);
  const pathFromUrl = normalizePagePath(pageUrl);
  const pagePath = normalizePagePath(payload?.pagePath || payload?.path || pathFromUrl);
  const referrerUrl = normalizeUrl(
    payload?.referrerUrl || payload?.referrer_url || payload?.referrer || request.headers.get("referer"),
  );
  const attribution = normalizeAttributionPayload(
    {
      ...(payload?.attribution || {}),
      ...(payload?.tracking || {}),
      pageUrl,
      referrerUrl,
    },
    pageUrl,
  );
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
    attribution: {
      ...attribution,
      referrerUrl,
    },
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
  if (
    normalizedEventType === "session_start" &&
    !normalized.location.city &&
    !normalized.location.country
  ) {
    const fromIp = await resolveLocationFromIp(normalized.visitor.ipAddress);
    if (fromIp) {
      normalized.location = {
        ...normalized.location,
        ...fromIp,
      };
    }
  }

  const sessionUpdate = {
    $setOnInsert: {
      rfid: normalized.rfid,
      sessionId: normalized.sessionId,
      firstSeenAt: normalized.eventAt,
      landingPageUrl: normalized.pageUrl || normalized.pagePath,
      firstPageUrl: normalized.pageUrl || normalized.pagePath,
      attribution: normalized.attribution,
      location: normalized.location,
      visitor: normalized.visitor,
      metrics: { pageViews: 0, totalTimeMs: 0, maxScrollDepth: 0 },
    },
    $set: {
      lastSeenAt: normalized.eventAt,
      lastPageUrl: normalized.pageUrl || normalized.pagePath,
      pagePath: normalized.pagePath,
      rfid: normalized.rfid,
      attribution: normalized.attribution,
      location: normalized.location,
      visitor: normalized.visitor,
    },
  };

  if (normalizedEventType === "page_view") {
    sessionUpdate.$inc = {
      ...(sessionUpdate.$inc || {}),
      "metrics.pageViews": 1,
    };
  }
  if (normalized.durationMs > 0) {
    sessionUpdate.$inc = {
      ...(sessionUpdate.$inc || {}),
      "metrics.totalTimeMs": normalized.durationMs,
    };
  }
  if (normalized.scrollDepth > 0) {
    sessionUpdate.$max = {
      ...(sessionUpdate.$max || {}),
      "metrics.maxScrollDepth": normalized.scrollDepth,
    };
  }

  await VisitorSession.findOneAndUpdate(
    { sessionId: normalized.sessionId },
    sessionUpdate,
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
  );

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
    location: normalized.location,
    visitor: normalized.visitor,
    metadata: normalized.metadata,
  });

  return {
    eventId: eventDoc?._id?.toString?.() || "",
    rfid: normalized.rfid,
    sessionId: normalized.sessionId,
    attribution: normalized.attribution,
    location: normalized.location,
    visitor: normalized.visitor,
  };
}

export function normalizeCrmTrackingContext(raw = {}, request) {
  const normalized = normalizeTrackingPayload(raw, request);
  return {
    rfid: normalized.rfid,
    sessionId: normalized.sessionId,
    pageUrl: normalized.pageUrl,
    attribution: normalized.attribution,
    location: normalized.location,
    visitor: normalized.visitor,
  };
}

export function normalizeObjectId(value) {
  return toObjectId(value);
}
