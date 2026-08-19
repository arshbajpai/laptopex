"use client";

import { ensureVisitorSessionId, captureAttributionFromPage } from "@/utils/visitorTrackingClient";
import { ensureRfidCookie, readRfidCookie } from "@/utils/rfidClient";
import { readLocationFromCookies } from "@/utils/locationClient";

const TRACK_ENDPOINT = "/api/track";
const MAX_BATCH_SIZE = 20;
const FLUSH_INTERVAL_MS = 2500;

const state = {
  queue: [],
  timer: null,
  isFlushing: false,
};

function normalizeText(value) {
  return String(value || "").trim();
}

function randomId() {
  if (globalThis?.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return `evt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function currentPagePath() {
  if (typeof window === "undefined") {
    return "/";
  }
  return `${window.location.pathname || "/"}${window.location.search || ""}`;
}

function inferDeviceType() {
  if (typeof navigator === "undefined") {
    return "";
  }
  const ua = String(navigator.userAgent || "").toLowerCase();
  if (!ua) {
    return "";
  }
  if (/mobile|iphone|android/.test(ua)) {
    return "mobile";
  }
  if (/ipad|tablet/.test(ua)) {
    return "tablet";
  }
  return "desktop";
}

function buildEventPayload(eventType, payload = {}) {
  const attribution = captureAttributionFromPage();
  const rfid = readRfidCookie() || ensureRfidCookie();
  const location = readLocationFromCookies();
  return {
    eventId: normalizeText(payload.eventId) || randomId(),
    eventType: normalizeText(eventType).toLowerCase(),
    sessionId: ensureVisitorSessionId(),
    userId: normalizeText(payload.userId || ""),
    pagePath: normalizeText(payload.pagePath || currentPagePath()),
    referrer: normalizeText(payload.referrer || (typeof document !== "undefined" ? document.referrer : "")),
    durationMs: Number.isFinite(Number(payload.durationMs)) ? Math.max(0, Number(payload.durationMs)) : 0,
    utm: {
      source: normalizeText(attribution?.utmSource || ""),
      medium: normalizeText(attribution?.utmMedium || ""),
      campaign: normalizeText(attribution?.utmCampaign || ""),
      term: normalizeText(attribution?.utmTerm || ""),
      content: normalizeText(attribution?.utmContent || ""),
      id: normalizeText(attribution?.utmId || ""),
    },
    // Click identifiers travel alongside utm, not inside it: utm_campaign is
    // empty on auto-tagged Google traffic, so these are the only reliable
    // paid signal. Dropping them here is what cost 6,080 gclids.
    clickIds: {
      gclid: normalizeText(attribution?.gclid || ""),
      gbraid: normalizeText(attribution?.gbraid || ""),
      wbraid: normalizeText(attribution?.wbraid || ""),
      msclkid: normalizeText(attribution?.msclkid || ""),
      srsltid: normalizeText(attribution?.srsltid || ""),
      gadCampaignId: normalizeText(attribution?.gadCampaignId || ""),
      gadSource: normalizeText(attribution?.gadSource || ""),
      adGroupId: normalizeText(attribution?.adGroupId || ""),
    },
    landingPageUrl: normalizeText(attribution?.landingPageUrl || ""),
    // How the visitor arrived THIS time, unmerged. Everything above is the
    // carried-forward block that decides which campaign gets paid; this is what
    // the journey reads. Sent on the queue path too, because that is the path
    // production actually runs - the direct endpoint is the fallback.
    visit: {
      utmSource: normalizeText(attribution?.visit?.utmSource || ""),
      utmMedium: normalizeText(attribution?.visit?.utmMedium || ""),
      utmCampaign: normalizeText(attribution?.visit?.utmCampaign || ""),
      utmTerm: normalizeText(attribution?.visit?.utmTerm || ""),
      utmContent: normalizeText(attribution?.visit?.utmContent || ""),
      utmId: normalizeText(attribution?.visit?.utmId || ""),
      gclid: normalizeText(attribution?.visit?.gclid || ""),
      gbraid: normalizeText(attribution?.visit?.gbraid || ""),
      wbraid: normalizeText(attribution?.visit?.wbraid || ""),
      msclkid: normalizeText(attribution?.visit?.msclkid || ""),
      srsltid: normalizeText(attribution?.visit?.srsltid || ""),
      gadCampaignId: normalizeText(attribution?.visit?.gadCampaignId || ""),
      gadSource: normalizeText(attribution?.visit?.gadSource || ""),
      adGroupId: normalizeText(attribution?.visit?.adGroupId || ""),
      referrerUrl: normalizeText(attribution?.visit?.referrerUrl || ""),
      landingPageUrl: normalizeText(attribution?.visit?.landingPageUrl || ""),
    },
    timestamp: new Date().toISOString(),
    metadata: {
      ...(payload.metadata && typeof payload.metadata === "object" ? payload.metadata : {}),
      rfid: normalizeText(rfid),
      location: location || {},
      deviceType: inferDeviceType(),
    },
  };
}

function scheduleFlush() {
  if (state.timer || typeof window === "undefined") {
    return;
  }
  state.timer = window.setTimeout(() => {
    state.timer = null;
    flushEventBatch({ useBeacon: false });
  }, FLUSH_INTERVAL_MS);
}

function sendBatchWithBeacon(events = []) {
  if (typeof navigator === "undefined" || typeof navigator.sendBeacon !== "function") {
    return false;
  }
  try {
    const body = JSON.stringify({ events });
    const blob = new Blob([body], { type: "application/json" });
    return navigator.sendBeacon(TRACK_ENDPOINT, blob);
  } catch {
    return false;
  }
}

async function sendBatchWithFetch(events = []) {
  await fetch(TRACK_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ events }),
    keepalive: true,
    cache: "no-store",
  }).catch(() => {});
}

export async function flushEventBatch({ useBeacon = false } = {}) {
  if (state.isFlushing || state.queue.length === 0) {
    return;
  }

  state.isFlushing = true;
  const batch = state.queue.splice(0, MAX_BATCH_SIZE);

  try {
    if (useBeacon && sendBatchWithBeacon(batch)) {
      return;
    }
    await sendBatchWithFetch(batch);
  } finally {
    state.isFlushing = false;
    if (state.queue.length > 0) {
      scheduleFlush();
    }
  }
}

export function trackWebsiteEvent(eventType, payload = {}) {
  if (typeof window === "undefined") {
    return;
  }
  if (normalizeText(eventType).toLowerCase() !== "landing_page_view") {
    return;
  }
  const event = buildEventPayload(eventType, payload);
  state.queue.push(event);

  if (state.queue.length >= MAX_BATCH_SIZE) {
    flushEventBatch({ useBeacon: false });
    return;
  }
  scheduleFlush();
}

export function registerTrackingUnloadHandlers() {
  if (typeof window === "undefined") {
    return () => {};
  }

  const onPageHide = () => {
    flushEventBatch({ useBeacon: true });
  };
  const onVisibilityChange = () => {
    if (document.visibilityState === "hidden") {
      flushEventBatch({ useBeacon: true });
    }
  };

  window.addEventListener("pagehide", onPageHide);
  document.addEventListener("visibilitychange", onVisibilityChange);

  return () => {
    window.removeEventListener("pagehide", onPageHide);
    document.removeEventListener("visibilitychange", onVisibilityChange);
  };
}
