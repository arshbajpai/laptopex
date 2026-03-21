const { MongoClient } = require("mongodb");
const { classifyTrafficContext } = require("./traffic-classification.cjs");

let mongoClientPromise = null;
let excludedIpCache = new Set();
let excludedIpCacheExpiresAt = 0;

const EXCLUDED_IP_CACHE_TTL_MS = 60_000;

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

function normalizeAttribution(event = {}) {
  const utm = event?.utm && typeof event.utm === "object" ? event.utm : {};
  const classification = classifyTrafficContext({
    utm: {
      source: normalizeText(utm.source),
      medium: normalizeText(utm.medium),
      campaign: normalizeText(utm.campaign),
      term: normalizeText(utm.term),
      content: normalizeText(utm.content),
    },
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
    attribution: normalizeAttribution(event),
    location: normalizeLocation(metadata),
    visitor: normalizeVisitor(metadata),
    metadata,
  };
}

function buildSessionUpdate(eventDoc) {
  const update = {
    $setOnInsert: {
      sessionId: eventDoc.sessionId,
      firstSeenAt: eventDoc.eventAt,
      landingPageUrl: eventDoc.pageUrl || eventDoc.pagePath,
      firstPageUrl: eventDoc.pageUrl || eventDoc.pagePath,
    },
    $set: {
      lastSeenAt: eventDoc.eventAt,
      lastPageUrl: eventDoc.pageUrl || eventDoc.pagePath,
      pagePath: eventDoc.pagePath,
      attribution: eventDoc.attribution,
      location: eventDoc.location,
      visitor: eventDoc.visitor,
    },
  };
  if (eventDoc.rfid) {
    update.$set.rfid = eventDoc.rfid;
  }

  if (eventDoc.eventType === "page_view") {
    update.$inc = {
      ...(update.$inc || {}),
      "metrics.pageViews": 1,
    };
  }
  if (eventDoc.durationMs > 0) {
    update.$inc = {
      ...(update.$inc || {}),
      "metrics.totalTimeMs": eventDoc.durationMs,
    };
  }
  if (eventDoc.scrollDepth > 0) {
    update.$max = {
      ...(update.$max || {}),
      "metrics.maxScrollDepth": eventDoc.scrollDepth,
    };
  }

  return update;
}

async function writeEventDoc(db, eventDoc) {
  const existingSession = await db
    .collection("visitorsessions")
    .findOne({ sessionId: eventDoc.sessionId }, { projection: { _id: 0, rfid: 1 } });
  const resolvedRfid = normalizeText(eventDoc.rfid || existingSession?.rfid).toUpperCase();
  const normalizedDoc = {
    ...eventDoc,
    rfid: resolvedRfid,
  };

  await db.collection("visitorsessions").updateOne(
    { sessionId: normalizedDoc.sessionId },
    buildSessionUpdate(normalizedDoc),
    { upsert: true },
  );

  await db.collection("visitorevents").insertOne({
    ...normalizedDoc,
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
};
