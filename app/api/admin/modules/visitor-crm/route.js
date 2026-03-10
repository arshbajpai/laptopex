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

function toSafeSeconds(ms) {
  return Math.max(0, Math.round((Number(ms) || 0) / 1000));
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

    const liveSince = new Date(Date.now() - 15 * 60 * 1000);

    const [sessionCount, uniqueRfidCount, leadCount, conversionCount, orderLeadCount, liveVisitorCount, organicSessionCount, campaignSessionCount] =
      await Promise.all([
        VisitorSession.countDocuments({ lastSeenAt: { $gte: fromDate } }),
        VisitorSession.distinct("rfid", { lastSeenAt: { $gte: fromDate }, rfid: { $ne: "" } }).then(
          (items) => items.length,
        ),
        CrmLead.countDocuments({ createdAt: { $gte: fromDate } }),
        CrmLead.countDocuments({
          createdAt: { $gte: fromDate },
          $or: [{ leadStatus: "converted" }, { "conversion.isConverted": true }],
        }),
        CrmLead.countDocuments({ source: "order", createdAt: { $gte: fromDate } }),
        VisitorEvent.distinct("sessionId", {
          eventAt: { $gte: liveSince },
          sessionId: { $ne: "" },
          eventType: { $in: ["page_view", "product_view", "category_view", "cart_view", "checkout_view"] },
        }).then((items) => items.length),
        VisitorSession.countDocuments({
          lastSeenAt: { $gte: fromDate },
          "attribution.sourceType": "organic_search",
        }),
        VisitorSession.countDocuments({
          lastSeenAt: { $gte: fromDate },
          "attribution.utmCampaign": { $ne: "" },
        }),
      ]);

    const [
      trafficRows,
      sourceRows,
      locationRows,
      keywordRows,
      landingRows,
      exitRows,
      pageRows,
      pageDurationRows,
      productRows,
      categoryRows,
      searchRows,
      blogReadRows,
      cityPageRows,
      campaignSessionRows,
      campaignLeadRows,
      salesRows,
      productSessionRows,
      cartSessionRows,
      checkoutSessionRows,
      addToCartSessionRows,
      whatsappClickRows,
      formSubmitRows,
      orderCreatedRows,
      buyClickRows,
      buyNowActionRows,
      searchQueryCountRows,
      blogReadCountRows,
      scrollEventCountRows,
      pageExitCountRows,
      landingPageCountRows,
      bounceSessionCount,
      repeatVisitorRows,
      sessionTimeRows,
      formLeadCount,
      whatsappLeadCount,
    ] = await Promise.all([
      VisitorSession.aggregate([
        { $match: { lastSeenAt: { $gte: fromDate } } },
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
        { $match: { lastSeenAt: { $gte: fromDate } } },
        { $group: { _id: "$location.city", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 12 },
      ]),
      VisitorSession.aggregate([
        {
          $match: {
            lastSeenAt: { $gte: fromDate },
            "attribution.utmTerm": { $ne: "" },
          },
        },
        { $group: { _id: "$attribution.utmTerm", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 12 },
      ]),
      VisitorSession.aggregate([
        {
          $match: {
            lastSeenAt: { $gte: fromDate },
            landingPageUrl: { $ne: "" },
          },
        },
        { $group: { _id: "$landingPageUrl", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 12 },
      ]),
      VisitorEvent.aggregate([
        { $match: { eventAt: { $gte: fromDate }, eventType: "page_exit", pagePath: { $ne: "" } } },
        { $group: { _id: "$pagePath", count: { $sum: 1 } } },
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
      VisitorEvent.aggregate([
        {
          $match: {
            eventAt: { $gte: fromDate },
            eventType: "search_query",
          },
        },
        { $group: { _id: "$metadata.query", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 12 },
      ]),
      VisitorEvent.aggregate([
        {
          $match: {
            eventAt: { $gte: fromDate },
            eventType: "blog_read",
          },
        },
        {
          $group: {
            _id: {
              $ifNull: ["$metadata.slug", "$pagePath"],
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
        { $limit: 12 },
      ]),
      VisitorEvent.aggregate([
        {
          $match: {
            eventAt: { $gte: fromDate },
            $or: [
              { eventType: "city_page_view" },
              {
                eventType: "page_view",
                pagePath: { $regex: "^/second-hand-laptop-in-", $options: "i" },
              },
            ],
          },
        },
        { $group: { _id: "$pagePath", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 12 },
      ]),
      VisitorSession.aggregate([
        { $match: { lastSeenAt: { $gte: fromDate } } },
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
      VisitorEvent.distinct("sessionId", {
        eventAt: { $gte: fromDate },
        eventType: "add_to_cart",
        sessionId: { $ne: "" },
      }).then((items) => items.length),
      VisitorEvent.countDocuments({
        eventAt: { $gte: fromDate },
        eventType: "whatsapp_click",
      }),
      VisitorEvent.countDocuments({
        eventAt: { $gte: fromDate },
        eventType: "form_submit",
      }),
      VisitorEvent.countDocuments({
        eventAt: { $gte: fromDate },
        eventType: "order_created",
      }),
      VisitorEvent.countDocuments({
        eventAt: { $gte: fromDate },
        eventType: "buy_click",
      }),
      VisitorEvent.countDocuments({
        eventAt: { $gte: fromDate },
        eventType: "click",
        "metadata.action": { $in: ["buy_now", "click:buy now"] },
      }),
      VisitorEvent.countDocuments({
        eventAt: { $gte: fromDate },
        eventType: "search_query",
      }),
      VisitorEvent.countDocuments({
        eventAt: { $gte: fromDate },
        eventType: "blog_read",
      }),
      VisitorEvent.countDocuments({
        eventAt: { $gte: fromDate },
        eventType: "scroll",
      }),
      VisitorEvent.countDocuments({
        eventAt: { $gte: fromDate },
        eventType: "page_exit",
      }),
      VisitorEvent.countDocuments({
        eventAt: { $gte: fromDate },
        eventType: "landing_page_view",
      }),
      VisitorSession.countDocuments({
        lastSeenAt: { $gte: fromDate },
        "metrics.pageViews": { $lte: 1 },
      }),
      VisitorSession.aggregate([
        {
          $match: {
            lastSeenAt: { $gte: fromDate },
            rfid: { $ne: "" },
          },
        },
        { $group: { _id: "$rfid", sessions: { $sum: 1 } } },
        { $match: { sessions: { $gt: 1 } } },
        { $count: "count" },
      ]),
      VisitorSession.aggregate([
        {
          $match: {
            lastSeenAt: { $gte: fromDate },
          },
        },
        {
          $group: {
            _id: null,
            totalTimeMs: { $sum: "$metrics.totalTimeMs" },
            avgTimeMs: { $avg: "$metrics.totalTimeMs" },
          },
        },
      ]),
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
    const landingDistribution = normalizeTopRows(landingRows, "path");
    const exitDistribution = normalizeTopRows(exitRows, "path");
    const topPages = normalizeTopRows(pageRows, "path");
    const topTimePages = pageDurationRows.map((row) => ({
      path: normalizeText(row?._id || "Unknown"),
      avgTimeMs: Math.round(Number(row?.avgTimeMs) || 0),
      samples: Number(row?.samples) || 0,
    }));
    const topProducts = normalizeTopRows(productRows, "path");
    const topCategories = normalizeTopRows(categoryRows, "path");
    const topSearchQueries = normalizeTopRows(searchRows, "query");
    const topBlogReads = normalizeTopRows(blogReadRows, "slug");
    const topCityViews = normalizeTopRows(cityPageRows, "path");

    const repeatVisitors = Number(repeatVisitorRows?.[0]?.count) || 0;
    const totalSessionTimeMs = Number(sessionTimeRows?.[0]?.totalTimeMs) || 0;
    const avgSessionTimeMs = Number(sessionTimeRows?.[0]?.avgTimeMs) || 0;
    const bounceRate = toPercentage(Number(bounceSessionCount) || 0, Number(sessionCount) || 1);
    const buyClicks = (Number(buyClickRows) || 0) + (Number(buyNowActionRows) || 0);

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
          liveVisitors15m: Number(liveVisitorCount) || 0,
          organicSessions: Number(organicSessionCount) || 0,
          campaignSessions: Number(campaignSessionCount) || 0,
          repeatVisitors: Number(repeatVisitors) || 0,
          bounceSessions: Number(bounceSessionCount) || 0,
          bounceRate,
          totalSessionTimeSec: toSafeSeconds(totalSessionTimeMs),
          avgSessionTimeSec: toSafeSeconds(avgSessionTimeMs),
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
          eventCounts: {
            productViews: Number(productSessionRows) || 0,
            cartViews: Number(cartSessionRows) || 0,
            checkoutViews: Number(checkoutSessionRows) || 0,
            addToCart: Number(addToCartSessionRows) || 0,
            formSubmit: Number(formSubmitRows) || 0,
            whatsappClick: Number(whatsappClickRows) || 0,
            orderPlace: Number(orderCreatedRows) || 0,
            buyClick: Number(buyClicks) || 0,
            searchQueries: Number(searchQueryCountRows) || 0,
            blogReads: Number(blogReadCountRows) || 0,
            scrollEvents: Number(scrollEventCountRows) || 0,
            landingPageViews: Number(landingPageCountRows) || 0,
            exitPageViews: Number(pageExitCountRows) || 0,
            cityPageViews:
              Number(
                topCityViews.reduce((sum, row) => sum + (Number(row?.count) || 0), 0),
              ) || 0,
          },
          landingPages: landingDistribution,
          exitPages: exitDistribution,
          topSearchQueries,
          topBlogReads,
          topCityViews,
          topPages,
          topTimePages,
          topProducts,
          topCategories,
          funnel: {
            productViews: Number(productSessionRows) || 0,
            cartViews: Number(cartSessionRows) || 0,
            checkoutViews: Number(checkoutSessionRows) || 0,
            addToCart: Number(addToCartSessionRows) || 0,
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
