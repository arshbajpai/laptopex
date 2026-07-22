import mongoose from "mongoose";
import CrmLead from "@/models/CrmLead";
import LeadAssignment from "@/models/LeadAssignment";
import ContactLead from "@/models/ContactLead";
import User from "@/models/User";
import { FORM_SUBMISSION_DISTRIBUTION_ASSIGNABLE_ROLE_IDS } from "@/config/user-access";
import { getCrmConfig, isAllowedQuality, isAllowedStatus } from "@/utils/crmConfig";
import { resolveNextFormAssignee } from "@/utils/formSubmissionDistribution";
import {
  ensureRfidOwnership,
  getRfidOwnership,
  normalizeRfid as normalizeOwnershipRfid,
} from "@/utils/rfidOwnership";
import { enforceRfidOwnerAcrossLeads } from "@/utils/rfidOwnershipCleanup";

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

function normalizeAttribution(value = {}) {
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
    utmCampaign: normalizeText(value?.utmCampaign || value?.utm_campaign).toLowerCase(),
    utmTerm: normalizeText(value?.utmTerm || value?.utm_term).toLowerCase(),
    utmContent: normalizeText(value?.utmContent || value?.utm_content).toLowerCase(),
    gclid: normalizeText(value?.gclid).slice(0, 200),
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
  manualLeadSource = "",
  productSold = "",
  leadStatus = "",
  conversion = {},
  metadata = {},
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

  return CrmLead.create({
    source,
    sourceRefId: normalizeText(sourceRefId),
    leadAssignmentId: toObjectId(leadAssignmentId),
    rfid: normalizedRfid,
    gclid: normalizeText(gclid).slice(0, 200),
    sessionId: normalizeText(sessionId),
    name: normalizeText(name),
    mobile: normalizePhone(mobile),
    email: normalizeEmail(email),
    pageUrl: normalizeText(pageUrl),
    location: normalizeLocation(location),
    attribution: normalizeAttribution(attribution),
    assignedUserId: normalizedAssignee.assignedUserId,
    assignedUserName: normalizedAssignee.assignedUserName,
    assignedUserPhone: normalizedAssignee.assignedUserPhone,
    requirement: normalizeText(requirement),
    leadQuality: normalizedQuality,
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

  return CrmLead.findOneAndUpdate(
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
        gclid: normalizeText(gclid).slice(0, 200),
        sessionId: normalizeText(sessionId),
        name: normalizeText(name),
        mobile: normalizePhone(mobile),
        email: normalizeEmail(email),
        pageUrl: normalizeText(pageUrl),
        location: normalizeLocation(location),
        attribution: normalizeAttribution(attribution),
        assignedUserId: assignee.assignedUserId,
        assignedUserName: assignee.assignedUserName,
        assignedUserPhone: assignee.assignedUserPhone,
        leadQuality: isSalesQualified ? "hot" : "warm",
        leadStatus: isSalesQualified ? "sales_qualified" : "new",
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

  await CrmLead.updateMany(
    {
      $or: query,
      source: { $in: ["form", "whatsapp"] },
    },
    {
      $set: {
        leadStatus: "sales_qualified",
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
    },
  );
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
          conversion,
          "metadata.orderStatus": normalizedOrderStatus,
          lastStatusUpdatedAt: new Date(),
        },
      },
    );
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
