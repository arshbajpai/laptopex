import { ensureRfidCookie, readRfidCookie } from "@/utils/rfidClient";
import { readLocationFromCookies } from "@/utils/locationClient";

const ATTR_STORAGE_KEY = "lapx_attribution_v1";
const SESSION_STORAGE_KEY = "lapx_session_id_v1";
const SESSION_START_MARKER = "lapx_session_started_v1";

function isBrowser() {
  return typeof window !== "undefined";
}

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeUrl(value) {
  const text = normalizeText(value);
  if (!text) {
    return "";
  }
  try {
    return new URL(text, window.location.origin).toString();
  } catch {
    return "";
  }
}

function randomSegment(size = 8) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const length = Math.max(6, Number(size) || 8);

  if (globalThis?.crypto?.getRandomValues) {
    const bytes = new Uint8Array(length);
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((item) => chars[item % chars.length])
      .join("");
  }

  let result = "";
  for (let index = 0; index < length; index += 1) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
}

function buildSessionId() {
  return `LAPXS-${randomSegment(8)}-${Date.now().toString(36).toUpperCase()}`;
}

function readAttributionStorage() {
  if (!isBrowser()) {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(ATTR_STORAGE_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeAttributionStorage(value) {
  if (!isBrowser()) {
    return;
  }
  try {
    window.localStorage.setItem(ATTR_STORAGE_KEY, JSON.stringify(value || {}));
  } catch {
    // Ignore storage errors.
  }
}

function parseUtmFromCurrentUrl() {
  if (!isBrowser()) {
    return {};
  }

  const url = new URL(window.location.href);
  const params = url.searchParams;

  const result = {
    utmSource: normalizeText(params.get("utm_source")).toLowerCase(),
    utmMedium: normalizeText(params.get("utm_medium")).toLowerCase(),
    utmCampaign: normalizeText(params.get("utm_campaign")).toLowerCase(),
    utmTerm: normalizeText(params.get("utm_term")).toLowerCase(),
    utmContent: normalizeText(params.get("utm_content")).toLowerCase(),
    // Click identifiers are case-sensitive - never lowercased.
    gclid: normalizeText(params.get("gclid")),
    gbraid: normalizeText(params.get("gbraid")),
    wbraid: normalizeText(params.get("wbraid")),
    msclkid: normalizeText(params.get("msclkid")),
    srsltid: normalizeText(params.get("srsltid")),
    utmId: normalizeText(params.get("utm_id")),
    gadCampaignId: normalizeText(params.get("gad_campaignid")),
    gadSource: normalizeText(params.get("gad_source")),
    adGroupId: normalizeText(params.get("adgroupid")),
  };

  // A paid click can arrive with gbraid/gad_campaignid only and no utm_* at
  // all, so every identifier has to count towards "this URL carries ad data".
  const hasUtm = Object.values(result).some(Boolean);
  return hasUtm ? result : {};
}

export function ensureVisitorSessionId() {
  if (!isBrowser()) {
    return "";
  }

  const existing = normalizeText(window.sessionStorage.getItem(SESSION_STORAGE_KEY)).toUpperCase();
  if (existing) {
    return existing;
  }

  const created = buildSessionId();
  window.sessionStorage.setItem(SESSION_STORAGE_KEY, created);
  return created;
}

export function markVisitorSessionStarted() {
  if (!isBrowser()) {
    return false;
  }

  const current = window.sessionStorage.getItem(SESSION_START_MARKER);
  if (current === "1") {
    return false;
  }
  window.sessionStorage.setItem(SESSION_START_MARKER, "1");
  return true;
}

/**
 * What THIS visit actually carried - read from the current URL and the real
 * document.referrer only, with nothing merged in from storage.
 *
 * Kept separate from the carried-forward block below because the two answer
 * different questions. "Which campaign should be paid for the sale?" is a
 * carried-forward question: a visitor who arrives on an ad and returns
 * organically still belongs to that ad. "How did this visitor arrive this
 * time?" is a per-visit question, and merging the two is what made every
 * repeat visit look paid.
 */
function readCurrentVisitAttribution() {
  if (!isBrowser()) {
    return {};
  }

  const params = new URL(window.location.href).searchParams;
  return {
    utmSource: normalizeText(params.get("utm_source")).toLowerCase(),
    utmMedium: normalizeText(params.get("utm_medium")).toLowerCase(),
    utmCampaign: normalizeText(params.get("utm_campaign")).toLowerCase(),
    utmTerm: normalizeText(params.get("utm_term")).toLowerCase(),
    utmContent: normalizeText(params.get("utm_content")).toLowerCase(),
    // Click identifiers are case-sensitive - never lowercased.
    gclid: normalizeText(params.get("gclid")),
    gbraid: normalizeText(params.get("gbraid")),
    wbraid: normalizeText(params.get("wbraid")),
    msclkid: normalizeText(params.get("msclkid")),
    srsltid: normalizeText(params.get("srsltid")),
    utmId: normalizeText(params.get("utm_id")),
    gadCampaignId: normalizeText(params.get("gad_campaignid")),
    gadSource: normalizeText(params.get("gad_source")),
    adGroupId: normalizeText(params.get("adgroupid")),
    // The real referrer and the page actually landed on this time, not the
    // first-ever ones held in storage.
    referrerUrl: normalizeUrl(document.referrer),
    landingPageUrl: normalizeUrl(window.location.href),
  };
}

export function captureAttributionFromPage() {
  if (!isBrowser()) {
    return {};
  }

  const stored = readAttributionStorage();
  const utm = parseUtmFromCurrentUrl();
  const currentUrl = normalizeUrl(window.location.href);
  const referrer = normalizeUrl(document.referrer);
  const landingPageUrl = normalizeUrl(stored?.landingPageUrl || currentUrl);

  const merged = {
    utmSource: normalizeText(utm.utmSource || stored?.utmSource).toLowerCase(),
    utmMedium: normalizeText(utm.utmMedium || stored?.utmMedium).toLowerCase(),
    utmCampaign: normalizeText(utm.utmCampaign || stored?.utmCampaign).toLowerCase(),
    utmTerm: normalizeText(utm.utmTerm || stored?.utmTerm).toLowerCase(),
    utmContent: normalizeText(utm.utmContent || stored?.utmContent).toLowerCase(),
    gclid: normalizeText(utm.gclid || stored?.gclid),
    gbraid: normalizeText(utm.gbraid || stored?.gbraid),
    wbraid: normalizeText(utm.wbraid || stored?.wbraid),
    msclkid: normalizeText(utm.msclkid || stored?.msclkid),
    srsltid: normalizeText(utm.srsltid || stored?.srsltid),
    utmId: normalizeText(utm.utmId || stored?.utmId),
    gadCampaignId: normalizeText(utm.gadCampaignId || stored?.gadCampaignId),
    gadSource: normalizeText(utm.gadSource || stored?.gadSource),
    adGroupId: normalizeText(utm.adGroupId || stored?.adGroupId),
    referrerUrl: normalizeText(stored?.referrerUrl || referrer),
    landingPageUrl,
    lastPageUrl: currentUrl,
  };

  // Only the carried block is persisted. `visit` is derived fresh every call -
  // storing it would make it carried-forward too, which is the exact bug.
  writeAttributionStorage(merged);
  return { ...merged, visit: readCurrentVisitAttribution() };
}

export function getVisitorTrackingContext() {
  if (!isBrowser()) {
    return {};
  }

  const attribution = captureAttributionFromPage();
  const location = readLocationFromCookies();
  return {
    sessionId: ensureVisitorSessionId(),
    rfid: readRfidCookie() || ensureRfidCookie(),
    pageUrl: normalizeUrl(window.location.href),
    pagePath: `${window.location.pathname || "/"}${window.location.search || ""}`,
    pageTitle: normalizeText(document.title),
    referrerUrl: normalizeText(attribution?.referrerUrl || document.referrer),
    location: location || {},
    tracking: {
      utmSource: attribution?.utmSource || "",
      utmMedium: attribution?.utmMedium || "",
      utmCampaign: attribution?.utmCampaign || "",
      utmTerm: attribution?.utmTerm || "",
      utmContent: attribution?.utmContent || "",
      gclid: attribution?.gclid || "",
      gbraid: attribution?.gbraid || "",
      wbraid: attribution?.wbraid || "",
      msclkid: attribution?.msclkid || "",
      srsltid: attribution?.srsltid || "",
      utmId: attribution?.utmId || "",
      gadCampaignId: attribution?.gadCampaignId || "",
      gadSource: attribution?.gadSource || "",
      adGroupId: attribution?.adGroupId || "",
      landingPageUrl: attribution?.landingPageUrl || "",
      referrerUrl: attribution?.referrerUrl || "",
    },
    // This visit's own, unmerged source. The server stores it as the event's
    // attribution so the journey shows how the visitor really arrived each
    // time, while `tracking` above stays the carried-forward block that decides
    // which campaign gets paid.
    visitTracking: {
      utmSource: attribution?.visit?.utmSource || "",
      utmMedium: attribution?.visit?.utmMedium || "",
      utmCampaign: attribution?.visit?.utmCampaign || "",
      utmTerm: attribution?.visit?.utmTerm || "",
      utmContent: attribution?.visit?.utmContent || "",
      gclid: attribution?.visit?.gclid || "",
      gbraid: attribution?.visit?.gbraid || "",
      wbraid: attribution?.visit?.wbraid || "",
      msclkid: attribution?.visit?.msclkid || "",
      srsltid: attribution?.visit?.srsltid || "",
      utmId: attribution?.visit?.utmId || "",
      gadCampaignId: attribution?.visit?.gadCampaignId || "",
      gadSource: attribution?.visit?.gadSource || "",
      adGroupId: attribution?.visit?.adGroupId || "",
      landingPageUrl: attribution?.visit?.landingPageUrl || "",
      referrerUrl: attribution?.visit?.referrerUrl || "",
    },
  };
}

export function sendVisitorTrackEvent(eventType, payload = {}) {
  if (!isBrowser()) {
    return;
  }
  if (normalizeText(eventType).toLowerCase() !== "landing_page_view") {
    return;
  }

  const base = getVisitorTrackingContext();
  const body = {
    ...base,
    ...payload,
    eventType,
    timestamp: payload?.timestamp || new Date().toISOString(),
  };

  const json = JSON.stringify(body);
  try {
    if (navigator?.sendBeacon) {
      const blob = new Blob([json], { type: "application/json" });
      navigator.sendBeacon("/api/visitor/track", blob);
      return;
    }
  } catch {
    // Fallback to fetch.
  }

  fetch("/api/visitor/track", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: json,
    keepalive: true,
  }).catch(() => {});
}
