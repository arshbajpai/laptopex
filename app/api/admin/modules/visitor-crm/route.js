import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import VisitorSession from "@/models/VisitorSession";
import VisitorEvent from "@/models/VisitorEvent";
import CrmLead from "@/models/CrmLead";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  mapTrafficSourceLabel,
  normalizeTrafficDateRange,
} from "@/utils/visitorAttribution";
import { canAccessVisitorCrm } from "@/config/user-access";

function normalizeText(value) {
  return String(value || "").trim();
}

function startOfToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
}

function getStartDate(range) {
  if (range === "today") {
    return startOfToday();
  }
  const days = range === "30d" ? 30 : 7;
  const date = new Date();
  date.setDate(date.getDate() - (days - 1));
  date.setHours(0, 0, 0, 0);
  return date;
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

function toPercentage(value, total) {
  if (!Number(total)) {
    return 0;
  }
  return Number(((Number(value) / Number(total)) * 100).toFixed(1));
}

function normalizeTopRows(rows = [], keyName = "name") {
  return rows.map((row) => ({
    [keyName]: normalizeText(row?._id || "Unknown") || "Unknown",
    count: Number(row?.count) || 0,
  }));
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
    const range = normalizeTrafficDateRange(request.nextUrl.searchParams.get("range"));
    const fromDate = getStartDate(range);
    await connectToDatabase();

    const [sessionCount, uniqueRfidCount, leadCount, conversionCount, orderLeadCount] =
      await Promise.all([
        VisitorSession.countDocuments({ firstSeenAt: { $gte: fromDate } }),
        VisitorSession.distinct("rfid", { firstSeenAt: { $gte: fromDate }, rfid: { $ne: "" } }).then(
          (items) => items.length,
        ),
        CrmLead.countDocuments({ createdAt: { $gte: fromDate } }),
        CrmLead.countDocuments({
          createdAt: { $gte: fromDate },
          $or: [{ leadStatus: "converted" }, { "conversion.isConverted": true }],
        }),
        CrmLead.countDocuments({ source: "order", createdAt: { $gte: fromDate } }),
      ]);

    const [
      trafficRows,
      sourceRows,
      locationRows,
      keywordRows,
      pageRows,
      pageDurationRows,
      productRows,
      categoryRows,
      campaignSessionRows,
      campaignLeadRows,
      salesRows,
      productSessionRows,
      cartSessionRows,
      checkoutSessionRows,
      formLeadCount,
      whatsappLeadCount,
    ] = await Promise.all([
      VisitorSession.aggregate([
        { $match: { firstSeenAt: { $gte: fromDate } } },
        { $group: { _id: "$attribution.trafficSource", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 12 },
      ]),
      CrmLead.aggregate([
        { $match: { createdAt: { $gte: fromDate } } },
        { $group: { _id: "$source", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      VisitorSession.aggregate([
        { $match: { firstSeenAt: { $gte: fromDate } } },
        { $group: { _id: "$location.city", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 12 },
      ]),
      VisitorSession.aggregate([
        {
          $match: {
            firstSeenAt: { $gte: fromDate },
            "attribution.utmTerm": { $ne: "" },
          },
        },
        { $group: { _id: "$attribution.utmTerm", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 12 },
      ]),
      VisitorEvent.aggregate([
        { $match: { eventAt: { $gte: fromDate }, eventType: { $in: ["page_view", "product_view", "category_view", "cart_view", "checkout_view"] } } },
        { $group: { _id: "$pagePath", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 15 },
      ]),
      VisitorEvent.aggregate([
        { $match: { eventAt: { $gte: fromDate }, eventType: "page_exit", durationMs: { $gt: 0 } } },
        {
          $group: {
            _id: "$pagePath",
            avgTimeMs: { $avg: "$durationMs" },
            samples: { $sum: 1 },
          },
        },
        { $sort: { avgTimeMs: -1 } },
        { $limit: 12 },
      ]),
      VisitorEvent.aggregate([
        { $match: { eventAt: { $gte: fromDate }, eventType: "product_view" } },
        { $group: { _id: "$pagePath", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
      VisitorEvent.aggregate([
        { $match: { eventAt: { $gte: fromDate }, eventType: "category_view" } },
        { $group: { _id: "$pagePath", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
      VisitorSession.aggregate([
        { $match: { firstSeenAt: { $gte: fromDate } } },
        { $group: { _id: "$attribution.utmCampaign", visitors: { $sum: 1 } } },
      ]),
      CrmLead.aggregate([
        { $match: { createdAt: { $gte: fromDate } } },
        {
          $group: {
            _id: "$attribution.utmCampaign",
            leads: { $sum: 1 },
            conversions: {
              $sum: {
                $cond: [
                  {
                    $or: [
                      { $eq: ["$leadStatus", "converted"] },
                      { $eq: ["$conversion.isConverted", true] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ]),
      CrmLead.aggregate([
        { $match: { createdAt: { $gte: fromDate } } },
        {
          $group: {
            _id: "$assignedUserName",
            leads: { $sum: 1 },
            conversions: {
              $sum: {
                $cond: [
                  {
                    $or: [
                      { $eq: ["$leadStatus", "converted"] },
                      { $eq: ["$conversion.isConverted", true] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
          },
        },
        { $sort: { leads: -1 } },
      ]),
      VisitorEvent.distinct("sessionId", {
        eventAt: { $gte: fromDate },
        eventType: "product_view",
        sessionId: { $ne: "" },
      }).then((items) => items.length),
      VisitorEvent.distinct("sessionId", {
        eventAt: { $gte: fromDate },
        eventType: "cart_view",
        sessionId: { $ne: "" },
      }).then((items) => items.length),
      VisitorEvent.distinct("sessionId", {
        eventAt: { $gte: fromDate },
        eventType: "checkout_view",
        sessionId: { $ne: "" },
      }).then((items) => items.length),
      CrmLead.countDocuments({ source: "form", createdAt: { $gte: fromDate } }),
      CrmLead.countDocuments({ source: "whatsapp", createdAt: { $gte: fromDate } }),
    ]);

    const campaignVisitorMap = new Map();
    campaignSessionRows.forEach((item) => {
      const key = normalizeText(item?._id).toLowerCase();
      if (!key) {
        return;
      }
      campaignVisitorMap.set(key, Number(item?.visitors) || 0);
    });

    const campaignRows = campaignLeadRows
      .map((item) => {
        const campaignName = normalizeText(item?._id);
        if (!campaignName) {
          return null;
        }
        const visitors = campaignVisitorMap.get(campaignName.toLowerCase()) || 0;
        const leads = Number(item?.leads) || 0;
        const conversions = Number(item?.conversions) || 0;
        return {
          campaign: campaignName,
          visitors,
          leads,
          conversions,
          conversionRate: toPercentage(conversions, leads),
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.leads - a.leads)
      .slice(0, 12);

    const trafficDistribution = normalizeTopRows(trafficRows, "source").map((item) => ({
      ...item,
      label: mapTrafficSourceLabel(item.source),
      percentage: toPercentage(item.count, sessionCount || 1),
    }));

    const leadSourceDistribution = normalizeTopRows(sourceRows, "source").map((item) => ({
      ...item,
      percentage: toPercentage(item.count, leadCount || 1),
    }));

    const locationDistribution = normalizeTopRows(locationRows, "city").map((item) => ({
      ...item,
      percentage: toPercentage(item.count, sessionCount || 1),
    }));

    const keywordDistribution = normalizeTopRows(keywordRows, "keyword");
    const topPages = normalizeTopRows(pageRows, "path");
    const topTimePages = pageDurationRows.map((row) => ({
      path: normalizeText(row?._id || "Unknown"),
      avgTimeMs: Math.round(Number(row?.avgTimeMs) || 0),
      samples: Number(row?.samples) || 0,
    }));
    const topProducts = normalizeTopRows(productRows, "path");
    const topCategories = normalizeTopRows(categoryRows, "path");

    const salesPerformance = salesRows.map((item) => ({
      user: normalizeText(item?._id) || "Unassigned",
      leads: Number(item?.leads) || 0,
      conversions: Number(item?.conversions) || 0,
      conversionRate: toPercentage(Number(item?.conversions) || 0, Number(item?.leads) || 0),
    }));

    return NextResponse.json(
      {
        success: true,
        range,
        fromDate: fromDate.toISOString(),
        summary: {
          sessions: Number(sessionCount) || 0,
          uniqueVisitors: Number(uniqueRfidCount) || 0,
          totalLeads: Number(leadCount) || 0,
          totalConversions: Number(conversionCount) || 0,
          totalOrders: Number(orderLeadCount) || 0,
          conversionRate: toPercentage(conversionCount, leadCount || 1),
        },
        trafficDistribution,
        campaignPerformance: campaignRows,
        locationDistribution,
        keywordDistribution,
        behavior: {
          topPages,
          topTimePages,
          topProducts,
          topCategories,
          funnel: {
            productViews: Number(productSessionRows) || 0,
            cartViews: Number(cartSessionRows) || 0,
            checkoutViews: Number(checkoutSessionRows) || 0,
            leads: Number(leadCount) || 0,
            conversions: Number(conversionCount) || 0,
          },
        },
        leads: {
          sourceDistribution: leadSourceDistribution,
          bySource: {
            form: Number(formLeadCount) || 0,
            whatsapp: Number(whatsappLeadCount) || 0,
            order: Number(orderLeadCount) || 0,
          },
          salesPerformance,
        },
      },
      { status: 200 },
    );
  } catch (error) {
    return handleDatabaseError(error, "Failed to load Visitor CRM analytics.");
  }
}
