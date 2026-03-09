import mongoose from "mongoose";
import CrmLead from "@/models/CrmLead";
import User from "@/models/User";
import { FORM_SUBMISSION_DISTRIBUTION_ASSIGNABLE_ROLE_IDS } from "@/config/user-access";

export const CRM_LEAD_SOURCE_OPTIONS = ["form", "whatsapp", "order", "manual"];
export const CRM_FOLLOW_UP_TYPES = ["call", "whatsapp", "meeting", "demo", "other"];
export const CRM_FOLLOW_UP_STATUSES = ["pending", "completed", "cancelled"];

export function normalizeText(value) {
  return String(value || "").trim();
}

export function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

export function normalizePhone(value) {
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

export function normalizeRfid(value) {
  const text = normalizeText(value).toUpperCase();
  if (!text) {
    return "";
  }
  if (!/^LAPX-[A-Z0-9]{6,32}$/.test(text)) {
    return "";
  }
  return text;
}

export function normalizeSource(value) {
  const source = normalizeText(value).toLowerCase();
  return CRM_LEAD_SOURCE_OPTIONS.includes(source) ? source : "";
}

export function normalizeLeadStatus(value, fallback = "") {
  const status = normalizeText(value).toLowerCase();
  if (/^[a-z0-9_]{2,40}$/.test(status)) {
    return status;
  }
  return fallback;
}

export function normalizeLeadQuality(value, fallback = "") {
  const quality = normalizeText(value).toLowerCase();
  if (/^[a-z0-9_]{2,40}$/.test(quality)) {
    return quality;
  }
  return fallback;
}

export function normalizeFollowUpType(value, fallback = "") {
  const next = normalizeText(value).toLowerCase();
  if (CRM_FOLLOW_UP_TYPES.includes(next)) {
    return next;
  }
  return fallback;
}

export function normalizeFollowUpStatus(value, fallback = "") {
  const next = normalizeText(value).toLowerCase();
  if (CRM_FOLLOW_UP_STATUSES.includes(next)) {
    return next;
  }
  return fallback;
}

export function toObjectId(value) {
  const text = normalizeText(value);
  if (!text || !mongoose.Types.ObjectId.isValid(text)) {
    return null;
  }
  return new mongoose.Types.ObjectId(text);
}

export function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function parsePositiveInt(value, fallback = 1, min = 1, max = Number.MAX_SAFE_INTEGER) {
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, parsed));
}

export function toStartOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

export function toEndOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}

