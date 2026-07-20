#!/usr/bin/env node

const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");

const ROOT_DIR = path.resolve(__dirname, "..");
const ENV_PATH = path.join(ROOT_DIR, ".env.local");
const WINDOW_MS = 24 * 60 * 60 * 1000;
const VALID_RFID_REGEX = /^LAPX-[A-Z0-9]{6,32}$/;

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

function normalizeRfid(value) {
  const text = normalizeText(value).toUpperCase();
  if (!VALID_RFID_REGEX.test(text)) {
    return "";
  }
  return text;
}

function toTimestampMs(value, fallback = 0) {
  const parsed = value instanceof Date ? value : new Date(value);
  const ms = parsed?.getTime?.();
  return Number.isFinite(ms) ? ms : fallback;
}

function buildWindowGroups(items = [], timeAccessor) {
  const windows = [];
  let currentWindow = null;
  for (const item of items) {
    const ts = toTimestampMs(timeAccessor(item), 0);
    if (!Number.isFinite(ts) || ts <= 0) {
      continue;
    }
    if (!currentWindow) {
      currentWindow = { startMs: ts, lastMs: ts, items: [item] };
      windows.push(currentWindow);
      continue;
    }
    if (ts - currentWindow.lastMs <= WINDOW_MS) {
      currentWindow.items.push(item);
      currentWindow.lastMs = ts;
      continue;
    }
    currentWindow = { startMs: ts, lastMs: ts, items: [item] };
    windows.push(currentWindow);
  }
  return windows;
}

const visitorEventSchema = new mongoose.Schema({}, { strict: false, versionKey: false });
const contactLeadSchema = new mongoose.Schema({}, { strict: false, versionKey: false });
const crmLeadSchema = new mongoose.Schema({}, { strict: false, versionKey: false });

const VisitorEvent =
  mongoose.models.VisitorEvent ||
  mongoose.model("VisitorEvent", visitorEventSchema, "visitorevents");
const ContactLead =
  mongoose.models.ContactLead ||
  mongoose.model("ContactLead", contactLeadSchema, "contactleads");
const CrmLead =
  mongoose.models.CrmLead ||
  mongoose.model("CrmLead", crmLeadSchema, "crmleads");

async function recalculateWhatsappClickCountability() {
  const stats = {
    processedRfids: 0,
    totalWhatsappEventsSeen: 0,
    markedCountableTrue: 0,
    markedCountableFalse: 0,
  };

  const rfidList = await VisitorEvent.distinct("rfid", {
    rfid: { $type: "string", $ne: "" },
    eventType: { $in: ["whatsapp_click", "form_submit", "order_created"] },
  });

  for (const rawRfid of rfidList) {
    const rfid = normalizeRfid(rawRfid);
    if (!rfid) {
      continue;
    }

    const events = await VisitorEvent.find({
      rfid,
      eventType: { $in: ["whatsapp_click", "form_submit", "order_created"] },
    })
      .sort({ eventAt: 1, _id: 1 })
      .select({ _id: 1, eventType: 1, eventAt: 1, metadata: 1 })
      .lean();

    if (!events.length) {
      continue;
    }

    stats.processedRfids += 1;
    const windows = buildWindowGroups(events, (item) => item?.eventAt);
    const bulkOps = [];

    for (const window of windows) {
      const windowEvents = Array.isArray(window?.items) ? window.items : [];
      const blockerExists = windowEvents.some((item) => {
        const type = normalizeText(item?.eventType).toLowerCase();
        return type === "form_submit" || type === "order_created";
      });
      const whatsappEvents = windowEvents.filter(
        (item) => normalizeText(item?.eventType).toLowerCase() === "whatsapp_click",
      );

      if (!whatsappEvents.length) {
        continue;
      }

      stats.totalWhatsappEventsSeen += whatsappEvents.length;
      whatsappEvents.forEach((event, index) => {
        const shouldCount = blockerExists ? false : index === 0;
        const currentCountable = event?.metadata?.whatsappCountable !== false;
        const currentReason = normalizeText(event?.metadata?.whatsappCountingReason);
        const expectedReason = shouldCount
          ? "counted"
          : blockerExists
            ? "form_or_order_within_24h"
            : "duplicate_click_within_24h";
        if (currentCountable === shouldCount && currentReason === expectedReason) {
          return;
        }
        bulkOps.push({
          updateOne: {
            filter: { _id: event._id },
            update: {
              $set: {
                "metadata.whatsappCountable": shouldCount,
                "metadata.whatsappCountingReason": expectedReason,
              },
            },
          },
        });
        if (shouldCount) {
          stats.markedCountableTrue += 1;
        } else {
          stats.markedCountableFalse += 1;
        }
      });
    }

    if (bulkOps.length > 0) {
      await VisitorEvent.bulkWrite(bulkOps, { ordered: false });
    }
  }

  return stats;
}

