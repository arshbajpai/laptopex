import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import CrmLead from "@/models/CrmLead";
import VisitorEvent from "@/models/VisitorEvent";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessCrm, canManageCrmAssignments } from "@/config/user-access";
import {
  CLIENT_TYPE_REQUIRED_MESSAGE,
  getCrmConfig,
  isAllowedLostReason,
  isAllowedQuality,
  isAllowedStatus,
  isUsableClientType,
  requiresClientTypeForConversion,
} from "@/utils/crmConfig";
import { reportSalesQualified } from "@/utils/googleAdsConversion";
import {
  CRM_FOLLOW_UP_TYPES,
  formatCrmLeadPayload,
  getCrmAssignableUsers,
  normalizeCrmKey,
  normalizeEmail,
  normalizeFollowUpType,
  normalizeLeadQuality,
  normalizeLeadStatus,
  normalizePhone,
  normalizeText,
  parseDate,
  toObjectId,
  toTimelineItem,
} from "@/utils/adminCrm";

function isValidLeadId(value) {
  const id = normalizeText(value);
  return id && mongoose.Types.ObjectId.isValid(id) ? id : "";
}

function isValidEmail(email) {
  if (!email) {
    return true;
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function normalizePincode(value) {
  const digits = normalizeText(value).replace(/\D+/g, "");
  if (!digits) {
    return "";
  }
  return /^\d{6}$/.test(digits) ? digits : "";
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

function canReassignLead(admin = {}, lead = {}) {
  return Boolean(
    admin?.isSuperAdmin || canManageCrmAssignments(admin?.role) || isLeadAssignedToAdmin(lead, admin),
  );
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

function normalizeUniqueKeys(value, max = 20) {
  const list = Array.isArray(value) ? value : [];
  const unique = new Set();
  const output = [];

  for (const item of list) {
    const key = normalizeCrmKey(item);
    if (!key || unique.has(key)) {
      continue;
    }
    unique.add(key);
    output.push(key);
    if (output.length >= max) {
      break;
    }
  }

  return output;
}

function areSameStringArrays(a = [], b = []) {
  if (a.length !== b.length) {
    return false;
  }
  return a.every((value, index) => value === b[index]);
}

const TERMINAL_LEAD_STATUSES = new Set(["lost", "sales_qualified", "converted"]);
const FOLLOW_UP_REMOVAL_ALLOWED_STATUSES = new Set(["lost", "sales_qualified"]);

function getPendingFollowUps(lead) {
  return Array.isArray(lead?.followUps)
    ? lead.followUps.filter((item) => normalizeText(item?.status) === "pending")
    : [];
}

function hasFuturePendingFollowUp(lead, now) {
  const nowMs = now instanceof Date ? now.getTime() : Date.now();
  return getPendingFollowUps(lead).some((item) => {
    const at = new Date(item?.nextFollowUpAt || 0).getTime();
    return Number.isFinite(at) && at > nowMs;
  });
}

function hasOverduePendingFollowUp(lead, now) {
  const nowMs = now instanceof Date ? now.getTime() : Date.now();
  return getPendingFollowUps(lead).some((item) => {
    const at = new Date(item?.nextFollowUpAt || 0).getTime();
    return Number.isFinite(at) && at <= nowMs;
  });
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

  const landingPages = await VisitorEvent.aggregate([
    {
      $match: {
        ...match,
        eventType: "landing_page_view",
      },
    },
    { $group: { _id: "$pagePath", count: { $sum: 1 }, lastViewedAt: { $max: "$eventAt" } } },
    { $sort: { lastViewedAt: -1 } },
    { $limit: 5 },
  ]);

  return {
    pagesVisited: landingPages.map((item) => ({
      path: normalizeText(item?._id),
      count: Number(item?.count) || 0,
      lastViewedAt: item?.lastViewedAt ? new Date(item.lastViewedAt).toISOString() : "",
    })),
    productsViewed: [],
    categoriesViewed: [],
    totalTimeMs: 0,
    totalPageViews: landingPages.reduce((total, item) => total + (Number(item?.count) || 0), 0),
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

    const [lead, assignableUsers, crmConfig, citySuggestionRows] = await Promise.all([
      CrmLead.findById(leadId).lean(),
      getCrmAssignableUsers(),
      getCrmConfig(),
      CrmLead.aggregate([
        {
          $match: {
            "location.city": { $type: "string", $ne: "" },
          },
        },
        {
          $group: {
            _id: { $toLower: "$location.city" },
            city: { $first: "$location.city" },
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1, city: 1 } },
        { $limit: 200 },
      ]),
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
          clientTypeOptions: (crmConfig?.clientTypes || []).filter((item) => item.isActive !== false),
          clientBudgetOptions: (crmConfig?.leadBudgets || []).filter((item) => item.isActive !== false),
          shortNoteOptions: (crmConfig?.shortNoteOptions || []).filter((item) => item.isActive !== false),
          lostReasonOptions: (crmConfig?.lostReasonOptions || []).filter((item) => item.isActive !== false),
          citySuggestions: (Array.isArray(citySuggestionRows) ? citySuggestionRows : []).map((item) =>
            normalizeText(item?.city),
          ),
          defaults:
            crmConfig?.defaults || {
              status: "new",
              quality: "warm",
              budget: "budget_not_specified",
              clientType: "not_specified",
            },
          followUpTypes: CRM_FOLLOW_UP_TYPES,
          assignableUsers,
        },
        permissions: {
          canReassign: canReassignLead(auth?.admin, lead),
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
    const clientTypeInput = normalizeCrmKey(body?.clientType);
    const clientBudgetInputs = Array.isArray(body?.clientBudgets) ? body.clientBudgets : null;
    const shortNoteInputs = Array.isArray(body?.shortNotes) ? body.shortNotes : null;
    const lostReasonInputs = Array.isArray(body?.lostReasons) ? body.lostReasons : null;
    const customerProfilePayload =
      body?.customerProfile && typeof body.customerProfile === "object" ? body.customerProfile : null;

    const followUpPayload = body?.followUp && typeof body.followUp === "object" ? body.followUp : null;
    const followUpDateInput = followUpPayload?.nextFollowUpAt || followUpPayload?.date;
    const followUpDate = followUpPayload ? parseDate(followUpDateInput) : null;
    const followUpType = followUpPayload
      ? normalizeFollowUpType(followUpPayload?.followUpType || followUpPayload?.type, "call")
      : "call";
    const followUpNote = followUpPayload ? normalizeText(followUpPayload?.note).slice(0, 1000) : "";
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

    const activeBudgetOptions = (Array.isArray(crmConfig?.leadBudgets) ? crmConfig.leadBudgets : []).filter(
      (item) => item.isActive !== false,
    );
    const activeClientTypeOptions = (Array.isArray(crmConfig?.clientTypes) ? crmConfig.clientTypes : []).filter(
      (item) => item.isActive !== false,
    );
    const activeClientTypeKeys = new Set(
      activeClientTypeOptions.map((item) => normalizeCrmKey(item?.key)).filter(Boolean),
    );
    const defaultClientTypeKey =
      normalizeCrmKey(crmConfig?.defaults?.clientType) ||
      normalizeCrmKey(activeClientTypeOptions[0]?.key) ||
      "not_specified";
    const activeBudgetKeys = new Set(activeBudgetOptions.map((item) => normalizeCrmKey(item?.key)).filter(Boolean));
    const defaultBudgetKey =
      normalizeCrmKey(crmConfig?.defaults?.budget) ||
      normalizeCrmKey(activeBudgetOptions[0]?.key) ||
      "budget_not_specified";

    const activeShortNoteKeys = new Set(
      (Array.isArray(crmConfig?.shortNoteOptions) ? crmConfig.shortNoteOptions : [])
        .filter((item) => item.isActive !== false)
        .map((item) => normalizeCrmKey(item?.key))
        .filter(Boolean),
    );
    const activeLostReasonKeys = new Set(
      (Array.isArray(crmConfig?.lostReasonOptions) ? crmConfig.lostReasonOptions : [])
        .filter((item) => item.isActive !== false)
        .map((item) => normalizeCrmKey(item?.key))
        .filter(Boolean),
    );

    const now = new Date();
    const timelineItems = [];
    const currentLeadStatus = normalizeLeadStatus(lead?.leadStatus, crmConfig?.defaults?.status || "new");
    const nextLeadStatus = leadStatusInput || currentLeadStatus;
    const leadStatusWillChange = Boolean(leadStatusInput && leadStatusInput !== currentLeadStatus);
    const isNextTerminalLeadStatus = TERMINAL_LEAD_STATUSES.has(nextLeadStatus);

    // clientType decides whether this conversion reports Rs 5,000 or Rs 1,000,
    // so qualifying a lead without one silently reports every corporate lead as
    // ordinary. Refuse before anything is mutated. The UI asks first, but the
    // UI can be bypassed and the spend is committed here.
    const effectiveClientType = Object.prototype.hasOwnProperty.call(body || {}, "clientType")
      ? clientTypeInput || defaultClientTypeKey
      : normalizeCrmKey(lead?.clientType, defaultClientTypeKey);
    if (
      leadStatusWillChange &&
      nextLeadStatus === "sales_qualified" &&
      requiresClientTypeForConversion(lead) &&
      !isUsableClientType(effectiveClientType)
    ) {
      return NextResponse.json(
        { success: false, message: CLIENT_TYPE_REQUIRED_MESSAGE, code: "client_type_required" },
        { status: 400 },
      );
    }
    const assignmentWillChange =
      Boolean(assignedUserIdInput) && assignedUserIdInput !== String(lead.assignedUserId || "");
    const isCurrentActiveLead = !TERMINAL_LEAD_STATUSES.has(currentLeadStatus);
    const hasOverduePendingFollowUpNow = hasOverduePendingFollowUp(lead, now);
    const hasFuturePendingFollowUpNow = hasFuturePendingFollowUp(lead, now);
    const followUpDateIsFuture = Boolean(followUpDate && followUpDate.getTime() > now.getTime());
    const followUpDateIsPastOrNow = Boolean(followUpDate && followUpDate.getTime() <= now.getTime());

    if (customerProfilePayload) {
      const nextName = normalizeText(customerProfilePayload?.name).slice(0, 120);
      const nextMobile = normalizePhone(customerProfilePayload?.mobile || customerProfilePayload?.phone);
      const nextEmail = normalizeEmail(customerProfilePayload?.email);
      const rawPincode = normalizeText(customerProfilePayload?.pincode);
      const nextPincode = normalizePincode(rawPincode);
      const nextCity = normalizeText(customerProfilePayload?.city).slice(0, 120);
      const nextAddress = normalizeText(customerProfilePayload?.address).slice(0, 500);

      if (!nextName) {
        return NextResponse.json(
          { success: false, message: "Customer name is required." },
          { status: 400 },
        );
      }
      if (!nextMobile) {
        return NextResponse.json(
          { success: false, message: "Valid customer mobile number is required." },
          { status: 400 },
        );
      }
      if (!isValidEmail(nextEmail)) {
        return NextResponse.json(
          { success: false, message: "Please enter a valid customer email address." },
          { status: 400 },
        );
      }
      if (rawPincode && !nextPincode) {
        return NextResponse.json(
          { success: false, message: "Pincode must be a valid 6 digit number." },
          { status: 400 },
        );
      }

      const hasProfileChanged =
        nextName !== normalizeText(lead?.name) ||
        nextMobile !== normalizePhone(lead?.mobile) ||
        nextEmail !== normalizeEmail(lead?.email) ||
        nextCity !== normalizeText(lead?.location?.city) ||
        nextPincode !== normalizeText(lead?.location?.pincode) ||
        nextAddress !== normalizeText(lead?.location?.address);

      if (hasProfileChanged) {
        lead.name = nextName;
        lead.mobile = nextMobile;
        lead.email = nextEmail;
        lead.location = {
          ...(lead.location || {}),
          city: nextCity,
          pincode: nextPincode,
          address: nextAddress,
        };
        timelineItems.push(
          toTimelineItem({
            actionType: "customer_info_updated",
            title: "Customer Information Updated",
            description: "Customer profile details were updated.",
            metadata: {
              name: nextName,
              mobile: nextMobile,
              email: nextEmail,
              city: nextCity,
              pincode: nextPincode,
              address: nextAddress,
            },
            createdBy: auth.admin.id,
          }),
        );
      }
    }

    if (nextLeadStatus === "lost") {
      const nextLostReasons = normalizeUniqueKeys(lostReasonInputs || lead?.lostReasons || [], 20);
      if (nextLostReasons.length === 0) {
        return NextResponse.json(
          { success: false, message: "Reason for lost is required when status is Lost." },
          { status: 400 },
        );
      }
    }

    if (followUpPayload && !followUpDate) {
      return NextResponse.json(
        {
          success: false,
          message: "Valid follow-up date is required.",
        },
        { status: 400 },
      );
    }
    if (followUpPayload && followUpDateIsPastOrNow) {
      return NextResponse.json(
        {
          success: false,
          message: "Next follow-up must be in future date/time.",
        },
        { status: 400 },
      );
    }
    if (followUpPayload) {
      if (!followUpNote) {
        return NextResponse.json(
          { success: false, message: "Follow-up note is required." },
          { status: 400 },
        );
      }
    }

    if (
      isCurrentActiveLead &&
      hasOverduePendingFollowUpNow &&
      (leadStatusWillChange || assignmentWillChange) &&
      !isNextTerminalLeadStatus
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "This lead has an overdue follow-up. Please schedule next follow-up first. Status or assignment change is blocked.",
        },
        { status: 400 },
      );
    }

    if (leadStatusWillChange && !isNextTerminalLeadStatus) {
      const hasValidFutureFollowUp = hasFuturePendingFollowUpNow || followUpDateIsFuture;
      if (!hasValidFutureFollowUp) {
        return NextResponse.json(
          {
            success: false,
            message: "Next follow-up schedule karna zaroori hai before changing status.",
          },
          { status: 400 },
        );
      }
    }

    if (completeFollowUpId && !followUpPayload) {
      return NextResponse.json(
        {
          success: false,
          message: "Next follow-up schedule karna zaroori hai before completing current follow-up.",
        },
        { status: 400 },
      );
    }

    let becameSalesQualified = false;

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

      if (leadStatusInput === "converted" || leadStatusInput === "sales_qualified") {
        lead.conversion = {
          isConverted: true,
          conversionType: orderNumberInput || orderIdInput ? "order" : "manual",
          orderId: orderIdInput,
          orderNumber: orderNumberInput,
          orderValue,
          convertedAt: now,
        };
      }

      if (leadStatusInput === "sales_qualified" && previous !== "sales_qualified") {
        becameSalesQualified = true;
      }
    }

    if (isNextTerminalLeadStatus && Array.isArray(lead.followUps) && lead.followUps.length > 0) {
      let cancelledPendingCount = 0;
      lead.followUps.forEach((item) => {
        if (normalizeText(item?.status) === "pending") {
          item.status = "cancelled";
          cancelledPendingCount += 1;
        }
      });
      if (cancelledPendingCount > 0) {
        timelineItems.push(
          toTimelineItem({
            actionType: "follow_up_cancelled",
            title: "Pending Follow-ups Cleared",
            description: `${cancelledPendingCount} pending follow-up(s) removed after lead moved to ${normalizeText(nextLeadStatus)}.`,
            metadata: {
              status: nextLeadStatus,
              cancelledPendingCount,
            },
            createdBy: auth.admin.id,
          }),
        );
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

    if (assignedUserIdInput && assignedUserIdInput !== String(lead.assignedUserId || "")) {
      if (!canReassignLead(auth?.admin, lead)) {
        return NextResponse.json(
          { success: false, message: "You can reassign only leads assigned to you." },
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

    if (Object.prototype.hasOwnProperty.call(body || {}, "clientType")) {
      const nextClientType = clientTypeInput || defaultClientTypeKey;
      if (!activeClientTypeKeys.has(nextClientType)) {
        return NextResponse.json(
          { success: false, message: "Selected client type is disabled in CRM settings." },
          { status: 400 },
        );
      }

      const currentClientType = normalizeCrmKey(lead?.clientType, defaultClientTypeKey) || defaultClientTypeKey;
      if (currentClientType !== nextClientType) {
        lead.clientType = nextClientType;
        timelineItems.push(
          toTimelineItem({
            actionType: "client_type_updated",
            title: "Client Type Updated",
            description: `Client type changed from ${currentClientType} to ${nextClientType}.`,
            metadata: { from: currentClientType, to: nextClientType },
            createdBy: auth.admin.id,
          }),
        );
      }
    }

    if (clientBudgetInputs) {
      const nextBudgets = normalizeUniqueKeys(clientBudgetInputs, 10);
      const invalidBudget = nextBudgets.find((item) => !activeBudgetKeys.has(item));
      if (invalidBudget) {
        return NextResponse.json(
          { success: false, message: "One or more selected budget values are invalid." },
          { status: 400 },
        );
      }

      const normalizedNextBudgets = nextBudgets.length > 0 ? nextBudgets : [defaultBudgetKey];
      const currentBudgets = normalizeUniqueKeys(lead?.clientBudgets || [], 10);
      if (!areSameStringArrays(currentBudgets, normalizedNextBudgets)) {
        lead.clientBudgets = normalizedNextBudgets;
        timelineItems.push(
          toTimelineItem({
            actionType: "client_budget_updated",
            title: "Client Budget Updated",
            description: `Client budget updated (${normalizedNextBudgets.join(", ")}).`,
            metadata: { clientBudgets: normalizedNextBudgets },
            createdBy: auth.admin.id,
          }),
        );
      }
    }

    if (shortNoteInputs) {
      const nextShortNotes = normalizeUniqueKeys(shortNoteInputs, 30);
      const invalidShortNote = nextShortNotes.find((item) => !activeShortNoteKeys.has(item));
      if (invalidShortNote) {
        return NextResponse.json(
          { success: false, message: "One or more selected short notes are invalid." },
          { status: 400 },
        );
      }

      const currentShortNotes = normalizeUniqueKeys(lead?.shortNotes || [], 30);
      if (!areSameStringArrays(currentShortNotes, nextShortNotes)) {
        lead.shortNotes = nextShortNotes;
        timelineItems.push(
          toTimelineItem({
            actionType: "short_notes_updated",
            title: "Short Notes Updated",
            description:
              nextShortNotes.length > 0
                ? `Short notes updated (${nextShortNotes.join(", ")}).`
                : "Short notes cleared.",
            metadata: { shortNotes: nextShortNotes },
            createdBy: auth.admin.id,
          }),
        );
      }
    }

    if (lostReasonInputs) {
      const nextLostReasons = normalizeUniqueKeys(lostReasonInputs, 20);
      const invalidLostReason = nextLostReasons.find((item) => !isAllowedLostReason(item, crmConfig));
      if (invalidLostReason || nextLostReasons.some((item) => !activeLostReasonKeys.has(item))) {
        return NextResponse.json(
          { success: false, message: "One or more selected lost reasons are invalid." },
          { status: 400 },
        );
      }

      if (nextLeadStatus === "lost" && nextLostReasons.length === 0) {
        return NextResponse.json(
          { success: false, message: "Reason for lost is required when status is Lost." },
          { status: 400 },
        );
      }

      const currentLostReasons = normalizeUniqueKeys(lead?.lostReasons || [], 20);
      if (!areSameStringArrays(currentLostReasons, nextLostReasons)) {
        lead.lostReasons = nextLostReasons;
        timelineItems.push(
          toTimelineItem({
            actionType: "lost_reasons_updated",
            title: "Lost Reasons Updated",
            description:
              nextLostReasons.length > 0
                ? `Lost reasons updated (${nextLostReasons.join(", ")}).`
                : "Lost reasons cleared.",
            metadata: { lostReasons: nextLostReasons },
            createdBy: auth.admin.id,
          }),
        );
      }
    }

    if (completeFollowUpId) {
      const followUp = lead.followUps.id(completeFollowUpId);
      if (!followUp) {
        return NextResponse.json(
          { success: false, message: "Follow-up not found." },
          { status: 404 },
        );
      }
      if (normalizeText(followUp?.status) !== "pending") {
        return NextResponse.json(
          { success: false, message: "Only pending follow-up can be completed." },
          { status: 400 },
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

    if (followUpPayload) {
      let cancelledPendingCount = 0;
      if (Array.isArray(lead.followUps)) {
        lead.followUps.forEach((item) => {
          if (normalizeText(item?.status) === "pending") {
            item.status = "cancelled";
            cancelledPendingCount += 1;
          }
        });
      }

      lead.followUps.push({
        followUpType,
        nextFollowUpAt: followUpDate,
        note: followUpNote,
        status: "pending",
        createdBy: auth.admin.id || null,
      });

      timelineItems.push(
        toTimelineItem({
          actionType: "follow_up_scheduled",
          title: "Follow Up Scheduled",
          description: `Next ${followUpType} follow-up scheduled for ${followUpDate.toLocaleString("en-IN")}.`,
          metadata: {
            followUpType,
            nextFollowUpAt: followUpDate.toISOString(),
            replacedPendingCount: cancelledPendingCount,
          },
          createdBy: auth.admin.id,
        }),
      );
    }

    if (cancelFollowUpId) {
      const effectiveLeadStatusForRemoval = normalizeLeadStatus(lead?.leadStatus, currentLeadStatus);
      if (!FOLLOW_UP_REMOVAL_ALLOWED_STATUSES.has(effectiveLeadStatusForRemoval)) {
        return NextResponse.json(
          {
            success: false,
            message: "Follow-up can be removed only when lead status is Lost or Sales Qualified.",
          },
          { status: 400 },
        );
      }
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

    if (becameSalesQualified) {
      // reportSalesQualified never throws and stamps qualifiedAt itself. The
      // result is logged rather than discarded - silent skips are what hid
      // this failure for months.
      await reportSalesQualified(lead._id, { context: "crm_lead_detail" });
    }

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
