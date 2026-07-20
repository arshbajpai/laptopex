import mongoose from "mongoose";
import RfidAgentOwnership from "@/models/RfidAgentOwnership";

function normalizeText(value) {
  return String(value || "").trim();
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

function normalizeOwner(owner = {}) {
  const userId = normalizeText(owner?.assignedUserId || owner?.userId);
  return {
    rfid: normalizeRfid(owner?.rfid),
    assignedUserId: userId,
    assignedUserName: normalizeText(owner?.assignedUserName || owner?.name),
    assignedUserEmail: normalizeEmail(owner?.assignedUserEmail || owner?.email),
    assignedUserPhone: normalizePhone(owner?.assignedUserPhone || owner?.phone),
    firstAssignedSource: normalizeText(owner?.firstAssignedSource || owner?.source).toLowerCase(),
    lastSource: normalizeText(owner?.lastSource || owner?.source).toLowerCase(),
  };
}

function hasOwnershipAssignee(owner = {}) {
  return Boolean(normalizeText(owner?.assignedUserId) || normalizePhone(owner?.assignedUserPhone));
}

function isDuplicateKeyError(error) {
  return Number(error?.code) === 11000;
}

export async function getRfidOwnership(rfid, { touch = false, source = "" } = {}) {
  const normalizedRfid = normalizeRfid(rfid);
  if (!normalizedRfid) {
    return null;
  }

  const ownershipDoc = await RfidAgentOwnership.findOne({ rfid: normalizedRfid }).lean();
  if (!ownershipDoc) {
    return null;
  }

  if (touch) {
    await RfidAgentOwnership.updateOne(
      { _id: ownershipDoc._id },
      {
        $set: {
          lastSeenAt: new Date(),
          lastSource: normalizeText(source).toLowerCase(),
        },
        $inc: { usageCount: 1 },
      },
    );
  }

  const normalizedOwner = normalizeOwner(ownershipDoc);
  if (!hasOwnershipAssignee(normalizedOwner)) {
    return null;
  }
  return normalizedOwner;
}

export async function ensureRfidOwnership({
  rfid = "",
  candidate = {},
  source = "",
  metadata = {},
} = {}) {
  const normalizedRfid = normalizeRfid(rfid);
  if (!normalizedRfid) {
    return { owner: null, created: false };
  }

  const existingOwner = await getRfidOwnership(normalizedRfid, { touch: true, source });
  if (existingOwner) {
    return { owner: existingOwner, created: false };
  }

  const normalizedCandidate = normalizeOwner(candidate);
  if (!hasOwnershipAssignee(normalizedCandidate)) {
    return { owner: null, created: false };
  }

  const createPayload = {
    rfid: normalizedRfid,
    assignedUserId: toObjectId(normalizedCandidate.assignedUserId),
    assignedUserName: normalizedCandidate.assignedUserName,
    assignedUserEmail: normalizedCandidate.assignedUserEmail,
    assignedUserPhone: normalizedCandidate.assignedUserPhone,
    firstAssignedSource: normalizeText(source).toLowerCase(),
    lastSource: normalizeText(source).toLowerCase(),
    firstAssignedAt: new Date(),
    lastSeenAt: new Date(),
    usageCount: 1,
    metadata: metadata && typeof metadata === "object" ? metadata : {},
  };

  try {
    const createdDoc = await RfidAgentOwnership.create(createPayload);
    return {
      owner: normalizeOwner(createdDoc),
      created: true,
    };
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }
    const lockedOwner = await getRfidOwnership(normalizedRfid, { touch: true, source });
    return {
      owner: lockedOwner,
      created: false,
    };
  }
}
