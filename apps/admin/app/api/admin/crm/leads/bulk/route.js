import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import CrmLead from "@/models/CrmLead";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessCrm, canManageCrmAssignments } from "@/config/user-access";
import {
  escapeRegex,
  getCrmAssignableUsers,
  normalizeText,
  toObjectId,
  toTimelineItem,
} from "@/utils/adminCrm";

const TERMINAL_LEAD_STATUSES = new Set(["lost", "sales_qualified", "converted"]);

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

function buildOwnAssignmentMatch(admin = {}) {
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
    conditions.push({ assignedUserName: new RegExp(`^${escapeRegex(adminName)}$`, "i") });
  }

  if (conditions.length === 0) {
    return { assignedUserId: null };
  }
  if (conditions.length === 1) {
    return conditions[0];
  }
  return { $or: conditions };
}

function normalizeLeadIds(value) {
  const rawIds = Array.isArray(value) ? value : [];
  const uniqueIds = new Set();

  rawIds.forEach((item) => {
    const objectId = toObjectId(item);
    if (objectId) {
      uniqueIds.add(objectId.toString());
    }
  });

  return Array.from(uniqueIds).slice(0, 500);
}

function hasOverduePendingFollowUp(lead, now) {
  const nowMs = now instanceof Date ? now.getTime() : Date.now();
  return Array.isArray(lead?.followUps)
    ? lead.followUps.some((item) => {
        if (normalizeText(item?.status) !== "pending") {
          return false;
        }
        const at = new Date(item?.nextFollowUpAt || 0).getTime();
        return Number.isFinite(at) && at <= nowMs;
      })
    : false;
}

export async function PATCH(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canAccessCrm(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to update CRM leads." },
      { status: 403 },
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const leadIds = normalizeLeadIds(body?.leadIds);
    const assignedUserIdInput = normalizeText(body?.assignedUserId);

    if (leadIds.length === 0) {
      return NextResponse.json(
        { success: false, message: "Please select at least one lead." },
        { status: 400 },
      );
    }

    if (!assignedUserIdInput) {
      return NextResponse.json(
        { success: false, message: "Assigned user is required for bulk update." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const assignableUsers = await getCrmAssignableUsers();
    const selected = assignableUsers.find((item) => item.id === assignedUserIdInput);
    if (!selected) {
      return NextResponse.json(
        { success: false, message: "Selected sales user is invalid." },
        { status: 400 },
      );
    }

    const query = {
      _id: { $in: leadIds.map((id) => toObjectId(id)).filter(Boolean) },
    };
    if (shouldRestrictToOwnAssignments(auth?.admin)) {
      query.$and = [buildOwnAssignmentMatch(auth.admin)];
    }

    const leads = await CrmLead.find(query);
    if (leads.length === 0) {
      return NextResponse.json(
        { success: false, message: "No selected leads are available for assignment update." },
        { status: 404 },
      );
    }

    const now = new Date();
    let updatedCount = 0;
    let unchangedCount = 0;
    let skippedCount = leadIds.length - leads.length;

    for (const lead of leads) {
      if (String(lead.assignedUserId || "") === selected.id) {
        unchangedCount += 1;
        continue;
      }

      const currentStatus = normalizeText(lead?.leadStatus) || "new";
      if (!TERMINAL_LEAD_STATUSES.has(currentStatus) && hasOverduePendingFollowUp(lead, now)) {
        skippedCount += 1;
        continue;
      }

      const previousName = normalizeText(lead.assignedUserName) || "Unassigned";
      lead.assignedUserId = selected.id;
      lead.assignedUserName = selected.name;
      lead.assignedUserPhone = selected.phone;
      lead.timeline.push(
        toTimelineItem({
          actionType: "lead_reassigned",
          title: "Lead Reassigned",
          description: `Lead reassigned from ${previousName} to ${selected.name}.`,
          metadata: {
            fromUserName: previousName,
            toUserName: selected.name,
            toUserId: selected.id,
            bulkUpdate: true,
          },
          createdBy: auth.admin.id,
        }),
      );
      await lead.save();
      updatedCount += 1;
    }

    return NextResponse.json(
      {
        success: true,
        message: "Bulk assignment updated successfully.",
        requestedCount: leadIds.length,
        updatedCount,
        unchangedCount,
        skippedCount,
      },
      { status: 200 },
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    return handleDatabaseError(error, "Failed to bulk update leads.");
  }
}
