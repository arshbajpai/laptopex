import mongoose from "mongoose";
import Settings from "@/models/Settings";
import LeadAssignment from "@/models/LeadAssignment";
import WhatsAppDistributionConfig from "@/models/WhatsAppDistributionConfig";

export const DEFAULT_WHATSAPP_PHONE = "919999999999";
export const WHATSAPP_DISTRIBUTION_METHOD = "weighted_round_robin";

function normalizeText(value) {
  return String(value || "").trim();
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

export function normalizeWeight(value) {
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isFinite(parsed)) {
    return 0;
  }
  return Math.max(0, Math.min(100, parsed));
}

export function buildWeightedQueue(participants) {
  if (!Array.isArray(participants) || participants.length === 0) {
    return [];
  }

  const queue = [];
  participants.forEach((participant) => {
    const userId = normalizeText(participant?.userId);
    const weight = normalizeWeight(participant?.weight);
    if (!userId || weight <= 0) {
      return;
    }
    for (let index = 0; index < weight; index += 1) {
      queue.push(userId);
    }
  });

  return queue;
}

function toObjectId(value) {
  const text = normalizeText(value);
  if (!text || !mongoose.Types.ObjectId.isValid(text)) {
    return null;
  }
  return new mongoose.Types.ObjectId(text);
}

function buildStartOfToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
}

export async function resolveFallbackWhatsAppPhone(configDoc) {
  const fromConfig = normalizePhone(configDoc?.defaultPhone);
  if (fromConfig) {
    return fromConfig;
  }

  try {
    const settings = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();
    const fromSettings = normalizePhone(settings?.whatsapp);
    if (fromSettings) {
      return fromSettings;
    }
  } catch {
    // Ignore settings fetch failure and use hard fallback.
  }

  const fromEnv = normalizePhone(process.env.NEXT_PUBLIC_DEFAULT_WHATSAPP_PHONE);
  return fromEnv || DEFAULT_WHATSAPP_PHONE;
}

export async function assignNextWhatsAppLead({
  rfid = "",
  pageUrl = "",
  timestamp = "",
} = {}) {
  const baseConfig = await WhatsAppDistributionConfig.findOneAndUpdate(
    {},
    { $setOnInsert: { method: WHATSAPP_DISTRIBUTION_METHOD } },
    { returnDocument: "after", upsert: true, setDefaultsOnInsert: true },
  ).lean();

  const fallbackPhone = await resolveFallbackWhatsAppPhone(baseConfig);
  const queue = Array.isArray(baseConfig?.queue) ? baseConfig.queue : [];
  const participants = Array.isArray(baseConfig?.participants) ? baseConfig.participants : [];

  if (queue.length === 0 || participants.length === 0 || baseConfig?.enabled === false) {
    const fallbackAssignmentDoc = await LeadAssignment.create({
      source: "whatsapp",
      rfid: normalizeText(rfid),
      pageUrl: normalizeText(pageUrl),
      assignedPhone: fallbackPhone,
      metadata: {
        distributionMethod: WHATSAPP_DISTRIBUTION_METHOD,
        queueAvailable: queue.length > 0,
        assignedAtClientTimestamp: normalizeText(timestamp),
        fallback: true,
      },
    });

    return {
      leadAssignmentId: fallbackAssignmentDoc?._id?.toString?.() || "",
      phone: fallbackPhone,
      assignedUserId: "",
      assignedUserName: "",
      fallback: true,
    };
  }

  const previousConfig = await WhatsAppDistributionConfig.findOneAndUpdate(
    {},
    { $inc: { pointer: 1 } },
    { returnDocument: "before" },
  ).lean();

  const pointer = Number(previousConfig?.pointer) || 0;
  const queueIndex = ((pointer % queue.length) + queue.length) % queue.length;
  const assignedUserId = normalizeText(queue[queueIndex]);

  const assignedParticipant = participants.find(
    (participant) => normalizeText(participant?.userId) === assignedUserId,
  );

  const assignedPhone = normalizePhone(assignedParticipant?.phone) || fallbackPhone;
  const assignedUserObjectId = toObjectId(assignedUserId);

  const assignmentDoc = await LeadAssignment.create({
    source: "whatsapp",
    rfid: normalizeText(rfid),
    pageUrl: normalizeText(pageUrl),
    assignedUserId: assignedUserObjectId,
    assignedUserName: normalizeText(assignedParticipant?.name),
    assignedPhone,
    metadata: {
      distributionMethod: WHATSAPP_DISTRIBUTION_METHOD,
      queueIndex,
      pointerBeforeIncrement: pointer,
      assignedAtClientTimestamp: normalizeText(timestamp),
      fallback: assignedPhone === fallbackPhone && !normalizePhone(assignedParticipant?.phone),
    },
  });

  return {
    leadAssignmentId: assignmentDoc?._id?.toString?.() || "",
    phone: assignedPhone,
    assignedUserId,
    assignedUserName: normalizeText(assignedParticipant?.name),
    fallback: assignedPhone === fallbackPhone && !normalizePhone(assignedParticipant?.phone),
  };
}

export async function getTodayWhatsAppAnalytics() {
  const startOfToday = buildStartOfToday();
  const results = await LeadAssignment.aggregate([
    {
      $match: {
        source: "whatsapp",
        createdAt: { $gte: startOfToday },
      },
    },
    {
      $group: {
        _id: "$assignedUserId",
        assignedUserName: { $first: "$assignedUserName" },
        assignedPhone: { $first: "$assignedPhone" },
        leads: { $sum: 1 },
      },
    },
    { $sort: { leads: -1, assignedUserName: 1 } },
  ]);

  return results.map((item) => ({
    userId: item?._id ? String(item._id) : "",
    name: normalizeText(item?.assignedUserName) || "Default",
    phone: normalizeText(item?.assignedPhone),
    leads: Number(item?.leads) || 0,
  }));
}
