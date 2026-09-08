const { MongoClient } = require("mongodb");
const {
  classifyTrafficContext,
  normalizeClickIds: normalizeClickIdsShared,
  resolveCampaignId,
} = require("./traffic-classification.cjs");

let mongoClientPromise = null;
let excludedIpCache = new Set();
let excludedIpCacheExpiresAt = 0;

const EXCLUDED_IP_CACHE_TTL_MS = 60_000;
const REDUNDANT_METADATA_KEYS = new Set(["ipAddress", "userAgent", "visitor", "location"]);

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeIpAddress(value) {
  const text = normalizeText(value).toLowerCase();
  if (!text || text === "unknown") {
    return "";
  }
  if (text.startsWith("::ffff:")) {
    return text.slice(7);
  }
  return text;
}

function toDate(value) {
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function getMongoUri() {
  return normalizeText(process.env.MONGODB_URI);
}

function getMongoDbName() {
  return normalizeText(process.env.MONGODB_DB);
}

function isMongoCompatEnabled() {
  return Boolean(getMongoUri() && getMongoDbName());
}

function getMongoClient() {
  if (!mongoClientPromise) {
    mongoClientPromise = MongoClient.connect(getMongoUri(), {
      ignoreUndefined: true,
    });
  }
  return mongoClientPromise;
}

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
 * Prefer what the producer sent, fall back to the query string still present
 * on pagePath. The fallback is what lets already-queued messages and cached
 * browser bundles produce complete rows during rollout.
 */
function normalizeClickIds(event = {}) {
  return normalizeClickIdsShared(event, event?.pagePath, event?.pageUrl);
}

function normalizeAttribution(event = {}) {
  const utm = event?.utm && typeof event.utm === "object" ? event.utm : {};
  const fromUrl = readParamsFromPath(event?.pagePath);
  const clickIds = normalizeClickIds(event);
  const utmId = normalizeText(utm.id || fromUrl.get("utm_id") || "");
  const campaignId = resolveCampaignId({
    utmId,
    utmCampaign: normalizeText(utm.campaign),
    gadCampaignId: clickIds.gadCampaignId,
  });

  const classification = classifyTrafficContext({
    utm: {
      source: normalizeText(utm.source),
      medium: normalizeText(utm.medium),
      campaign: normalizeText(utm.campaign),
      term: normalizeText(utm.term),
      content: normalizeText(utm.content),
    },
    clickIds,
    referrerUrl: normalizeText(event.referrer),
    pageUrl: normalizeText(event.pageUrl || event.metadata?.pageUrl),
    pagePath: normalizeText(event.pagePath),
  });

  return {
    trafficSource: normalizeText(classification.trafficSource || "direct"),
    sourceType: normalizeText(classification.sourceType || "direct"),
    trafficType: normalizeText(classification.trafficType || "direct"),
    isPaid: Boolean(classification.isPaid),
    referrerUrl: normalizeText(event.referrer),
    referrerHost: (() => {
      try {
        return new URL(normalizeText(event.referrer)).host;
      } catch {
        return "";
      }
    })(),
    searchEngine: normalizeText(classification.searchEngine),
    utmSource: normalizeText(utm.source),
    utmMedium: normalizeText(utm.medium),
    utmCampaign: normalizeText(utm.campaign),
    utmTerm: normalizeText(utm.term),
    utmContent: normalizeText(utm.content),
    utmId,
    gclid: clickIds.gclid,
    gbraid: clickIds.gbraid,
    wbraid: clickIds.wbraid,
    adUserDataConsent: normalizeText(event.consent && event.consent.adUserDataConsent) || "unknown",
    adPersonalizationConsent:
      normalizeText(event.consent && event.consent.adPersonalizationConsent) || "unknown",
    consentPolicyVersion: normalizeText(event.consent && event.consent.consentPolicyVersion),
    msclkid: clickIds.msclkid,
    srsltid: clickIds.srsltid,
    gadCampaignId: clickIds.gadCampaignId,
    gadSource: clickIds.gadSource,
    adGroupId: clickIds.adGroupId,
    campaignId,
    campaignName: "",
    adGroupName: "",
    landingPage: normalizeText(event.landingPageUrl) || normalizeText(event.pagePath),
  };
}

/**
 * This visit's own attribution, from the `visit` block the client sends.
 *
 * The queue path is what production runs, so without this the per-visit split
 * would exist only on the direct endpoint and every repeat visit would keep
 * reading as paid. An event from an older bundle carries no `visit` block; it
 * falls back to the carried attribution, which is what it always did.
 */
function normalizeVisitAttribution(event = {}) {
  const visit = event?.visit && typeof event.visit === "object" ? event.visit : null;
  if (!visit) {
    return null;
  }
  return normalizeAttribution({
    utm: visit,
    ...visit,
    referrer: normalizeText(visit.referrer || visit.referrerUrl),
    landingPageUrl: normalizeText(visit.landingPageUrl),
    // Blank on purpose: classification must read the click ids the client put in
    // the visit block, never re-read them off the landing path.
    pagePath: "",
    pageUrl: "",
  });
}

/** The compact carried-forward block the journey and conversions both read. */
function buildCarriedAttribution(attribution = {}) {
  return {
    gclid: normalizeText(attribution.gclid),
    gbraid: normalizeText(attribution.gbraid),
    wbraid: normalizeText(attribution.wbraid),
    msclkid: normalizeText(attribution.msclkid),
    campaignId: normalizeText(attribution.campaignId),
    utmSource: normalizeText(attribution.utmSource),
    utmMedium: normalizeText(attribution.utmMedium),
    utmCampaign: normalizeText(attribution.utmCampaign),
    trafficType: normalizeText(attribution.trafficType),
    isPaid: Boolean(attribution.isPaid),
    landingPage: normalizeText(attribution.landingPage),
    referrerUrl: normalizeText(attribution.referrerUrl),
  };
}

function normalizeVisitor(metadata = {}) {
  const visitor = metadata?.visitor && typeof metadata.visitor === "object" ? metadata.visitor : {};
  return {
    ipAddress: normalizeText(metadata.ipAddress || visitor.ipAddress),
    deviceType: normalizeText(metadata.deviceType || visitor.deviceType).toLowerCase(),
    browser: normalizeText(metadata.browser || visitor.browser).toLowerCase(),
    os: normalizeText(metadata.os || visitor.os).toLowerCase(),
    userAgent: normalizeText(metadata.userAgent || visitor.userAgent),
  };
}

function normalizeLocation(metadata = {}) {
  const location = metadata?.location && typeof metadata.location === "object" ? metadata.location : {};
  return {
    city: normalizeText(metadata.city || location.city),
    state: normalizeText(metadata.state || location.state),
    country: normalizeText(metadata.country || location.country),
    pincode: normalizeText(metadata.pincode || location.pincode),
    locationSource: normalizeText(metadata.locationSource || location.locationSource),
  };
}

function mapEventType(eventType) {
  const normalized = normalizeText(eventType).toLowerCase();
  if (normalized === "pageview") {
    return "page_view";
  }
  return normalized;
}

function normalizeEventDoc(event = {}) {
  const metadata = event?.metadata && typeof event.metadata === "object" ? event.metadata : {};
  const eventType = mapEventType(event.eventType);
  const carriedAttribution = normalizeAttribution(event);
  const visitAttribution = normalizeVisitAttribution(event);

  return {
    rfid: normalizeText(metadata.rfid).toUpperCase(),
    sessionId: normalizeText(event.sessionId).toUpperCase(),
    eventType,
    eventAt: toDate(event.createdAt || event.timestamp),
    pageUrl: normalizeText(event.pagePath),
    pagePath: normalizeText(event.pagePath) || "/",
    pageTitle: normalizeText(metadata.pageTitle),
    durationMs: Math.max(0, Number(event.durationMs || metadata.durationMs || 0)) || 0,
    scrollDepth: Math.max(0, Math.min(100, Number(metadata.scrollDepth || 0))) || 0,
    attribution: visitAttribution || carriedAttribution,
    carried: buildCarriedAttribution(carriedAttribution),
    location: normalizeLocation(metadata),
    visitor: normalizeVisitor(metadata),
    metadata,
  };
}

function sanitizeEventMetadataForStorage(metadata = {}) {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return {};
  }

  const output = {};
  Object.entries(metadata)
    .slice(0, 25)
    .forEach(([key, value]) => {
      const normalizedKey = normalizeText(key);
      if (!normalizedKey || REDUNDANT_METADATA_KEYS.has(normalizedKey)) {
        return;
      }
      output[normalizedKey] = value;
    });

  return output;
}

