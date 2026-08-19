import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import CrmLead from "@/models/CrmLead";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessCrm } from "@/config/user-access";
import { getCrmConfig } from "@/utils/crmConfig";
import {
  countFollowUpBuckets,
  getRangeStart,
  IST_OFFSET_MINUTES,
  normalizeText,
  toStartOfDay,
} from "@/utils/adminCrm";
import { withRealLeads } from "@/utils/crmAnalytics";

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

function buildSalesQualifiedEnrichmentPipeline() {
  return [
    {
      $addFields: {
        normalizedSource: { $toLower: { $ifNull: ["$source", ""] } },
        normalizedLeadStatus: { $toLower: { $ifNull: ["$leadStatus", ""] } },
        normalizedConversionType: {
          $toLower: { $ifNull: ["$conversion.conversionType", ""] },
        },
        sourceRefOrderId: {
          $cond: [
            {
              $regexMatch: {
                input: { $ifNull: ["$sourceRefId", ""] },
                regex: /^[a-fA-F0-9]{24}$/,
              },
            },
            { $toObjectId: "$sourceRefId" },
            null,
          ],
        },
      },
    },
    {
      $lookup: {
        from: "orders",
        let: {
          conversionOrderId: "$conversion.orderId",
          sourceOrderId: "$sourceRefOrderId",
        },
        pipeline: [
          {
            $match: {
              $expr: {
                $or: [
                  { $eq: ["$_id", "$$conversionOrderId"] },
                  { $eq: ["$_id", "$$sourceOrderId"] },
                ],
              },
            },
          },
          { $project: { _id: 1, orderStatus: 1 } },
          { $limit: 1 },
        ],
        as: "linkedOrderDocs",
      },
    },
    {
      $addFields: {
        linkedOrderStatus: {
          $toLower: {
            $ifNull: [{ $first: "$linkedOrderDocs.orderStatus" }, ""],
          },
        },
        isOrderRelatedLead: {
          $or: [
            { $eq: ["$normalizedSource", "order"] },
            { $eq: ["$normalizedConversionType", "order"] },
          ],
        },
      },
    },
    {
      $addFields: {
        isSalesQualifiedLead: {
          $or: [
            {
              $and: [
                { $eq: ["$isOrderRelatedLead", true] },
                { $ne: ["$linkedOrderStatus", ""] },
                { $ne: ["$linkedOrderStatus", "pending"] },
                { $ne: ["$linkedOrderStatus", "cancelled"] },
              ],
            },
            {
              $and: [
                { $eq: ["$isOrderRelatedLead", false] },
                {
                  $or: [
                    { $eq: ["$normalizedLeadStatus", "sales_qualified"] },
                    { $eq: ["$normalizedLeadStatus", "converted"] },
                  ],
                },
              ],
            },
          ],
        },
      },
    },
  ];
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canAccessCrm(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to access CRM." },
      { status: 403 },
    );
  }

  try {
    await connectToDatabase();
    const crmConfig = await getCrmConfig();
    const activeStatuses = (crmConfig?.leadStatuses || []).filter((item) => item.isActive !== false);
    const activeStatusKeys = activeStatuses.map((item) => item.key);
    const defaultStatusKey = crmConfig?.defaults?.status || "new";

    const range = normalizeText(request.nextUrl.searchParams.get("range")).toLowerCase() || "7d";
    const rangeStart = getRangeStart(range);

    const now = new Date();
    const startToday = toStartOfDay(now);
    const startWeek = new Date(startToday);
    startWeek.setUTCDate(startWeek.getUTCDate() - 6);
    const istNow = new Date(now.getTime() + IST_OFFSET_MINUTES * 60_000);
    const startMonth = new Date(
      Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), 1, 0, 0, 0, 0) -
        IST_OFFSET_MINUTES * 60_000,
    );

    // An unmapped WhatsApp click is not a lead - see REAL_LEAD_MATCH.
    const totalLeadsQuery = withRealLeads({ createdAt: { $gte: rangeStart } });

    const [
      todayLeads,
      weekLeads,
      monthLeads,
      totalLeads,
      salesQualifiedRows,
      sourceRows,
      salesRows,
      statusRows,
      followUpBuckets,
      myFollowUps,
      myOverdue,
      myNewAssignments,
    ] = await Promise.all([
      CrmLead.countDocuments(withRealLeads({ createdAt: { $gte: startToday } })),
      CrmLead.countDocuments(withRealLeads({ createdAt: { $gte: startWeek } })),
      CrmLead.countDocuments(withRealLeads({ createdAt: { $gte: startMonth } })),
      CrmLead.countDocuments(totalLeadsQuery),
      CrmLead.aggregate([
        { $match: withRealLeads({ createdAt: { $gte: rangeStart } }) },
        ...buildSalesQualifiedEnrichmentPipeline(),
        { $match: { isSalesQualifiedLead: true } },
        { $count: "count" },
      ]),
      CrmLead.aggregate([
        { $match: withRealLeads({ createdAt: { $gte: rangeStart } }) },
        { $group: { _id: "$source", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      CrmLead.aggregate([
        { $match: withRealLeads({ createdAt: { $gte: rangeStart } }) },
        ...buildSalesQualifiedEnrichmentPipeline(),
        {
          $group: {
            _id: "$assignedUserName",
            leadsAssigned: { $sum: 1 },
            leadsSalesQualified: {
              $sum: {
                $cond: [
                  { $eq: ["$isSalesQualifiedLead", true] },
                  1,
                  0,
                ],
              },
            },
            leadsContacted: {
              $sum: {
                $cond: [
                  { $ne: ["$leadStatus", defaultStatusKey] },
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
        { $match: withRealLeads({ createdAt: { $gte: rangeStart } }) },
        { $group: { _id: "$leadStatus", count: { $sum: 1 } } },
      ]),
      countFollowUpBuckets(withRealLeads({})),
      CrmLead.countDocuments({
        assignedUserId: auth.admin.id,
        followUps: {
          $elemMatch: {
            status: "pending",
            nextFollowUpAt: { $gte: now, $lt: new Date(startToday.getTime() + 86400000) },
          },
        },
      }),
      CrmLead.countDocuments({
        assignedUserId: auth.admin.id,
        followUps: {
          $elemMatch: {
            status: "pending",
            nextFollowUpAt: { $lt: now },
          },
        },
      }),
      CrmLead.countDocuments(
        withRealLeads({ assignedUserId: auth.admin.id, createdAt: { $gte: startToday } }),
      ),
    ]);

    const salesQualifiedLeads = Number(salesQualifiedRows?.[0]?.count) || 0;

    const sourceDistribution = sourceRows.map((item) => ({
      source: normalizeText(item?._id) || "unknown",
      count: Number(item?.count) || 0,
      percentage: toPercent(Number(item?.count) || 0, totalLeads || 1),
    }));

    const salesPerformance = salesRows.map((item) => {
      const leadsAssigned = Number(item?.leadsAssigned) || 0;
      const leadsConverted = Number(item?.leadsSalesQualified) || 0;
      const leadsContacted = Number(item?.leadsContacted) || 0;
      return {
        salesPerson: normalizeText(item?._id) || "Unassigned",
        leadsAssigned,
        leadsContacted,
        leadsConverted,
        conversionRate: toPercent(leadsConverted, leadsAssigned || 1),
      };
    });

    const pipelineCounts = (activeStatusKeys.length > 0 ? activeStatusKeys : [defaultStatusKey]).reduce(
      (accumulator, key) => {
        accumulator[key] = 0;
        return accumulator;
      },
      {},
    );

    statusRows.forEach((item) => {
      const status = normalizeText(item?._id).toLowerCase();
      if (status in pipelineCounts) {
        pipelineCounts[status] = Number(item?.count) || 0;
      }
    });

    return NextResponse.json(
      {
        success: true,
        range,
        statusMeta: activeStatuses,
        leadSummary: {
          today: Number(todayLeads) || 0,
          week: Number(weekLeads) || 0,
          month: Number(monthLeads) || 0,
        },
        conversionStats: {
          totalLeads: Number(totalLeads) || 0,
          salesQualifiedLeads: Number(salesQualifiedLeads) || 0,
          convertedLeads: Number(salesQualifiedLeads) || 0,
          conversionRate: toPercent(salesQualifiedLeads, totalLeads || 1),
        },
        leadSourceDistribution: sourceDistribution,
        salesTeamPerformance: salesPerformance,
        pipelineCounts,
        followUps: followUpBuckets,
        notifications: [
          {
            id: "new-assigned",
            label: "New Lead Assigned",
            count: Number(myNewAssignments) || 0,
          },
          {
            id: "today-follow-up",
            label: "Follow Up Reminder",
            count: Number(myFollowUps) || 0,
          },
          {
            id: "overdue-follow-up",
            label: "Overdue Follow Up",
            count: Number(myOverdue) || 0,
          },
        ],
      },
      { status: 200 },
    );
  } catch (error) {
    return handleDatabaseError(error, "Failed to load CRM dashboard.");
  }
}
