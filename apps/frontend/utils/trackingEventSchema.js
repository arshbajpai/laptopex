import crypto from "crypto";

const ALLOWED_EVENT_TYPES = new Set(["landing_page_view"]);

const BOT_UA_PATTERN =
  /(bot|crawler|spider|curl|wget|python-requests|postmanruntime|insomnia|headless)/i;

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeShortText(value, max = 255) {
  return normalizeText(value).slice(0, max);
}

function sanitizeMetadata(value, depth = 0) {
  if (depth > 3) {
    return null;
  }

  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === "string") {
    return value.slice(0, 1000);
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return value;
  }

  if (Array.isArray(value)) {
    return value.slice(0, 30).map((item) => sanitizeMetadata(item, depth + 1));
  }

  if (typeof value !== "object") {
    return normalizeText(value).slice(0, 300);
  }

  const output = {};
  Object.entries(value)
    .slice(0, 40)
    .forEach(([key, entry]) => {
      const normalizedKey = normalizeShortText(key, 80);
      if (!normalizedKey) {
        return;
      }
      output[normalizedKey] = sanitizeMetadata(entry, depth + 1);
    });

  return output;
}

function toIsoString(value) {
  const text = normalizeText(value);
  if (!text) {
    return new Date().toISOString();
  }
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) {
    return new Date().toISOString();
  }
  return date.toISOString();
}

function normalizePath(value) {
  const text = normalizeText(value);
  if (!text) {
    return "/";
  }
  try {
    const parsed = new URL(text);
    return `${parsed.pathname || "/"}${parsed.search || ""}`;
  } catch {
    return text.startsWith("/") ? text : `/${text.replace(/^\/+/, "")}`;
  }
}

function normalizeUtm(raw = {}) {
  return {
    source: normalizeShortText(raw.source || raw.utm_source || raw.utmSource, 120).toLowerCase(),
    medium: normalizeShortText(raw.medium || raw.utm_medium || raw.utmMedium, 120).toLowerCase(),
    campaign: normalizeShortText(
      raw.campaign || raw.utm_campaign || raw.utmCampaign,
      160,
    ).toLowerCase(),
    term: normalizeShortText(raw.term || raw.utm_term || raw.utmTerm, 160).toLowerCase(),
    content: normalizeShortText(
      raw.content || raw.utm_content || raw.utmContent,
      160,
    ).toLowerCase(),
    id: normalizeShortText(raw.id || raw.utm_id || raw.utmId, 160),
  };
}

/** Query-string names, in the order they are read off the URL. */
const CLICK_ID_PARAMS = {
  gclid: "gclid",
  gbraid: "gbraid",
  wbraid: "wbraid",
  msclkid: "msclkid",
  srsltid: "srsltid",
  gadCampaignId: "gad_campaignid",
  gadSource: "gad_source",
  adGroupId: "adgroupid",
};

function readParamsFromPath(pagePath) {
  const text = normalizeText(pagePath);
  const queryIndex = text.indexOf("?");
  if (queryIndex === -1) {
    return new URLSearchParams();
  }
  try {
    return new URLSearchParams(text.slice(queryIndex + 1));
  } catch {
    return new URLSearchParams();
  }
}

/**
 * Click identifiers are case-sensitive and must never be lowercased.
 * The client sends them explicitly, but we re-read them off pagePath as a
 * fallback so a cached older bundle still produces complete rows.
 */
function normalizeClickIds(raw = {}, pagePath = "") {
  const fromUrl = readParamsFromPath(pagePath);
  const output = {};
  Object.entries(CLICK_ID_PARAMS).forEach(([key, param]) => {
    const fromClient = raw?.[key] ?? raw?.[param];
    output[key] = normalizeShortText(normalizeText(fromClient) || fromUrl.get(param), 512);
  });
  return output;
}

/** Resolution order is fixed: utm_id -> utm_campaign -> gad_campaignid. */
export function resolveCampaignId({ utmId = "", utmCampaign = "", gadCampaignId = "" } = {}) {
  return normalizeText(utmId) || normalizeText(utmCampaign) || normalizeText(gadCampaignId) || "";
}

function normalizeReferrer(value) {
  const text = normalizeText(value);
  if (!text) {
    return "";
  }
  try {
    return new URL(text).toString().slice(0, 1000);
  } catch {
    return "";
  }
}

