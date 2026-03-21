import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import CrmLead from "@/models/CrmLead";
import VisitorEvent from "@/models/VisitorEvent";
import VisitorSession from "@/models/VisitorSession";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessCrm, canManageCrmAssignments } from "@/config/user-access";
import { getCrmConfig, isAllowedQuality, isAllowedStatus } from "@/utils/crmConfig";
import {
  CRM_FOLLOW_UP_TYPES,
  formatCrmLeadPayload,
  getCrmAssignableUsers,
  normalizeFollowUpType,
  normalizeLeadQuality,
  normalizeLeadStatus,
  normalizeText,
  parseDate,
  toObjectId,
  toTimelineItem,
} from "@/utils/adminCrm";

function isValidLeadId(value) {
  const id = normalizeText(value);
  return id && mongoose.Types.ObjectId.isValid(id) ? id : "";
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

function shouldRestrictToOwnAssignments(admin = {}) {
  return !admin?.isSuperAdmin && !canManageCrmAssignments(admin?.role);
}

function isLeadAssignedToAdmin(lead, admin = {}) {
  const leadAssignedId = String(lead?.assignedUserId || "");
  const adminId = normalizeText(admin?.id);
  const assignedName = normalizeText(lead?.assignedUserName).toLowerCase();
  const adminName = normalizeText(admin?.name).toLowerCase();

  return Boolean(
    (leadAssignedId && adminId && leadAssignedId === adminId) || (assignedName && adminName && assignedName === adminName),
  );
}

async function buildVisitorBehavior(lead) {
  const rfid = normalizeText(lead?.rfid);
  const sessionId = normalizeText(lead?.sessionId);

  if (!rfid && !sessionId) {
    return {
      pagesVisited: [],
      productsViewed: [],
      categoriesViewed: [],
      totalTimeMs: 0,
      totalPageViews: 0,
    };
  }

  const match = {};
  if (rfid) {
    match.rfid = rfid;
  } else if (sessionId) {
    match.sessionId = sessionId;
  }

  const [pagesVisited, productsViewed, categoriesViewed, sessionMetrics] = await Promise.all([
    VisitorEvent.aggregate([
      {
        $match: {
          ...match,
          eventType: { $in: ["page_view", "product_view", "category_view", "cart_view", "checkout_view"] },
        },
      },
      { $group: { _id: "$pagePath", count: { $sum: 1 }, lastViewedAt: { $max: "$eventAt" } } },
      { $sort: { count: -1, lastViewedAt: -1 } },
      { $limit: 25 },
    ]),
    VisitorEvent.aggregate([
      {
        $match: {
          ...match,
          eventType: "product_view",
        },
      },
      { $group: { _id: "$pagePath", count: { $sum: 1 }, lastViewedAt: { $max: "$eventAt" } } },
      { $sort: { count: -1 } },
      { $limit: 12 },
    ]),
    VisitorEvent.aggregate([
      {
        $match: {
          ...match,
          eventType: "category_view",
        },
      },
      { $group: { _id: "$pagePath", count: { $sum: 1 }, lastViewedAt: { $max: "$eventAt" } } },
      { $sort: { count: -1 } },
      { $limit: 12 },
    ]),
    VisitorSession.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          totalTimeMs: { $sum: "$metrics.totalTimeMs" },
          totalPageViews: { $sum: "$metrics.pageViews" },
        },
      },
    ]),
  ]);

  const metrics = sessionMetrics[0] || {};

  return {
    pagesVisited: pagesVisited.map((item) => ({
      path: normalizeText(item?._id),
      count: Number(item?.count) || 0,
      lastViewedAt: item?.lastViewedAt ? new Date(item.lastViewedAt).toISOString() : "",
    })),
    productsViewed: productsViewed.map((item) => ({
      path: normalizeText(item?._id),
      count: Number(item?.count) || 0,
      lastViewedAt: item?.lastViewedAt ? new Date(item.lastViewedAt).toISOString() : "",
    })),
    categoriesViewed: categoriesViewed.map((item) => ({
      path: normalizeText(item?._id),
      count: Number(item?.count) || 0,
      lastViewedAt: item?.lastViewedAt ? new Date(item.lastViewedAt).toISOString() : "",
    })),
    totalTimeMs: Number(metrics?.totalTimeMs) || 0,
    totalPageViews: Number(metrics?.totalPageViews) || 0,
  };
}

