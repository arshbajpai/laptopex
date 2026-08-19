import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import CrmLead from "@/models/CrmLead";
import { withRealLeads } from "@/utils/crmAnalytics";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessCrm, canManageCrmAssignments } from "@/config/user-access";
import {
  normalizeText,
  normalizeFollowUpStatus,
  parsePositiveInt,
  toEndOfDay,
  toObjectId,
} from "@/utils/adminCrm";

const EXCLUDED_LEAD_STATUSES = ["lost", "sales_qualified"];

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

function shouldRestrictToOwnAssignments(admin = {}) {
  return !admin?.isSuperAdmin && !canManageCrmAssignments(admin?.role);
}

function buildOwnLeadMatch(admin = {}) {
  const adminId = normalizeText(admin?.id);
  const adminName = normalizeText(admin?.name);
  const objectId = toObjectId(adminId);
  const conditions = [];

  if (objectId) {
    conditions.push({ assignedUserId: objectId });
  }
  if (adminId) {
    conditions.push({ assignedUserId: adminId });
  }
  if (adminName) {
    conditions.push({ assignedUserName: new RegExp(`^${adminName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") });
  }

  if (conditions.length === 0) {
    return { assignedUserId: null };
  }
  if (conditions.length === 1) {
    return conditions[0];
  }
  return { $or: conditions };
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canAccessCrm(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to access CRM follow-ups." },
      { status: 403 },
    );
  }

  try {
    await connectToDatabase();

    const searchParams = request.nextUrl.searchParams;
    const view = normalizeText(searchParams.get("view")).toLowerCase() || "today";
    const rawFollowUpStatus = normalizeText(searchParams.get("status")).toLowerCase();
    const followUpStatus =
      rawFollowUpStatus === "all" ? "all" : normalizeFollowUpStatus(rawFollowUpStatus, "pending");
    const assignedUserId = shouldRestrictToOwnAssignments(auth?.admin)
      ? null
      : toObjectId(searchParams.get("assignedUserId"));
    const page = parsePositiveInt(searchParams.get("page"), 1, 1, 100000);
    const limit = parsePositiveInt(searchParams.get("limit"), 25, 1, 100);
    const skip = (page - 1) * limit;

    const now = new Date();
    const endToday = toEndOfDay(now);

    // No unmapped click carries a follow-up today, but the guard belongs here
    // so it stays that way if one ever gets one.
    const leadMatch = withRealLeads({
      leadStatus: { $nin: EXCLUDED_LEAD_STATUSES },
    });
    if (shouldRestrictToOwnAssignments(auth?.admin)) {
      Object.assign(leadMatch, buildOwnLeadMatch(auth.admin));
    } else if (assignedUserId) {
      leadMatch.assignedUserId = assignedUserId;
    }

    const followUpMatch = {};
    if (followUpStatus !== "all") {
      followUpMatch["followUps.status"] = followUpStatus;
    }
    if (view === "today") {
      followUpMatch["followUps.nextFollowUpAt"] = { $gte: now, $lte: endToday };
    } else if (view === "overdue") {
      followUpMatch["followUps.nextFollowUpAt"] = { $lt: now };
    } else if (view === "upcoming") {
      followUpMatch["followUps.nextFollowUpAt"] = { $gt: endToday };
    }

    const basePipeline = [
      { $match: leadMatch },
      { $unwind: "$followUps" },
      { $match: followUpMatch },
    ];

    const [rows, totalRows, summaryRows] = await Promise.all([
      CrmLead.aggregate([
        ...basePipeline,
        { $sort: { "followUps.nextFollowUpAt": 1, createdAt: -1 } },
        { $skip: skip },
        { $limit: limit },
        {
          $project: {
            _id: 1,
            source: 1,
            name: 1,
            mobile: 1,
            email: 1,
            rfid: 1,
            assignedUserName: 1,
            leadStatus: 1,
            pageUrl: 1,
            followUp: "$followUps",
            createdAt: 1,
          },
        },
      ]),
      CrmLead.aggregate([...basePipeline, { $count: "total" }]),
      CrmLead.aggregate([
        { $match: leadMatch },
        { $unwind: "$followUps" },
        { $match: { "followUps.status": "pending" } },
        {
          $group: {
            _id: {
              $switch: {
                branches: [
                  {
                    case: {
                      $and: [
                        { $gte: ["$followUps.nextFollowUpAt", now] },
                        { $lte: ["$followUps.nextFollowUpAt", endToday] },
                      ],
                    },
                    then: "today",
                  },
                  {
                    case: { $lt: ["$followUps.nextFollowUpAt", now] },
                    then: "overdue",
                  },
                  {
                    case: { $gt: ["$followUps.nextFollowUpAt", endToday] },
                    then: "upcoming",
                  },
                ],
                default: "other",
              },
            },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const totalCount = Number(totalRows?.[0]?.total) || 0;
    const totalPages = totalCount > 0 ? Math.ceil(totalCount / limit) : 1;

    const summary = {
      today: 0,
      overdue: 0,
      upcoming: 0,
    };
    summaryRows.forEach((item) => {
      const key = normalizeText(item?._id).toLowerCase();
      if (key in summary) {
        summary[key] = Number(item?.count) || 0;
      }
    });

    return NextResponse.json(
      {
        success: true,
        followUps: rows.map((item) => ({
          leadId: item?._id?.toString?.() || "",
          followUpId: item?.followUp?._id?.toString?.() || "",
          source: normalizeText(item?.source),
          name: normalizeText(item?.name),
          mobile: normalizeText(item?.mobile),
          email: normalizeText(item?.email),
          rfid: normalizeText(item?.rfid),
          assignedUserName: normalizeText(item?.assignedUserName),
          leadStatus: normalizeText(item?.leadStatus) || "new",
          pageUrl: normalizeText(item?.pageUrl),
          followUpType: normalizeText(item?.followUp?.followUpType),
          followUpStatus: normalizeText(item?.followUp?.status) || "pending",
          note: normalizeText(item?.followUp?.note),
          nextFollowUpAt: item?.followUp?.nextFollowUpAt
            ? new Date(item.followUp.nextFollowUpAt).toISOString()
            : "",
          createdAt: item?.createdAt ? new Date(item.createdAt).toISOString() : "",
        })),
        summary,
        pagination: {
          page,
          limit,
          totalCount,
          totalPages,
        },
        filters: {
          view,
          status: followUpStatus,
        },
      },
      { status: 200 },
    );
  } catch (error) {
    return handleDatabaseError(error, "Failed to load follow-ups.");
  }
}
