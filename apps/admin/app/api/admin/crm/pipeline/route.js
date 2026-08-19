import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import CrmLead from "@/models/CrmLead";
import { withRealLeads } from "@/utils/crmAnalytics";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessCrm, canManageCrmAssignments } from "@/config/user-access";
import {
  CLIENT_TYPE_REQUIRED_MESSAGE,
  getCrmConfig,
  isAllowedClientType,
  isAllowedStatus,
  isUsableClientType,
  requiresClientTypeForConversion,
} from "@/utils/crmConfig";
import { reportSalesQualified } from "@/utils/googleAdsConversion";
import {
  escapeRegex,
  normalizeLeadStatus,
  normalizeSource,
  normalizeText,
  parsePositiveInt,
  toObjectId,
  toTimelineItem,
} from "@/utils/adminCrm";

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

function isLeadAssignedToAdmin(lead, admin = {}) {
  const leadAssignedId = String(lead?.assignedUserId || "");
  const adminId = normalizeText(admin?.id);
  const adminName = normalizeText(admin?.name).toLowerCase();
  const assignedName = normalizeText(lead?.assignedUserName).toLowerCase();
  return Boolean(
    (leadAssignedId && adminId && leadAssignedId === adminId) || (assignedName && adminName && assignedName === adminName),
  );
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canAccessCrm(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to access CRM pipeline." },
      { status: 403 },
    );
  }

  try {
    await connectToDatabase();

    const searchParams = request.nextUrl.searchParams;
    const source = normalizeSource(searchParams.get("source"));
    const limitPerStatus = parsePositiveInt(searchParams.get("limit"), 50, 1, 200);
    const crmConfig = await getCrmConfig();
    const pipelineStatuses = (crmConfig?.leadStatuses || [])
      .filter((item) => item.isActive !== false)
      .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0));
    const statusKeys = pipelineStatuses.map((item) => item.key);

    // Unmapped WhatsApp clicks all sit at "not_contacted" and would fill that
    // column with cards nobody can act on - they have no name and no number.
    const query = withRealLeads({
      leadStatus: { $in: statusKeys.length > 0 ? statusKeys : [crmConfig?.defaults?.status || "new"] },
    });
    if (source) {
      query.source = source;
    }
    if (shouldRestrictToOwnAssignments(auth?.admin)) {
      query.$and = [buildOwnAssignmentMatch(auth.admin)];
    }

    const leads = await CrmLead.find(query)
      .sort({ updatedAt: -1 })
      .limit(limitPerStatus * Math.max(statusKeys.length, 1))
      .lean();

    const columnKeys = statusKeys.length > 0 ? statusKeys : [crmConfig?.defaults?.status || "new"];
    const columns = columnKeys.reduce((accumulator, status) => {
      accumulator[status] = [];
      return accumulator;
    }, {});

    leads.forEach((lead) => {
      const status = normalizeText(lead?.leadStatus).toLowerCase();
      if (!columns[status]) {
        return;
      }
      if (columns[status].length >= limitPerStatus) {
        return;
      }

      const nextPendingFollowUp = Array.isArray(lead?.followUps)
        ? lead.followUps
            .filter((item) => normalizeText(item?.status) === "pending")
            .sort((a, b) =>
              new Date(a?.nextFollowUpAt || 0).getTime() - new Date(b?.nextFollowUpAt || 0).getTime(),
            )[0]
        : null;

      columns[status].push({
        id: lead?._id?.toString?.() || "",
        name: normalizeText(lead?.name) || "Anonymous",
        mobile: normalizeText(lead?.mobile),
        source: normalizeText(lead?.source),
        clientType: normalizeText(lead?.clientType) || "not_specified",
        assignedUserName: normalizeText(lead?.assignedUserName) || "Unassigned",
        leadQuality: normalizeText(lead?.leadQuality) || crmConfig?.defaults?.quality || "warm",
        pageUrl: normalizeText(lead?.pageUrl),
        nextFollowUpAt: nextPendingFollowUp?.nextFollowUpAt
          ? new Date(nextPendingFollowUp.nextFollowUpAt).toISOString()
          : "",
        createdAt: lead?.createdAt ? new Date(lead.createdAt).toISOString() : "",
        updatedAt: lead?.updatedAt ? new Date(lead.updatedAt).toISOString() : "",
      });
    });

    const counts = Object.keys(columns).reduce((accumulator, status) => {
      accumulator[status] = columns[status].length;
      return accumulator;
    }, {});

    return NextResponse.json(
      {
        success: true,
        columns,
        counts,
        statuses: columnKeys,
        statusMeta: pipelineStatuses,
        // The board needs these to render the client-type prompt before a card
        // can be dropped into Sales Qualified.
        clientTypeOptions: (crmConfig?.clientTypes || []).filter((item) => item.isActive !== false),
      },
      { status: 200 },
    );
  } catch (error) {
    return handleDatabaseError(error, "Failed to load CRM pipeline.");
  }
}

