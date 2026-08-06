import mongoose from "mongoose";
import Settings from "@/models/Settings";
import LeadAssignment from "@/models/LeadAssignment";
import WhatsAppDistributionConfig from "@/models/WhatsAppDistributionConfig";
import {
  ensureRfidOwnership,
  getRfidOwnership,
  normalizeRfid as normalizeOwnershipRfid,
} from "@/utils/rfidOwnership";
import { enforceRfidOwnerAcrossLeads } from "@/utils/rfidOwnershipCleanup";
import {
  DEFAULT_LEAD_REGION_KEY,
  LEAD_REGION_OPTIONS,
  getLeadRegionLabel,
  normalizeLeadRegionKey,
  resolveLeadRegionFromLocation,
} from "@/utils/leadRegion";

export const DEFAULT_WHATSAPP_PHONE = "917983990134";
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

  const schedulableParticipants = participants
    .map((participant, index) => ({
      userId: normalizeText(participant?.userId),
      weight: normalizeWeight(participant?.weight),
      currentWeight: 0,
      index,
    }))
    .filter((participant) => participant.userId && participant.weight > 0);

  if (schedulableParticipants.length === 0) {
    return [];
  }

  const totalWeight = schedulableParticipants.reduce(
    (sum, participant) => sum + participant.weight,
    0,
  );
  const queue = [];

  for (let turn = 0; turn < totalWeight; turn += 1) {
    let selectedParticipant = null;

    schedulableParticipants.forEach((participant) => {
      participant.currentWeight += participant.weight;

      if (
        !selectedParticipant ||
        participant.currentWeight > selectedParticipant.currentWeight ||
        (participant.currentWeight === selectedParticipant.currentWeight &&
          participant.index < selectedParticipant.index)
      ) {
        selectedParticipant = participant;
      }
    });

    if (!selectedParticipant) {
      break;
    }

    selectedParticipant.currentWeight -= totalWeight;
    queue.push(selectedParticipant.userId);
  }

  return queue;
}

function normalizeQueue(queue) {
  if (!Array.isArray(queue)) {
    return [];
  }

  return queue.map((item) => normalizeText(item)).filter(Boolean);
}

function normalizeParticipants(participants) {
  if (!Array.isArray(participants)) {
    return [];
  }

  return participants
    .map((participant) => ({
      userId: normalizeText(participant?.userId),
      name: normalizeText(participant?.name),
      phone: normalizePhone(participant?.phone),
      weight: normalizeWeight(participant?.weight),
    }))
    .filter((participant) => participant.userId && participant.weight > 0);
}

function normalizeRegionDistributions(configDoc = {}) {
  const legacyParticipants = normalizeParticipants(configDoc?.participants);
  const regionInputs = Array.isArray(configDoc?.regions) ? configDoc.regions : [];
  const inputByKey = new Map(
    regionInputs.map((region) => [normalizeLeadRegionKey(region?.key), region]),
  );

  return LEAD_REGION_OPTIONS.map((option) => {
    const input = inputByKey.get(option.key) || {};
    const participants = normalizeParticipants(input?.participants);
    const fallbackParticipants =
      option.key === DEFAULT_LEAD_REGION_KEY && participants.length === 0
        ? legacyParticipants
        : participants;

    return {
      key: option.key,
      label: normalizeText(input?.label) || option.label,
      participants: fallbackParticipants,
      queue: normalizeQueue(input?.queue),
      pointer: Math.max(0, Number(input?.pointer) || 0),
    };
  });
}

function rebuildRegionQueues(regions) {
  return regions.map((region) => ({
    ...region,
    queue: buildWeightedQueue(region.participants),
  }));
}

function regionsMatch(leftRegions, rightRegions) {
  if (leftRegions.length !== rightRegions.length) {
    return false;
  }

  for (let index = 0; index < leftRegions.length; index += 1) {
    const left = leftRegions[index];
    const right = rightRegions[index];
    if (
      left.key !== right.key ||
      left.pointer !== right.pointer ||
      left.participants.length !== right.participants.length ||
      !queuesMatch(normalizeQueue(left.queue), normalizeQueue(right.queue))
    ) {
      return false;
    }
  }

  return true;
}

function findRegion(regions, key) {
  const normalizedKey = normalizeLeadRegionKey(key);
  return regions.find((region) => region.key === normalizedKey) || null;
}

function selectSchedulableRegion(regions, requestedRegionKey) {
  const requested = findRegion(regions, requestedRegionKey);
  if (requested?.queue?.length > 0 && requested?.participants?.length > 0) {
    return requested;
  }

  const fallback = findRegion(regions, DEFAULT_LEAD_REGION_KEY);
  if (fallback?.queue?.length > 0 && fallback?.participants?.length > 0) {
    return fallback;
  }

  return requested || fallback || null;
}

function normalizeRfid(value) {
  return normalizeOwnershipRfid(value);
}