export function parseDate(value) {
  const text = normalizeText(value);
  if (!text) {
    return null;
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed;
}

export function getRangeStart(range = "7d") {
  const normalized = normalizeText(range).toLowerCase();
  const now = new Date();
  if (normalized === "today") {
    return toStartOfDay(now);
  }

  const days = normalized === "30d" ? 30 : 7;
  const start = new Date(now);
  start.setDate(start.getDate() - (days - 1));
  return toStartOfDay(start);
}

export function normalizeDateRangeFromParams(searchParams) {
  const dateFrom = parseDate(searchParams.get("dateFrom") || searchParams.get("from"));
  const dateTo = parseDate(searchParams.get("dateTo") || searchParams.get("to"));

  if (!dateFrom && !dateTo) {
    return null;
  }

  const from = dateFrom ? toStartOfDay(dateFrom) : null;
  const to = dateTo ? toEndOfDay(dateTo) : null;

  return {
    from,
    to,
  };
}

export function toTimelineItem({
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

export function formatCrmLeadPayload(doc) {
  const lead = doc?._doc ? doc._doc : doc;
  const followUps = Array.isArray(lead?.followUps)
    ? lead.followUps
        .map((item) => ({
          id: item?._id?.toString?.() || "",
          followUpType: normalizeText(item?.followUpType),
          nextFollowUpAt: item?.nextFollowUpAt ? new Date(item.nextFollowUpAt).toISOString() : "",
          note: normalizeText(item?.note),
          status: normalizeText(item?.status) || "pending",
          completedAt: item?.completedAt ? new Date(item.completedAt).toISOString() : "",
          completedBy: item?.completedBy ? String(item.completedBy) : "",
          createdBy: item?.createdBy ? String(item.createdBy) : "",
          createdAt: item?.createdAt ? new Date(item.createdAt).toISOString() : "",
          updatedAt: item?.updatedAt ? new Date(item.updatedAt).toISOString() : "",
        }))
        .sort((a, b) => new Date(b.nextFollowUpAt || 0).getTime() - new Date(a.nextFollowUpAt || 0).getTime())
    : [];

  const timeline = Array.isArray(lead?.timeline)
    ? lead.timeline
        .map((item) => ({
          actionType: normalizeText(item?.actionType),
          title: normalizeText(item?.title),
          description: normalizeText(item?.description),
          metadata: item?.metadata && typeof item.metadata === "object" ? item.metadata : {},
          createdBy: item?.createdBy ? String(item.createdBy) : "",
          createdAt: item?.createdAt ? new Date(item.createdAt).toISOString() : "",
        }))
        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
    : [];

  return {
    id: lead?._id?.toString?.() || "",
    source: normalizeText(lead?.source),
    sourceRefId: normalizeText(lead?.sourceRefId),
    leadAssignmentId: lead?.leadAssignmentId ? String(lead.leadAssignmentId) : "",
    rfid: normalizeText(lead?.rfid),
    sessionId: normalizeText(lead?.sessionId),
    name: normalizeText(lead?.name),
    mobile: normalizeText(lead?.mobile),
    email: normalizeText(lead?.email),
    pageUrl: normalizeText(lead?.pageUrl),
    location: {
      city: normalizeText(lead?.location?.city),
      state: normalizeText(lead?.location?.state),
      country: normalizeText(lead?.location?.country),
      pincode: normalizeText(lead?.location?.pincode),
      locationSource: normalizeText(lead?.location?.locationSource),
    },
    attribution: {
      trafficSource: normalizeText(lead?.attribution?.trafficSource),
      sourceType: normalizeText(lead?.attribution?.sourceType),
      referrerUrl: normalizeText(lead?.attribution?.referrerUrl),
      referrerHost: normalizeText(lead?.attribution?.referrerHost),
      searchEngine: normalizeText(lead?.attribution?.searchEngine),
      utmSource: normalizeText(lead?.attribution?.utmSource),
      utmMedium: normalizeText(lead?.attribution?.utmMedium),
      utmCampaign: normalizeText(lead?.attribution?.utmCampaign),
      utmTerm: normalizeText(lead?.attribution?.utmTerm),
      utmContent: normalizeText(lead?.attribution?.utmContent),
    },
    assignedUser: {
      id: lead?.assignedUserId ? String(lead.assignedUserId) : "",
      name: normalizeText(lead?.assignedUserName),
      phone: normalizeText(lead?.assignedUserPhone),
    },
    requirement: normalizeText(lead?.requirement),
    manualLeadSource: normalizeText(lead?.manualLeadSource),
    leadStatus: normalizeLeadStatus(lead?.leadStatus, "new"),
    leadQuality: normalizeLeadQuality(lead?.leadQuality, "warm"),
    productSold: normalizeText(lead?.productSold),
    notes: normalizeText(lead?.notes),
    conversion: {
      isConverted: Boolean(lead?.conversion?.isConverted),
      conversionType: normalizeText(lead?.conversion?.conversionType),
      orderId: lead?.conversion?.orderId ? String(lead.conversion.orderId) : "",
      orderNumber: normalizeText(lead?.conversion?.orderNumber),
      orderValue: Number(lead?.conversion?.orderValue) || 0,
      convertedAt: lead?.conversion?.convertedAt
        ? new Date(lead.conversion.convertedAt).toISOString()
        : "",
    },
    followUps,
    timeline,
    createdAt: lead?.createdAt ? new Date(lead.createdAt).toISOString() : "",
    updatedAt: lead?.updatedAt ? new Date(lead.updatedAt).toISOString() : "",
    lastStatusUpdatedAt: lead?.lastStatusUpdatedAt
      ? new Date(lead.lastStatusUpdatedAt).toISOString()
      : "",
    lastStatusUpdatedBy: lead?.lastStatusUpdatedBy ? String(lead.lastStatusUpdatedBy) : "",
  };
}

export async function getCrmAssignableUsers() {
  const users = await User.find({
    role: { $in: FORM_SUBMISSION_DISTRIBUTION_ASSIGNABLE_ROLE_IDS },
    isActive: { $ne: false },
    $or: [{ status: "active" }, { status: { $exists: false } }, { status: null }],
  })
    .sort({ name: 1 })
    .select("_id name email role roleName whatsappNumber mobileNumber phone")
    .lean();

  return users.map((item) => ({
    id: item?._id?.toString?.() || "",
    name: normalizeText(item?.name),
    email: normalizeEmail(item?.email),
    role: normalizeText(item?.role),
    roleName: normalizeText(item?.roleName),
    phone: normalizePhone(item?.whatsappNumber || item?.mobileNumber || item?.phone),
  }));
}

export function buildLeadQuery(searchParams) {
  const source = normalizeSource(searchParams.get("source"));
  const status = normalizeLeadStatus(searchParams.get("status"));
  const quality = normalizeLeadQuality(searchParams.get("quality"));
  const city = normalizeText(searchParams.get("city"));
  const campaign = normalizeText(searchParams.get("campaign"));
  const sales = normalizeText(searchParams.get("sales"));
  const assignedUserId = toObjectId(searchParams.get("assignedUserId") || searchParams.get("assigned_to"));
  const search = normalizeText(searchParams.get("search")).slice(0, 120);
  const followUpView = normalizeText(searchParams.get("followUp")).toLowerCase();
  const dateRange = normalizeDateRangeFromParams(searchParams);

  const query = {};
  const andConditions = [];

  if (source) {
    andConditions.push({ source });
  }
  if (status) {
    andConditions.push({ leadStatus: status });
  }
  if (quality) {
    andConditions.push({ leadQuality: quality });
  }
  if (city) {
    andConditions.push({ "location.city": new RegExp(escapeRegex(city), "i") });
  }
  if (campaign) {
    andConditions.push({ "attribution.utmCampaign": new RegExp(escapeRegex(campaign), "i") });
  }
  if (sales) {
    andConditions.push({ assignedUserName: new RegExp(escapeRegex(sales), "i") });
  }
  if (assignedUserId) {
    andConditions.push({ assignedUserId });
  }

  if (dateRange?.from || dateRange?.to) {
    const createdAt = {};
    if (dateRange.from) {
      createdAt.$gte = dateRange.from;
    }
    if (dateRange.to) {
      createdAt.$lte = dateRange.to;
    }
    andConditions.push({ createdAt });
  }

  const now = new Date();
  const startToday = toStartOfDay(now);
  const endToday = toEndOfDay(now);

  if (followUpView === "today") {
    andConditions.push({
      followUps: {
        $elemMatch: {
          status: "pending",
          nextFollowUpAt: { $gte: startToday, $lte: endToday },
        },
      },
    });
  }

  if (followUpView === "overdue") {
    andConditions.push({
      followUps: {
        $elemMatch: {
          status: "pending",
          nextFollowUpAt: { $lt: startToday },
        },
      },
    });
  }

  if (followUpView === "upcoming") {
    andConditions.push({
      followUps: {
        $elemMatch: {
          status: "pending",
          nextFollowUpAt: { $gt: endToday },
        },
      },
    });
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    andConditions.push({
      $or: [
        { name: regex },
        { mobile: regex },
        { email: regex },
        { rfid: regex },
        { "attribution.utmCampaign": regex },
        { "attribution.utmTerm": regex },
        { assignedUserName: regex },
      ],
    });
  }

  if (andConditions.length === 1) {
    return andConditions[0];
  }

  if (andConditions.length > 1) {
    query.$and = andConditions;
  }

  return query;
}

export async function countFollowUpBuckets(match = {}) {
  const now = new Date();
  const startToday = toStartOfDay(now);
  const endToday = toEndOfDay(now);

  const rows = await CrmLead.aggregate([
    { $match: match },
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
                    { $gte: ["$followUps.nextFollowUpAt", startToday] },
                    { $lte: ["$followUps.nextFollowUpAt", endToday] },
                  ],
                },
                then: "today",
              },
              {
                case: { $lt: ["$followUps.nextFollowUpAt", startToday] },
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
  ]);

  const map = {
    today: 0,
    overdue: 0,
    upcoming: 0,
  };

  rows.forEach((item) => {
    const key = normalizeText(item?._id).toLowerCase();
    if (key in map) {
      map[key] = Number(item?.count) || 0;
    }
  });

  return map;
}
