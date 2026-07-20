import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { SUPPORT_TICKET_PRIORITY, SUPPORT_TICKET_STATUS } from "@/models/SupportTicket";

const DEFAULT_TICKET_PREFIX = "LEX-";
const DEFAULT_TICKET_START = 2441;

export const DEFAULT_SUPPORT_SETTINGS = {
  enabled: true,
  ticketPrefix: DEFAULT_TICKET_PREFIX,
  issueCategories: [
    { value: "battery", label: "Battery" },
    { value: "charger", label: "Charger" },
    { value: "hardware", label: "Hardware" },
    { value: "software", label: "Software" },
    { value: "windows", label: "Windows" },
    { value: "ms-office", label: "MS Office" },
    { value: "other-support", label: "Other Support" },
  ],
  maxAttachmentsPerTicket: 3,
  maxAttachmentSizeMb: 5,
  acceptedAttachmentExtensions: [
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".pdf",
    ".doc",
    ".docx",
    ".xls",
    ".xlsx",
    ".txt",
    ".zip",
  ],
  autoAssignEnabled: false,
  customerCanReopen: true,
};

export function normalizeText(value) {
  return String(value || "").trim();
}

export function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

export function normalizeTicketNumber(value) {
  return normalizeText(value).toUpperCase();
}

export function normalizeStatus(value, fallback = "new") {
  const normalized = normalizeText(value).toLowerCase();
  if (SUPPORT_TICKET_STATUS.includes(normalized)) {
    return normalized;
  }
  return fallback;
}

export function normalizePriority(value, fallback = "medium") {
  const normalized = normalizeText(value).toLowerCase();
  if (SUPPORT_TICKET_PRIORITY.includes(normalized)) {
    return normalized;
  }
  return fallback;
}

export function normalizeConversationType(value, fallback = "client") {
  const normalized = normalizeText(value).toLowerCase();
  if (normalized === "internal" || normalized === "client") {
    return normalized;
  }
  return fallback;
}

export function isClosedTicketStatus(value) {
  return normalizeStatus(value, "") === "closed";
}

export function getAllowedActionStatuses(currentStatus) {
  const normalizedCurrentStatus = normalizeStatus(currentStatus, "new");
  if (normalizedCurrentStatus === "closed") {
    return ["closed"];
  }

  const base = ["open", "pending_customer", "pending_agent", "resolved", "closed"];
  if (normalizedCurrentStatus === "new") {
    return ["new", ...base];
  }
  return base;
}

export function canSetTicketStatus(currentStatus, requestedStatus) {
  const normalizedCurrentStatus = normalizeStatus(currentStatus, "new");
  const normalizedRequestedStatus = normalizeStatus(requestedStatus, "");

  if (!normalizedRequestedStatus) {
    return true;
  }
  if (normalizedCurrentStatus === "closed" && normalizedRequestedStatus !== "closed") {
    return false;
  }
  if (normalizedCurrentStatus !== "new" && normalizedRequestedStatus === "new") {
    return false;
  }

  return getAllowedActionStatuses(normalizedCurrentStatus).includes(normalizedRequestedStatus);
}

export function getAutoTicketStatusForAgentReply(currentStatus) {
  const normalizedCurrentStatus = normalizeStatus(currentStatus, "new");
  if (normalizedCurrentStatus === "closed") {
    return "closed";
  }
  return "pending_customer";
}

export function getAutoTicketStatusForCustomerReply(currentStatus) {
  const normalizedCurrentStatus = normalizeStatus(currentStatus, "new");
  if (normalizedCurrentStatus === "closed") {
    return "closed";
  }
  return "pending_agent";
}

export function normalizeIssueCategory(value, issueCategories = DEFAULT_SUPPORT_SETTINGS.issueCategories) {
  const normalized = normalizeText(value).toLowerCase();
  const validValues = Array.isArray(issueCategories)
    ? issueCategories
        .map((item) => normalizeText(item?.value).toLowerCase())
        .filter(Boolean)
    : [];

  if (normalized && validValues.includes(normalized)) {
    return normalized;
  }

  return validValues.includes("other-support") ? "other-support" : validValues[0] || "other-support";
}

export function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }
  return parsed;
}

export function toObjectId(value) {
  const normalized = normalizeText(value);
  if (!normalized || !mongoose.Types.ObjectId.isValid(normalized)) {
    return null;
  }
  return new mongoose.Types.ObjectId(normalized);
}