async function deleteRolling24HourDuplicates({
  model,
  query,
  timestampField = "createdAt",
  label = "records",
}) {
  const cursor = model
    .find(query)
    .sort({ rfid: 1, [timestampField]: 1, _id: 1 })
    .select({ _id: 1, rfid: 1, [timestampField]: 1 })
    .lean()
    .cursor();

  let currentRfid = "";
  let windowLastMs = 0;
  let scanned = 0;
  const toDelete = [];

  for await (const doc of cursor) {
    scanned += 1;
    const rfid = normalizeRfid(doc?.rfid);
    if (!rfid) {
      continue;
    }
    const ts = toTimestampMs(doc?.[timestampField], 0);
    if (!Number.isFinite(ts) || ts <= 0) {
      continue;
    }

    if (rfid !== currentRfid) {
      currentRfid = rfid;
      windowLastMs = ts;
      continue;
    }

    if (ts - windowLastMs <= WINDOW_MS) {
      toDelete.push(doc._id);
      windowLastMs = ts;
      continue;
    }

    windowLastMs = ts;
  }

  let deleted = 0;
  if (toDelete.length > 0) {
    const result = await model.deleteMany({ _id: { $in: toDelete } });
    deleted = Number(result?.deletedCount) || 0;
  }

  return { label, scanned, duplicateCandidates: toDelete.length, deleted };
}

async function main() {
  const uri = process.env.MONGODB_URI;
  const dbName = normalizeText(process.env.MONGODB_DB || "laptopex");
  if (!uri) {
    throw new Error("MONGODB_URI missing in environment.");
  }

  console.log("[cleanup] Starting rolling-24h backfill...");
  console.log(`[cleanup] Database: ${dbName}`);

  await mongoose.connect(uri, {
    dbName,
    autoIndex: false,
    bufferCommands: false,
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 20000,
    connectTimeoutMS: 20000,
    socketTimeoutMS: 60000,
    family: 4,
  });

  try {
    const whatsappStats = await recalculateWhatsappClickCountability();
    const contactLeadStats = await deleteRolling24HourDuplicates({
      model: ContactLead,
      query: { rfid: { $type: "string", $ne: "" } },
      timestampField: "createdAt",
      label: "contactleads",
    });
    const crmFormStats = await deleteRolling24HourDuplicates({
      model: CrmLead,
      query: { source: "form", rfid: { $type: "string", $ne: "" } },
      timestampField: "createdAt",
      label: "crmleads(form)",
    });
    const crmWhatsappStats = await deleteRolling24HourDuplicates({
      model: CrmLead,
      query: { source: "whatsapp", rfid: { $type: "string", $ne: "" } },
      timestampField: "createdAt",
      label: "crmleads(whatsapp)",
    });

    console.log("[cleanup] Done.");
    console.log(
      JSON.stringify(
        {
          whatsappClickRecalculation: whatsappStats,
          duplicateCleanup: [contactLeadStats, crmFormStats, crmWhatsappStats],
        },
        null,
        2,
      ),
    );
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error("[cleanup] Failed:", error?.stack || error?.message || error);
  process.exitCode = 1;
});
