import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import CrmLead from "@/models/CrmLead";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessCrm } from "@/config/user-access";
import { getCrmConfig } from "@/utils/crmConfig";
import {
  countFollowUpBuckets,
  getRangeStart,
  normalizeText,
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
    startWeek.setDate(startWeek.getDate() - 6);
    const startMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);

    const totalLeadsQuery = { createdAt: { $gte: rangeStart } };
    const convertedQuery = {
      createdAt: { $gte: rangeStart },
      $or: [{ leadStatus: "converted" }, { "conversion.isConverted": true }],
    };

    const [
      todayLeads,
      weekLeads,
      monthLeads,
      totalLeads,
      convertedLeads,
      sourceRows,
      salesRows,
      statusRows,
      followUpBuckets,
      myFollowUps,
      myOverdue,
      myNewAssignments,
    ] = await Promise.all([
      CrmLead.countDocuments({ createdAt: { $gte: startToday } }),
      CrmLead.countDocuments({ createdAt: { $gte: startWeek } }),
      CrmLead.countDocuments({ createdAt: { $gte: startMonth } }),
      CrmLead.countDocuments(totalLeadsQuery),
      CrmLead.countDocuments(convertedQuery),
      CrmLead.aggregate([
        { $match: { createdAt: { $gte: rangeStart } } },
        { $group: { _id: "$source", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      CrmLead.aggregate([
        { $match: { createdAt: { $gte: rangeStart } } },
        {
          $group: {
            _id: "$assignedUserName",
            leadsAssigned: { $sum: 1 },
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
        { $match: { createdAt: { $gte: rangeStart } } },
        { $group: { _id: "$leadStatus", count: { $sum: 1 } } },
      ]),
      countFollowUpBuckets({}),
      CrmLead.countDocuments({
        assignedUserId: auth.admin.id,
        followUps: {
          $elemMatch: {
            status: "pending",
            nextFollowUpAt: { $gte: startToday, $lt: new Date(startToday.getTime() + 86400000) },
          },
        },
      }),
      CrmLead.countDocuments({
        assignedUserId: auth.admin.id,
        followUps: {
          $elemMatch: {
            status: "pending",
            nextFollowUpAt: { $lt: startToday },
          },
        },
      }),
      CrmLead.countDocuments({
        assignedUserId: auth.admin.id,
        createdAt: { $gte: startToday },
      }),
    ]);

    const sourceDistribution = sourceRows.map((item) => ({
      source: normalizeText(item?._id) || "unknown",
      count: Number(item?.count) || 0,
      percentage: toPercent(Number(item?.count) || 0, totalLeads || 1),
    }));

    const salesPerformance = salesRows.map((item) => {
      const leadsAssigned = Number(item?.leadsAssigned) || 0;
      const leadsConverted = Number(item?.leadsConverted) || 0;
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
          convertedLeads: Number(convertedLeads) || 0,
          conversionRate: toPercent(convertedLeads, totalLeads || 1),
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
