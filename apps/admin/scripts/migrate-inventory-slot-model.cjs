#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * Moves inventory documents written by the first version of the module onto the
 * current shape:
 *
 *   - slots gain `available` / `soldered` / `source`, replacing the old trick of
 *     pointing a slot at a placeholder part named "NO RAM" / "Slot Not Available"
 *   - `batterySlot1` / `batterySlot2` become `batteryInternal` / `batteryExternal`
 *   - units gain `partsCost` and `recoveredValue`
 *   - any `gst` block and `paymentMode` left over from an earlier build are dropped;
 *     inventory tracks cost only, tax and payments live elsewhere
 *   - whatever sat in `totalExpense` becomes one opening row in the cost ledger, so
 *     the ledger and the unit totals agree from here on
 *   - placeholder part masters and the dropped `isSlotPlaceholder` flag are removed
 *
 * Run with:  node scripts/migrate-inventory-slot-model.cjs [--dry-run]
 */
const fs = require("fs");
const path = require("path");
const { MongoClient, ObjectId } = require("mongodb");

function readDotEnv(filePath) {
  if (!fs.existsSync(filePath)) {
    return;
  }
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }
    const separatorIndex = line.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }
    const key = line.slice(0, separatorIndex).trim();
    const value = line.slice(separatorIndex + 1).trim();
    if (!key || process.env[key]) {
      continue;
    }
    process.env[key] = value;
  }
}

readDotEnv(path.join(__dirname, "..", ".env.local"));
readDotEnv(path.join(__dirname, "..", ".env"));

const DRY_RUN = process.argv.includes("--dry-run");

const SLOT_RENAMES = { batterySlot1: "batteryInternal", batterySlot2: "batteryExternal" };
const LEGACY_SLOT_KEYS = [
  "ramSlot1",
  "ramSlot2",
  "storageSlot1",
  "storageSlot2",
  "batterySlot1",
  "batterySlot2",
];

function isUnavailableLabel(label) {
  return String(label || "").trim().toLowerCase() === "slot not available";
}

function isEmptyLabel(label) {
  const normalized = String(label || "").trim().toLowerCase();
  return normalized.startsWith("no ") || normalized === "none";
}

function convertSlot(slot, placeholderPartIds) {
  const partIdString = slot?.partId ? String(slot.partId) : "";
  const placeholder = placeholderPartIds.get(partIdString);
  const label = placeholder?.label || slot?.label || "";

  if (placeholder ? isUnavailableLabel(label) : isUnavailableLabel(slot?.label)) {
    return { available: false, soldered: false, partId: null, label: "", source: "purchase", sourceStockId: null, unitCost: 0, installedAt: null };
  }

  if (!partIdString || (placeholder && isEmptyLabel(label))) {
    return { available: true, soldered: false, partId: null, label: "", source: "purchase", sourceStockId: null, unitCost: 0, installedAt: null };
  }

  // A slot that recorded where its piece came from was filled from parts stock;
  // anything else arrived inside the laptop and is already inside the buying price.
  const fromStock = Boolean(slot?.sourceStockId);
  return {
    available: true,
    soldered: false,
    partId: new ObjectId(partIdString),
    label: String(slot?.label || ""),
    source: fromStock ? "stock" : "purchase",
    sourceStockId: slot?.sourceStockId ? new ObjectId(String(slot.sourceStockId)) : null,
    unitCost: fromStock ? Number(slot?.unitCost || 0) : 0,
    installedAt: null,
  };
}

