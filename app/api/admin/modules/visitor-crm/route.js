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
    hasVideoCallClick: false,
    hasWhatsappClick: false,
    hasFormSubmit: false,
    hasAddToCart: false,
    hasSalesQualified: false,
    hasOrder: false,
    leadCount: 0,
    hotLeadCount: 0,
    warmLeadCount: 0,
    coldLeadCount: 0,
    spamLeadCount: 0,
    statusCounts: {},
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
        existing.sessionIds.add(sessionId);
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
        leadQuality: 1,
        leadStatus: 1,
        conversion: 1,
      })
      .lean();
    const mappedWhatsappRfids = new Set(
      (
        rfidList.length > 0
          ? await CrmLead.distinct("rfid", {
              source: "whatsapp",
              rfid: { $in: rfidList },
            })
          : []
      )
        .map((rfid) => normalizeText(rfid).toUpperCase())
        .filter(Boolean),
    );
    const leadStatusDistributionMap = new Map();

    const actionEvents = new Set([
      "whatsapp_click",
      "video_call_click",
      "form_submit",
      "add_to_cart",
      "order_created",
      "sales_qualified",
      "buy_click",
    ]);
    const pageEvents = new Set(["page_view", "product_view", "category_view", "city_page_view", "cart_view", "checkout_view"]);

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
      if (normalizedEventType === "video_call_click") {
        visitor.hasVideoCallClick = true;
      }
      if (normalizedEventType === "whatsapp_click") {
        visitor.hasWhatsappClick = true;
      }
      if (normalizedEventType === "form_submit") {
        visitor.hasFormSubmit = true;
      }
      if (normalizedEventType === "add_to_cart") {
        visitor.hasAddToCart = true;
      }
      if (normalizedEventType === "order_created" || normalizedEventType === "sales_qualified") {
        visitor.hasSalesQualified = true;
        visitor.hasOrder = true;
      }
      if (actionEvents.has(normalizedEventType)) {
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
      if (actionEvents.has(normalizedEventType)) {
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
      const visitor = visitorMap.get(visitorKey);
      visitor.leadCount += 1;

      const quality = toLower(lead?.leadQuality) || "warm";
      if (quality === "hot") {
        visitor.hotLeadCount += 1;
      } else if (quality === "cold") {
        visitor.coldLeadCount += 1;
      } else if (quality === "spam") {
        visitor.spamLeadCount += 1;
      } else {
        visitor.warmLeadCount += 1;
      }
      const leadStatus = normalizeLeadStatus(lead?.leadStatus);
      visitor.statusCounts[leadStatus] = (Number(visitor.statusCounts?.[leadStatus]) || 0) + 1;
      leadStatusDistributionMap.set(
        leadStatus,
        (Number(leadStatusDistributionMap.get(leadStatus)) || 0) + 1,
      );

      const salesQualified = Boolean(
        lead?.conversion?.isConverted ||
          isSalesQualifiedLeadStatus(lead?.leadStatus) ||
          normalizeText(lead?.conversion?.orderNumber),
      );
      if (salesQualified) {
        visitor.hasSalesQualified = true;
        visitor.hasOrder = true;
      }
      visitorMap.set(visitorKey, visitor);
    }

    const visitors = [...visitorMap.values()];
    const totalVisitors = visitors.length;

    const trafficAttributionMap = new Map();
    const campaignMap = new Map();
    const keywordMap = new Map();
    const locationMap = new Map();
    const noConversionMap = new Map();
    const leadAttributionMap = new Map();
    const leadStatusAttributionMap = new Map();
    const sourceDistributionMap = new Map();
    const leadQualityDistribution = { hot: 0, warm: 0, cold: 0, spam: 0 };
    const leadStatusKeySet = new Set();
    const filterOptionSets = {
      source: new Set(),
      campaign: new Set(),
      keyword: new Set(),
      location: new Set(),
      device: new Set(),
    };

    for (const visitor of visitors) {
      const source = visitor.source || "direct";
      const campaign = visitor.campaign || "-";
      const keyword = visitor.keyword || "-";
      const location = visitor.location || "Unknown";
      const device = visitor.device || "unknown";
      const actionCount = visitor.actions.size;
      const hasMeaningfulAction =
        visitor.hasVideoCallClick ||
        visitor.hasWhatsappClick ||
        visitor.hasFormSubmit ||
        visitor.hasAddToCart ||
        visitor.hasSalesQualified;
      const leadCount = visitor.leadCount;
      const hotLeadCount = visitor.hotLeadCount;
      const hasWhatsappMapped =
        Boolean(visitor.hasWhatsappClick) &&
        mappedWhatsappRfids.has(normalizeText(visitor.rfid).toUpperCase());
      const hasWhatsappUnmapped = Boolean(visitor.hasWhatsappClick) && !hasWhatsappMapped;
      Object.keys(visitor.statusCounts || {}).forEach((statusKey) => {
        leadStatusKeySet.add(normalizeLeadStatus(statusKey));
      });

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
          whatsappClick: 0,
          whatsappMapped: 0,
          formSubmit: 0,
          leads: 0,
          hotLeads: 0,
        });
      }
      const trafficRow = trafficAttributionMap.get(trafficKey);
      trafficRow.visitors += 1;
      trafficRow.whatsappClick += visitor.hasWhatsappClick ? 1 : 0;
      trafficRow.whatsappMapped += hasWhatsappMapped ? 1 : 0;
      trafficRow.formSubmit += visitor.hasFormSubmit ? 1 : 0;
      trafficRow.leads += leadCount;
      trafficRow.hotLeads += hotLeadCount;
      trafficAttributionMap.set(trafficKey, trafficRow);

      if (!campaignMap.has(campaign)) {
        campaignMap.set(campaign, {
          campaign,
          visitors: 0,
          productViews: 0,
          whatsappClicks: 0,
          whatsappMapped: 0,
          formSubmissions: 0,
          leads: 0,
          hotLeads: 0,
          conversionRate: 0,
        });
      }
      const campaignRow = campaignMap.get(campaign);
      campaignRow.visitors += 1;
      campaignRow.productViews += visitor.hasProductView ? 1 : 0;
      campaignRow.whatsappClicks += visitor.hasWhatsappClick ? 1 : 0;
      campaignRow.whatsappMapped += hasWhatsappMapped ? 1 : 0;
      campaignRow.formSubmissions += visitor.hasFormSubmit ? 1 : 0;
      campaignRow.leads += leadCount;
      campaignRow.hotLeads += hotLeadCount;
      campaignMap.set(campaign, campaignRow);

      if (!keywordMap.has(keyword)) {
        keywordMap.set(keyword, {
          keyword,
          visitors: 0,
          whatsappClicks: 0,
          whatsappMapped: 0,
          formSubmissions: 0,
          leads: 0,
          hotLeads: 0,
          conversionRate: 0,
        });
      }
      const keywordRow = keywordMap.get(keyword);
      keywordRow.visitors += 1;
      keywordRow.whatsappClicks += visitor.hasWhatsappClick ? 1 : 0;
      keywordRow.whatsappMapped += hasWhatsappMapped ? 1 : 0;
      keywordRow.formSubmissions += visitor.hasFormSubmit ? 1 : 0;
      keywordRow.leads += leadCount;
      keywordRow.hotLeads += hotLeadCount;
      keywordMap.set(keyword, keywordRow);

      if (!locationMap.has(location)) {
        locationMap.set(location, {
          location,
          visitors: 0,
          whatsappClicks: 0,
          whatsappMapped: 0,
          leads: 0,
          hotLeads: 0,
          conversionRate: 0,
        });
      }
      const locationRow = locationMap.get(location);
      locationRow.visitors += 1;
      locationRow.whatsappClicks += visitor.hasWhatsappClick ? 1 : 0;
      locationRow.whatsappMapped += hasWhatsappMapped ? 1 : 0;
      locationRow.leads += leadCount;
      locationRow.hotLeads += hotLeadCount;
      locationMap.set(location, locationRow);

      const noConversionKey = `${source}||${keyword}`;
      if (!noConversionMap.has(noConversionKey)) {
        noConversionMap.set(noConversionKey, {
          source,
          keyword,
          visitors: 0,
          noActionVisitors: 0,
        });
      }
      const noConversionRow = noConversionMap.get(noConversionKey);
      noConversionRow.visitors += 1;
      noConversionRow.noActionVisitors += hasMeaningfulAction ? 0 : 1;
      noConversionMap.set(noConversionKey, noConversionRow);

      if (!leadAttributionMap.has(source)) {
        leadAttributionMap.set(source, {
          source,
          visitors: 0,
          leads: 0,
          hot: 0,
          warm: 0,
          cold: 0,
          spam: 0,
        });
      }
      const sourceLeadRow = leadAttributionMap.get(source);
      sourceLeadRow.visitors += 1;
      sourceLeadRow.leads += leadCount;
      sourceLeadRow.hot += visitor.hotLeadCount;
      sourceLeadRow.warm += visitor.warmLeadCount;
      sourceLeadRow.cold += visitor.coldLeadCount;
      sourceLeadRow.spam += visitor.spamLeadCount;
      leadAttributionMap.set(source, sourceLeadRow);

      if (!leadStatusAttributionMap.has(source)) {
        leadStatusAttributionMap.set(source, {
          source,
          visitors: 0,
          leads: 0,
          statusCounts: {},
        });
      }
      const sourceStatusLeadRow = leadStatusAttributionMap.get(source);
      sourceStatusLeadRow.visitors += 1;
      sourceStatusLeadRow.leads += leadCount;
      Object.entries(visitor.statusCounts || {}).forEach(([statusKey, count]) => {
        const safeStatusKey = normalizeLeadStatus(statusKey);
        const safeCount = Math.max(0, Number(count) || 0);
        if (!safeStatusKey || safeCount <= 0) {
          return;
        }
        sourceStatusLeadRow.statusCounts[safeStatusKey] =
          (Number(sourceStatusLeadRow.statusCounts?.[safeStatusKey]) || 0) + safeCount;
      });
      leadStatusAttributionMap.set(source, sourceStatusLeadRow);

      leadQualityDistribution.hot += visitor.hotLeadCount;
      leadQualityDistribution.warm += visitor.warmLeadCount;
      leadQualityDistribution.cold += visitor.coldLeadCount;
      leadQualityDistribution.spam += visitor.spamLeadCount;
      visitor.actionCount = actionCount;
      visitor.hasMeaningfulAction = hasMeaningfulAction;
      visitor.hasWhatsappMapped = hasWhatsappMapped;
      visitor.hasWhatsappUnmapped = hasWhatsappUnmapped;
    }

    const trafficAttributionRows = [...trafficAttributionMap.values()].sort(
      (a, b) => b.visitors - a.visitors,
    );
    const campaignRows = [...campaignMap.values()]
      .map((row) => ({
        ...row,
        conversionRate: toPercentage(row.leads, row.visitors),
      }))
      .sort((a, b) => b.leads - a.leads);
    const keywordRows = [...keywordMap.values()]
      .map((row) => ({
        ...row,
        conversionRate: toPercentage(row.leads, row.visitors),
      }))
      .sort((a, b) => b.leads - a.leads);
    const locationRows = [...locationMap.values()]
      .map((row) => ({
        ...row,
        conversionRate: toPercentage(row.leads, row.visitors),
      }))
      .sort((a, b) => b.leads - a.leads);
    const noConversionRows = [...noConversionMap.values()].sort(
      (a, b) => b.noActionVisitors - a.noActionVisitors,
    );
    const leadAttributionRows = [...leadAttributionMap.values()].sort((a, b) => b.leads - a.leads);
    const leadStatusKeys = sortLeadStatusKeys(leadStatusKeySet.size > 0 ? [...leadStatusKeySet] : ["new"]);
    const leadStatusAttributionRows = [...leadStatusAttributionMap.values()]
      .map((row) => {
        const nextRow = {
          source: row.source,
          visitors: row.visitors,
          leads: row.leads,
        };
        leadStatusKeys.forEach((statusKey) => {
          nextRow[statusKey] = Number(row?.statusCounts?.[statusKey]) || 0;
        });
        return nextRow;
      })
      .sort((a, b) => b.leads - a.leads);
    const leadStatusDistribution = leadStatusKeys.map((statusKey) => ({
      label: formatLeadStatusLabel(statusKey),
      value: Number(leadStatusDistributionMap.get(statusKey)) || 0,
    }));
    const paidVsUnpaidTraffic = aggregatePaidUnpaidTraffic(visitors);
    const whatsappClicksCount = visitors.filter((item) => item.hasWhatsappClick).length;
    const whatsappMappedCount = visitors.filter((item) => item.hasWhatsappMapped).length;
    const whatsappUnmappedCount = Math.max(0, whatsappClicksCount - whatsappMappedCount);

    const funnel = {
      visitors: totalVisitors,
      productView: visitors.filter((item) => item.hasProductView).length,
      whatsappClick: whatsappClicksCount,
      whatsappMapped: whatsappMappedCount,
      whatsappUnmapped: whatsappUnmappedCount,
      lead: visitors.filter((item) => item.leadCount > 0).length,
      hotLead: visitors.filter((item) => item.hotLeadCount > 0).length,
      salesQualified: visitors.filter((item) => item.hasSalesQualified).length,
      order: visitors.filter((item) => item.hasSalesQualified).length,
    };

    const withAction = visitors.filter((item) => item.hasMeaningfulAction).length;
    const noAction = Math.max(0, totalVisitors - withAction);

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
          leads: leadAttributionRows.reduce((sum, row) => sum + (Number(row?.leads) || 0), 0),
          hotLeads: leadAttributionRows.reduce((sum, row) => sum + (Number(row?.hot) || 0), 0),
          whatsappClicks: whatsappClicksCount,
          whatsappMapped: whatsappMappedCount,
          whatsappUnmapped: whatsappUnmappedCount,
          noActionVisitors: noAction,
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
        noConversionVisitors: {
          rows: noConversionRows,
          withAction,
          noAction,
        },
        leadAttribution: {
          rows: leadAttributionRows,
        },
        leadStatusAttribution: {
          statuses: leadStatusKeys.map((statusKey) => ({
            key: statusKey,
            label: formatLeadStatusLabel(statusKey),
          })),
          rows: leadStatusAttributionRows,
        },
        conversionFunnel: funnel,
        charts: {
          trafficSourceDistribution,
          campaignPerformance: campaignRows.map((item) => ({
            campaign: item.campaign,
            leads: item.leads,
            conversionRate: item.conversionRate,
          })),
          keywordPerformance: keywordRows.map((item) => ({
            keyword: item.keyword,
            leads: item.leads,
            conversionRate: item.conversionRate,
          })),
          locationPerformance: locationRows.map((item) => ({
            location: item.location,
            leads: item.leads,
          })),
          conversionFunnel: funnel,
          leadQualityDistribution: [
            { label: "Hot", value: leadQualityDistribution.hot },
            { label: "Warm", value: leadQualityDistribution.warm },
            { label: "Cold", value: leadQualityDistribution.cold },
            { label: "Spam", value: leadQualityDistribution.spam },
          ],
          leadStatusDistribution,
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