export async function GET(request, { params }) {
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
    const leadId = isValidLeadId(params?.id);
    if (!leadId) {
      return NextResponse.json({ success: false, message: "Invalid lead id." }, { status: 400 });
    }

    await connectToDatabase();

    const [lead, assignableUsers, crmConfig] = await Promise.all([
      CrmLead.findById(leadId).lean(),
      getCrmAssignableUsers(),
      getCrmConfig(),
    ]);

    if (!lead) {
      return NextResponse.json({ success: false, message: "Lead not found." }, { status: 404 });
    }
    if (shouldRestrictToOwnAssignments(auth?.admin) && !isLeadAssignedToAdmin(lead, auth.admin)) {
      return NextResponse.json(
        { success: false, message: "You can view only your assigned leads." },
        { status: 403 },
      );
    }

    const visitorBehavior = await buildVisitorBehavior(lead);

    return NextResponse.json(
      {
        success: true,
        lead: formatCrmLeadPayload(lead),
        visitorBehavior,
        options: {
          statuses: (crmConfig?.leadStatuses || []).filter((item) => item.isActive !== false),
          qualities: (crmConfig?.leadQualities || []).filter((item) => item.isActive !== false),
          defaults: crmConfig?.defaults || { status: "new", quality: "warm" },
          followUpTypes: CRM_FOLLOW_UP_TYPES,
          assignableUsers,
        },
      },
      { status: 200 },
    );
  } catch (error) {
    return handleDatabaseError(error, "Failed to load lead details.");
  }
}