export async function PATCH(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canAccessCrm(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to update CRM pipeline." },
      { status: 403 },
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const leadId = normalizeText(body?.leadId);
    const nextStatus = normalizeLeadStatus(body?.leadStatus);
    // Sent by the client-type dialog so the answer and the move land together.
    const clientTypeInput = normalizeText(body?.clientType).toLowerCase();

    if (!leadId) {
      return NextResponse.json({ success: false, message: "Lead id is required." }, { status: 400 });
    }

    await connectToDatabase();
    const crmConfig = await getCrmConfig();

    if (!nextStatus || !isAllowedStatus(nextStatus, crmConfig)) {
      return NextResponse.json({ success: false, message: "Invalid lead status." }, { status: 400 });
    }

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

    const previousStatus = normalizeText(lead.leadStatus) || crmConfig?.defaults?.status || "new";
    if (previousStatus === nextStatus) {
      return NextResponse.json({ success: true, message: "No changes detected." }, { status: 200 });
    }

    if (clientTypeInput && isAllowedClientType(clientTypeInput, crmConfig)) {
      lead.clientType = clientTypeInput;
    }

    const becameSalesQualified = nextStatus === "sales_qualified" && previousStatus !== "sales_qualified";

    // Same gate as the lead detail PATCH. Dragging a card into Sales Qualified
    // commits the same spend as saving the form, so it cannot be the cheap way
    // around the question.
    if (
      becameSalesQualified &&
      requiresClientTypeForConversion(lead) &&
      !isUsableClientType(lead?.clientType)
    ) {
      return NextResponse.json(
        { success: false, message: CLIENT_TYPE_REQUIRED_MESSAGE, code: "client_type_required" },
        { status: 400 },
      );
    }

    lead.leadStatus = nextStatus;
    lead.lastStatusUpdatedAt = new Date();
    lead.lastStatusUpdatedBy = auth.admin.id || null;
    lead.timeline.push(
      toTimelineItem({
        actionType: "pipeline_move",
        title: "Pipeline Stage Changed",
        description: `Lead moved from ${previousStatus} to ${nextStatus}.`,
        metadata: {
          from: previousStatus,
          to: nextStatus,
        },
        createdBy: auth.admin.id,
      }),
    );

    if (nextStatus === "converted") {
      lead.conversion = {
        isConverted: true,
        conversionType: lead.conversion?.orderNumber ? "order" : "manual",
        orderId: lead.conversion?.orderId || null,
        orderNumber: lead.conversion?.orderNumber || "",
        orderValue: Number(lead.conversion?.orderValue) || 0,
        convertedAt: new Date(),
      };
    }

    await lead.save();

    if (becameSalesQualified) {
      await reportSalesQualified(lead._id, { context: "crm_pipeline" });
    }

    return NextResponse.json(
      {
        success: true,
        message: "Lead stage updated.",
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

    return handleDatabaseError(error, "Failed to update lead stage.");
  }
}
