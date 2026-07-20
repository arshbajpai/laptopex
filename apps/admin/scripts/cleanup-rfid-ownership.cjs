#!/usr/bin/env node

const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");

const ROOT_DIR = path.resolve(__dirname, "..");
const ENV_PATH = path.join(ROOT_DIR, ".env.local");

if (fs.existsSync(ENV_PATH)) {
  const envRaw = fs.readFileSync(ENV_PATH, "utf8");
  envRaw.split(/\r?\n/).forEach((line) => {
    const trimmed = String(line || "").trim();
    if (!trimmed || trimmed.startsWith("#")) {
      return;
    }
    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex <= 0) {
      return;
    }
    const key = trimmed.slice(0, separatorIndex).trim();
    let value = trimmed.slice(separatorIndex + 1).trim();
    if (
      (value.startsWith("\"") && value.endsWith("\"")) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!Object.prototype.hasOwnProperty.call(process.env, key)) {
      process.env[key] = value;
    }
  });
}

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

function normalizeRfid(value) {
  const text = normalizeText(value).toUpperCase();
  if (!/^LAPX-[A-Z0-9]{6,32}$/.test(text)) {
    return "";
  }
  return text;
}

function toObjectId(value) {
  const text = normalizeText(value);
  if (!text || !mongoose.Types.ObjectId.isValid(text)) {
    return null;
  }
  return new mongoose.Types.ObjectId(text);
}

function dayKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toISOString().slice(0, 10);
}