export async function PATCH(request, { params }) {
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
    const leadId = isValidLeadId(params?.id);
    if (!leadId) {
      return NextResponse.json({ success: false, message: "Invalid lead id." }, { status: 400 });
    }

    const body = await request.json().catch(() => ({}));

    const leadStatusInput = normalizeLeadStatus(body?.leadStatus);
    const leadQualityInput = normalizeLeadQuality(body?.leadQuality);
    const notesInput = normalizeText(body?.notes).slice(0, 5000);
    const requirementInput = normalizeText(body?.requirement).slice(0, 3000);
    const productSoldInput = normalizeText(body?.productSold).slice(0, 300);
    const assignedUserIdInput = normalizeText(body?.assignedUserId);
    const orderNumberInput = normalizeText(body?.orderNumber).slice(0, 120);
    const orderValueInput = Number(body?.orderValue);
    const orderValue = Number.isFinite(orderValueInput) && orderValueInput >= 0 ? orderValueInput : 0;
    const orderIdInput = toObjectId(body?.orderId);
    const timelineNoteInput = normalizeText(body?.timelineNote).slice(0, 3000);

    const followUpPayload = body?.followUp && typeof body.followUp === "object" ? body.followUp : null;
    const completeFollowUpId = normalizeText(body?.completeFollowUpId || body?.followUpId);
    const cancelFollowUpId = normalizeText(body?.cancelFollowUpId);

    await connectToDatabase();
    const crmConfig = await getCrmConfig();
    const lead = await CrmLead.findById(leadId);

    if (!lead) {
      return NextResponse.json({ success: false, message: "Lead not found." }, { status: 404 });
    }
    if (shouldRestrictToOwnAssignments(auth?.admin) && !isLeadAssignedToAdmin(lead, auth.admin)) {
      return NextResponse.json(
        { success: false, message: "You can update only your assigned leads." },
        { status: 403 },
      );
    }

    if (leadStatusInput && !isAllowedStatus(leadStatusInput, crmConfig)) {
      return NextResponse.json(
        { success: false, message: "Selected status is disabled in CRM settings." },
        { status: 400 },
      );
    }

    if (leadQualityInput && !isAllowedQuality(leadQualityInput, crmConfig)) {
      return NextResponse.json(
        { success: false, message: "Selected quality is disabled in CRM settings." },
        { status: 400 },
      );
    }

    const now = new Date();
    const timelineItems = [];

    if (leadStatusInput && leadStatusInput !== lead.leadStatus) {
      const previous = normalizeText(lead.leadStatus) || "new";
      lead.leadStatus = leadStatusInput;
      lead.lastStatusUpdatedAt = now;
      lead.lastStatusUpdatedBy = auth.admin.id || null;
      timelineItems.push(
        toTimelineItem({
          actionType: "status_changed",
          title: "Lead Status Updated",
          description: `Status changed from ${previous} to ${leadStatusInput}.`,
          metadata: { from: previous, to: leadStatusInput },
          createdBy: auth.admin.id,
        }),
      );

      if (leadStatusInput === "converted") {
        lead.conversion = {
          isConverted: true,
          conversionType: orderNumberInput || orderIdInput ? "order" : "manual",
          orderId: orderIdInput,
          orderNumber: orderNumberInput,
          orderValue,
          convertedAt: now,
        };
      }
    }

    if (leadQualityInput && leadQualityInput !== lead.leadQuality) {
      const previous = normalizeText(lead.leadQuality) || "warm";
      lead.leadQuality = leadQualityInput;
      timelineItems.push(
        toTimelineItem({
          actionType: "quality_changed",
          title: "Lead Quality Updated",
          description: `Quality changed from ${previous} to ${leadQualityInput}.`,
          metadata: { from: previous, to: leadQualityInput },
          createdBy: auth.admin.id,
        }),
      );
    }

    if (typeof body?.notes === "string" && notesInput !== normalizeText(lead.notes)) {
      lead.notes = notesInput;
      timelineItems.push(
        toTimelineItem({
          actionType: "note",
          title: "Note Updated",
          description: notesInput || "Lead notes cleared.",
          createdBy: auth.admin.id,
        }),
      );
    }

    if (typeof body?.requirement === "string" && requirementInput !== normalizeText(lead.requirement)) {
      lead.requirement = requirementInput;
      timelineItems.push(
        toTimelineItem({
          actionType: "requirement_updated",
          title: "Requirement Updated",
          description: requirementInput || "Requirement cleared.",
          createdBy: auth.admin.id,
        }),
      );
    }

    if (typeof body?.productSold === "string" && productSoldInput !== normalizeText(lead.productSold)) {
      lead.productSold = productSoldInput;
      timelineItems.push(
        toTimelineItem({
          actionType: "product_updated",
          title: "Product Sold Updated",
          description: productSoldInput || "Product sold cleared.",
          createdBy: auth.admin.id,
        }),
      );
    }

    if (assignedUserIdInput) {
      if (!canManageCrmAssignments(auth?.admin?.role)) {
        return NextResponse.json(
          { success: false, message: "Only manager or super admin can reassign leads." },
          { status: 403 },
        );
      }

      const assignableUsers = await getCrmAssignableUsers();
      const selected = assignableUsers.find((item) => item.id === assignedUserIdInput);
      if (!selected) {
        return NextResponse.json(
          { success: false, message: "Selected sales user is invalid." },
          { status: 400 },
        );
      }

      if (String(lead.assignedUserId || "") !== selected.id) {
        const previousName = normalizeText(lead.assignedUserName) || "Unassigned";
        lead.assignedUserId = selected.id;
        lead.assignedUserName = selected.name;
        lead.assignedUserPhone = selected.phone;
        timelineItems.push(
          toTimelineItem({
            actionType: "lead_reassigned",
            title: "Lead Reassigned",
            description: `Lead reassigned from ${previousName} to ${selected.name}.`,
            metadata: {
              fromUserName: previousName,
              toUserName: selected.name,
              toUserId: selected.id,
            },
            createdBy: auth.admin.id,
          }),
        );
      }
    }

    if (followUpPayload) {
      const nextFollowUpAt = parseDate(followUpPayload?.nextFollowUpAt || followUpPayload?.date);
      const followUpType = normalizeFollowUpType(followUpPayload?.followUpType || followUpPayload?.type, "call");
      const followUpNote = normalizeText(followUpPayload?.note).slice(0, 1000);

      if (!nextFollowUpAt) {
        return NextResponse.json(
          { success: false, message: "Valid follow-up date is required." },
          { status: 400 },
        );
      }

      lead.followUps.push({
        followUpType,
        nextFollowUpAt,
        note: followUpNote,
        status: "pending",
        createdBy: auth.admin.id || null,
      });

      timelineItems.push(
        toTimelineItem({
          actionType: "follow_up_scheduled",
          title: "Follow Up Scheduled",
          description: `Next ${followUpType} follow-up scheduled for ${nextFollowUpAt.toLocaleString("en-IN")}.`,
          metadata: {
            followUpType,
            nextFollowUpAt: nextFollowUpAt.toISOString(),
          },
          createdBy: auth.admin.id,
        }),
      );
    }

    if (completeFollowUpId) {
      const followUp = lead.followUps.id(completeFollowUpId);
      if (!followUp) {
        return NextResponse.json(
          { success: false, message: "Follow-up not found." },
          { status: 404 },
        );
      }

      followUp.status = "completed";
      followUp.completedAt = now;
      followUp.completedBy = auth.admin.id || null;
      timelineItems.push(
        toTimelineItem({
          actionType: "follow_up_completed",
          title: "Follow Up Completed",
          description: `Follow-up marked as completed (${normalizeText(followUp.followUpType)}).`,
          metadata: {
            followUpId: completeFollowUpId,
          },
          createdBy: auth.admin.id,
        }),
      );
    }

    if (cancelFollowUpId) {
      const followUp = lead.followUps.id(cancelFollowUpId);
      if (!followUp) {
        return NextResponse.json(
          { success: false, message: "Follow-up not found." },
          { status: 404 },
        );
      }

      followUp.status = "cancelled";
      timelineItems.push(
        toTimelineItem({
          actionType: "follow_up_cancelled",
          title: "Follow Up Cancelled",
          description: `Follow-up cancelled (${normalizeText(followUp.followUpType)}).`,
          metadata: {
            followUpId: cancelFollowUpId,
          },
          createdBy: auth.admin.id,
        }),
      );
    }

    if (timelineNoteInput) {
      timelineItems.push(
        toTimelineItem({
          actionType: "note",
          title: "Timeline Note",
          description: timelineNoteInput,
          createdBy: auth.admin.id,
        }),
      );
    }

    if (timelineItems.length > 0) {
      lead.timeline.push(...timelineItems);
    }

    await lead.save();
    const updated = await CrmLead.findById(lead._id).lean();

    return NextResponse.json(
      {
        success: true,
        message: "Lead updated successfully.",
        lead: formatCrmLeadPayload(updated),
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

    return handleDatabaseError(error, "Failed to update lead.");
  }
}
