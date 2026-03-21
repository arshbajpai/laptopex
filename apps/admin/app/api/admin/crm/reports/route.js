import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import CrmLead from "@/models/CrmLead";
import VisitorSession from "@/models/VisitorSession";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessCrm } from "@/config/user-access";
import {
  getRangeStart,
  normalizeDateRangeFromParams,
  normalizeText,
  toEndOfDay,
  toStartOfDay,
} from "@/utils/adminCrm";

function toPercent(value, total) {
  if (!Number(total)) {
    return 0;
  }
  return Number(((Number(value) / Number(total)) * 100).toFixed(1));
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

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canAccessCrm(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to access CRM reports." },
      { status: 403 },
    );
  }

  try {
    await connectToDatabase();

    const searchParams = request.nextUrl.searchParams;
    const range = normalizeText(searchParams.get("range")).toLowerCase() || "30d";
    const explicitRange = normalizeDateRangeFromParams(searchParams);

    const fromDate = explicitRange?.from || getRangeStart(range);
    const toDate = explicitRange?.to || toEndOfDay(new Date());

    const leadDateMatch = { createdAt: { $gte: fromDate, $lte: toDate } };
    const visitorDateMatch = { firstSeenAt: { $gte: fromDate, $lte: toDate } };

    const [
      campaignVisitorRows,
      campaignLeadRows,
      locationVisitorRows,
      locationLeadRows,
      salesRows,
      sourceRows,
      dailyRows,
    ] = await Promise.all([
      VisitorSession.aggregate([
        { $match: visitorDateMatch },
        { $group: { _id: "$attribution.utmCampaign", visitors: { $sum: 1 } } },
      ]),
      CrmLead.aggregate([
        { $match: leadDateMatch },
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
      VisitorSession.aggregate([
        { $match: visitorDateMatch },
        { $group: { _id: "$location.city", visitors: { $sum: 1 } } },
        { $sort: { visitors: -1 } },
      ]),
      CrmLead.aggregate([
        { $match: leadDateMatch },
        {
          $group: {
            _id: "$location.city",
            leads: { $sum: 1 },
            orders: {
              $sum: {
                $cond: [
                  {
                    $or: [{ $eq: ["$source", "order"] }, { $eq: ["$conversion.isConverted", true] }],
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
      CrmLead.aggregate([
        { $match: leadDateMatch },
        {
          $group: {
            _id: "$assignedUserName",
            leadsAssigned: { $sum: 1 },
            leadsContacted: {
              $sum: {
                $cond: [
                  {
                    $in: [
                      "$leadStatus",
                      [
                        "contacted",
                        "interested",
                        "follow_up",
                        "negotiation",
                        "converted",
                        "not_interested",
                        "lost",
                      ],
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            leadsConverted: {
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
        { $sort: { leadsAssigned: -1 } },
      ]),
      CrmLead.aggregate([
        { $match: leadDateMatch },
        { $group: { _id: "$source", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      CrmLead.aggregate([
        { $match: leadDateMatch },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: "$createdAt",
                timezone: "Asia/Kolkata",
              },
            },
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
        { $sort: { _id: 1 } },
      ]),
    ]);

    const campaignVisitorMap = new Map();
    campaignVisitorRows.forEach((item) => {
      const key = normalizeText(item?._id).toLowerCase();
      if (key) {
        campaignVisitorMap.set(key, Number(item?.visitors) || 0);
      }
    });

    const campaignPerformance = campaignLeadRows
      .map((item) => {
        const campaign = normalizeText(item?._id);
        if (!campaign) {
          return null;
        }
        const visitors = campaignVisitorMap.get(campaign.toLowerCase()) || 0;
        const leads = Number(item?.leads) || 0;
        const conversions = Number(item?.conversions) || 0;
        return {
          campaign,
          visitors,
          leads,
          conversions,
          conversionRate: toPercent(conversions, leads || 1),
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.leads - a.leads)
      .slice(0, 20);

    const locationVisitorMap = new Map();
    locationVisitorRows.forEach((item) => {
      const key = normalizeText(item?._id).toLowerCase();
      if (key) {
        locationVisitorMap.set(key, Number(item?.visitors) || 0);
      }
    });

    const locationPerformance = locationLeadRows
      .map((item) => {
        const city = normalizeText(item?._id);
        if (!city) {
          return null;
        }
        const visitors = locationVisitorMap.get(city.toLowerCase()) || 0;
        const leads = Number(item?.leads) || 0;
        const orders = Number(item?.orders) || 0;
        return {
          city,
          visitors,
          leads,
          orders,
          conversionRate: toPercent(orders, leads || 1),
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.leads - a.leads)
      .slice(0, 20);

    const salesPerformance = salesRows.map((item) => {
      const leadsAssigned = Number(item?.leadsAssigned) || 0;
      const leadsContacted = Number(item?.leadsContacted) || 0;
      const leadsConverted = Number(item?.leadsConverted) || 0;
      return {
        salesPerson: normalizeText(item?._id) || "Unassigned",
        leadsAssigned,
        leadsContacted,
        leadsConverted,
        conversionRate: toPercent(leadsConverted, leadsAssigned || 1),
      };
    });

    const totalLeads = sourceRows.reduce((sum, row) => sum + (Number(row?.count) || 0), 0);
    const leadSourceDistribution = sourceRows.map((item) => ({
      source: normalizeText(item?._id) || "unknown",
      count: Number(item?.count) || 0,
      percentage: toPercent(Number(item?.count) || 0, totalLeads || 1),
    }));

    const start = toStartOfDay(fromDate);
    const end = toStartOfDay(toDate);
    const dayMap = new Map(
      dailyRows.map((item) => [
        normalizeText(item?._id),
        {
          leads: Number(item?.leads) || 0,
          conversions: Number(item?.conversions) || 0,
        },
      ]),
    );

    const timeline = [];
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate(),
      ).padStart(2, "0")}`;
      const row = dayMap.get(key) || { leads: 0, conversions: 0 };
      timeline.push({
        date: key,
        leads: row.leads,
        conversions: row.conversions,
      });
    }

    return NextResponse.json(
      {
        success: true,
        range: {
          from: fromDate.toISOString(),
          to: toDate.toISOString(),
        },
        campaignPerformance,
        locationPerformance,
        salesPerformance,
        leadSourceDistribution,
        timeline,
      },
      { status: 200 },
    );
  } catch (error) {
    return handleDatabaseError(error, "Failed to load CRM reports.");
  }
}