function normalizeEventId(value) {
  const text = normalizeText(value);
  if (text && /^[a-zA-Z0-9:_-]{8,128}$/.test(text)) {
    return text;
  }
  return crypto.randomUUID();
}

export function isSuspiciousTrackingRequest(userAgent = "") {
  const ua = normalizeText(userAgent);
  if (!ua) {
    return false;
  }
  return BOT_UA_PATTERN.test(ua);
}

export function normalizeTrackPayload(payload) {
  if (Array.isArray(payload)) {
    return payload;
  }
  if (Array.isArray(payload?.events)) {
    return payload.events;
  }
  if (payload && typeof payload === "object") {
    return [payload];
  }
  return [];
}

export function validateAndNormalizeEvent(raw = {}, context = {}) {
  const eventType = normalizeShortText(raw?.eventType || raw?.event_type, 80).toLowerCase();
  const sessionId = normalizeShortText(raw?.sessionId || raw?.session_id, 120);

  if (!eventType || !ALLOWED_EVENT_TYPES.has(eventType)) {
    return { valid: false, reason: "invalid_event_type" };
  }
  if (!sessionId) {
    return { valid: false, reason: "missing_session_id" };
  }

  const pagePath = normalizePath(raw?.pagePath || raw?.page_path || context.pagePath || "/");
  const utm = normalizeUtm(raw?.utm || raw?.tracking || {});
  const clickIds = normalizeClickIds(raw?.clickIds || raw?.tracking || raw?.utm || {}, pagePath);

  // This visit's own source, kept separate from the carried block above.
  //
  // Deliberately NOT falling back to pagePath for the click ids: a repeat
  // visitor lands on a URL with no gclid, and reading one off the path would
  // reintroduce exactly the merge this field exists to undo. An older bundle
  // that sends no `visit` block yields an empty one, and the worker then falls
  // back to the carried values - the previous behaviour, not a broken row.
  const visitRaw = raw?.visit && typeof raw.visit === "object" ? raw.visit : null;
  const visit = visitRaw
    ? {
        ...normalizeUtm(visitRaw),
        ...normalizeClickIds(visitRaw, ""),
        referrer: normalizeReferrer(visitRaw?.referrerUrl || visitRaw?.referrer),
        landingPageUrl: normalizeShortText(visitRaw?.landingPageUrl, 1000),
        present: true,
      }
    : null;

  const normalized = {
    eventId: normalizeEventId(raw?.eventId || raw?.event_id),
    sessionId,
    userId: normalizeShortText(raw?.userId || raw?.user_id, 120) || "",
    eventType,
    pagePath,
    durationMs: Math.max(0, Number(raw?.durationMs || raw?.duration_ms || 0)) || 0,
    referrer: normalizeReferrer(raw?.referrer || raw?.referrerUrl || raw?.referrer_url),
    utm,
    clickIds,
    campaignId: resolveCampaignId({
      utmId: utm.id,
      utmCampaign: utm.campaign,
      gadCampaignId: clickIds.gadCampaignId,
    }),
    landingPageUrl: normalizeShortText(raw?.landingPageUrl || raw?.landing_page_url, 1000),
    ...(visit ? { visit } : {}),
    timestamp: toIsoString(raw?.timestamp),
    metadata: sanitizeMetadata(raw?.metadata || {}),
  };

  if (context?.ipAddress) {
    normalized.metadata = {
      ...(normalized.metadata && typeof normalized.metadata === "object"
        ? normalized.metadata
        : {}),
      ipAddress: normalizeShortText(context.ipAddress, 120),
    };
  }
  if (context?.userAgent) {
    normalized.metadata = {
      ...(normalized.metadata && typeof normalized.metadata === "object"
        ? normalized.metadata
        : {}),
      userAgent: normalizeShortText(context.userAgent, 512),
    };
  }

  // Consent, injected server-side from the request cookie exactly like
  // ipAddress and userAgent above. Never read from the posted body: the body is
  // client-supplied and consent is the one field where a forged "yes" matters.
  if (context?.consent) {
    normalized.consent = {
      adUserDataConsent: normalizeShortText(context.consent.adUserDataConsent, 16) || "unknown",
      adPersonalizationConsent:
        normalizeShortText(context.consent.adPersonalizationConsent, 16) || "unknown",
      consentPolicyVersion: normalizeShortText(context.consent.consentPolicyVersion, 32),
    };
  }

  return { valid: true, event: normalized };
}
