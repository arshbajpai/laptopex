import mongoose from "mongoose";
import ContactLead from "@/models/ContactLead";
import CrmLead from "@/models/CrmLead";
import LeadAssignment from "@/models/LeadAssignment";
import {
  ensureRfidOwnership,
  getRfidOwnership,
  normalizeRfid,
} from "@/utils/rfidOwnership";

function normalizeText(value) {
  return String(value || "").trim();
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

function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

function toObjectId(value) {
  const text = normalizeText(value);
  if (!text || !mongoose.Types.ObjectId.isValid(text)) {
    return null;
  }
  return new mongoose.Types.ObjectId(text);
}

function dayKey(dateValue) {
  const date = dateValue instanceof Date ? dateValue : new Date(dateValue);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toISOString().slice(0, 10);
}

function normalizeOwnerCandidate(value = {}) {
  return {
    assignedUserId: normalizeText(value?.assignedUserId || value?.userId),
    assignedUserName: normalizeText(value?.assignedUserName || value?.name),
    assignedUserEmail: normalizeEmail(value?.assignedUserEmail || value?.email),
    assignedUserPhone: normalizePhone(value?.assignedUserPhone || value?.phone),
    createdAt: value?.createdAt ? new Date(value.createdAt) : new Date(),
    source: normalizeText(value?.source).toLowerCase(),
  };
}

async function findFirstHistoricalOwner(rfid) {
  const normalizedRfid = normalizeRfid(rfid);
  if (!normalizedRfid) {
    return null;
  }

  const [fromAssignments, fromContact, fromCrm] = await Promise.all([
    LeadAssignment.findOne({
      rfid: normalizedRfid,
      $or: [{ assignedUserId: { $ne: null } }, { assignedPhone: { $ne: "" } }],
    })
      .sort({ createdAt: 1, _id: 1 })
      .select("assignedUserId assignedUserName assignedPhone createdAt source")
      .lean(),
    ContactLead.findOne({
      rfid: normalizedRfid,
      $or: [{ assignedUserId: { $ne: null } }, { assignedUserPhone: { $ne: "" } }],
    })
      .sort({ createdAt: 1, _id: 1 })
      .select("assignedUserId assignedUserName assignedUserEmail assignedUserPhone createdAt")
      .lean(),
    CrmLead.findOne({
      rfid: normalizedRfid,
      $or: [{ assignedUserId: { $ne: null } }, { assignedUserPhone: { $ne: "" } }],
    })
      .sort({ createdAt: 1, _id: 1 })
      .select("assignedUserId assignedUserName assignedUserPhone createdAt source")
      .lean(),
  ]);

  const candidates = [];
  if (fromAssignments) {
    candidates.push(
      normalizeOwnerCandidate({
        assignedUserId: fromAssignments.assignedUserId,
        assignedUserName: fromAssignments.assignedUserName,
        assignedUserPhone: fromAssignments.assignedPhone,
        createdAt: fromAssignments.createdAt,
        source: fromAssignments.source || "whatsapp",
      }),
    );
  }
  if (fromContact) {
    candidates.push(
      normalizeOwnerCandidate({
        assignedUserId: fromContact.assignedUserId,
        assignedUserName: fromContact.assignedUserName,
        assignedUserEmail: fromContact.assignedUserEmail,
        assignedUserPhone: fromContact.assignedUserPhone,
        createdAt: fromContact.createdAt,
        source: "form",
      }),
    );
  }
  if (fromCrm) {
    candidates.push(
      normalizeOwnerCandidate({
        assignedUserId: fromCrm.assignedUserId,
        assignedUserName: fromCrm.assignedUserName,
        assignedUserPhone: fromCrm.assignedUserPhone,
        createdAt: fromCrm.createdAt,
        source: fromCrm.source || "form",
      }),
    );
  }

  if (candidates.length === 0) {
    return null;
  }

  candidates.sort((left, right) => {
    const leftTime = left.createdAt?.getTime?.() || 0;
    const rightTime = right.createdAt?.getTime?.() || 0;
    return leftTime - rightTime;
  });
  return candidates[0];
}

function collectDuplicateIds(docs = []) {
  const seenDay = new Set();
  const duplicateIds = [];
  docs.forEach((doc) => {
    const key = dayKey(doc?.createdAt);
    if (!key) {
      return;
    }
    if (seenDay.has(key)) {
      if (doc?._id) {
        duplicateIds.push(doc._id);
      }
      return;
    }
    seenDay.add(key);
  });
  return duplicateIds;
}

export async function ensureRfidOwnershipFromHistory(rfid) {
  const normalizedRfid = normalizeRfid(rfid);
  if (!normalizedRfid) {
    return null;
  }

  const existingOwner = await getRfidOwnership(normalizedRfid);
  if (existingOwner) {
    return existingOwner;
  }

  const historicalOwner = await findFirstHistoricalOwner(normalizedRfid);
  if (!historicalOwner) {
    return null;
  }

  const ownership = await ensureRfidOwnership({
    rfid: normalizedRfid,
    source: historicalOwner.source || "form",
    candidate: historicalOwner,
    metadata: {
      repairedFromHistory: true,
    },
  });
  return ownership?.owner || null;
}

export async function enforceRfidOwnerAcrossLeads({
  rfid = "",
  owner = null,
  dryRun = false,
} = {}) {
  const normalizedRfid = normalizeRfid(rfid);
  if (!normalizedRfid || !owner) {
    return { contactUpdated: 0, crmUpdated: 0, assignmentUpdated: 0 };
  }

  const assignedUserId = toObjectId(owner?.assignedUserId);
  const assignedUserName = normalizeText(owner?.assignedUserName);
  const assignedUserEmail = normalizeEmail(owner?.assignedUserEmail);
  const assignedUserPhone = normalizePhone(owner?.assignedUserPhone);

  if (dryRun) {
    const [contactCount, crmCount, assignmentCount] = await Promise.all([
      ContactLead.countDocuments({ rfid: normalizedRfid }),
      CrmLead.countDocuments({ rfid: normalizedRfid }),
      LeadAssignment.countDocuments({ rfid: normalizedRfid }),
    ]);
    return {
      contactUpdated: Number(contactCount) || 0,
      crmUpdated: Number(crmCount) || 0,
      assignmentUpdated: Number(assignmentCount) || 0,
    };
  }

  const [contactResult, crmResult, assignmentResult] = await Promise.all([
    ContactLead.updateMany(
      { rfid: normalizedRfid },
      {
        $set: {
          assignedUserId,
          assignedUserName,
          assignedUserEmail,
          assignedUserPhone,
          distributionFallback: !assignedUserId,
        },
      },
    ),
    CrmLead.updateMany(
      { rfid: normalizedRfid },
      {
        $set: {
          assignedUserId,
          assignedUserName,
          assignedUserPhone,
        },
      },
    ),
    LeadAssignment.updateMany(
      { rfid: normalizedRfid },
      {
        $set: {
          assignedUserId,
          assignedUserName,
          assignedPhone: assignedUserPhone,
        },
      },
    ),
  ]);

  return {
    contactUpdated: Number(contactResult?.modifiedCount) || 0,
    crmUpdated: Number(crmResult?.modifiedCount) || 0,
    assignmentUpdated: Number(assignmentResult?.modifiedCount) || 0,
  };
}

export async function removeSameDayDuplicatesForRfid({ rfid = "", dryRun = false } = {}) {
  const normalizedRfid = normalizeRfid(rfid);
  if (!normalizedRfid) {
    return { contactDeleted: 0, crmDeleted: 0 };
  }

  const [contactDocs, crmDocs] = await Promise.all([
    ContactLead.find({ rfid: normalizedRfid })
      .sort({ createdAt: 1, _id: 1 })
      .select("_id createdAt")
      .lean(),
    CrmLead.find({
      rfid: normalizedRfid,
      source: { $in: ["form", "whatsapp"] },
    })
      .sort({ createdAt: 1, _id: 1 })
      .select("_id createdAt")
      .lean(),
  ]);

  const contactDuplicateIds = collectDuplicateIds(contactDocs);
  const crmDuplicateIds = collectDuplicateIds(crmDocs);
  if (dryRun) {
    return {
      contactDeleted: contactDuplicateIds.length,
      crmDeleted: crmDuplicateIds.length,
    };
  }

  const [contactDeleteResult, crmDeleteResult] = await Promise.all([
    contactDuplicateIds.length > 0
      ? ContactLead.deleteMany({ _id: { $in: contactDuplicateIds } })
      : Promise.resolve({ deletedCount: 0 }),
    crmDuplicateIds.length > 0
      ? CrmLead.deleteMany({ _id: { $in: crmDuplicateIds } })
      : Promise.resolve({ deletedCount: 0 }),
  ]);

  return {
    contactDeleted: Number(contactDeleteResult?.deletedCount) || 0,
    crmDeleted: Number(crmDeleteResult?.deletedCount) || 0,
  };
}

export async function cleanupRfidLeadData({ rfid = "", dryRun = false } = {}) {
  const normalizedRfid = normalizeRfid(rfid);
  if (!normalizedRfid) {
    return null;
  }

  const owner = await ensureRfidOwnershipFromHistory(normalizedRfid);
  const consistency = owner
    ? await enforceRfidOwnerAcrossLeads({
        rfid: normalizedRfid,
        owner,
        dryRun,
      })
    : { contactUpdated: 0, crmUpdated: 0, assignmentUpdated: 0 };
  const dedupe = await removeSameDayDuplicatesForRfid({
    rfid: normalizedRfid,
    dryRun,
  });

  return {
    rfid: normalizedRfid,
    ownerAssignedUserId: normalizeText(owner?.assignedUserId),
    ownerAssignedUserName: normalizeText(owner?.assignedUserName),
    ...consistency,
    ...dedupe,
  };
}

export async function cleanupRfidLeadDataBatch({
  rfids = [],
  limit = 1000,
  dryRun = false,
} = {}) {
  const explicitRfids = Array.isArray(rfids)
    ? rfids.map((item) => normalizeRfid(item)).filter(Boolean)
    : [];
  const maxItems = Math.max(1, Math.min(5000, Number(limit) || 1000));

  let candidateRfids = explicitRfids;
  if (candidateRfids.length === 0) {
    const [fromAssignments, fromContact, fromCrm] = await Promise.all([
      LeadAssignment.distinct("rfid", { rfid: /^LAPX-[A-Z0-9]{6,32}$/ }),
      ContactLead.distinct("rfid", { rfid: /^LAPX-[A-Z0-9]{6,32}$/ }),
      CrmLead.distinct("rfid", { rfid: /^LAPX-[A-Z0-9]{6,32}$/ }),
    ]);
    candidateRfids = Array.from(new Set([...fromAssignments, ...fromContact, ...fromCrm]))
      .map((item) => normalizeRfid(item))
      .filter(Boolean);
  }

  const worklist = candidateRfids.slice(0, maxItems);
  const rows = [];
  for (const rfid of worklist) {
    const row = await cleanupRfidLeadData({ rfid, dryRun });
    if (row) {
      rows.push(row);
    }
  }

  return {
    totalProcessed: rows.length,
    totalContactDeleted: rows.reduce((sum, item) => sum + (Number(item?.contactDeleted) || 0), 0),
    totalCrmDeleted: rows.reduce((sum, item) => sum + (Number(item?.crmDeleted) || 0), 0),
    totalContactUpdated: rows.reduce((sum, item) => sum + (Number(item?.contactUpdated) || 0), 0),
    totalCrmUpdated: rows.reduce((sum, item) => sum + (Number(item?.crmUpdated) || 0), 0),
    totalAssignmentUpdated: rows.reduce(
      (sum, item) => sum + (Number(item?.assignmentUpdated) || 0),
      0,
    ),
    rows,
  };
}