async function main() {
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DB;
  if (!uri || !dbName) {
    throw new Error("MONGODB_URI and MONGODB_DB are required.");
  }

  const client = new MongoClient(uri);
  await client.connect();

  try {
    const db = client.db(dbName);
    const parts = db.collection("inventoryparts");
    const items = db.collection("inventoryitems");
    const costEntries = db.collection("inventorycostentries");
    const partStock = db.collection("inventorypartstocks");

    const placeholderRows = await parts
      .find({ $or: [{ isSlotPlaceholder: true }, { name: { $in: ["NO RAM", "No Battery", "Slot Not Available"] } }] })
      .toArray();
    const placeholderPartIds = new Map(
      placeholderRows.map((row) => [String(row._id), { label: row.label || row.name }]),
    );
    console.log(`Found ${placeholderRows.length} placeholder part master(s).`);

    const itemRows = await items.find({}).toArray();
    console.log(`Found ${itemRows.length} inventory unit(s).`);

    let migrated = 0;
    let openingEntries = 0;

    for (const item of itemRows) {
      const alreadyMigrated = item.batteryInternal !== undefined && item.gst === undefined;
      if (alreadyMigrated) {
        continue;
      }

      const set = {};
      const unset = { gst: "" };
      let partsCost = 0;

      for (const legacyKey of LEGACY_SLOT_KEYS) {
        const targetKey = SLOT_RENAMES[legacyKey] || legacyKey;
        const converted = convertSlot(item[legacyKey], placeholderPartIds);
        set[targetKey] = converted;
        if (converted.source === "stock" && converted.partId) {
          partsCost += Number(converted.unitCost || 0);
        }
        if (SLOT_RENAMES[legacyKey]) {
          unset[legacyKey] = "";
        }
      }

      const legacyExpense = Number(item.totalExpense || 0);

      set.partsCost = Number(partsCost.toFixed(2));
      set.recoveredValue = 0;
      set.totalExpense = Math.max(0, Number((legacyExpense - partsCost).toFixed(2)));
      set.finalCost = Math.max(
        0,
        Number(
          (
            Number(item.buyingPrice || 0) +
            Number(item.carryingPrice || 0) +
            set.partsCost +
            set.totalExpense
          ).toFixed(2),
        ),
      );

      if (set.totalExpense > 0) {
        openingEntries += 1;
      }

      if (DRY_RUN) {
        const costNote =
          Number(item.finalCost || 0) === set.finalCost
            ? `finalCost ${set.finalCost}`
            : `finalCost ${item.finalCost} -> ${set.finalCost} (corrected)`;
        console.log(
          `[dry-run] ${item.serialNumber}: partsCost ${set.partsCost}, expense ${legacyExpense} -> ${set.totalExpense}, ${costNote}`,
        );
      } else {
        await items.updateOne({ _id: item._id }, { $set: set, $unset: unset });

        // Carry the old running total into the ledger so revert/recalculate keep working.
        if (set.totalExpense > 0) {
          await costEntries.insertOne({
            itemId: item._id,
            kind: "expense",
            expenseTypeId: null,
            title: "Opening expense balance",
            note: "Carried over when the inventory cost ledger was introduced.",
            amount: set.totalExpense,
            slotKey: "",
            partId: null,
            stockId: null,
            isBulk: false,
            isReverted: false,
            revertedAt: null,
            revertedBy: { id: "", name: "" },
            createdBy: { id: "", name: "Migration" },
            createdAt: new Date(),
            updatedAt: new Date(),
          });
        }
      }

      migrated += 1;
    }

    console.log(`${DRY_RUN ? "[dry-run] would migrate" : "Migrated"} ${migrated} unit(s).`);
    console.log(`${DRY_RUN ? "[dry-run] would create" : "Created"} ${openingEntries} opening ledger entry(s).`);

    if (!DRY_RUN) {
      const cleanedStock = await partStock.updateMany(
        { $or: [{ gst: { $exists: true } }, { paymentMode: { $exists: true } }] },
        { $unset: { gst: "", paymentMode: "" } },
      );
      console.log(`Cleaned tax/payment fields off ${cleanedStock.modifiedCount} stock batch(es).`);
      await parts.updateMany({}, { $unset: { isSlotPlaceholder: "" } });

      if (placeholderRows.length > 0) {
        const placeholderIds = placeholderRows.map((row) => row._id);
        const stillUsed = await partStock.countDocuments({ partId: { $in: placeholderIds } });
        if (stillUsed === 0) {
          const removed = await parts.deleteMany({ _id: { $in: placeholderIds } });
          console.log(`Removed ${removed.deletedCount} placeholder part master(s).`);
        } else {
          console.log("Placeholder parts still referenced by stock batches; left in place.");
        }
      }
    }

    console.log("Done.");
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
