import mongoose from "mongoose";
import User from "@/models/User";
import LeadAssignment from "@/models/LeadAssignment";
import FormSubmissionDistributionConfig from "@/models/FormSubmissionDistributionConfig";
import { FORM_SUBMISSION_DISTRIBUTION_ASSIGNABLE_ROLE_IDS } from "@/config/user-access";
import {
  ensureRfidOwnership,
  getRfidOwnership,
  normalizeRfid as normalizeOwnershipRfid,
} from "@/utils/rfidOwnership";
import { enforceRfidOwnerAcrossLeads } from "@/utils/rfidOwnershipCleanup";

export const FORM_DISTRIBUTION_METHOD = "weighted_round_robin";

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

export async function getAssignableFormUsers() {
  const users = await User.find({
    role: { $in: FORM_SUBMISSION_DISTRIBUTION_ASSIGNABLE_ROLE_IDS },
    isActive: { $ne: false },
    $or: [{ status: "active" }, { status: { $exists: false } }, { status: null }],
  })
    .sort({ name: 1 })
    .select("_id name email role roleName whatsappNumber mobileNumber phone status isActive")
    .lean();

  return users.map((userDoc) => ({
    userId: userDoc?._id?.toString?.() || "",
    name: normalizeText(userDoc?.name),
    email: normalizeEmail(userDoc?.email),
    role: normalizeText(userDoc?.role),
    roleName: normalizeText(userDoc?.roleName),
    phone: normalizePhone(userDoc?.whatsappNumber || userDoc?.mobileNumber || userDoc?.phone),
  }));
}

function pickDefaultAssignee(configDoc, assignableUsers) {
  const users = Array.isArray(assignableUsers) ? assignableUsers : [];
  const defaultUserId = normalizeText(configDoc?.defaultAssigneeUserId);
  const preferred = users.find((user) => user.userId === defaultUserId);
  if (preferred) {
    return preferred;
  }
  if (users[0]) {
    return users[0];
  }

  return {
    userId: defaultUserId,
    name: normalizeText(configDoc?.defaultAssigneeName),
    email: normalizeEmail(configDoc?.defaultAssigneeEmail),
    phone: normalizePhone(configDoc?.defaultAssigneePhone),
  };
}

function normalizeRfid(value) {
  return normalizeOwnershipRfid(value);
}

export async function getCurrentFormDistributionConfig() {
  const baseConfig = await FormSubmissionDistributionConfig.findOneAndUpdate(
    {},
    { $setOnInsert: { method: FORM_DISTRIBUTION_METHOD } },
    { returnDocument: "after", upsert: true, setDefaultsOnInsert: true },
  ).lean();

  const participants = Array.isArray(baseConfig?.participants) ? baseConfig.participants : [];
  const rebuiltQueue = buildWeightedQueue(participants);
  const storedQueue = normalizeQueue(baseConfig?.queue);

  if (queuesMatch(storedQueue, rebuiltQueue)) {
    return {
      ...baseConfig,
      participants,
      queue: storedQueue,
    };
  }

  if (!baseConfig?._id) {
    return {
      ...baseConfig,
      participants,
      queue: rebuiltQueue,
    };
  }

  const refreshedConfig = await FormSubmissionDistributionConfig.findOneAndUpdate(
    { _id: baseConfig._id },
    { $set: { queue: rebuiltQueue } },
    { returnDocument: "after" },
  ).lean();

  return {
    ...(refreshedConfig || baseConfig),
    participants: Array.isArray(refreshedConfig?.participants)
      ? refreshedConfig.participants
      : participants,
    queue: rebuiltQueue,
  };
}

function toAssigneePayload(value = {}) {
  return {
    userId: normalizeText(value?.userId || value?.assignedUserId),
    name: normalizeText(value?.name || value?.assignedUserName),
    email: normalizeEmail(value?.email || value?.assignedUserEmail),
    phone: normalizePhone(value?.phone || value?.assignedUserPhone),
  };
}

