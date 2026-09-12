import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import CrmLead from "@/models/CrmLead";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  CONSENT_BASIS,
  CONSENT_GRANTED,
  CONSENT_POLICY_VERSION,
  normalizeConsentState,
} from "@/utils/consentState";
import { claimProvisionalLead, createCrmLeadEntry, findMergeableLead } from "@/utils/crmLead";
import {
  logWhatsAppRfidJoinFailure,
  reportSalesQualified,
  reportWhatsAppMapped,
} from "@/utils/googleAdsConversion";
import { canAccessCrm, canManageCrmAssignments } from "@/config/user-access";
import {
  CLIENT_TYPE_REQUIRED_MESSAGE,
  getCrmConfig,
  isAllowedClientType,
  isAllowedQuality,
  isAllowedStatus,
  isUsableClientType,
} from "@/utils/crmConfig";
import {
  CRM_LEAD_SOURCE_OPTIONS,
  buildLeadQuery,
  enrichCrmLeadsWithCampaignNames,
  enrichCrmLeadsWithVisitorAttribution,
  escapeRegex,
  formatCrmLeadPayload,
  getCrmAssignableUsers,
  normalizeCrmKey,
  normalizeEmail,
  normalizeLeadQuality,
  normalizeLeadStatus,
  normalizePhone,
  normalizeRfid,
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

  if (error?.name === "ValidationError") {
    const firstError = Object.values(error.errors || {})[0];
    const message = normalizeText(firstError?.message) || "Validation failed.";
    return NextResponse.json({ success: false, message }, { status: 400 });
  }

  return NextResponse.json({ success: false, message: fallbackMessage }, { status: 500 });
}