export function isValidEmail(value) {
  const email = normalizeEmail(value);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function isValidPhone(value) {
  const phone = normalizeText(value);
  return /^[0-9+\-\s()]{7,20}$/.test(phone);
}

export function sanitizeMessage(value, maxLength = 5000) {
  const text = normalizeText(value)
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!text) {
    return "";
  }

  return text.slice(0, Math.max(120, maxLength));
}

export function getSupportSettingsFromDoc(doc) {
  const ticketPrefix = normalizeText(doc?.supportTicketPrefix) || DEFAULT_SUPPORT_SETTINGS.ticketPrefix;
  const issueCategoriesRaw = Array.isArray(doc?.supportIssueCategories) ? doc.supportIssueCategories : [];
  const issueCategories = issueCategoriesRaw
    .map((item) => ({
      value: normalizeText(item?.value || item?.slug || "").toLowerCase(),
      label: normalizeText(item?.label || item?.name || ""),
    }))
    .filter((item) => item.value && item.label);

  return {
    enabled: doc?.supportEnabled !== false,
    ticketPrefix,
    issueCategories: issueCategories.length
      ? issueCategories
      : DEFAULT_SUPPORT_SETTINGS.issueCategories,
    maxAttachmentsPerTicket:
      Number.isFinite(Number(doc?.supportMaxAttachmentsPerTicket)) &&
      Number(doc.supportMaxAttachmentsPerTicket) > 0
        ? Number(doc.supportMaxAttachmentsPerTicket)
        : DEFAULT_SUPPORT_SETTINGS.maxAttachmentsPerTicket,
    maxAttachmentSizeMb:
      Number.isFinite(Number(doc?.supportMaxAttachmentSizeMb)) &&
      Number(doc.supportMaxAttachmentSizeMb) > 0
        ? Number(doc.supportMaxAttachmentSizeMb)
        : DEFAULT_SUPPORT_SETTINGS.maxAttachmentSizeMb,
    acceptedAttachmentExtensions:
      Array.isArray(doc?.supportAcceptedAttachmentExtensions) &&
      doc.supportAcceptedAttachmentExtensions.length
        ? doc.supportAcceptedAttachmentExtensions
            .map((item) => normalizeText(item).toLowerCase())
            .filter(Boolean)
        : DEFAULT_SUPPORT_SETTINGS.acceptedAttachmentExtensions,
    autoAssignEnabled: doc?.supportAutoAssignEnabled === true,
    customerCanReopen: doc?.supportCustomerCanReopen !== false,
  };
}

export async function getSupportSettings() {
  await connectToDatabase();
  const doc = await Settings.findOne({})
    .select(
      "supportEnabled supportTicketPrefix supportIssueCategories supportMaxAttachmentsPerTicket supportMaxAttachmentSizeMb supportAcceptedAttachmentExtensions supportAutoAssignEnabled supportCustomerCanReopen supportLastTicketNumber",
    )
    .lean();

  const settings = getSupportSettingsFromDoc(doc);
  const lastTicketNumber =
    Number.isFinite(Number(doc?.supportLastTicketNumber)) && Number(doc.supportLastTicketNumber) > 0
      ? Number(doc.supportLastTicketNumber)
      : DEFAULT_TICKET_START;

  return {
    ...settings,
    lastTicketNumber,
  };
}

export async function generateNextTicketNumber() {
  await connectToDatabase();

  await Settings.updateOne(
    {},
    {
      $setOnInsert: {
        supportTicketPrefix: DEFAULT_TICKET_PREFIX,
        supportLastTicketNumber: DEFAULT_TICKET_START,
      },
    },
    {
      upsert: true,
      setDefaultsOnInsert: true,
    },
  );

  const updated = await Settings.findOneAndUpdate(
    {},
    {
      $setOnInsert: {
        supportTicketPrefix: DEFAULT_TICKET_PREFIX,
      },
      $inc: { supportLastTicketNumber: 1 },
    },
    {
      upsert: true,
      returnDocument: "after",
      setDefaultsOnInsert: true,
      projection: { supportTicketPrefix: 1, supportLastTicketNumber: 1 },
    },
  ).lean();

  const ticketPrefix = normalizeText(updated?.supportTicketPrefix) || DEFAULT_TICKET_PREFIX;
  const sequence =
    Number.isFinite(Number(updated?.supportLastTicketNumber)) && Number(updated.supportLastTicketNumber) > 0
      ? Number(updated.supportLastTicketNumber)
      : DEFAULT_TICKET_START + 1;

  return `${ticketPrefix}${sequence}`;
}