async function writeEventDoc(db, eventDoc) {
  if (eventDoc.eventType !== "landing_page_view") {
    return;
  }

  const resolvedRfid = normalizeText(eventDoc.rfid).toUpperCase();
  const normalizedDoc = {
    ...eventDoc,
    rfid: resolvedRfid,
  };

  await db.collection("visitorevents").insertOne({
    ...normalizedDoc,
    metadata: sanitizeEventMetadataForStorage(normalizedDoc.metadata),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
}

async function getExcludedIpSet(db) {
  if (Date.now() < excludedIpCacheExpiresAt && excludedIpCache.size >= 0) {
    return excludedIpCache;
  }
  const rows = await db
    .collection("trackingipexclusions")
    .find({}, { projection: { _id: 0, ipAddress: 1 } })
    .toArray();
  excludedIpCache = new Set(rows.map((row) => normalizeIpAddress(row?.ipAddress)).filter(Boolean));
  excludedIpCacheExpiresAt = Date.now() + EXCLUDED_IP_CACHE_TTL_MS;
  return excludedIpCache;
}

async function writeTrackingEventsToMongoCompat(events = []) {
  if (!isMongoCompatEnabled() || !Array.isArray(events) || events.length === 0) {
    return;
  }

  const client = await getMongoClient();
  const db = client.db(getMongoDbName());
  const excludedIpSet = await getExcludedIpSet(db);

  for (const event of events) {
    const eventDoc = normalizeEventDoc(event);
    if (!eventDoc.sessionId || !eventDoc.eventType) {
      continue;
    }
    const visitorIp = normalizeIpAddress(eventDoc?.visitor?.ipAddress);
    if (visitorIp && excludedIpSet.has(visitorIp)) {
      continue;
    }
    await writeEventDoc(db, eventDoc);
  }
}

module.exports = {
  isMongoCompatEnabled,
  writeTrackingEventsToMongoCompat,
  // Exposed so the harness can assert the document this writer produces without
  // needing a Mongo connection.
  __testables: {
    normalizeEventDoc,
    normalizeAttribution,
    normalizeVisitAttribution,
    buildCarriedAttribution,
  },
};