function csvCell(value) {
  const text = normalizeText(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function formatCsvDate(value) {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toLocaleString("en-IN");
}

function buildLeadsCsv(leads = []) {
  const headers = [
    "Date",
    "Name",
    "Mobile",
    "Email",
    "RFID",
    "Source",
    "Manual Source",
    "City",
    "Campaign",
    "Keyword",
    "Assigned User",
    "Assigned Phone",
    "Status",
    "Quality",
    "Requirement",
    "Notes",
    "Product Sold",
    "Page URL",
    "Updated At",
  ];

  const rows = leads.map((lead) => [
    formatCsvDate(lead?.createdAt),
    lead?.name,
    lead?.mobile,
    lead?.email,
    lead?.rfid,
    lead?.source,
    lead?.manualLeadSource,
    lead?.location?.city,
    lead?.attribution?.utmCampaign,
    lead?.attribution?.utmTerm,
    lead?.assignedUserName,
    lead?.assignedUserPhone,
    lead?.leadStatus,
    lead?.leadQuality,
    lead?.requirement,
    lead?.notes,
    lead?.productSold,
    lead?.pageUrl,
    formatCsvDate(lead?.updatedAt),
  ]);

  return [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
}

function normalizeManualSource(value) {
  const key = normalizeText(value).toLowerCase();
  if (!key) {
    return "phone_call";
  }
  if (!/^[a-z0-9_-]{3,40}$/.test(key)) {
    return "phone_call";
  }
  return key;
}

function resolveLeadSourceFromManualSource(value) {
  const manualSource = normalizeManualSource(value);
  if (manualSource === "whatsapp_manual") {
    return "whatsapp";
  }
  if (manualSource === "walk_in") {
    return "walk_in";
  }
  if (manualSource === "phone_call") {
    return "phone_call";
  }
  return "manual";
}

function isValidEmail(email) {
  if (!email) {
    return true;
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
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

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canAccessCrm(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to access CRM leads." },
      { status: 403 },
    );
  }

  try {
    await connectToDatabase();

    const searchParams = request.nextUrl.searchParams;
    const page = parsePositiveInt(searchParams.get("page"), 1, 1, 100000);
    const limit = parsePositiveInt(searchParams.get("limit"), 20, 1, 100);
    const skip = (page - 1) * limit;
    const query = await buildLeadQuery(searchParams);
    if (shouldRestrictToOwnAssignments(auth?.admin)) {
      const ownAssignmentMatch = buildOwnAssignmentMatch(auth.admin);
      if (query?.$and && Array.isArray(query.$and)) {
        query.$and.push(ownAssignmentMatch);
      } else if (Object.keys(query || {}).length > 0) {
        const existingQuery = { ...query };
        Object.keys(query).forEach((key) => delete query[key]);
        query.$and = [existingQuery, ownAssignmentMatch];
      } else {
        Object.assign(query, ownAssignmentMatch);
      }
    }

    const exportFormat = normalizeText(searchParams.get("export") || searchParams.get("format")).toLowerCase();
    if (exportFormat === "csv") {
      const exportLimit = parsePositiveInt(searchParams.get("exportLimit"), 10000, 1, 50000);
      const leads = await CrmLead.find(query)
        .sort({ createdAt: -1 })
        .limit(exportLimit)
        .lean();
      const enrichedLeads = await enrichCrmLeadsWithCampaignNames(
        await enrichCrmLeadsWithVisitorAttribution(leads),
      );
      const csv = `\uFEFF${buildLeadsCsv(enrichedLeads)}`;
      const today = new Date().toISOString().slice(0, 10);

      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="laptopex-leads-${today}.csv"`,
        },
      });
    }

    const [leads, totalCount, assignableUsers, crmConfig] = await Promise.all([
      CrmLead.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      CrmLead.countDocuments(query),
      getCrmAssignableUsers(),
      getCrmConfig(),
    ]);
    const enrichedLeads = await enrichCrmLeadsWithCampaignNames(
      await enrichCrmLeadsWithVisitorAttribution(leads),
    );

    const totalPages = totalCount > 0 ? Math.ceil(totalCount / limit) : 1;

    return NextResponse.json(
      {
        success: true,
        leads: enrichedLeads.map(formatCrmLeadPayload),
        pagination: {
          page,
          limit,
          totalCount: Number(totalCount) || 0,
          totalPages,
        },
        filterOptions: {
          sources: CRM_LEAD_SOURCE_OPTIONS,
          statuses: (crmConfig?.leadStatuses || []).filter((item) => item.isActive !== false),
          qualities: (crmConfig?.leadQualities || []).filter((item) => item.isActive !== false),
          clientTypeOptions: (crmConfig?.clientTypes || []).filter((item) => item.isActive !== false),
          clientBudgetOptions: (crmConfig?.leadBudgets || []).filter((item) => item.isActive !== false),
          shortNoteOptions: (crmConfig?.shortNoteOptions || []).filter((item) => item.isActive !== false),
          lostReasonOptions: (crmConfig?.lostReasonOptions || []).filter((item) => item.isActive !== false),
          defaults:
            crmConfig?.defaults || {
              status: "new",
              quality: "warm",
              budget: "budget_not_specified",
              clientType: "not_specified",
            },
          assignableUsers,
        },
      },
      { status: 200 },
    );
  } catch (error) {
    return handleDatabaseError(error, "Failed to load CRM leads.");
  }
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canAccessCrm(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to create CRM leads." },
      { status: 403 },
    );
  }

  try {
    const body = await request.json().catch(() => ({}));

    const name = normalizeText(body?.name);
    const mobile = normalizePhone(body?.mobile || body?.phone);
    const email = normalizeEmail(body?.email);
    const city = normalizeText(body?.city);
    const requirement = normalizeText(body?.requirement).slice(0, 3000);
    const manualLeadSource = normalizeManualSource(body?.leadSource || body?.manualLeadSource);
    const pageUrl = normalizeText(body?.pageUrl);
    const rfid = normalizeRfid(body?.rfid);
    const sessionId = normalizeText(body?.sessionId);
    const campaign = normalizeText(body?.utmCampaign || body?.campaign);
    const utmSource = normalizeText(body?.utmSource);
    const utmMedium = normalizeText(body?.utmMedium);
    const utmTerm = normalizeText(body?.utmTerm);
    const notes = normalizeText(body?.notes).slice(0, 5000);
    const leadStatus = normalizeLeadStatus(body?.leadStatus);
    const leadQuality = normalizeLeadQuality(body?.leadQuality);
    const clientTypeInput = normalizeCrmKey(body?.clientType);

    // Consent for a manually entered lead.
    //
    // The CRM form no longer asks - agents are not stopping mid-call for it, and
    // the business grants by default - so adConsent normally arrives absent and
    // lands in the first branch: granted, stamped implied_privacy_policy_default
    // because nothing was observed. A phone lead never saw the site notice, so
    // only the policy can speak for it, and that basis is what keeps these rows
    // separable from a visitor who really carried a consent cookie.
    //
    // The field is still read rather than dropped. An explicit answer - from the
    // API, or from an operator honouring an opt-out request under the privacy
    // policy - is kept verbatim and wins, including a refusal.
    const agentConsentState = normalizeConsentState(body?.adConsent);
    const manualConsent =
      agentConsentState === "unknown"
        ? {
            adUserDataConsent: CONSENT_GRANTED,
            adPersonalizationConsent: CONSENT_GRANTED,
            consentTimestamp: new Date(),
            consentPolicyVersion: CONSENT_POLICY_VERSION,
            consentBasis: CONSENT_BASIS.POLICY_DEFAULT,
          }
        : {
            adUserDataConsent: agentConsentState,
            adPersonalizationConsent: agentConsentState,
            consentTimestamp: new Date(),
            consentPolicyVersion: CONSENT_POLICY_VERSION,
            consentBasis: CONSENT_BASIS.AGENT,
          };
    const assignedUserIdInput = normalizeText(body?.assignedUserId || body?.assignedSalesUserId);

    if (!name) {
      return NextResponse.json({ success: false, message: "Name is required." }, { status: 400 });
    }

    if (!mobile) {
      return NextResponse.json(
        { success: false, message: "Valid mobile number is required." },
        { status: 400 },
      );
    }

    if (!isValidEmail(email)) {
      return NextResponse.json(
        { success: false, message: "Please enter a valid email address." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const [assignableUsers, crmConfig] = await Promise.all([getCrmAssignableUsers(), getCrmConfig()]);

    const canReassign = canManageCrmAssignments(auth?.admin?.role) || auth?.admin?.isSuperAdmin;
    const selectedAssignee = canReassign
      ? assignableUsers.find((item) => item.id === assignedUserIdInput) ||
        assignableUsers.find((item) => item.id === auth.admin.id) ||
        assignableUsers[0] ||
        null
      : assignableUsers.find((item) => item.id === auth.admin.id) || assignableUsers[0] || null;

    const resolvedLeadStatus =
      isAllowedStatus(leadStatus, crmConfig) ? leadStatus : crmConfig?.defaults?.status || "new";
    const resolvedLeadQuality =
      isAllowedQuality(leadQuality, crmConfig)
        ? leadQuality
        : crmConfig?.defaults?.quality || "warm";
    const resolvedClientType = isAllowedClientType(clientTypeInput, crmConfig)
      ? clientTypeInput
      : normalizeCrmKey(crmConfig?.defaults?.clientType) || "not_specified";

    // Creating a lead straight at Sales Qualified fires the same offline
    // conversion as any other route to that status, so it answers the same
    // question first. Without this the manual form was a way around the gate.
    if (resolvedLeadStatus === "sales_qualified" && !isUsableClientType(resolvedClientType)) {
      return NextResponse.json(
        { success: false, message: CLIENT_TYPE_REQUIRED_MESSAGE, code: "client_type_required" },
        { status: 400 },
      );
    }
    const source = resolveLeadSourceFromManualSource(manualLeadSource);

    // A WhatsApp click may already have banked a provisional lead carrying the
    // click id. Merge into it rather than inserting a second row - mobile is
    // the strongest match, RFID the fallback for the WhatsApp path.
    const { lead: mergeableLead, matchedOn, ambiguousAgentCandidates } = await findMergeableLead({
      mobile,
      rfid,
      assignedUserId: selectedAssignee?.id || "",
    });
    if (mergeableLead?._id) {
      const merged = await claimProvisionalLead({
        leadId: mergeableLead._id,
        name,
        mobile,
        email,
        requirement,
        location: { city },
        leadStatus: resolvedLeadStatus,
        leadQuality: resolvedLeadQuality,
        clientType: resolvedClientType,
        manualLeadSource,
        assignedUserId: selectedAssignee?.id || "",
        assignedUserName: selectedAssignee?.name || "",
        assignedUserPhone: selectedAssignee?.phone || "",
        attribution: { utmSource, utmMedium, utmCampaign: campaign, utmTerm },
        metadata: { createdByAdminId: auth.admin.id, manualEntry: true },
        // A provisional lead banked at click time may already carry a banner
        // answer. Only overwrite it when the agent actually collected one.
        consent: manualConsent,
        claimedByName: auth.admin.name,
      });

      if (notes) {
        await CrmLead.updateOne(
          { _id: mergeableLead._id },
          {
            $push: {
              timeline: toTimelineItem({
                actionType: "note",
                title: "Lead Note",
                description: notes,
                createdBy: auth.admin.id,
              }),
            },
          },
        );
      }

      // The RFID join succeeded: this manual entry has been tied to a specific
      // WhatsApp ad click. Only matchedOn === "rfid" counts — a mobile or
      // agent-window match merges a lead too, but neither is evidence that THIS
      // click produced it, and this conversion may only claim what was proven.
      //
      // reportWhatsAppMapped owns its own already-sent guard and its own
      // no_click_id skip, and it queues rather than calling Google, so this
      // cannot delay the agent or fail their request.
      let whatsappMappedConversion = null;
      if (matchedOn === "rfid") {
        whatsappMappedConversion = await reportWhatsAppMapped(mergeableLead._id, {
          context: "crm_manual_merge_rfid",
          mergedAt: new Date(),
        });
      }

      if (resolvedLeadStatus === "sales_qualified") {
        await reportSalesQualified(mergeableLead._id, { context: "crm_manual_merge" });
      }

      return NextResponse.json(
        {
          success: true,
          merged: true,
          matchedOn,
          ...(whatsappMappedConversion
            ? {
                whatsappConversion: {
                  queued: Boolean(whatsappMappedConversion.queued),
                  reason: whatsappMappedConversion.reason || "",
                },
              }
            : {}),
          message: `Merged into the existing lead matched on ${matchedOn}.`,
          lead: formatCrmLeadPayload(merged?.toObject?.() || merged),
        },
        { status: 200 },
      );
    }

    // An RFID was supplied and matched nothing. Previously silent — a mistyped or
    // stale RFID was indistinguishable from a lead that never had one. The
    // ambiguous-agent case is excluded: it is already recorded as
    // provisionalMergeAmbiguous on the lead below.
    if (rfid && !ambiguousAgentCandidates) {
      logWhatsAppRfidJoinFailure(rfid, { context: "crm_manual_add" });
    }

    const created = await createCrmLeadEntry({
      source,
      sourceRefId: `manual-${Date.now()}`,
      rfid,
      sessionId,
      consent: manualConsent,
      name,
      mobile,
      email,
      pageUrl,
      location: {
        city,
      },
      attribution: {
        utmSource,
        utmMedium,
        utmCampaign: campaign,
        utmTerm,
      },
      assignedUserId: selectedAssignee?.id || "",
      assignedUserName: selectedAssignee?.name || "",
      assignedUserPhone: selectedAssignee?.phone || "",
      requirement,
      leadStatus: resolvedLeadStatus,
      leadQuality: resolvedLeadQuality,
      clientType: resolvedClientType,
      manualLeadSource,
      metadata: {
        createdByAdminId: auth.admin.id,
        manualEntry: true,
        // Recorded when a provisional lead could not be matched because the
        // agent had several unclaimed clicks and no RFID was pasted. Makes the
        // resulting duplicate explainable instead of mysterious.
        ...(ambiguousAgentCandidates
          ? { provisionalMergeAmbiguous: true, provisionalCandidateCount: ambiguousAgentCandidates }
          : {}),
      },
    });

    const timeline = [
      toTimelineItem({
        actionType: "manual_lead",
        title: "Manual Lead Added",
        description: `Lead added manually by ${normalizeText(auth.admin.name)}.`,
        metadata: {
          manualLeadSource,
        },
        createdBy: auth.admin.id,
      }),
    ];

    if (notes) {
      timeline.push(
        toTimelineItem({
          actionType: "note",
          title: "Lead Note",
          description: notes,
          createdBy: auth.admin.id,
        }),
      );
    }

    const updated = await CrmLead.findByIdAndUpdate(
      created?._id,
      {
        $set: {
          notes,
          // A lead entered directly at sales_qualified never undergoes a status
          // *change*, so it leaves no timeline entry to derive the conversion
          // time from later. Stamp it at creation instead.
          ...(resolvedLeadStatus === "sales_qualified" ? { qualifiedAt: new Date() } : {}),
        },
        $push: { timeline: { $each: timeline } },
      },
      { returnDocument: "after" },
    ).lean();

    if (resolvedLeadStatus === "sales_qualified") {
      await reportSalesQualified(created?._id, { context: "crm_manual_create" });
    }

    return NextResponse.json(
      {
        success: true,
        message: "Manual lead created successfully.",
        lead: formatCrmLeadPayload(updated),
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    return handleDatabaseError(error, "Failed to create manual lead.");
  }
}
