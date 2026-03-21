import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import VisitorSession from "@/models/VisitorSession";
import VisitorEvent from "@/models/VisitorEvent";
import CrmLead from "@/models/CrmLead";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessVisitorCrm } from "@/config/user-access";
import {
  listExcludedTrackingIps,
  normalizeIpAddress,
} from "@/utils/trackingIpExclusions";
import {
  aggregatePaidUnpaidTraffic,
  normalizeTrafficTypeForAnalytics,
} from "@/utils/paidUnpaidTraffic";

function normalizeText(value) {
  return String(value || "").trim();
}

function toLower(value) {
  return normalizeText(value).toLowerCase();
}

function toInteger(value, fallback) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.max(1, Math.floor(parsed));
}

function toIntegerWithBounds(value, fallback, min, max) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  const rounded = Math.floor(parsed);
  return Math.min(max, Math.max(min, rounded));
}

function toPercentage(part, total) {
  if (!Number(total)) {
    return 0;
  }
  return Number(((Number(part) / Number(total)) * 100).toFixed(1));
}

function getStartOfDayWithOffset(date, offsetMinutes) {
  const shifted = new Date(date.getTime() + offsetMinutes * 60_000);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - offsetMinutes * 60_000);
}

function parseIsoDateInOffset(dateText, offsetMinutes, endOfDay = false) {
  const value = normalizeText(dateText);
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return null;
  }

  const utcTimestamp = Date.UTC(
    year,
    month - 1,
    day,
    endOfDay ? 23 : 0,
    endOfDay ? 59 : 0,
    endOfDay ? 59 : 0,
    endOfDay ? 999 : 0,
  );
  return new Date(utcTimestamp - offsetMinutes * 60_000);
}

function parseDateRange(searchParams) {
  const range = toLower(searchParams.get("range")) || "7d";
  const timezoneOffsetMinutes = toIntegerWithBounds(
    searchParams.get("tzOffsetMinutes"),
    330,
    -720,
    840,
  );
  const now = new Date();
  const toDate = new Date(now);
  toDate.setMilliseconds(999);
  const todayStart = getStartOfDayWithOffset(now, timezoneOffsetMinutes);

  if (range === "today") {
    return { range, fromDate: todayStart, toDate, timezoneOffsetMinutes };
  }

  if (range === "30d") {
    const fromDate = new Date(todayStart);
    fromDate.setUTCDate(fromDate.getUTCDate() - 29);
    return { range, fromDate, toDate, timezoneOffsetMinutes };
  }

  if (range === "90d") {
    const fromDate = new Date(todayStart);
    fromDate.setUTCDate(fromDate.getUTCDate() - 89);
    return { range, fromDate, toDate, timezoneOffsetMinutes };
  }

  if (range === "custom") {
    const fromRaw = normalizeText(searchParams.get("from"));
    const toRaw = normalizeText(searchParams.get("to"));
    const fromDate = parseIsoDateInOffset(fromRaw, timezoneOffsetMinutes, false);
    const customToDate = parseIsoDateInOffset(toRaw, timezoneOffsetMinutes, true);
    if (fromDate && customToDate && fromDate.getTime() <= customToDate.getTime()) {
      return { range, fromDate, toDate: customToDate, timezoneOffsetMinutes };
    }
  }

  const fromDate = new Date(todayStart);
  fromDate.setUTCDate(fromDate.getUTCDate() - 6);
  return { range: "7d", fromDate, toDate, timezoneOffsetMinutes };
}

function buildContainsRegex(value) {
  const text = normalizeText(value);
  if (!text) {
    return null;
  }
  return new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
}

function buildGlobalFilters(searchParams) {
  const trafficGroup = toLower(searchParams.get("trafficGroup"));
  return {
    source: normalizeText(searchParams.get("source")),
    campaign: normalizeText(searchParams.get("campaign")),
    keyword: normalizeText(searchParams.get("keyword")),
    location: normalizeText(searchParams.get("location")),
    device: normalizeText(searchParams.get("device")),
    trafficGroup: trafficGroup === "paid" || trafficGroup === "unpaid" ? trafficGroup : "all",
  };
}

function buildBaseSessionMatch(filters) {
  const match = {};

  const sourceRegex = buildContainsRegex(filters.source);
  if (sourceRegex) {
    match.$and = [
      ...(match.$and || []),
      {
        $or: [
          { "attribution.trafficSource": sourceRegex },
          { "attribution.utmSource": sourceRegex },
          { "attribution.sourceType": sourceRegex },
        ],
      },
    ];
  }

  const campaignRegex = buildContainsRegex(filters.campaign);
  if (campaignRegex) {
    match.$and = [...(match.$and || []), { "attribution.utmCampaign": campaignRegex }];
  }

  const keywordRegex = buildContainsRegex(filters.keyword);
  if (keywordRegex) {
    match.$and = [...(match.$and || []), { "attribution.utmTerm": keywordRegex }];
  }

  const locationRegex = buildContainsRegex(filters.location);
  if (locationRegex) {
    match.$and = [
      ...(match.$and || []),
      {
        $or: [
          { "location.city": locationRegex },
          { "location.state": locationRegex },
          { "location.country": locationRegex },
          { "location.pincode": locationRegex },
        ],
      },
    ];
  }

  const deviceRegex = buildContainsRegex(filters.device);
  if (deviceRegex) {
    match.$and = [
      ...(match.$and || []),
      {
        $or: [{ "visitor.deviceType": deviceRegex }, { "visitor.os": deviceRegex }],
      },
    ];
  }

  return match;
}

