import mongoose from "mongoose";
import CrmLead from "@/models/CrmLead";
import LeadAssignment from "@/models/LeadAssignment";
import ContactLead from "@/models/ContactLead";
import User from "@/models/User";
import { FORM_SUBMISSION_DISTRIBUTION_ASSIGNABLE_ROLE_IDS } from "@/config/user-access";
import { getCrmConfig, isAllowedQuality, isAllowedStatus } from "@/utils/crmConfig";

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
  const text = normalizeText(value).toUpperCase();
  if (!text) {
    return "";
  }
  if (!/^LAPX-[A-Z0-9]{6,32}$/.test(text)) {
    return "";
  }
  return text;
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

export async function createCrmLeadEntry({
  source = "form",
  sourceRefId = "",
  leadAssignmentId = null,
  rfid = "",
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
  leadQuality = "warm",
  manualLeadSource = "",
  productSold = "",
  leadStatus = "new",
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

  return CrmLead.create({
    source,
    sourceRefId: normalizeText(sourceRefId),
    leadAssignmentId: toObjectId(leadAssignmentId),
    rfid: normalizeRfid(rfid),
    sessionId: normalizeText(sessionId),
    name: normalizeText(name),
    mobile: normalizePhone(mobile),
    email: normalizeEmail(email),
    pageUrl: normalizeText(pageUrl),
    location: normalizeLocation(location),
    attribution: normalizeAttribution(attribution),
    assignedUserId: toObjectId(assignedUserId),
    assignedUserName: normalizeText(assignedUserName),
    assignedUserPhone: normalizePhone(assignedUserPhone),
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
  rfid = "",
  sessionId = "",
  name = "",
  mobile = "",
  email = "",
  pageUrl = "",
  location = {},
  attribution = {},
  metadata = {},
} = {}) {
  const assignee = await resolveAssigneeFromSignals({ rfid, mobile });
  const normalizedOrderId = toObjectId(orderId);
  const normalizedSourceRefId = normalizeText(orderId || orderNumber);
  const orderLeadAssignment = await LeadAssignment.create({
    source: "order",
    rfid: normalizeRfid(rfid),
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
        rfid: normalizeRfid(rfid),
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
        leadQuality: "hot",
        leadStatus: "converted",
        productSold: "",
        conversion: {
          isConverted: true,
          conversionType: "order",
          orderId: normalizedOrderId,
          orderNumber: normalizeText(orderNumber),
          orderValue: Number(orderValue) || 0,
          convertedAt: new Date(),
        },
        metadata: metadata && typeof metadata === "object" ? metadata : {},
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
} = {}) {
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
        leadStatus: "converted",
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
          actionType: "converted",
          title: "Lead Converted",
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
