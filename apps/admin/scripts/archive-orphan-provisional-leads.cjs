/**
 * Archives provisional WhatsApp leads that never gained a phone number.
 *
 * A provisional lead is created at WhatsApp-click time so the click identifier
 * is captured while it still exists. Most of them never become real leads -
 * the visitor opened WhatsApp and never sent a message. After the retention
 * window they are archived so they stop accumulating, but they are NEVER
 * deleted: the attribution history is the whole reason they exist, and the
 * offline-conversion join may still need them.
 *
 * Archiving only sets provisionalArchivedAt. Nothing is removed, no status is
 * rewritten, and a later merge on mobile or RFID un-archives the lead.
 *
 * Usage:
 *   node scripts/archive-orphan-provisional-leads.cjs             # dry run
 *   node scripts/archive-orphan-provisional-leads.cjs --apply
 *   node scripts/archive-orphan-provisional-leads.cjs --apply --days 45
 */
const fs = require("fs");
const path = require("path");
const { MongoClient } = require("mongodb");

const APPLY = process.argv.includes("--apply");
const argValue = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  return i === -1 ? fallback : process.argv[i + 1];
};
const DAYS = Number(argValue("--days", 30)) || 30;

function loadEnv(file) {
  const out = {};
  fs.readFileSync(file, "utf8").split(/\r?\n/).forEach((line) => {
    const t = line.trim();
    if (!t || t.startsWith("#")) return;
    const eq = t.indexOf("=");
    if (eq === -1) return;
    let v = t.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    out[t.slice(0, eq).trim()] = v;
  });
  return out;
}

(async () => {
  const env = loadEnv(path.join(__dirname, "..", ".env.local"));
  const client = new MongoClient(env.MONGODB_URI, { serverSelectionTimeoutMS: 20000, family: 4 });
  await client.connect();
  const db = client.db(env.MONGODB_DB || "laptopex");
  const collection = db.collection("crmleads");

  const cutoff = new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000);
  const orphanQuery = {
    isProvisional: true,
    provisionalArchivedAt: null,
    $or: [{ mobile: "" }, { mobile: { $exists: false } }, { mobile: null }],
    createdAt: { $lt: cutoff },
  };

  const total = await collection.countDocuments({ isProvisional: true });
  const active = await collection.countDocuments({ isProvisional: true, provisionalArchivedAt: null });
  const orphans = await collection.countDocuments(orphanQuery);
  const withClickId = await collection.countDocuments({
    ...orphanQuery,
    $and: [
      {
        $or: [
          { gclid: { $nin: ["", null] } },
          { gbraid: { $nin: ["", null] } },
          { wbraid: { $nin: ["", null] } },
        ],
      },
    ],
  });

  console.log(`${APPLY ? "APPLY" : "DRY RUN"} - provisional lead archive (retention ${DAYS} days)`);
  console.log(`  provisional leads, all      : ${total}`);
  console.log(`  currently active            : ${active}`);
  console.log(`  orphaned past cutoff        : ${orphans}`);
  console.log(`  ...of which carry a click id: ${withClickId} (retained, never deleted)`);

  if (APPLY && orphans > 0) {
    const result = await collection.updateMany(orphanQuery, {
      $set: { provisionalArchivedAt: new Date() },
    });
    console.log(`\narchived: ${result.modifiedCount}`);
  } else if (orphans > 0) {
    console.log("\nRe-run with --apply to archive them.");
  }

  await client.close();
})().catch((error) => {
  console.error("FAILED:", error.message);
  process.exit(1);
});