function buildSessionMatch(fromDate, toDate, filters) {
  const match = buildBaseSessionMatch(filters);
  match.lastSeenAt = { $gte: fromDate, $lte: toDate };
  return match;
}

function buildLiveSessionMatch(toDate, filters) {
  const match = buildBaseSessionMatch(filters);
  match.lastSeenAt = { $gte: new Date(Date.now() - LIVE_WINDOW_MS), $lte: toDate };
  return match;
}

function buildLeadMatch(fromDate, toDate, filters) {
  const match = {
    createdAt: { $gte: fromDate, $lte: toDate },
  };

  const sourceRegex = buildContainsRegex(filters.source);
  if (sourceRegex) {
    match.$and = [
      ...(match.$and || []),
      {
        $or: [
          { source: sourceRegex },
          { "attribution.trafficSource": sourceRegex },
          { "attribution.utmSource": sourceRegex },
        ],
      },
    ];
  }

  const campaignRegex = buildContainsRegex(filters.campaign);
  if (campaignRegex) {
    match.$and = [...(match.$and || []), { "attribution.utmCampaign": campaignRegex }];
  }

  const keywordRegex = buildContainsRegex(filters.keyword);
  if (keywordRegex) {
    match.$and = [...(match.$and || []), { "attribution.utmTerm": keywordRegex }];
  }

  const locationRegex = buildContainsRegex(filters.location);
  if (locationRegex) {
    match.$and = [
      ...(match.$and || []),
      {
        $or: [
          { "location.city": locationRegex },
          { "location.state": locationRegex },
          { "location.country": locationRegex },
          { "location.pincode": locationRegex },
        ],
      },
    ];
  }

  return match;
}

function normalizeSourceLabel(rawSource, rawUtmSource) {
  const trafficSource = toLower(rawSource);
  const utmSource = toLower(rawUtmSource);
  if (trafficSource) {
    return trafficSource;
  }
  if (utmSource) {
    return utmSource;
  }
  return "direct";
}

function normalizeKeyword(value) {
  return toLower(value) || "-";
}

function normalizeCampaign(value) {
  return toLower(value) || "-";
}

function normalizeLocation(value) {
  return normalizeText(value) || "Unknown";
}

function normalizeDeviceType(visitor = {}) {
  const device = toLower(visitor?.deviceType);
  if (device) {
    return device;
  }
  const os = toLower(visitor?.os);
  if (os) {
    return os;
  }
  return "unknown";
}

function normalizeLeadStatus(value) {
  return toLower(value) || "unknown";
}