const ownershipSchema = new mongoose.Schema(
  {
    rfid: { type: String, required: true, unique: true, index: true },
    assignedUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    assignedUserName: { type: String, default: "" },
    assignedUserEmail: { type: String, default: "" },
    assignedUserPhone: { type: String, default: "" },
    firstAssignedSource: { type: String, default: "" },
    lastSource: { type: String, default: "" },
    firstAssignedAt: { type: Date, default: Date.now },
    lastSeenAt: { type: Date, default: Date.now },
    usageCount: { type: Number, default: 1 },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { strict: true, timestamps: true, versionKey: false },
);

const leadAssignmentSchema = new mongoose.Schema(
  {
    source: String,
    rfid: String,
    assignedUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    assignedUserName: String,
    assignedPhone: String,
    createdAt: Date,
  },
  { strict: false, timestamps: true, versionKey: false },
);

const contactLeadSchema = new mongoose.Schema(
  {
    rfid: String,
    assignedUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    assignedUserName: String,
    assignedUserEmail: String,
    assignedUserPhone: String,
    distributionFallback: Boolean,
    createdAt: Date,
  },
  { strict: false, timestamps: true, versionKey: false },
);

const crmLeadSchema = new mongoose.Schema(
  {
    source: String,
    rfid: String,
    assignedUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    assignedUserName: String,
    assignedUserPhone: String,
    createdAt: Date,
  },
  { strict: false, timestamps: true, versionKey: false },
);

const Ownership =
  mongoose.models.RfidAgentOwnership ||
  mongoose.model("RfidAgentOwnership", ownershipSchema, "rfidagentownerships");
const LeadAssignment =
  mongoose.models.LeadAssignment ||
  mongoose.model("LeadAssignment", leadAssignmentSchema, "leadassignments");
const ContactLead =
  mongoose.models.ContactLead || mongoose.model("ContactLead", contactLeadSchema, "contactleads");
const CrmLead = mongoose.models.CrmLead || mongoose.model("CrmLead", crmLeadSchema, "crmleads");

async function resolveOwnerFromHistory(rfid) {
  const [existing, fromAssignments, fromContact, fromCrm] = await Promise.all([
    Ownership.findOne({ rfid }).lean(),
    LeadAssignment.findOne({
      rfid,
      $or: [{ assignedUserId: { $ne: null } }, { assignedPhone: { $ne: "" } }],
    })
      .sort({ createdAt: 1, _id: 1 })
      .lean(),
    ContactLead.findOne({
      rfid,
      $or: [{ assignedUserId: { $ne: null } }, { assignedUserPhone: { $ne: "" } }],
    })
      .sort({ createdAt: 1, _id: 1 })
      .lean(),
    CrmLead.findOne({
      rfid,
      $or: [{ assignedUserId: { $ne: null } }, { assignedUserPhone: { $ne: "" } }],
    })
      .sort({ createdAt: 1, _id: 1 })
      .lean(),
  ]);

  if (existing) {
    return {
      assignedUserId: existing.assignedUserId ? String(existing.assignedUserId) : "",
      assignedUserName: normalizeText(existing.assignedUserName),
      assignedUserEmail: normalizeEmail(existing.assignedUserEmail),
      assignedUserPhone: normalizePhone(existing.assignedUserPhone),
      source: normalizeText(existing.firstAssignedSource || "history"),
      fromExisting: true,
    };
  }

  const candidates = [];
  if (fromAssignments) {
    candidates.push({
      assignedUserId: fromAssignments.assignedUserId ? String(fromAssignments.assignedUserId) : "",
      assignedUserName: normalizeText(fromAssignments.assignedUserName),
      assignedUserEmail: "",
      assignedUserPhone: normalizePhone(fromAssignments.assignedPhone),
      source: normalizeText(fromAssignments.source || "whatsapp"),
      createdAt: fromAssignments.createdAt || new Date(),
    });
  }
  if (fromContact) {
    candidates.push({
      assignedUserId: fromContact.assignedUserId ? String(fromContact.assignedUserId) : "",
      assignedUserName: normalizeText(fromContact.assignedUserName),
      assignedUserEmail: normalizeEmail(fromContact.assignedUserEmail),
      assignedUserPhone: normalizePhone(fromContact.assignedUserPhone),
      source: "form",
      createdAt: fromContact.createdAt || new Date(),
    });
  }
  if (fromCrm) {
    candidates.push({
      assignedUserId: fromCrm.assignedUserId ? String(fromCrm.assignedUserId) : "",
      assignedUserName: normalizeText(fromCrm.assignedUserName),
      assignedUserEmail: "",
      assignedUserPhone: normalizePhone(fromCrm.assignedUserPhone),
      source: normalizeText(fromCrm.source || "form"),
      createdAt: fromCrm.createdAt || new Date(),
    });
  }

  candidates.sort((a, b) => {
    const t1 = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const t2 = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return t1 - t2;
  });

  const first = candidates[0] || null;
  if (!first) {
    return null;
  }

  const hasAssignee = Boolean(first.assignedUserId || first.assignedUserPhone);
  if (!hasAssignee) {
    return null;
  }
  return { ...first, fromExisting: false };
}

function collectDuplicateIds(rows) {
  const seen = new Set();
  const dupIds = [];
  for (const row of rows) {
    const key = dayKey(row.createdAt);
    if (!key) {
      continue;
    }
    if (seen.has(key)) {
      dupIds.push(row._id);
      continue;
    }
    seen.add(key);
  }
  return dupIds;
}

async function cleanupRfid(rfid, { dryRun }) {
  const owner = await resolveOwnerFromHistory(rfid);
  let ownershipUpserted = 0;
  let contactUpdated = 0;
  let crmUpdated = 0;
  let assignmentUpdated = 0;
  let contactDeleted = 0;
  let crmDeleted = 0;

  if (owner && !owner.fromExisting) {
    if (!dryRun) {
      await Ownership.updateOne(
        { rfid },
        {
          $setOnInsert: {
            rfid,
            assignedUserId: toObjectId(owner.assignedUserId),
            assignedUserName: owner.assignedUserName,
            assignedUserEmail: owner.assignedUserEmail,
            assignedUserPhone: owner.assignedUserPhone,
            firstAssignedSource: owner.source,
            lastSource: owner.source,
            firstAssignedAt: new Date(),
            lastSeenAt: new Date(),
            usageCount: 1,
            metadata: { repairedFromHistory: true },
          },
        },
        { upsert: true },
      );
    }
    ownershipUpserted = 1;
  }

  if (owner) {
    if (dryRun) {
      const [contactCount, crmCount, assignmentCount] = await Promise.all([
        ContactLead.countDocuments({ rfid }),
        CrmLead.countDocuments({ rfid }),
        LeadAssignment.countDocuments({ rfid }),
      ]);
      contactUpdated = Number(contactCount) || 0;
      crmUpdated = Number(crmCount) || 0;
      assignmentUpdated = Number(assignmentCount) || 0;
    } else {
      const [contactRes, crmRes, assignmentRes] = await Promise.all([
        ContactLead.updateMany(
          { rfid },
          {
            $set: {
              assignedUserId: toObjectId(owner.assignedUserId),
              assignedUserName: owner.assignedUserName,
              assignedUserEmail: owner.assignedUserEmail,
              assignedUserPhone: owner.assignedUserPhone,
              distributionFallback: !owner.assignedUserId,
            },
          },
        ),
        CrmLead.updateMany(
          { rfid },
          {
            $set: {
              assignedUserId: toObjectId(owner.assignedUserId),
              assignedUserName: owner.assignedUserName,
              assignedUserPhone: owner.assignedUserPhone,
            },
          },
        ),
        LeadAssignment.updateMany(
          { rfid },
          {
            $set: {
              assignedUserId: toObjectId(owner.assignedUserId),
              assignedUserName: owner.assignedUserName,
              assignedPhone: owner.assignedUserPhone,
            },
          },
        ),
      ]);
      contactUpdated = Number(contactRes.modifiedCount) || 0;
      crmUpdated = Number(crmRes.modifiedCount) || 0;
      assignmentUpdated = Number(assignmentRes.modifiedCount) || 0;
    }
  }

  const [contactRows, crmRows] = await Promise.all([
    ContactLead.find({ rfid }).sort({ createdAt: 1, _id: 1 }).select("_id createdAt").lean(),
    CrmLead.find({ rfid, source: { $in: ["form", "whatsapp"] } })
      .sort({ createdAt: 1, _id: 1 })
      .select("_id createdAt")
      .lean(),
  ]);
  const contactDupIds = collectDuplicateIds(contactRows);
  const crmDupIds = collectDuplicateIds(crmRows);

  if (dryRun) {
    contactDeleted = contactDupIds.length;
    crmDeleted = crmDupIds.length;
  } else {
    const [contactDeleteRes, crmDeleteRes] = await Promise.all([
      contactDupIds.length > 0
        ? ContactLead.deleteMany({ _id: { $in: contactDupIds } })
        : Promise.resolve({ deletedCount: 0 }),
      crmDupIds.length > 0
        ? CrmLead.deleteMany({ _id: { $in: crmDupIds } })
        : Promise.resolve({ deletedCount: 0 }),
    ]);
    contactDeleted = Number(contactDeleteRes.deletedCount) || 0;
    crmDeleted = Number(crmDeleteRes.deletedCount) || 0;
  }

  return {
    rfid,
    ownerAssignedUserId: owner?.assignedUserId || "",
    ownerAssignedUserName: owner?.assignedUserName || "",
    ownershipUpserted,
    contactUpdated,
    crmUpdated,
    assignmentUpdated,
    contactDeleted,
    crmDeleted,
  };
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const limitArg = process.argv.find((arg) => arg.startsWith("--limit="));
  const limit = Math.max(1, Math.min(20000, Number(limitArg?.split("=")[1]) || 5000));

  const mongoUri =
    process.env.MONGODB_URI ||
    process.env.MONGO_URI ||
    process.env.DATABASE_URL ||
    process.env.MONGODB_URL;

  if (!mongoUri) {
    throw new Error("MongoDB URI not found in environment.");
  }

  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 30000 });

  try {
    const [fromAssignments, fromContact, fromCrm] = await Promise.all([
      LeadAssignment.distinct("rfid", { rfid: /^LAPX-[A-Z0-9]{6,32}$/ }),
      ContactLead.distinct("rfid", { rfid: /^LAPX-[A-Z0-9]{6,32}$/ }),
      CrmLead.distinct("rfid", { rfid: /^LAPX-[A-Z0-9]{6,32}$/ }),
    ]);
    const rfids = Array.from(new Set([...fromAssignments, ...fromContact, ...fromCrm]))
      .map((item) => normalizeRfid(item))
      .filter(Boolean)
      .slice(0, limit);

    const rows = [];
    for (const rfid of rfids) {
      // eslint-disable-next-line no-await-in-loop
      const row = await cleanupRfid(rfid, { dryRun });
      rows.push(row);
    }

    const summary = {
      dryRun,
      totalProcessed: rows.length,
      totalOwnershipUpserted: rows.reduce((sum, item) => sum + (item.ownershipUpserted || 0), 0),
      totalContactUpdated: rows.reduce((sum, item) => sum + (item.contactUpdated || 0), 0),
      totalCrmUpdated: rows.reduce((sum, item) => sum + (item.crmUpdated || 0), 0),
      totalAssignmentUpdated: rows.reduce((sum, item) => sum + (item.assignmentUpdated || 0), 0),
      totalContactDeleted: rows.reduce((sum, item) => sum + (item.contactDeleted || 0), 0),
      totalCrmDeleted: rows.reduce((sum, item) => sum + (item.crmDeleted || 0), 0),
    };

    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error("RFID cleanup failed:", error?.message || error);
  process.exit(1);
});