export function canViewSupportInternalConversation() {
  return true;
}

export function serializeSupportTicket(
  ticketDoc,
  { includeInternal = false, canViewInternalConversation = includeInternal } = {},
) {
  const ticket = ticketDoc || {};
  const allReplies = Array.isArray(ticket.replies)
    ? ticket.replies.map((item) => ({
        id: item?._id?.toString?.() || "",
        conversationType: normalizeConversationType(item?.conversationType, "client"),
        authorType: normalizeText(item?.authorType) || "customer",
        authorName: normalizeText(item?.authorName),
        createdAt: item?.createdAt || null,
        message: normalizeText(item?.message),
        ticketStatus: normalizeStatus(item?.ticketStatus, ""),
        nextFollowUpAt: item?.nextFollowUpAt || null,
        nextFollowUpMode: normalizeText(item?.nextFollowUpMode),
        nextFollowUpAction: normalizeText(item?.nextFollowUpAction),
        attachments: Array.isArray(item?.attachments)
          ? item.attachments.map((attachment) => ({
              key: includeInternal ? normalizeText(attachment?.key) : "",
              url: normalizeText(attachment?.url),
              fileName: normalizeText(attachment?.fileName),
              contentType: normalizeText(attachment?.contentType),
              sizeBytes: Number(attachment?.sizeBytes) || 0,
            }))
          : [],
      }))
    : [];

  const clientReplies = allReplies.filter((reply) => reply.conversationType !== "internal");
  const internalReplies = allReplies.filter((reply) => reply.conversationType === "internal");
  const visibleReplies = canViewInternalConversation
    ? allReplies
    : clientReplies;

  return {
    id: ticket?._id?.toString?.() || "",
    ticketNumber: normalizeTicketNumber(ticket?.ticketNumber),
    source: normalizeText(ticket?.source) || "website",
    status: normalizeStatus(ticket?.status),
    priority: normalizePriority(ticket?.priority),
    subject: normalizeText(ticket?.subject),
    description: normalizeText(ticket?.description),
    issueCategory: normalizeText(ticket?.issueCategory),
    orderNumber: normalizeText(ticket?.orderNumber),
    customer: {
      name: normalizeText(ticket?.customer?.name),
      email: normalizeEmail(ticket?.customer?.email),
      mobile: normalizeText(ticket?.customer?.mobile),
      company: normalizeText(ticket?.customer?.company),
      city: normalizeText(ticket?.customer?.city),
      state: normalizeText(ticket?.customer?.state),
      pincode: normalizeText(ticket?.customer?.pincode),
      address: normalizeText(ticket?.customer?.address),
    },
    rfid: normalizeText(ticket?.rfid),
    pageUrl: normalizeText(ticket?.pageUrl),
    assignedUserId:
      ticket?.assignedUserId?._id?.toString?.() ||
      ticket?.assignedUserId?.toString?.() ||
      "",
    assignedUserName: normalizeText(ticket?.assignedUserName),
    assignedUserEmail: normalizeEmail(ticket?.assignedUserEmail),
    assignedUserPhone: normalizeText(ticket?.assignedUserPhone),
    attachments: Array.isArray(ticket.attachments)
      ? ticket.attachments.map((attachment) => ({
          key: includeInternal ? normalizeText(attachment?.key) : "",
          url: normalizeText(attachment?.url),
          fileName: normalizeText(attachment?.fileName),
          contentType: normalizeText(attachment?.contentType),
          sizeBytes: Number(attachment?.sizeBytes) || 0,
        }))
      : [],
    replies: visibleReplies,
    clientReplies,
    internalReplies: canViewInternalConversation ? internalReplies : [],
    permissions: {
      canViewInternalConversation: Boolean(canViewInternalConversation),
    },
    unreadForCustomer: Boolean(ticket?.unreadForCustomer),
    unreadForAgent: Boolean(ticket?.unreadForAgent),
    closedAt: ticket?.closedAt || null,
    resolvedAt: ticket?.resolvedAt || null,
    lastReplyAt: ticket?.lastReplyAt || null,
    createdAt: ticket?.createdAt || null,
    updatedAt: ticket?.updatedAt || null,
    ipAddress: includeInternal ? normalizeText(ticket?.ipAddress) : "",
    metadata: includeInternal ? ticket?.metadata || {} : undefined,
  };
}