function formatLeadStatusLabel(status) {
  const normalized = normalizeLeadStatus(status);
  if (!normalized) {
    return "Unknown";
  }
  if (normalized === "new") {
    return "New Lead";
  }
  return normalized
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function normalizeLeadQuality(value) {
  return toLower(value) || "fresh";
}

function formatLeadQualityLabel(quality) {
  const normalized = normalizeLeadQuality(quality);
  if (!normalized) {
    return "Fresh";
  }
  return normalized
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function getLeadStatusSortWeight(status) {
  const order = [
    "new",
    "contacted",
    "interested",
    "follow_up",
    "negotiation",
    "sales_qualified",
    "converted",
    "not_interested",
    "lost",
    "unknown",
  ];
  const index = order.indexOf(normalizeLeadStatus(status));
  return index >= 0 ? index : Number.MAX_SAFE_INTEGER;
}

function sortLeadStatusKeys(values = []) {
  return [...values].sort((a, b) => {
    const weightDiff = getLeadStatusSortWeight(a) - getLeadStatusSortWeight(b);
    if (weightDiff !== 0) {
      return weightDiff;
    }
    return String(a).localeCompare(String(b), "en", { sensitivity: "base" });
  });
}

function getLeadQualitySortWeight(quality) {
  const order = ["fresh", "hot", "warm", "cold", "spam", "unknown"];
  const index = order.indexOf(normalizeLeadQuality(quality));
  return index >= 0 ? index : Number.MAX_SAFE_INTEGER;
}

function sortLeadQualityKeys(values = []) {
  return [...values].sort((a, b) => {
    const weightDiff = getLeadQualitySortWeight(a) - getLeadQualitySortWeight(b);
    if (weightDiff !== 0) {
      return weightDiff;
    }
    return String(a).localeCompare(String(b), "en", { sensitivity: "base" });
  });
}

function isSalesQualifiedLeadStatus(value) {
  const normalized = toLower(value);
  return (
    normalized === "sales_qualified" ||
    normalized === "converted" ||
    normalized === "order_created" ||
    normalized === "order"
  );
}

function inferTrafficTypeFromAttribution(attribution = {}) {
  const utmMedium = toLower(attribution?.utmMedium);
  const utmCampaign = normalizeText(attribution?.utmCampaign);
  const referrerHost = toLower(attribution?.referrerHost);

  if (attribution?.isPaid === true) {
    return "paid";
  }

  const directTrafficType = normalizeTrafficTypeForAnalytics(attribution?.trafficType, "");
  if (directTrafficType !== "direct" || toLower(attribution?.trafficType) === "direct") {
    return directTrafficType;
  }

  const sourceType = normalizeTrafficTypeForAnalytics(attribution?.sourceType, "");
  if (sourceType !== "direct" || toLower(attribution?.sourceType) === "direct") {
    return sourceType;
  }

  if (["cpc", "ppc", "paid", "ads"].includes(utmMedium) || utmCampaign) {
    return "paid";
  }

  const trafficSource = toLower(attribution?.trafficSource);
  const searchEngine = toLower(attribution?.searchEngine);
  if (trafficSource.endsWith("_ads")) {
    return "paid";
  }
  if (trafficSource === "ai" || trafficSource.endsWith("_ai")) {
    return "ai";
  }
  if (referrerHost.includes("chatgpt.com")) {
    return "ai";
  }
  if (referrerHost.includes("perplexity.ai")) {
    return "ai";
  }
  if (referrerHost.includes("gemini.google.com")) {
    return "ai";
  }
  if (trafficSource.endsWith("_organic") || trafficSource === "organic" || Boolean(searchEngine)) {
    return "organic";
  }
  if (trafficSource === "referral" || (referrerHost && !utmCampaign)) {
    return "referral";
  }
  return "direct";
}

function buildExcludedIpCandidates(items = []) {
  const values = new Set();
  items.forEach((item) => {
    const ip = normalizeIpAddress(item?.ipAddress);
    if (!ip) {
      return;
    }
    values.add(ip);
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
      values.add(`::ffff:${ip}`);
    }
  });
  return [...values];
}

function mapEventType(eventType) {
  const normalized = toLower(eventType);
  if (normalized === "pageview") {
    return "page_view";
  }
  return normalized;
}

function handleDatabaseError(error, fallbackMessage) {
  const isMongoSelectionError =
    error?.name === "MongooseServerSelectionError" ||
    /Could not connect to any servers/i.test(String(error?.message || ""));

  if (isMongoSelectionError) {
    return NextResponse.json(
      {
        success: false,
        message:
          "Database connection failed. Please whitelist your current IP in MongoDB Atlas Network Access and try again.",
      },
      { status: 503 },
    );
  }

  return NextResponse.json({ success: false, message: fallbackMessage }, { status: 500 });
}

function incrementMapCounter(map, key, field) {
  if (!map.has(key)) {
    map.set(key, {});
  }
  const row = map.get(key);
  row[field] = (Number(row[field]) || 0) + 1;
  map.set(key, row);
}

function incrementValueMap(map, key, amount = 1) {
  const safeKey = normalizeText(key) || "unknown";
  map.set(safeKey, (Number(map.get(safeKey)) || 0) + amount);
}

function buildLeadSnapshot(lead, fallback = {}) {
  const fallbackQuality = normalizeLeadQuality(fallback?.quality || "fresh");
  const fallbackStatus = normalizeLeadStatus(fallback?.status || "new");
  const timestampValue = lead?.updatedAt || lead?.createdAt || fallback?.timestamp || 0;
  const createdAtMs = new Date(timestampValue).getTime();

  return {
    quality: normalizeLeadQuality(lead?.leadQuality || fallbackQuality),
    status: normalizeLeadStatus(lead?.leadStatus || fallbackStatus),
    createdAtMs: Number.isFinite(createdAtMs) ? createdAtMs : 0,
  };
}

function pickLatestSnapshot(currentSnapshot, nextSnapshot) {
  if (!currentSnapshot) {
    return nextSnapshot;
  }
  if ((Number(nextSnapshot?.createdAtMs) || 0) >= (Number(currentSnapshot?.createdAtMs) || 0)) {
    return nextSnapshot;
  }
  return currentSnapshot;
}

function toSortedValues(values = []) {
  return [...values]
    .filter((value) => normalizeText(value))
    .sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
}

function initVisitorSummary(session = {}) {
  const attribution = session?.attribution || {};
  const location = session?.location || {};

  return {
    rfid: normalizeText(session?.rfid).toUpperCase(),
    source: normalizeSourceLabel(attribution?.trafficSource, attribution?.utmSource),
    campaign: normalizeCampaign(attribution?.utmCampaign),
    keyword: normalizeKeyword(attribution?.utmTerm),
    trafficType: inferTrafficTypeFromAttribution(attribution),
    location: normalizeLocation(location?.city || location?.state || location?.country || location?.pincode),
    device: normalizeDeviceType(session?.visitor),
    sessionIds: new Set([normalizeText(session?.sessionId).toUpperCase()].filter(Boolean)),
    pagesViewed: Math.max(0, Number(session?.metrics?.pageViews) || 0),
    actions: new Set(),
    hasProductView: false,
    hasWhatsappClick: false,
    hasFormSubmit: false,
    hasFormLeadRecord: false,
    hasWhatsappMappedRecord: false,
    hasUnifiedLead: false,
    hasQualified: false,
    hasConverted: false,
    hasAction: false,
    hasWhatsappUnmapped: false,
    leadCount: 0,
    formLeadCount: 0,
    whatsappLeadCount: 0,
    latestUnifiedLead: null,
    latestFormLead: null,
    latestWhatsappLead: null,
  };
}

function isTrafficGroupMatch(trafficType, trafficGroup) {
  const normalizedGroup = toLower(trafficGroup) || "all";
  if (normalizedGroup === "all") {
    return true;
  }
  if (normalizedGroup === "paid") {
    return trafficType === "paid";
  }
  if (normalizedGroup === "unpaid") {
    return trafficType !== "paid";
  }
  return true;
}

const LIVE_WINDOW_MS = 15 * 60 * 1000;

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }
  if (!canAccessVisitorCrm(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to access Visitor CRM." },
      { status: 403 },
    );
  }

  try {
    await connectToDatabase();

    const searchParams = request.nextUrl.searchParams;
    const filters = buildGlobalFilters(searchParams);
    const { range, fromDate, toDate } = parseDateRange(searchParams);
    const page = toInteger(searchParams.get("page"), 1);
    const limit = Math.min(100, toInteger(searchParams.get("limit"), 20));
    const offset = (page - 1) * limit;
    const excludedIps = buildExcludedIpCandidates(await listExcludedTrackingIps());

    const sessionMatch = buildSessionMatch(fromDate, toDate, filters);
    const liveSessionMatch = buildLiveSessionMatch(toDate, filters);
    if (excludedIps.length > 0) {
      sessionMatch["visitor.ipAddress"] = { $nin: excludedIps };
      liveSessionMatch["visitor.ipAddress"] = { $nin: excludedIps };
    }
    const leadMatch = buildLeadMatch(fromDate, toDate, filters);

    const sessions = await VisitorSession.find(sessionMatch)
      .sort({ lastSeenAt: -1 })
      .select({
        sessionId: 1,
        rfid: 1,
        lastSeenAt: 1,
        firstSeenAt: 1,
        attribution: 1,
        location: 1,
        visitor: 1,
        metrics: 1,
      })
      .lean();

    const visitorMap = new Map();
    const sessionIdToVisitorKey = new Map();
    const rfidToVisitorKey = new Map();

    for (const session of sessions) {
      const rfid = normalizeText(session?.rfid).toUpperCase();
      const sessionId = normalizeText(session?.sessionId).toUpperCase();
      if (!rfid) {
        continue;
      }
      const visitorKey = rfid || (sessionId ? `session:${sessionId}` : "");
      if (!visitorKey) {
        continue;
      }
      const summary = initVisitorSummary(session);
      if (!isTrafficGroupMatch(summary.trafficType, filters.trafficGroup)) {
        continue;
      }

      if (!visitorMap.has(visitorKey)) {
        visitorMap.set(visitorKey, summary);
      } else {
        const existing = visitorMap.get(visitorKey);
        existing.pagesViewed += Math.max(0, Number(session?.metrics?.pageViews) || 0);
        if (sessionId) {
          existing.sessionIds.add(sessionId);
        }
        visitorMap.set(visitorKey, existing);
      }

      if (sessionId) {
        sessionIdToVisitorKey.set(sessionId, visitorKey);
      }
      if (rfid) {
        rfidToVisitorKey.set(rfid, visitorKey);
      }
    }

    const sessionIdList = [...sessionIdToVisitorKey.keys()];
    const rfidList = [...rfidToVisitorKey.keys()];

    const eventQuery = {
      eventAt: { $gte: fromDate, $lte: toDate },
      $or: [],
    };
    if (sessionIdList.length > 0) {
      eventQuery.$or.push({ sessionId: { $in: sessionIdList } });
    }
    if (rfidList.length > 0) {
      eventQuery.$or.push({ rfid: { $in: rfidList } });
    }

    const events =
      eventQuery.$or.length > 0
        ? await VisitorEvent.find(eventQuery)
            .select({
              rfid: 1,
              sessionId: 1,
              eventType: 1,
              eventAt: 1,
              pagePath: 1,
            })
            .lean()
        : [];

    const leads = await CrmLead.find(leadMatch)
      .select({
        rfid: 1,
        source: 1,
        leadQuality: 1,
        leadStatus: 1,
        conversion: 1,
        createdAt: 1,
        updatedAt: 1,
      })
      .lean();

    const trackedActionEvents = new Set([
      "whatsapp_click",
      "video_call_click",
      "form_submit",
      "add_to_cart",
      "order_created",
      "sales_qualified",
      "buy_click",
    ]);
    const pageEvents = new Set([
      "page_view",
      "product_view",
      "category_view",
      "city_page_view",
      "cart_view",
      "checkout_view",
    ]);

    const sessionMetricsMap = new Map();
    for (const event of events) {
      const sessionId = normalizeText(event?.sessionId).toUpperCase();
      const rfid = normalizeText(event?.rfid).toUpperCase();
      const normalizedEventType = mapEventType(event?.eventType);
      const visitorKey = sessionIdToVisitorKey.get(sessionId) || rfidToVisitorKey.get(rfid);
      if (!visitorKey || !visitorMap.has(visitorKey)) {
        continue;
      }

      const visitor = visitorMap.get(visitorKey);
      if (normalizedEventType === "product_view") {
        visitor.hasProductView = true;
      }
      if (normalizedEventType === "whatsapp_click") {
        visitor.hasWhatsappClick = true;
      }
      if (normalizedEventType === "form_submit") {
        visitor.hasFormSubmit = true;
      }
      if (normalizedEventType === "sales_qualified") {
        visitor.hasQualified = true;
      }
      if (normalizedEventType === "order_created") {
        visitor.hasQualified = true;
        visitor.hasConverted = true;
      }
      if (trackedActionEvents.has(normalizedEventType)) {
        visitor.actions.add(normalizedEventType);
      }
      visitorMap.set(visitorKey, visitor);

      if (!sessionId) {
        continue;
      }
      if (!sessionMetricsMap.has(sessionId)) {
        sessionMetricsMap.set(sessionId, {
          pages: new Set(),
          actions: new Set(),
        });
      }
      const bucket = sessionMetricsMap.get(sessionId);
      if (pageEvents.has(normalizedEventType) && normalizeText(event?.pagePath)) {
        bucket.pages.add(normalizeText(event.pagePath));
      }
      if (trackedActionEvents.has(normalizedEventType)) {
        bucket.actions.add(normalizedEventType);
      }
      sessionMetricsMap.set(sessionId, bucket);
    }

    for (const lead of leads) {
      const rfid = normalizeText(lead?.rfid).toUpperCase();
      const visitorKey = rfidToVisitorKey.get(rfid);
      if (!visitorKey || !visitorMap.has(visitorKey)) {
        continue;
      }

      const leadSource = toLower(lead?.source);
      if (leadSource !== "form" && leadSource !== "whatsapp") {
        continue;
      }

      const visitor = visitorMap.get(visitorKey);
      const leadSnapshot = buildLeadSnapshot(lead, { quality: "fresh", status: "new" });

      if (leadSource === "form") {
        visitor.hasFormLeadRecord = true;
        visitor.latestFormLead = pickLatestSnapshot(visitor.latestFormLead, leadSnapshot);
      }
      if (leadSource === "whatsapp") {
        visitor.hasWhatsappMappedRecord = true;
        visitor.latestWhatsappLead = pickLatestSnapshot(visitor.latestWhatsappLead, leadSnapshot);
      }

      visitor.latestUnifiedLead = pickLatestSnapshot(visitor.latestUnifiedLead, leadSnapshot);

      const isConverted = Boolean(
        lead?.conversion?.isConverted ||
          normalizeText(lead?.conversion?.orderNumber) ||
          toLower(lead?.conversion?.conversionType) === "order",
      );
      const isQualified = Boolean(isConverted || isSalesQualifiedLeadStatus(lead?.leadStatus));

      if (isQualified) {
        visitor.hasQualified = true;
      }
      if (isConverted) {
        visitor.hasConverted = true;
      }

      visitorMap.set(visitorKey, visitor);
    }

    const visitors = [...visitorMap.values()];
    const totalVisitors = visitors.length;

    const trafficAttributionMap = new Map();
    const campaignMap = new Map();
    const keywordMap = new Map();
    const locationMap = new Map();
    const actionSegmentationMap = new Map();
    const sourceDistributionMap = new Map();
    const filterOptionSets = {
      source: new Set(),
      campaign: new Set(),
      keyword: new Set(),
      location: new Set(),
      device: new Set(),
    };
    const qualityDistributionMaps = {
      total: new Map(),
      form: new Map(),
      whatsapp: new Map(),
    };
    const statusDistributionMaps = {
      total: new Map(),
      form: new Map(),
      whatsapp: new Map(),
    };

    for (const visitor of visitors) {
      visitor.hasFormLead = visitor.hasFormSubmit || visitor.hasFormLeadRecord;
      visitor.hasWhatsappMapped = visitor.hasWhatsappMappedRecord;
      visitor.hasUnifiedLead = visitor.hasFormLead || visitor.hasWhatsappMapped;
      visitor.formLeadCount = visitor.hasFormLead ? 1 : 0;
      visitor.whatsappLeadCount = visitor.hasWhatsappMapped ? 1 : 0;
      visitor.leadCount = visitor.hasUnifiedLead ? 1 : 0;
      visitor.hasQualified = Boolean(visitor.hasQualified || visitor.hasConverted);
      visitor.hasWhatsappUnmapped = Boolean(visitor.hasWhatsappClick && !visitor.hasWhatsappMapped);
      visitor.hasAction = Boolean(visitor.hasFormLead || visitor.hasWhatsappClick || visitor.hasWhatsappMapped);

      const totalLeadSnapshot =
        visitor.latestUnifiedLead ||
        (visitor.hasUnifiedLead ? buildLeadSnapshot(null, { quality: "fresh", status: "new" }) : null);
      const formLeadSnapshot =
        visitor.latestFormLead ||
        (visitor.hasFormLead ? buildLeadSnapshot(null, { quality: "fresh", status: "new" }) : null);
      const whatsappLeadSnapshot =
        visitor.latestWhatsappLead ||
        (visitor.hasWhatsappMapped ? buildLeadSnapshot(null, { quality: "fresh", status: "new" }) : null);

      if (totalLeadSnapshot) {
        incrementValueMap(qualityDistributionMaps.total, totalLeadSnapshot.quality);
        incrementValueMap(statusDistributionMaps.total, totalLeadSnapshot.status);
      }
      if (formLeadSnapshot) {
        incrementValueMap(qualityDistributionMaps.form, formLeadSnapshot.quality);
        incrementValueMap(statusDistributionMaps.form, formLeadSnapshot.status);
      }
      if (whatsappLeadSnapshot) {
        incrementValueMap(qualityDistributionMaps.whatsapp, whatsappLeadSnapshot.quality);
        incrementValueMap(statusDistributionMaps.whatsapp, whatsappLeadSnapshot.status);
      }

      const source = visitor.source || "direct";
      const campaign = visitor.campaign || "-";
      const keyword = visitor.keyword || "-";
      const location = visitor.location || "Unknown";
      const device = visitor.device || "unknown";

      incrementMapCounter(sourceDistributionMap, source, "visitors");
      filterOptionSets.source.add(source);
      if (campaign && campaign !== "-") {
        filterOptionSets.campaign.add(campaign);
      }
      if (keyword && keyword !== "-") {
        filterOptionSets.keyword.add(keyword);
      }
      if (location) {
        filterOptionSets.location.add(location);
      }
      if (device) {
        filterOptionSets.device.add(device);
      }

      const trafficKey = `${source}||${keyword}`;
      if (!trafficAttributionMap.has(trafficKey)) {
        trafficAttributionMap.set(trafficKey, {
          source,
          keyword,
          visitors: 0,
          whatsappClicks: 0,
          totalLeads: 0,
          formLeads: 0,
          whatsappLeads: 0,
          qualified: 0,
          converted: 0,
        });
      }
      const trafficRow = trafficAttributionMap.get(trafficKey);
      trafficRow.visitors += 1;
      trafficRow.whatsappClicks += visitor.hasWhatsappClick ? 1 : 0;
      trafficRow.totalLeads += visitor.leadCount;
      trafficRow.formLeads += visitor.formLeadCount;
      trafficRow.whatsappLeads += visitor.whatsappLeadCount;
      trafficRow.qualified += visitor.hasQualified ? 1 : 0;
      trafficRow.converted += visitor.hasConverted ? 1 : 0;
      trafficAttributionMap.set(trafficKey, trafficRow);

      if (!campaignMap.has(campaign)) {
        campaignMap.set(campaign, {
          campaign,
          visitors: 0,
          productViews: 0,
          whatsappClicks: 0,
          totalLeads: 0,
          formLeads: 0,
          whatsappLeads: 0,
          qualified: 0,
          converted: 0,
        });
      }
      const campaignRow = campaignMap.get(campaign);
      campaignRow.visitors += 1;
      campaignRow.productViews += visitor.hasProductView ? 1 : 0;
      campaignRow.whatsappClicks += visitor.hasWhatsappClick ? 1 : 0;
      campaignRow.totalLeads += visitor.leadCount;
      campaignRow.formLeads += visitor.formLeadCount;
      campaignRow.whatsappLeads += visitor.whatsappLeadCount;
      campaignRow.qualified += visitor.hasQualified ? 1 : 0;
      campaignRow.converted += visitor.hasConverted ? 1 : 0;
      campaignMap.set(campaign, campaignRow);

      if (!keywordMap.has(keyword)) {
        keywordMap.set(keyword, {
          keyword,
          visitors: 0,
          whatsappClicks: 0,
          totalLeads: 0,
          formLeads: 0,
          whatsappLeads: 0,
          qualified: 0,
          converted: 0,
        });
      }
      const keywordRow = keywordMap.get(keyword);
      keywordRow.visitors += 1;
      keywordRow.whatsappClicks += visitor.hasWhatsappClick ? 1 : 0;
      keywordRow.totalLeads += visitor.leadCount;
      keywordRow.formLeads += visitor.formLeadCount;
      keywordRow.whatsappLeads += visitor.whatsappLeadCount;
      keywordRow.qualified += visitor.hasQualified ? 1 : 0;
      keywordRow.converted += visitor.hasConverted ? 1 : 0;
      keywordMap.set(keyword, keywordRow);

      if (!locationMap.has(location)) {
        locationMap.set(location, {
          location,
          visitors: 0,
          whatsappClicks: 0,
          totalLeads: 0,
          formLeads: 0,
          whatsappLeads: 0,
          qualified: 0,
          converted: 0,
        });
      }
      const locationRow = locationMap.get(location);
      locationRow.visitors += 1;
      locationRow.whatsappClicks += visitor.hasWhatsappClick ? 1 : 0;
      locationRow.totalLeads += visitor.leadCount;
      locationRow.formLeads += visitor.formLeadCount;
      locationRow.whatsappLeads += visitor.whatsappLeadCount;
      locationRow.qualified += visitor.hasQualified ? 1 : 0;
      locationRow.converted += visitor.hasConverted ? 1 : 0;
      locationMap.set(location, locationRow);

      const actionKey = `${source}||${keyword}`;
      if (!actionSegmentationMap.has(actionKey)) {
        actionSegmentationMap.set(actionKey, {
          source,
          keyword,
          visitors: 0,
          withAction: 0,
          noAction: 0,
          whatsappUnmapped: 0,
        });
      }
      const actionRow = actionSegmentationMap.get(actionKey);
      actionRow.visitors += 1;
      actionRow.withAction += visitor.hasAction ? 1 : 0;
      actionRow.noAction += visitor.hasAction ? 0 : 1;
      actionRow.whatsappUnmapped += visitor.hasWhatsappUnmapped ? 1 : 0;
      actionSegmentationMap.set(actionKey, actionRow);
    }

    const totalLeadCount = visitors.filter((item) => item.hasUnifiedLead).length;
    const formLeadCount = visitors.filter((item) => item.hasFormLead).length;
    const whatsappMappedCount = visitors.filter((item) => item.hasWhatsappMapped).length;
    const whatsappClicksCount = visitors.filter((item) => item.hasWhatsappClick).length;
    const whatsappUnmappedCount = visitors.filter((item) => item.hasWhatsappUnmapped).length;
    const qualifiedCount = visitors.filter((item) => item.hasQualified).length;
    const convertedCount = visitors.filter((item) => item.hasConverted).length;
    const withAction = visitors.filter((item) => item.hasAction).length;
    const noAction = Math.max(0, totalVisitors - withAction);

    const trafficAttributionRows = [...trafficAttributionMap.values()]
      .map((row) => ({
        ...row,
        leadConversionRate: toPercentage(row.totalLeads, row.visitors),
        formConversionRate: toPercentage(row.formLeads, row.visitors),
        whatsappConversionRate: toPercentage(row.whatsappLeads, row.whatsappClicks),
      }))
      .sort((a, b) => b.totalLeads - a.totalLeads || b.visitors - a.visitors);
    const campaignRows = [...campaignMap.values()]
      .map((row) => ({
        ...row,
        leadConversionRate: toPercentage(row.totalLeads, row.visitors),
        formConversionRate: toPercentage(row.formLeads, row.visitors),
        whatsappConversionRate: toPercentage(row.whatsappLeads, row.whatsappClicks),
      }))
      .sort((a, b) => b.totalLeads - a.totalLeads || b.visitors - a.visitors);
    const keywordRows = [...keywordMap.values()]
      .map((row) => ({
        ...row,
        leadConversionRate: toPercentage(row.totalLeads, row.visitors),
        formConversionRate: toPercentage(row.formLeads, row.visitors),
        whatsappConversionRate: toPercentage(row.whatsappLeads, row.whatsappClicks),
      }))
      .sort((a, b) => b.totalLeads - a.totalLeads || b.visitors - a.visitors);
    const locationRows = [...locationMap.values()]
      .map((row) => ({
        ...row,
        conversionRate: toPercentage(row.totalLeads, row.visitors),
        formConversionRate: toPercentage(row.formLeads, row.visitors),
        whatsappConversionRate: toPercentage(row.whatsappLeads, row.whatsappClicks),
      }))
      .sort((a, b) => b.totalLeads - a.totalLeads || b.visitors - a.visitors);
    const actionSegmentationRows = [...actionSegmentationMap.values()].sort(
      (a, b) => b.noAction - a.noAction || b.whatsappUnmapped - a.whatsappUnmapped,
    );

    const qualityKeys = sortLeadQualityKeys([
      ...new Set([
        ...qualityDistributionMaps.total.keys(),
        ...qualityDistributionMaps.form.keys(),
        ...qualityDistributionMaps.whatsapp.keys(),
      ]),
    ]);
    const statusKeys = sortLeadStatusKeys([
      ...new Set([
        ...statusDistributionMaps.total.keys(),
        ...statusDistributionMaps.form.keys(),
        ...statusDistributionMaps.whatsapp.keys(),
      ]),
    ]);

    const qualityDistribution = {
      total: qualityKeys.map((key) => ({
        key,
        label: formatLeadQualityLabel(key),
        value: Number(qualityDistributionMaps.total.get(key)) || 0,
      })),
      form: qualityKeys.map((key) => ({
        key,
        label: formatLeadQualityLabel(key),
        value: Number(qualityDistributionMaps.form.get(key)) || 0,
      })),
      whatsapp: qualityKeys.map((key) => ({
        key,
        label: formatLeadQualityLabel(key),
        value: Number(qualityDistributionMaps.whatsapp.get(key)) || 0,
      })),
    };
    const statusDistribution = {
      total: statusKeys.map((key) => ({
        key,
        label: formatLeadStatusLabel(key),
        value: Number(statusDistributionMaps.total.get(key)) || 0,
      })),
      form: statusKeys.map((key) => ({
        key,
        label: formatLeadStatusLabel(key),
        value: Number(statusDistributionMaps.form.get(key)) || 0,
      })),
      whatsapp: statusKeys.map((key) => ({
        key,
        label: formatLeadStatusLabel(key),
        value: Number(statusDistributionMaps.whatsapp.get(key)) || 0,
      })),
    };

    const paidVsUnpaidTraffic = aggregatePaidUnpaidTraffic(visitors);
    const funnel = {
      visitors: totalVisitors,
      productView: visitors.filter((item) => item.hasProductView).length,
      whatsappClick: whatsappClicksCount,
      formSubmit: formLeadCount,
      whatsappMapped: whatsappMappedCount,
      lead: totalLeadCount,
      qualified: qualifiedCount,
      converted: convertedCount,
    };

    const liveThresholdMs = Date.now() - LIVE_WINDOW_MS;

    function toSessionRow(session) {
      const sessionId = normalizeText(session?.sessionId).toUpperCase();
      const visitorKey =
        sessionIdToVisitorKey.get(sessionId) ||
        rfidToVisitorKey.get(normalizeText(session?.rfid).toUpperCase());
      const visitor = visitorMap.get(visitorKey);
      if (!visitor) {
        return null;
      }
      const sessionMetrics = sessionMetricsMap.get(sessionId);
      const lastSeenAtIso = session?.lastSeenAt ? new Date(session.lastSeenAt).toISOString() : "";
      const lastSeenAtMs = lastSeenAtIso ? new Date(lastSeenAtIso).getTime() : 0;

      return {
        sessionId,
        rfid: normalizeText(session?.rfid).toUpperCase(),
        source: visitor.source,
        keyword: visitor.keyword,
        campaign: visitor.campaign,
        location: visitor.location,
        device: visitor.device,
        pagesViewed: sessionMetrics ? sessionMetrics.pages.size : Math.max(0, Number(session?.metrics?.pageViews) || 0),
        actions: sessionMetrics ? sessionMetrics.actions.size : 0,
        leads: visitor.leadCount,
        formLeads: visitor.formLeadCount,
        whatsappLeads: visitor.whatsappLeadCount,
        lastSeenAt: lastSeenAtIso,
        isLive: Boolean(lastSeenAtMs && lastSeenAtMs >= liveThresholdMs),
      };
    }

    const allSessionRows = sessions.map(toSessionRow).filter(Boolean);
    const totalSessions = allSessionRows.length;
    const sessionRows = allSessionRows.slice(offset, offset + limit);
    const liveSessions = await VisitorSession.find(liveSessionMatch)
      .sort({ lastSeenAt: -1 })
      .select({
        sessionId: 1,
        rfid: 1,
        lastSeenAt: 1,
        firstSeenAt: 1,
        attribution: 1,
        location: 1,
        visitor: 1,
        metrics: 1,
      })
      .lean();
    const liveRows = liveSessions
      .map(toSessionRow)
      .filter((row) => row && row.isLive);
    const liveVisitorCount = new Set(
      liveRows.map((row) => row.rfid || `session:${row.sessionId}`).filter(Boolean),
    ).size;

    const liveBySourceMap = new Map();
    const liveByLocationMap = new Map();
    liveRows.forEach((row) => {
      incrementMapCounter(liveBySourceMap, row.source || "direct", "count");
      incrementMapCounter(liveByLocationMap, row.location || "Unknown", "count");
    });

    const liveBySource = [...liveBySourceMap.entries()]
      .map(([source, item]) => ({
        source,
        count: Number(item?.count) || 0,
      }))
      .sort((a, b) => b.count - a.count);

    const liveByLocation = [...liveByLocationMap.entries()]
      .map(([location, item]) => ({
        location,
        count: Number(item?.count) || 0,
      }))
      .sort((a, b) => b.count - a.count);

    const trafficSourceDistribution = [...sourceDistributionMap.entries()]
      .map(([source, item]) => ({
        source,
        visitors: Number(item?.visitors) || 0,
        percentage: toPercentage(Number(item?.visitors) || 0, totalVisitors || 1),
      }))
      .sort((a, b) => b.visitors - a.visitors);

    return NextResponse.json(
      {
        success: true,
        range,
        fromDate: fromDate.toISOString(),
        toDate: toDate.toISOString(),
        filters,
        filterOptions: {
          source: toSortedValues(filterOptionSets.source),
          campaign: toSortedValues(filterOptionSets.campaign),
          keyword: toSortedValues(filterOptionSets.keyword),
          location: toSortedValues(filterOptionSets.location),
          device: toSortedValues(filterOptionSets.device),
        },
        summary: {
          visitors: totalVisitors,
          sessions: totalSessions,
          liveUsers: liveVisitorCount,
          leads: totalLeadCount,
          totalLeads: totalLeadCount,
          formLeads: formLeadCount,
          whatsappLeads: whatsappMappedCount,
          whatsappClicks: whatsappClicksCount,
          whatsappMapped: whatsappMappedCount,
          whatsappUnmapped: whatsappUnmappedCount,
          noActionVisitors: noAction,
          conversionRate: toPercentage(totalLeadCount, totalVisitors),
        },
        advancedMetrics: {
          leadConversionRate: toPercentage(totalLeadCount, totalVisitors),
          whatsappConversionRate: toPercentage(whatsappMappedCount, whatsappClicksCount),
          formConversionRate: toPercentage(formLeadCount, totalVisitors),
        },
        leadSegments: {
          total: { key: "total", label: "Total Leads", count: totalLeadCount },
          form: { key: "form", label: "Form Leads", count: formLeadCount },
          whatsapp: { key: "whatsapp", label: "WhatsApp Leads", count: whatsappMappedCount },
        },
        paidVsUnpaidTraffic,
        liveUsers: {
          windowMinutes: 15,
          total: liveVisitorCount,
          sessions: liveRows.length,
          rows: liveRows.slice(0, 50),
          bySource: liveBySource,
          byLocation: liveByLocation,
        },
        trafficAttribution: {
          rows: trafficAttributionRows,
        },
        campaignAnalytics: {
          rows: campaignRows,
        },
        keywordAnalytics: {
          rows: keywordRows,
        },
        locationAnalytics: {
          rows: locationRows,
        },
        actionSegmentation: {
          rows: actionSegmentationRows,
          withAction,
          noAction,
        },
        noConversionVisitors: {
          rows: actionSegmentationRows,
          withAction,
          noAction,
        },
        qualityDistribution,
        statusDistribution,
        leadAttribution: {
          rows: trafficAttributionRows,
        },
        leadStatusAttribution: {
          statuses: statusKeys.map((statusKey) => ({
            key: statusKey,
            label: formatLeadStatusLabel(statusKey),
          })),
          rows: [],
        },
        conversionFunnel: funnel,
        charts: {
          trafficSourceDistribution,
          campaignPerformance: campaignRows.map((item) => ({
            campaign: item.campaign,
            totalLeads: item.totalLeads,
            formLeads: item.formLeads,
            whatsappLeads: item.whatsappLeads,
            leadConversionRate: item.leadConversionRate,
            formConversionRate: item.formConversionRate,
            whatsappConversionRate: item.whatsappConversionRate,
          })),
          keywordPerformance: keywordRows.map((item) => ({
            keyword: item.keyword,
            totalLeads: item.totalLeads,
            formLeads: item.formLeads,
            whatsappLeads: item.whatsappLeads,
            leadConversionRate: item.leadConversionRate,
            formConversionRate: item.formConversionRate,
            whatsappConversionRate: item.whatsappConversionRate,
          })),
          locationPerformance: locationRows.map((item) => ({
            location: item.location,
            totalLeads: item.totalLeads,
            formLeads: item.formLeads,
            whatsappLeads: item.whatsappLeads,
            conversionRate: item.conversionRate,
          })),
          conversionFunnel: funnel,
          leadQualityDistribution: qualityDistribution,
          leadStatusDistribution: statusDistribution,
          actionDistribution: [
            { label: "With Action", value: withAction },
            { label: "No Action", value: noAction },
          ],
        },
        sessionExplorer: {
          page,
          limit,
          total: totalSessions,
          totalPages: Math.max(1, Math.ceil(totalSessions / limit)),
          rows: sessionRows,
        },
      },
      { status: 200 },
    );
  } catch (error) {
    return handleDatabaseError(error, "Failed to load Visitor CRM analytics.");
  }
}
