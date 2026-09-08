import mongoose from "mongoose";
import CrmLead from "@/models/CrmLead";
import LeadAssignment from "@/models/LeadAssignment";
import ContactLead from "@/models/ContactLead";
import User from "@/models/User";
import { FORM_SUBMISSION_DISTRIBUTION_ASSIGNABLE_ROLE_IDS } from "@/config/user-access";
import { getCrmConfig, isAllowedClientType, isAllowedQuality, isAllowedStatus } from "@/utils/crmConfig";
import { resolveNextFormAssignee } from "@/utils/formSubmissionDistribution";
import {
  ensureRfidOwnership,
  getRfidOwnership,
  normalizeRfid as normalizeOwnershipRfid,
} from "@/utils/rfidOwnership";
import { enforceRfidOwnerAcrossLeads } from "@/utils/rfidOwnershipCleanup";
import { toLeadConsentFields } from "@/utils/consentState";
import { reportSalesQualified } from "@/utils/googleAdsConversion";

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

function normalizePhone(value) {
  let digits = normalizeText(value).replace(/\D+/g, "");
  if (!digits) {
    return "";
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  if (digits.length === 10) {
    digits = `91${digits}`;
  }
  if (!/^\d{11,15}$/.test(digits)) {
    return "";
  }
  return digits;
}

function toObjectId(value) {
  const text = normalizeText(value);
  if (!text || !mongoose.Types.ObjectId.isValid(text)) {
    return null;
  }
  return new mongoose.Types.ObjectId(text);
}

function normalizeRfid(value) {
  return normalizeOwnershipRfid(value);
}

function normalizeOrderStatus(value) {
  return normalizeText(value).toLowerCase();
}

export function isSalesQualifiedOrderStatus(value) {
  const status = normalizeOrderStatus(value);
  if (!status) {
    return false;
  }
  return status !== "pending" && status !== "cancelled";
}

function normalizeLocation(value = {}) {
  return {
    address: normalizeText(value?.address),
    city: normalizeText(value?.city),
    state: normalizeText(value?.state),
    country: normalizeText(value?.country),
    pincode: normalizeText(value?.pincode),
    locationSource: normalizeText(value?.locationSource || value?.location_source),
  };
}

function buildTimelineItem({
  actionType = "note",
  title = "",
  description = "",
  metadata = {},
  createdBy = null,
} = {}) {
  return {
    actionType: normalizeText(actionType).toLowerCase() || "note",
    title: normalizeText(title),
    description: normalizeText(description),
    metadata: metadata && typeof metadata === "object" ? metadata : {},
    createdBy: toObjectId(createdBy),
    createdAt: new Date(),
  };
}

function normalizeClickId(value) {
  // Click identifiers are case-sensitive - never lowercased.
  return normalizeText(value).slice(0, 512);
}

function normalizeAttribution(value = {}) {
  const utmId = normalizeText(value?.utmId || value?.utm_id).slice(0, 160);
  const utmCampaign = normalizeText(value?.utmCampaign || value?.utm_campaign).toLowerCase();
  const gadCampaignId = normalizeClickId(value?.gadCampaignId || value?.gad_campaignid);

  return {
    trafficSource: normalizeText(value?.trafficSource || "direct").toLowerCase(),
    sourceType: normalizeText(value?.sourceType || "direct").toLowerCase(),
    trafficType: normalizeText(value?.trafficType || value?.traffic_type || "direct").toLowerCase(),
    isPaid: Boolean(value?.isPaid ?? value?.is_paid ?? false),
    referrerUrl: normalizeText(value?.referrerUrl || value?.referrer_url),
    referrerHost: normalizeText(value?.referrerHost || value?.referrer_host).toLowerCase(),
    searchEngine: normalizeText(value?.searchEngine || value?.search_engine).toLowerCase(),
    utmSource: normalizeText(value?.utmSource || value?.utm_source).toLowerCase(),
    utmMedium: normalizeText(value?.utmMedium || value?.utm_medium).toLowerCase(),
    utmCampaign,
    utmTerm: normalizeText(value?.utmTerm || value?.utm_term).toLowerCase(),
    utmContent: normalizeText(value?.utmContent || value?.utm_content).toLowerCase(),
    utmId,
    gclid: normalizeClickId(value?.gclid),
    gbraid: normalizeClickId(value?.gbraid),
    wbraid: normalizeClickId(value?.wbraid),
    msclkid: normalizeClickId(value?.msclkid),
    srsltid: normalizeClickId(value?.srsltid),
    gadCampaignId,
    gadSource: normalizeClickId(value?.gadSource || value?.gad_source),
    adGroupId: normalizeClickId(value?.adGroupId || value?.adgroupid),
    // Resolution order is fixed: utm_id -> utm_campaign -> gad_campaignid.
    campaignId: normalizeText(value?.campaignId) || utmId || utmCampaign || gadCampaignId || "",
    campaignName: normalizeText(value?.campaignName),
    adGroupName: normalizeText(value?.adGroupName),
    landingPage: normalizeText(value?.landingPage || value?.landingPageUrl).slice(0, 1024),
  };
}

async function resolveFallbackAssignee() {
  const user = await User.findOne({
    role: { $in: FORM_SUBMISSION_DISTRIBUTION_ASSIGNABLE_ROLE_IDS },
    isActive: { $ne: false },
    $or: [{ status: "active" }, { status: { $exists: false } }, { status: null }],
  })
    .sort({ createdAt: 1 })
    .select("_id name mobileNumber whatsappNumber phone")
    .lean();

  if (!user) {
    return {
      assignedUserId: null,
      assignedUserName: "",
      assignedUserPhone: "",
    };
  }

  return {
    assignedUserId: toObjectId(user._id),
    assignedUserName: normalizeText(user.name),
    assignedUserPhone: normalizePhone(
      user.whatsappNumber || user.mobileNumber || user.phone,
    ),
  };
}

async function resolveAssigneeFromSignals({ rfid = "", mobile = "" } = {}) {
  const normalizedRfid = normalizeRfid(rfid);
  const normalizedMobile = normalizePhone(mobile);

  if (normalizedRfid) {
    const assignment = await LeadAssignment.findOne({
      rfid: normalizedRfid,
      assignedUserId: { $ne: null },
    })
      .sort({ createdAt: -1 })
      .select("assignedUserId assignedUserName assignedPhone")
      .lean();

    if (assignment?.assignedUserId) {
      return {
        assignedUserId: toObjectId(assignment.assignedUserId),
        assignedUserName: normalizeText(assignment.assignedUserName),
        assignedUserPhone: normalizePhone(assignment.assignedPhone),
      };
    }
  }

  if (normalizedMobile) {
    const lead = await ContactLead.findOne({
      phone: normalizedMobile,
      assignedUserId: { $ne: null },
    })
      .sort({ createdAt: -1 })
      .select("assignedUserId assignedUserName assignedUserPhone")
      .lean();

    if (lead?.assignedUserId) {
      return {
        assignedUserId: toObjectId(lead.assignedUserId),
        assignedUserName: normalizeText(lead.assignedUserName),
        assignedUserPhone: normalizePhone(lead.assignedUserPhone),
      };
    }
  }

  return resolveFallbackAssignee();
}

function normalizeAssigneePayload(value = {}) {
  return {
    assignedUserId: toObjectId(value?.assignedUserId || value?.userId),
    assignedUserName: normalizeText(value?.assignedUserName || value?.name),
    assignedUserPhone: normalizePhone(value?.assignedUserPhone || value?.phone),
    assignedUserEmail: normalizeEmail(value?.assignedUserEmail || value?.email),
  };
}

async function resolveOwnedAssignee({ rfid = "", source = "order" } = {}) {
  const normalizedRfid = normalizeRfid(rfid);
  if (!normalizedRfid) {
    return null;
  }
  const owner = await getRfidOwnership(normalizedRfid, { touch: true, source });
  if (!owner) {
    return null;
  }
  return normalizeAssigneePayload(owner);
}

async function resolveNewOwnedAssignee({ rfid = "", source = "order" } = {}) {
  const normalizedRfid = normalizeRfid(rfid);
  if (!normalizedRfid) {
    return null;
  }

  const distribution = await resolveNextFormAssignee({ incrementPointer: true });
  const fallbackCandidate = normalizeAssigneePayload(distribution?.assigned);
  const ownership = await ensureRfidOwnership({
    rfid: normalizedRfid,
    source,
    candidate: fallbackCandidate,
    metadata: {
      queueIndex: Number.isFinite(distribution?.queueIndex) ? distribution.queueIndex : -1,
      pointerBeforeIncrement: Number(distribution?.pointerBeforeIncrement) || 0,
      fallback: Boolean(distribution?.fallback),
    },
  });
  if (ownership?.owner) {
    return normalizeAssigneePayload(ownership.owner);
  }
  return fallbackCandidate;
}

export async function createCrmLeadEntry({
  source = "form",
  sourceRefId = "",
  leadAssignmentId = null,
  rfid = "",
  gclid = "",
  sessionId = "",
  name = "",
  mobile = "",
  email = "",
  pageUrl = "",
  location = {},
  attribution = {},
  assignedUserId = null,
  assignedUserName = "",
  assignedUserPhone = "",
  requirement = "",
  leadQuality = "",
  clientType = "",
  manualLeadSource = "",
  productSold = "",
  leadStatus = "",
  conversion = {},
  metadata = {},
  consent = {},
} = {}) {
  const crmConfig = await getCrmConfig();
  const requestedStatus = normalizeText(leadStatus).toLowerCase();
  const requestedQuality = normalizeText(leadQuality).toLowerCase();
  const normalizedStatus = isAllowedStatus(requestedStatus, crmConfig)
    ? requestedStatus
    : crmConfig?.defaults?.status || "new";
  const normalizedQuality = isAllowedQuality(requestedQuality, crmConfig)
    ? requestedQuality
    : crmConfig?.defaults?.quality || "warm";
  const requestedClientType = normalizeText(clientType).toLowerCase();
  const normalizedClientType = isAllowedClientType(requestedClientType, crmConfig)
    ? requestedClientType
    : crmConfig?.defaults?.clientType || "not_specified";
  const normalizedRfid = normalizeRfid(rfid);

  let normalizedAssignee = normalizeAssigneePayload({
    assignedUserId,
    assignedUserName,
    assignedUserPhone,
  });
  if (normalizedRfid && (normalizedAssignee.assignedUserId || normalizedAssignee.assignedUserPhone)) {
    const ownership = await ensureRfidOwnership({
      rfid: normalizedRfid,
      source,
      candidate: normalizedAssignee,
      metadata: {
        sourceRefId: normalizeText(sourceRefId),
      },
    });
    if (ownership?.owner) {
      normalizedAssignee = normalizeAssigneePayload(ownership.owner);
    }
    try {
      await enforceRfidOwnerAcrossLeads({
        rfid: normalizedRfid,
        owner: normalizedAssignee,
      });
    } catch {
      // Do not block CRM lead creation on history sync failures.
    }
  }

  const normalizedAttribution = normalizeAttribution(attribution);

  return CrmLead.create({
    source,
    sourceRefId: normalizeText(sourceRefId),
    leadAssignmentId: toObjectId(leadAssignmentId),
    rfid: normalizedRfid,
    gclid: normalizeClickId(gclid) || normalizedAttribution.gclid,
    gbraid: normalizedAttribution.gbraid,
    wbraid: normalizedAttribution.wbraid,
    sessionId: normalizeText(sessionId),
    // Snapshotted at capture time. See the schema comment on adUserDataConsent -
    // the browser that answered is gone by the time the conversion uploads.
    ...toLeadConsentFields(consent),
    name: normalizeText(name),
    mobile: normalizePhone(mobile),
    email: normalizeEmail(email),
    pageUrl: normalizeText(pageUrl),
    location: normalizeLocation(location),
    attribution: normalizedAttribution,
    assignedUserId: normalizedAssignee.assignedUserId,
    assignedUserName: normalizedAssignee.assignedUserName,
    assignedUserPhone: normalizedAssignee.assignedUserPhone,
    requirement: normalizeText(requirement),
    leadQuality: normalizedQuality,
    clientType: normalizedClientType,
    manualLeadSource: normalizeText(manualLeadSource),
    productSold: normalizeText(productSold),
    leadStatus: normalizedStatus,
    conversion: {
      isConverted: Boolean(conversion?.isConverted),
      conversionType: normalizeText(conversion?.conversionType),
      orderId: toObjectId(conversion?.orderId),
      orderNumber: normalizeText(conversion?.orderNumber),
      orderValue: Number(conversion?.orderValue) || 0,
      convertedAt: conversion?.convertedAt ? new Date(conversion.convertedAt) : null,
    },
    metadata: metadata && typeof metadata === "object" ? metadata : {},
    timeline: [
      buildTimelineItem({
        actionType: "lead_created",
        title: "Lead Created",
        description: `Lead created from ${source}.`,
        metadata: {
          source,
          sourceRefId: normalizeText(sourceRefId),
        },
      }),
    ],
    lastStatusUpdatedAt: new Date(),
  });
}

/** Dedup window for provisional WhatsApp leads and their manual-entry merge. */
export const PROVISIONAL_LEAD_WINDOW_DAYS = 30;

function windowStart(days = PROVISIONAL_LEAD_WINDOW_DAYS) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

/** gclid > gbraid > wbraid, the same priority Google itself applies. */
const LEAD_CLICK_ID_KEYS = ["gclid", "gbraid", "wbraid"];

function pickLeadClickId(source = {}) {
  for (const key of LEAD_CLICK_ID_KEYS) {
    const value = normalizeText(source?.[key]);
    if (value) {
      return { type: key, value };
    }
  }
  return null;
}

/** True once this lead's sale has been reported to Google under some click id. */
function hasReportedConversion(lead = {}) {
  return Boolean(lead?.googleConversionSent || lead?.googleOfflineConversionSent);
}

/**
 * Merges a fresh attribution reading into a stored lead.
 *
 * Two different rules, because the fields answer two different questions:
 *
 *  - Descriptive fields stay FIRST touch. A blank is filled, a value is kept.
 *  - The click identity is LAST touch. If the visitor comes back through a
 *    different ad, that campaign is the one that paid for the sale and the one
 *    the conversion has to reach. A return visit with no click id at all
 *    (organic, direct) changes nothing, so the original ad keeps the credit.
 *
 * When the click identity does move, the whole attribution block moves with it.
 * Replacing gclid alone would leave the new click sitting next to the old
 * campaign name, medium and landing page - a row that describes no real visit.
 *
 * Nothing is touched once the conversion has already been uploaded: the stored
 * click id is then the receipt for what Google was actually sent.
 */
function mergeLeadAttribution(existing = {}, incoming = {}) {
  const incomingClick = pickLeadClickId(incoming);
  const existingClick = pickLeadClickId({
    gclid: existing?.gclid || existing?.attribution?.gclid,
    gbraid: existing?.gbraid || existing?.attribution?.gbraid,
    wbraid: existing?.wbraid || existing?.attribution?.wbraid,
  });

  if (
    incomingClick &&
    incomingClick.value !== existingClick?.value &&
    !hasReportedConversion(existing)
  ) {
    const patch = {};
    Object.entries(incoming).forEach(([key, value]) => {
      patch[`attribution.${key}`] = value;
    });
    // The losing identifiers are cleared, not left behind. Google accepts one
    // click id per event and picks by priority, so a stale gclid would outrank
    // a fresh gbraid and send the conversion to the wrong campaign.
    LEAD_CLICK_ID_KEYS.forEach((key) => {
      patch[key] = key === incomingClick.type ? incomingClick.value : "";
      patch[`attribution.${key}`] = key === incomingClick.type ? incomingClick.value : "";
    });
    patch.attributionUpdatedAt = new Date();
    return patch;
  }

  return fillEmptyAttribution(existing, incoming);
}

/**
 * Fills only the fields that are still empty on the stored lead. First touch
 * wins: an attribution value already on the record is never overwritten.
 */
function fillEmptyAttribution(existing = {}, incoming = {}) {
  const patch = {};
  Object.entries(incoming).forEach(([key, value]) => {
    if (key === "isPaid") {
      return;
    }
    const next = normalizeText(value);
    const current = normalizeText(existing?.[key]);
    // "direct" is the schema default, so treat it as empty for these three.
    const isDefaultOnly =
      ["trafficSource", "sourceType", "trafficType"].includes(key) && current === "direct";
    if (next && (!current || isDefaultOnly) && next !== current) {
      patch[`attribution.${key}`] = value;
    }
  });
  if (!normalizeText(existing?.gclid) && normalizeText(incoming?.gclid)) {
    patch.gclid = incoming.gclid;
  }
  if (!normalizeText(existing?.gbraid) && normalizeText(incoming?.gbraid)) {
    patch.gbraid = incoming.gbraid;
  }
  if (!normalizeText(existing?.wbraid) && normalizeText(incoming?.wbraid)) {
    patch.wbraid = incoming.wbraid;
  }
  if (!existing?.attribution?.isPaid && incoming?.isPaid) {
    patch["attribution.isPaid"] = true;
  }
  return patch;
}

/**
 * A WhatsApp click is real buying intent, but the CRM only learned about it if
 * a sales agent typed it in later - roughly 75% never arrived. This records a
 * provisional lead at click time carrying the full attribution, so the click id
 * is captured while it still exists. The agent's manual entry later merges into
 * this record via claimProvisionalLead() instead of creating a duplicate.
 *
 * There is no mobile number at click time, so RFID is the only dedup key here.
 */
export async function upsertProvisionalWhatsappLead({
  rfid = "",
  sessionId = "",
  pageUrl = "",
  attribution = {},
  location = {},
  assignedUserId = null,
  assignedUserName = "",
  assignedUserPhone = "",
  metadata = {},
  consent = {},
} = {}) {
  const normalizedRfid = normalizeRfid(rfid);
  if (!normalizedRfid) {
    return { skipped: true, reason: "no_rfid" };
  }

  const normalizedAttribution = normalizeAttribution(attribution);
  const since = windowStart();

  // Any lead for this visitor in the window - provisional or real - suppresses
  // creation. Enrich it instead so one visitor never yields two CRM rows.
  const existing = await CrmLead.findOne({
    rfid: normalizedRfid,
    createdAt: { $gte: since },
  })
    .sort({ createdAt: -1 })
    .lean();

  if (existing?._id) {
    const patch = mergeLeadAttribution(existing, normalizedAttribution);
    if (Object.keys(patch).length > 0) {
      await CrmLead.updateOne({ _id: existing._id }, { $set: patch });
      return { enriched: true, leadId: existing._id.toString(), fields: Object.keys(patch) };
    }
    return { skipped: true, reason: "existing_lead_already_attributed", leadId: existing._id.toString() };
  }

  const crmConfig = await getCrmConfig();
  const provisionalStatus = isAllowedStatus("not_contacted", crmConfig)
    ? "not_contacted"
    : crmConfig?.defaults?.status || "new";

  const created = await CrmLead.create({
    source: "whatsapp",
    sourceRefId: `wa-click-${normalizedRfid}-${Date.now()}`,
    rfid: normalizedRfid,
    sessionId: normalizeText(sessionId),
    ...toLeadConsentFields(consent),
    gclid: normalizedAttribution.gclid,
    gbraid: normalizedAttribution.gbraid,
    wbraid: normalizedAttribution.wbraid,
    pageUrl: normalizeText(pageUrl),
    location: normalizeLocation(location),
    attribution: normalizedAttribution,
    assignedUserId: toObjectId(assignedUserId),
    assignedUserName: normalizeText(assignedUserName),
    assignedUserPhone: normalizePhone(assignedUserPhone),
    leadStatus: provisionalStatus,
    leadQuality: crmConfig?.defaults?.quality || "warm",
    // Kept out of the sales queue until a mobile number arrives.
    isProvisional: true,
    metadata: {
      ...(metadata && typeof metadata === "object" ? metadata : {}),
      provisional: true,
      provisionalSource: "whatsapp_click",
    },
    timeline: [
      buildTimelineItem({
        actionType: "whatsapp_click",
        title: "WhatsApp Click",
        description: "Provisional lead created from a WhatsApp click. Awaiting agent contact.",
        metadata: {
          rfid: normalizedRfid,
          campaignId: normalizedAttribution.campaignId,
          hasClickId: Boolean(
            normalizedAttribution.gclid ||
              normalizedAttribution.gbraid ||
              normalizedAttribution.wbraid,
          ),
        },
      }),
    ],
    lastStatusUpdatedAt: new Date(),
  });

  return { created: true, leadId: created?._id?.toString?.() || "" };
}

/**
 * Window for the agent-attribution fallback below. Deliberately much shorter
 * than the 30-day dedup window: it is a heuristic, not an identity match.
 */
export const UNCLAIMED_AGENT_MATCH_HOURS = 48;

/**
 * Finds the provisional record an inbound manual entry belongs to.
 *
 * Order matters:
 *   1. mobile  - the only true identity signal
 *   2. rfid    - exact, and present whenever the agent pastes the reference
 *                line from the WhatsApp message (~91% of the time)
 *   3. agent + time window - ONLY when exactly one unclaimed provisional lead
 *                exists for that agent. Zero or two or more candidates means
 *                no merge, because a wrong merge corrupts two leads at once
 *                while a duplicate is merely untidy and gets auto-archived.
 */
export async function findMergeableLead({ mobile = "", rfid = "", assignedUserId = null } = {}) {
  const normalizedMobile = normalizePhone(mobile);
  const normalizedRfid = normalizeRfid(rfid);
  const since = windowStart();

  if (normalizedMobile) {
    const byMobile = await CrmLead.findOne({
      mobile: normalizedMobile,
      createdAt: { $gte: since },
    })
      .sort({ createdAt: -1 })
      .lean();
    if (byMobile?._id) {
      return { lead: byMobile, matchedOn: "mobile" };
    }
  }

  if (normalizedRfid) {
    const byRfid = await CrmLead.findOne({
      rfid: normalizedRfid,
      isProvisional: true,
      createdAt: { $gte: since },
    })
      .sort({ createdAt: -1 })
      .lean();
    if (byRfid?._id) {
      return { lead: byRfid, matchedOn: "rfid" };
    }
  }

  const agentId = toObjectId(assignedUserId);
  if (agentId) {
    const windowFrom = new Date(Date.now() - UNCLAIMED_AGENT_MATCH_HOURS * 60 * 60 * 1000);
    const candidates = await CrmLead.find({
      isProvisional: true,
      assignedUserId: agentId,
      provisionalArchivedAt: null,
      $or: [{ mobile: "" }, { mobile: { $exists: false } }, { mobile: null }],
      createdAt: { $gte: windowFrom },
    })
      .sort({ createdAt: -1 })
      .limit(2)
      .lean();

    if (candidates.length === 1) {
      return { lead: candidates[0], matchedOn: "agent_window" };
    }
    if (candidates.length > 1) {
      // Ambiguous on purpose: recorded so the duplicate is explainable later.
      return { lead: null, matchedOn: "", ambiguousAgentCandidates: candidates.length };
    }
  }

  return { lead: null, matchedOn: "" };
}

/**
 * Promotes a provisional lead into a real one using the agent's manual entry,
 * keeping the click-time attribution that the manual form cannot supply.
 */
export async function claimProvisionalLead({
  leadId,
  name = "",
  mobile = "",
  email = "",
  requirement = "",
  location = {},
  leadStatus = "",
  leadQuality = "",
  clientType = "",
  manualLeadSource = "",
  assignedUserId = null,
  assignedUserName = "",
  assignedUserPhone = "",
  attribution = {},
  metadata = {},
  consent = {},
  claimedByName = "",
} = {}) {
  const id = toObjectId(leadId);
  if (!id) {
    return null;
  }

  const existing = await CrmLead.findById(id).lean();
  if (!existing) {
    return null;
  }

  const set = {
    // The agent's entry is authoritative for identity fields.
    ...(normalizeText(name) ? { name: normalizeText(name) } : {}),
    ...(normalizePhone(mobile) ? { mobile: normalizePhone(mobile) } : {}),
    ...(normalizeEmail(email) ? { email: normalizeEmail(email) } : {}),
    ...(normalizeText(requirement) ? { requirement: normalizeText(requirement) } : {}),
    ...(normalizeText(location?.city) ? { "location.city": normalizeText(location.city) } : {}),
    ...(normalizeText(leadStatus) ? { leadStatus: normalizeText(leadStatus) } : {}),
    ...(normalizeText(leadQuality) ? { leadQuality: normalizeText(leadQuality) } : {}),
    ...(normalizeText(clientType) ? { clientType: normalizeText(clientType).toLowerCase() } : {}),
    ...(normalizeText(manualLeadSource) ? { manualLeadSource: normalizeText(manualLeadSource) } : {}),
    ...(toObjectId(assignedUserId)
      ? {
          assignedUserId: toObjectId(assignedUserId),
          assignedUserName: normalizeText(assignedUserName),
          assignedUserPhone: normalizePhone(assignedUserPhone),
        }
      : {}),
    // The flag tracks one thing only: do we have a mobile number yet. A merge
    // that somehow arrives without one leaves the lead out of the queue.
    isProvisional: !normalizePhone(mobile) && !normalizePhone(existing?.mobile),
    provisionalArchivedAt: null,
    // Only when the agent collected an answer; an empty object leaves whatever
    // the click-time banner already stored on this row untouched.
    ...(consent && Object.keys(consent).length ? toLeadConsentFields(consent) : {}),
    "metadata.provisional": false,
    "metadata.claimedFromProvisional": true,
    ...Object.fromEntries(
      Object.entries(metadata && typeof metadata === "object" ? metadata : {}).map(([k, v]) => [
        `metadata.${k}`,
        v,
      ]),
    ),
    lastStatusUpdatedAt: new Date(),
  };

  // Attribution captured at click time outranks whatever the manual form sends,
  // except for a newer click id - see mergeLeadAttribution().
  Object.assign(set, mergeLeadAttribution(existing, normalizeAttribution(attribution)));

  await CrmLead.updateOne(
    { _id: id },
    {
      $set: set,
      $push: {
        timeline: buildTimelineItem({
          actionType: "lead_merged",
          title: "Manual Entry Merged",
          description: `Manual entry merged into the provisional WhatsApp lead${
            claimedByName ? ` by ${normalizeText(claimedByName)}` : ""
          }.`,
          metadata: { mergedFrom: "manual_entry" },
        }),
      },
    },
  );

  return CrmLead.findById(id);
}

export async function upsertOrderCrmLead({
  orderId = null,
  orderNumber = "",
  orderValue = 0,
  orderStatus = "",
  rfid = "",
  gclid = "",
  sessionId = "",
  name = "",
  mobile = "",
  email = "",
  pageUrl = "",
  location = {},
  attribution = {},
  metadata = {},
  consent = {},
} = {}) {
  const normalizedRfid = normalizeRfid(rfid);
  let assignee = await resolveOwnedAssignee({ rfid: normalizedRfid, source: "order" });
  if (!assignee && normalizedRfid) {
    assignee = await resolveNewOwnedAssignee({ rfid: normalizedRfid, source: "order" });
  }
  if (!assignee) {
    assignee = await resolveAssigneeFromSignals({ rfid, mobile });
  }
  if (normalizedRfid) {
    try {
      await enforceRfidOwnerAcrossLeads({
        rfid: normalizedRfid,
        owner: assignee,
      });
    } catch {
      // Do not block order flow on history sync failures.
    }
  }

  const normalizedAttribution = normalizeAttribution(attribution);
  const normalizedOrderId = toObjectId(orderId);
  const normalizedSourceRefId = normalizeText(orderId || orderNumber);
  const normalizedOrderStatus = normalizeOrderStatus(orderStatus) || "pending";
  const isSalesQualified = isSalesQualifiedOrderStatus(normalizedOrderStatus);
  const orderLeadAssignment = await LeadAssignment.create({
    source: "order",
    rfid: normalizedRfid,
    pageUrl: normalizeText(pageUrl),
    assignedUserId: assignee.assignedUserId,
    assignedUserName: assignee.assignedUserName,
    assignedPhone: assignee.assignedUserPhone,
    metadata: {
      orderId: normalizedSourceRefId,
      orderNumber: normalizeText(orderNumber),
      orderValue: Number(orderValue) || 0,
    },
  });

  const orderLead = await CrmLead.findOneAndUpdate(
    {
      source: "order",
      sourceRefId: normalizedSourceRefId,
    },
    {
      $set: {
        source: "order",
        sourceRefId: normalizedSourceRefId,
        leadAssignmentId: orderLeadAssignment?._id || null,
        rfid: normalizedRfid,
        gclid: normalizeClickId(gclid) || normalizedAttribution.gclid,
        gbraid: normalizedAttribution.gbraid,
        wbraid: normalizedAttribution.wbraid,
        sessionId: normalizeText(sessionId),
        ...toLeadConsentFields(consent),
        name: normalizeText(name),
        mobile: normalizePhone(mobile),
        email: normalizeEmail(email),
        pageUrl: normalizeText(pageUrl),
        location: normalizeLocation(location),
        attribution: normalizedAttribution,
        assignedUserId: assignee.assignedUserId,
        assignedUserName: assignee.assignedUserName,
        assignedUserPhone: assignee.assignedUserPhone,
        leadQuality: isSalesQualified ? "hot" : "warm",
        leadStatus: isSalesQualified ? "sales_qualified" : "new",
        qualifiedAt: isSalesQualified ? new Date() : null,
        productSold: "",
        conversion: {
          isConverted: isSalesQualified,
          conversionType: isSalesQualified ? "order" : "",
          orderId: normalizedOrderId,
          orderNumber: normalizeText(orderNumber),
          orderValue: Number(orderValue) || 0,
          convertedAt: isSalesQualified ? new Date() : null,
        },
        metadata:
          metadata && typeof metadata === "object"
            ? { ...metadata, orderStatus: normalizedOrderStatus }
            : { orderStatus: normalizedOrderStatus },
        timeline: [
          buildTimelineItem({
            actionType: "order_created",
            title: "Order Created",
            description: `Order ${normalizeText(orderNumber)} created from ecommerce checkout.`,
            metadata: {
              orderNumber: normalizeText(orderNumber),
              orderValue: Number(orderValue) || 0,
            },
          }),
        ],
        lastStatusUpdatedAt: new Date(),
      },
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
  );

  // Order-driven qualification previously never reached the upload job at all,
  // which is why 17 of 49 qualified leads in the sample were never reported.
  if (isSalesQualified && orderLead?._id) {
    await reportSalesQualified(orderLead._id, { context: "order_upsert" });
  }

  return orderLead;
}

export async function markRelatedLeadsConverted({
  rfid = "",
  mobile = "",
  orderId = null,
  orderNumber = "",
  orderValue = 0,
  orderStatus = "",
} = {}) {
  if (!isSalesQualifiedOrderStatus(orderStatus)) {
    return;
  }

  const normalizedRfid = normalizeRfid(rfid);
  const normalizedMobile = normalizePhone(mobile);

  const query = [];
  if (normalizedRfid) {
    query.push({ rfid: normalizedRfid });
  }
  if (normalizedMobile) {
    query.push({ mobile: normalizedMobile });
  }
  if (query.length === 0) {
    return;
  }

  const relatedMatch = {
    $or: query,
    source: { $in: ["form", "whatsapp"] },
  };
  // Captured before the write so the ids are known for the upload step.
  const relatedLeads = await CrmLead.find(relatedMatch).select("_id").lean();

  await CrmLead.updateMany(relatedMatch, {
    $set: {
      leadStatus: "sales_qualified",
      qualifiedAt: new Date(),
      conversion: {
        isConverted: true,
        conversionType: "order",
        orderId: toObjectId(orderId),
        orderNumber: normalizeText(orderNumber),
        orderValue: Number(orderValue) || 0,
        convertedAt: new Date(),
      },
      lastStatusUpdatedAt: new Date(),
    },
    $push: {
      timeline: buildTimelineItem({
        actionType: "sales_qualified",
        title: "Lead Sales Qualified",
        description: `Linked with order ${normalizeText(orderNumber) || "-"}.`,
        metadata: {
          orderNumber: normalizeText(orderNumber),
          orderValue: Number(orderValue) || 0,
        },
      }),
    },
  });

  for (const related of relatedLeads) {
    await reportSalesQualified(related._id, { context: "order_related_leads" });
  }
}

export async function syncOrderCrmQualification({
  orderId = null,
  orderNumber = "",
  orderValue = 0,
  orderStatus = "",
  rfid = "",
  mobile = "",
} = {}) {
  const normalizedOrderId = toObjectId(orderId);
  const normalizedOrderNumber = normalizeText(orderNumber);
  const normalizedOrderStatus = normalizeOrderStatus(orderStatus) || "pending";
  const isSalesQualified = isSalesQualifiedOrderStatus(normalizedOrderStatus);
  const sourceRefCandidates = [normalizeText(orderId), normalizedOrderNumber].filter(Boolean);
  const orderLeadMatch =
    sourceRefCandidates.length > 0
      ? { source: "order", sourceRefId: { $in: sourceRefCandidates } }
      : normalizedOrderId
        ? { source: "order", "conversion.orderId": normalizedOrderId }
        : null;

  if (!orderLeadMatch && !normalizedOrderId) {
    return;
  }

  const existingOrderLead = orderLeadMatch
    ? await CrmLead.findOne(orderLeadMatch).select("rfid mobile").lean()
    : null;

  const conversion = isSalesQualified
    ? {
        isConverted: true,
        conversionType: "order",
        orderId: normalizedOrderId,
        orderNumber: normalizedOrderNumber,
        orderValue: Number(orderValue) || 0,
        convertedAt: new Date(),
      }
    : {
        isConverted: false,
        conversionType: "",
        orderId: normalizedOrderId,
        orderNumber: normalizedOrderNumber,
        orderValue: Number(orderValue) || 0,
        convertedAt: null,
      };

  if (orderLeadMatch) {
    await CrmLead.updateMany(
      orderLeadMatch,
      {
        $set: {
          leadQuality: isSalesQualified ? "hot" : "warm",
          leadStatus: isSalesQualified ? "sales_qualified" : "new",
          qualifiedAt: isSalesQualified ? new Date() : null,
          conversion,
          "metadata.orderStatus": normalizedOrderStatus,
          lastStatusUpdatedAt: new Date(),
        },
      },
    );

    if (isSalesQualified) {
      const qualifiedOrderLeads = await CrmLead.find(orderLeadMatch).select("_id").lean();
      for (const qualified of qualifiedOrderLeads) {
        await reportSalesQualified(qualified._id, { context: "order_status_sync" });
      }
    }
  }

  if (isSalesQualified) {
    await markRelatedLeadsConverted({
      rfid: normalizeRfid(rfid || existingOrderLead?.rfid),
      mobile: normalizePhone(mobile || existingOrderLead?.mobile),
      orderId: normalizedOrderId ? normalizedOrderId.toString() : normalizeText(orderId),
      orderNumber: normalizedOrderNumber,
      orderValue: Number(orderValue) || 0,
      orderStatus: normalizedOrderStatus,
    });
  }
}