export async function resolveNextFormAssignee({ incrementPointer = true } = {}) {
  const [baseConfig, assignableUsers] = await Promise.all([
    getCurrentFormDistributionConfig(),
    getAssignableFormUsers(),
  ]);

  const userById = new Map(assignableUsers.map((user) => [user.userId, user]));
  const configParticipants = Array.isArray(baseConfig?.participants) ? baseConfig.participants : [];
  const participants = configParticipants
    .map((participant) => {
      const userId = normalizeText(participant?.userId);
      const user = userById.get(userId);
      if (!user) {
        return null;
      }
      return {
        userId,
        name: user.name,
        email: user.email,
        phone: user.phone,
        weight: normalizeWeight(participant?.weight),
      };
    })
    .filter(Boolean);

  const queue = normalizeQueue(baseConfig?.queue);
  const defaultAssignee = pickDefaultAssignee(baseConfig, assignableUsers);

  let assigned = defaultAssignee;
  let queueIndex = -1;
  let pointerBeforeIncrement = Number(baseConfig?.pointer) || 0;
  let fallback = true;

  if (baseConfig?.enabled !== false && queue.length > 0 && participants.length > 0) {
    if (incrementPointer) {
      const previousConfig = await FormSubmissionDistributionConfig.findOneAndUpdate(
        baseConfig?._id ? { _id: baseConfig._id } : {},
        { $inc: { pointer: 1 } },
        { returnDocument: "before" },
      ).lean();
      pointerBeforeIncrement = Number(previousConfig?.pointer) || 0;
    }

    queueIndex = ((pointerBeforeIncrement % queue.length) + queue.length) % queue.length;
    const assignedUserId = normalizeText(queue[queueIndex]);
    const candidate = participants.find((item) => item.userId === assignedUserId);
    if (candidate) {
      assigned = candidate;
      fallback = false;
    }
  }

  return {
    assigned: toAssigneePayload(assigned),
    queueIndex,
    pointerBeforeIncrement,
    fallback,
  };
}

export async function assignNextFormLead({
  rfid = "",
  pageUrl = "",
  timestamp = "",
  source = "contact-page",
  metadata = {},
} = {}) {
  const normalizedRfid = normalizeRfid(rfid);
  let ownershipReused = false;
  let assigned = null;
  let queueIndex = -1;
  let pointerBeforeIncrement = 0;
  let fallback = true;

  if (normalizedRfid) {
    const owned = await getRfidOwnership(normalizedRfid, { touch: true, source: "form" });
    if (owned) {
      ownershipReused = true;
      assigned = toAssigneePayload(owned);
      fallback = !normalizeText(assigned?.userId);
    }
  }

  if (!assigned) {
    const distribution = await resolveNextFormAssignee({ incrementPointer: true });
    assigned = distribution.assigned;
    queueIndex = distribution.queueIndex;
    pointerBeforeIncrement = distribution.pointerBeforeIncrement;
    fallback = distribution.fallback;

    if (normalizedRfid) {
      const ownership = await ensureRfidOwnership({
        rfid: normalizedRfid,
        source: "form",
        candidate: assigned,
        metadata: {
          queueIndex,
          pointerBeforeIncrement,
        },
      });
      if (ownership?.owner) {
        assigned = toAssigneePayload(ownership.owner);
        ownershipReused = !ownership.created;
        fallback = !normalizeText(assigned?.userId);
      }
    }
  }

  if (normalizedRfid && assigned) {
    try {
      await enforceRfidOwnerAcrossLeads({
        rfid: normalizedRfid,
        owner: {
          assignedUserId: assigned.userId,
          assignedUserName: assigned.name,
          assignedUserEmail: assigned.email,
          assignedUserPhone: assigned.phone,
        },
      });
    } catch {
      // Do not block lead assignment on history sync failures.
    }
  }

  const leadAssignmentDoc = await LeadAssignment.create({
    source: "form",
    rfid: normalizedRfid,
    pageUrl: normalizeText(pageUrl),
    assignedUserId: toObjectId(assigned?.userId),
    assignedUserName: normalizeText(assigned?.name),
    assignedPhone: normalizePhone(assigned?.phone),
    metadata: {
      distributionMethod: FORM_DISTRIBUTION_METHOD,
      formSource: normalizeText(source),
      queueIndex,
      pointerBeforeIncrement,
      assignedAtClientTimestamp: normalizeText(timestamp),
      fallback,
      ownershipReused,
      ...metadata,
    },
  });

  return {
    leadAssignmentId: leadAssignmentDoc?._id?.toString?.() || "",
    assignedUserId: normalizeText(assigned?.userId),
    assignedUserName: normalizeText(assigned?.name),
    assignedUserEmail: normalizeEmail(assigned?.email),
    assignedUserPhone: normalizePhone(assigned?.phone),
    fallback,
    ownershipReused,
  };
}

export async function getTodayFormAnalytics() {
  const startOfToday = buildStartOfToday();
  const results = await LeadAssignment.aggregate([
    {
      $match: {
        source: "form",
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
    name: normalizeText(item?.assignedUserName) || "Unassigned",
    phone: normalizeText(item?.assignedPhone),
    leads: Number(item?.leads) || 0,
  }));
}
