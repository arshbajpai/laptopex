import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import VisitorEvent from "@/models/VisitorEvent";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessVisitorCrm } from "@/config/user-access";
import {
  listExcludedTrackingIps,
  normalizeIpAddress,
} from "@/utils/trackingIpExclusions";
import { normalizeTrafficTypeForAnalytics } from "@/utils/paidUnpaidTraffic";

const READ_PREFERENCE = "secondaryPreferred";
const LANDING_EVENT_TYPE = "landing_page_view";
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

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
  return Math.min(max, Math.max(min, Math.floor(parsed)));
}

function safeToIso(value) {
  if (!value) {
    return "";
  }
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "";
  }
  return parsed.toISOString();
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
    const fromDate = parseIsoDateInOffset(searchParams.get("from"), timezoneOffsetMinutes, false);
    const customToDate = parseIsoDateInOffset(searchParams.get("to"), timezoneOffsetMinutes, true);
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

function buildFilters(searchParams) {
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

function addRegexFilter(match, fieldPaths, value) {
  const regex = buildContainsRegex(value);
  if (!regex) {
    return;
  }
  match.$and = [
    ...(match.$and || []),
    {
      $or: fieldPaths.map((fieldPath) => ({ [fieldPath]: regex })),
    },
  ];
}

function buildLandingMatch(fromDate, toDate, filters, excludedIps = []) {
  const match = {
    eventType: LANDING_EVENT_TYPE,
    eventAt: { $gte: fromDate, $lte: toDate },
  };

  if (excludedIps.length > 0) {
    match["visitor.ipAddress"] = { $nin: excludedIps };
  }

  addRegexFilter(match, ["attribution.trafficSource", "attribution.utmSource", "attribution.sourceType"], filters.source);
  addRegexFilter(match, ["attribution.utmCampaign"], filters.campaign);
  addRegexFilter(match, ["attribution.utmTerm"], filters.keyword);
  addRegexFilter(match, ["location.city", "location.state", "location.country", "location.pincode"], filters.location);
  addRegexFilter(match, ["visitor.deviceType", "visitor.os", "visitor.browser"], filters.device);

  if (filters.trafficGroup === "paid") {
    match.$and = [
      ...(match.$and || []),
      {
        $or: [
          { "attribution.isPaid": true },
          { "attribution.trafficType": "paid" },
          { "attribution.sourceType": "paid" },
          { "attribution.utmMedium": { $in: ["cpc", "ppc", "paid", "ads"] } },
          { "attribution.utmCampaign": { $nin: ["", null] } },
        ],
      },
    ];
  }

  if (filters.trafficGroup === "unpaid") {
    match.$and = [
      ...(match.$and || []),
      {
        $nor: [
          { "attribution.isPaid": true },
          { "attribution.trafficType": "paid" },
          { "attribution.sourceType": "paid" },
          { "attribution.utmMedium": { $in: ["cpc", "ppc", "paid", "ads"] } },
          { "attribution.utmCampaign": { $nin: ["", null] } },
        ],
      },
    ];
  }

  return match;
}

function normalizeSourceLabel(attribution = {}) {
  return toLower(attribution?.trafficSource) || toLower(attribution?.utmSource) || "direct";
}

function normalizeTrafficType(attribution = {}) {
  if (attribution?.isPaid === true) {
    return "paid";
  }
  const direct = normalizeTrafficTypeForAnalytics(attribution?.trafficType, "");
  if (direct && direct !== "direct") {
    return direct;
  }
  const sourceType = normalizeTrafficTypeForAnalytics(attribution?.sourceType, "");
  if (sourceType && sourceType !== "direct") {
    return sourceType;
  }
  if (["cpc", "ppc", "paid", "ads"].includes(toLower(attribution?.utmMedium))) {
    return "paid";
  }
  if (normalizeText(attribution?.utmCampaign)) {
    return "paid";
  }
  return direct || "direct";
}

function buildLocationText(location = {}) {
  return (
    normalizeText(location?.city) ||
    normalizeText(location?.state) ||
    normalizeText(location?.country) ||
    normalizeText(location?.pincode) ||
    "Unknown"
  );
}

function normalizeDevice(visitor = {}) {
  return toLower(visitor?.deviceType) || toLower(visitor?.os) || toLower(visitor?.browser) || "unknown";
}

function toSortedValues(values = []) {
  return [...values]
    .filter((value) => normalizeText(value))
    .sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
}

function formatLandingRow(row = {}) {
  const first = row.first || {};
  const attribution = first.attribution || {};
  const location = first.location || {};
  const visitor = first.visitor || {};
  const pagePath = normalizeText(row?._id?.pagePath) || normalizeText(first.pagePath) || "/";
  const pageUrl = normalizeText(row?._id?.pageUrl) || normalizeText(first.pageUrl) || pagePath;
  const uniqueRfids = Array.isArray(row.rfids) ? row.rfids.filter(Boolean).length : 0;
  const uniqueSessions = Array.isArray(row.sessionIds) ? row.sessionIds.filter(Boolean).length : 0;

  return {
    pagePath,
    pageUrl,
    landingViews: Number(row.landingViews) || 0,
    uniqueVisitors: uniqueRfids || uniqueSessions || Number(row.landingViews) || 0,
    source: normalizeSourceLabel(attribution),
    campaign: toLower(attribution?.utmCampaign) || "-",
    keyword: toLower(attribution?.utmTerm) || "-",
    trafficType: normalizeTrafficType(attribution),
    location: buildLocationText(location),
    device: normalizeDevice(visitor),
    lastLandedAt: safeToIso(row.lastLandedAt),
  };
}

function handleDatabaseError(error) {
  console.error("[visitor-crm] landing analytics query failed", {
    message: error?.message || "",
    name: error?.name || "",
    stack: error?.stack || "",
  });

  const errorMessage = String(error?.message || "");
  const isMongoSelectionError =
    error?.name === "MongooseServerSelectionError" ||
    /Could not connect to any servers/i.test(errorMessage) ||
    /ECONNREFUSED|ENETUNREACH|EHOSTUNREACH/i.test(errorMessage);
  const isQueryTimeoutError =
    error?.name === "MongoOperationTimeoutError" ||
    error?.code === 50 ||
    /operation exceeded time limit|maxTimeMS|timed out/i.test(errorMessage);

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

  if (isQueryTimeoutError) {
    return NextResponse.json(
      {
        success: false,
        message: "Landing page analytics request timed out. Try a shorter date range or retry.",
      },
      { status: 504 },
    );
  }

  return NextResponse.json(
    { success: false, message: "Failed to load landing page analytics." },
    { status: 500 },
  );
}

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
    const filters = buildFilters(searchParams);
    const { range, fromDate, toDate, timezoneOffsetMinutes } = parseDateRange(searchParams);
    const page = toInteger(searchParams.get("page"), 1);
    const limit = Math.min(MAX_LIMIT, toInteger(searchParams.get("limit"), DEFAULT_LIMIT));
    const offset = (page - 1) * limit;
    const excludedIps = buildExcludedIpCandidates(await listExcludedTrackingIps());
    const match = buildLandingMatch(fromDate, toDate, filters, excludedIps);

    const baseGroup = {
      _id: {
        pagePath: "$pagePath",
        pageUrl: "$pageUrl",
      },
      landingViews: { $sum: 1 },
      uniqueRfids: { $addToSet: "$rfid" },
      uniqueSessions: { $addToSet: "$sessionId" },
      lastLandedAt: { $max: "$eventAt" },
      first: { $first: "$$ROOT" },
    };

    const [summaryRows, pageRows, sourceRows, filterRows] = await Promise.all([
      VisitorEvent.aggregate([
        { $match: match },
        {
          $group: {
            _id: null,
            landingViews: { $sum: 1 },
            uniqueRfids: { $addToSet: "$rfid" },
            uniqueSessions: { $addToSet: "$sessionId" },
            paidLandings: {
              $sum: {
                $cond: [
                  {
                    $or: [
                      { $eq: ["$attribution.isPaid", true] },
                      { $eq: ["$attribution.trafficType", "paid"] },
                      { $eq: ["$attribution.sourceType", "paid"] },
                      { $in: ["$attribution.utmMedium", ["cpc", "ppc", "paid", "ads"]] },
                      { $ne: [{ $ifNull: ["$attribution.utmCampaign", ""] }, ""] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ])
        .read(READ_PREFERENCE)
        .option({ maxTimeMS: 8000 }),
      VisitorEvent.aggregate([
        { $match: match },
        { $sort: { eventAt: -1 } },
        { $group: baseGroup },
        { $sort: { landingViews: -1, lastLandedAt: -1 } },
        {
          $facet: {
            rows: [{ $skip: offset }, { $limit: limit }],
            total: [{ $count: "count" }],
          },
        },
      ])
        .read(READ_PREFERENCE)
        .option({ maxTimeMS: 8000 }),
      VisitorEvent.aggregate([
        { $match: match },
        {
          $group: {
            _id: {
              source: { $ifNull: ["$attribution.trafficSource", "direct"] },
              keyword: { $ifNull: ["$attribution.utmTerm", "-"] },
            },
            landingViews: { $sum: 1 },
            uniqueRfids: { $addToSet: "$rfid" },
            uniqueSessions: { $addToSet: "$sessionId" },
          },
        },
        { $sort: { landingViews: -1 } },
        { $limit: 50 },
      ])
        .read(READ_PREFERENCE)
        .option({ maxTimeMS: 8000 }),
      VisitorEvent.aggregate([
        { $match: { eventType: LANDING_EVENT_TYPE, eventAt: { $gte: fromDate, $lte: toDate } } },
        {
          $group: {
            _id: null,
            source: { $addToSet: "$attribution.trafficSource" },
            campaign: { $addToSet: "$attribution.utmCampaign" },
            keyword: { $addToSet: "$attribution.utmTerm" },
            location: { $addToSet: "$location.city" },
            device: { $addToSet: "$visitor.deviceType" },
          },
        },
      ])
        .read(READ_PREFERENCE)
        .option({ maxTimeMS: 8000 }),
    ]);

    const summary = summaryRows?.[0] || {};
    const pageResult = pageRows?.[0] || {};
    const rawLandingRows = Array.isArray(pageResult.rows) ? pageResult.rows : [];
    const totalLandingPages = Number(pageResult.total?.[0]?.count) || 0;
    const landingRows = rawLandingRows.map(formatLandingRow);
    const landingViews = Number(summary.landingViews) || 0;
    const uniqueVisitors =
      (Array.isArray(summary.uniqueRfids) ? summary.uniqueRfids.filter(Boolean).length : 0) ||
      (Array.isArray(summary.uniqueSessions) ? summary.uniqueSessions.filter(Boolean).length : 0) ||
      landingViews;
    const paidLandings = Number(summary.paidLandings) || 0;
    const unpaidLandings = Math.max(0, landingViews - paidLandings);
    const filtersSource = filterRows?.[0] || {};

    const trafficRows = sourceRows.map((row) => {
      const source = toLower(row?._id?.source) || "direct";
      const keyword = toLower(row?._id?.keyword) || "-";
      const uniqueCount =
        (Array.isArray(row.uniqueRfids) ? row.uniqueRfids.filter(Boolean).length : 0) ||
        (Array.isArray(row.uniqueSessions) ? row.uniqueSessions.filter(Boolean).length : 0) ||
        Number(row.landingViews) ||
        0;
      return {
        source,
        keyword,
        landingViews: Number(row.landingViews) || 0,
        uniqueVisitors: uniqueCount,
      };
    });

    return NextResponse.json(
      {
        success: true,
        range,
        fromDate: safeToIso(fromDate),
        toDate: safeToIso(toDate),
        timezoneOffsetMinutes,
        filters,
        filterOptions: {
          source: toSortedValues(filtersSource.source || []),
          campaign: toSortedValues(filtersSource.campaign || []),
          keyword: toSortedValues(filtersSource.keyword || []),
          location: toSortedValues(filtersSource.location || []),
          device: toSortedValues(filtersSource.device || []),
        },
        summary: {
          landingViews,
          uniqueVisitors,
          landingPages: totalLandingPages,
          paidLandings,
          unpaidLandings,
        },
        landingPages: {
          page,
          limit,
          total: totalLandingPages,
          totalPages: Math.max(1, Math.ceil(totalLandingPages / limit)),
          rows: landingRows,
        },
        trafficAttribution: {
          rows: trafficRows,
        },
        charts: {
          trafficSourceDistribution: trafficRows.map((row) => ({
            source: row.source,
            visitors: row.uniqueVisitors,
            landingViews: row.landingViews,
          })),
        },
      },
      { status: 200 },
    );
  } catch (error) {
    return handleDatabaseError(error);
  }
}