function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

function toOwnershipCandidate(value = {}) {
  return {
    assignedUserId: normalizeText(value?.assignedUserId || value?.userId),
    assignedUserName: normalizeText(value?.assignedUserName || value?.name),
    assignedUserEmail: normalizeEmail(value?.assignedUserEmail || value?.email),
    assignedUserPhone: normalizePhone(value?.assignedUserPhone || value?.phone),
  };
}

function queuesMatch(leftQueue, rightQueue) {
  if (leftQueue.length !== rightQueue.length) {
    return false;
  }

  for (let index = 0; index < leftQueue.length; index += 1) {
    if (leftQueue[index] !== rightQueue[index]) {
      return false;
    }
  }

  return true;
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

export async function getCurrentWhatsAppDistributionConfig() {
  const baseConfig = await WhatsAppDistributionConfig.findOneAndUpdate(
    {},
    { $setOnInsert: { method: WHATSAPP_DISTRIBUTION_METHOD } },
    { returnDocument: "after", upsert: true, setDefaultsOnInsert: true },
  ).lean();

  const participants = Array.isArray(baseConfig?.participants) ? baseConfig.participants : [];
  const rebuiltQueue = buildWeightedQueue(participants);
  const storedQueue = normalizeQueue(baseConfig?.queue);
  const storedRegions = normalizeRegionDistributions(baseConfig);
  const rebuiltRegions = rebuildRegionQueues(storedRegions);

  if (queuesMatch(storedQueue, rebuiltQueue) && regionsMatch(storedRegions, rebuiltRegions)) {
    return {
      ...baseConfig,
      participants,
      queue: storedQueue,
      regions: rebuiltRegions,
    };
  }

  if (!baseConfig?._id) {
    return {
      ...baseConfig,
      participants,
      queue: rebuiltQueue,
      regions: rebuiltRegions,
    };
  }

  const refreshedConfig = await WhatsAppDistributionConfig.findOneAndUpdate(
    { _id: baseConfig._id },
    { $set: { queue: rebuiltQueue, regions: rebuiltRegions } },
    { returnDocument: "after" },
  ).lean();

  return {
    ...(refreshedConfig || baseConfig),
    participants: Array.isArray(refreshedConfig?.participants)
      ? refreshedConfig.participants
      : participants,
    queue: rebuiltQueue,
    regions: rebuiltRegions,
  };
}

export async function assignNextWhatsAppLead({
  rfid = "",
  pageUrl = "",
  timestamp = "",
  location = {},
} = {}) {
  const normalizedRfid = normalizeRfid(rfid);
  const requestedRegionKey = resolveLeadRegionFromLocation(location);
  const baseConfig = await getCurrentWhatsAppDistributionConfig();
  const fallbackPhone = await resolveFallbackWhatsAppPhone(baseConfig);
  const regions = normalizeRegionDistributions(baseConfig);
  const scheduledRegion = selectSchedulableRegion(regions, requestedRegionKey);
  const queue = normalizeQueue(scheduledRegion?.queue);
  const participants = Array.isArray(scheduledRegion?.participants)
    ? scheduledRegion.participants
    : [];
  const regionKey = scheduledRegion?.key || DEFAULT_LEAD_REGION_KEY;
  const regionFallback = regionKey !== requestedRegionKey;

  if (normalizedRfid) {
    const ownership = await getRfidOwnership(normalizedRfid, { touch: true, source: "whatsapp" });
    if (ownership) {
      try {
        await enforceRfidOwnerAcrossLeads({ rfid: normalizedRfid, owner: ownership });
      } catch {
        // Do not block WhatsApp flow on history sync failures.
      }
      return {
        leadAssignmentId: "",
        phone: normalizePhone(ownership.assignedUserPhone) || fallbackPhone,
        assignedUserId: normalizeText(ownership.assignedUserId),
        assignedUserName: normalizeText(ownership.assignedUserName),
        fallback: !normalizeText(ownership.assignedUserId),
        ownershipReused: true,
        assignmentCreated: false,
        requestedRegionKey,
        regionKey,
      };
    }
  }

  if (queue.length === 0 || participants.length === 0 || baseConfig?.enabled === false) {
    const fallbackAssignmentDoc = await LeadAssignment.create({
      source: "whatsapp",
      rfid: normalizedRfid,
      pageUrl: normalizeText(pageUrl),
      assignedPhone: fallbackPhone,
      metadata: {
        distributionMethod: WHATSAPP_DISTRIBUTION_METHOD,
        requestedRegionKey,
        regionKey,
        regionLabel: getLeadRegionLabel(regionKey),
        regionFallback,
        queueAvailable: queue.length > 0,
        assignedAtClientTimestamp: normalizeText(timestamp),
        fallback: true,
      },
    });

    if (normalizedRfid) {
      await ensureRfidOwnership({
        rfid: normalizedRfid,
        source: "whatsapp",
        candidate: toOwnershipCandidate({ phone: fallbackPhone }),
        metadata: {
          fallback: true,
        },
      });
    }

    return {
      leadAssignmentId: fallbackAssignmentDoc?._id?.toString?.() || "",
      phone: fallbackPhone,
      assignedUserId: "",
      assignedUserName: "",
      fallback: true,
      ownershipReused: false,
      assignmentCreated: true,
      requestedRegionKey,
      regionKey,
    };
  }

  const previousConfig = await WhatsAppDistributionConfig.findOneAndUpdate(
    { _id: baseConfig?._id, "regions.key": regionKey },
    { $inc: { "regions.$.pointer": 1 } },
    { returnDocument: "before" },
  ).lean();

  const previousRegion = Array.isArray(previousConfig?.regions)
    ? previousConfig.regions.find((region) => normalizeLeadRegionKey(region?.key) === regionKey)
    : null;
  const pointer = Number(previousRegion?.pointer) || 0;
  const queueIndex = ((pointer % queue.length) + queue.length) % queue.length;
  const assignedUserId = normalizeText(queue[queueIndex]);

  const assignedParticipant = participants.find(
    (participant) => normalizeText(participant?.userId) === assignedUserId,
  );

  const assignedPhone = normalizePhone(assignedParticipant?.phone) || fallbackPhone;
  const assignedUserObjectId = toObjectId(assignedUserId);

  const assignmentDoc = await LeadAssignment.create({
    source: "whatsapp",
    rfid: normalizedRfid,
    pageUrl: normalizeText(pageUrl),
    assignedUserId: assignedUserObjectId,
    assignedUserName: normalizeText(assignedParticipant?.name),
    assignedPhone,
    metadata: {
      distributionMethod: WHATSAPP_DISTRIBUTION_METHOD,
      requestedRegionKey,
      regionKey,
      regionLabel: getLeadRegionLabel(regionKey),
      regionFallback,
      queueIndex,
      pointerBeforeIncrement: pointer,
      assignedAtClientTimestamp: normalizeText(timestamp),
      fallback: assignedPhone === fallbackPhone && !normalizePhone(assignedParticipant?.phone),
    },
  });

  let finalAssignee = toOwnershipCandidate({
    userId: assignedUserId,
    name: assignedParticipant?.name,
    phone: assignedPhone,
  });
  let ownershipReused = false;
  if (normalizedRfid) {
    const ownership = await ensureRfidOwnership({
      rfid: normalizedRfid,
      source: "whatsapp",
      candidate: finalAssignee,
        metadata: {
          requestedRegionKey,
          regionKey,
          queueIndex,
          pointerBeforeIncrement: pointer,
      },
    });
    if (ownership?.owner) {
      finalAssignee = toOwnershipCandidate(ownership.owner);
      ownershipReused = !ownership.created;
      await LeadAssignment.updateOne(
        { _id: assignmentDoc._id },
        {
          $set: {
            assignedUserId: toObjectId(finalAssignee.assignedUserId),
            assignedUserName: finalAssignee.assignedUserName,
            assignedPhone: normalizePhone(finalAssignee.assignedUserPhone) || assignedPhone,
            "metadata.ownershipReused": ownershipReused,
          },
        },
      );
      try {
        await enforceRfidOwnerAcrossLeads({ rfid: normalizedRfid, owner: ownership.owner });
      } catch {
        // Do not block WhatsApp flow on history sync failures.
      }
    }
  }

  const finalPhone = normalizePhone(finalAssignee.assignedUserPhone) || assignedPhone;
  return {
    leadAssignmentId: assignmentDoc?._id?.toString?.() || "",
    phone: finalPhone,
    assignedUserId: normalizeText(finalAssignee.assignedUserId),
    assignedUserName: normalizeText(finalAssignee.assignedUserName),
    fallback: !normalizeText(finalAssignee.assignedUserId),
    ownershipReused,
    assignmentCreated: true,
    requestedRegionKey,
    regionKey,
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
        _id: { userId: "$assignedUserId", regionKey: "$metadata.regionKey" },
        assignedUserName: { $first: "$assignedUserName" },
        assignedPhone: { $first: "$assignedPhone" },
        regionKey: { $first: "$metadata.regionKey" },
        regionLabel: { $first: "$metadata.regionLabel" },
        leads: { $sum: 1 },
      },
    },
    { $sort: { leads: -1, assignedUserName: 1 } },
  ]);

  return results.map((item) => ({
    userId: item?._id?.userId ? String(item._id.userId) : "",
    name: normalizeText(item?.assignedUserName) || "Default",
    phone: normalizeText(item?.assignedPhone),
    regionKey: normalizeLeadRegionKey(item?.regionKey),
    regionLabel: normalizeText(item?.regionLabel) || getLeadRegionLabel(item?.regionKey),
    leads: Number(item?.leads) || 0,
  }));
}
