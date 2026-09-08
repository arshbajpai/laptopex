#!/usr/bin/env node
/**
 * Records when the attribution fix went live, in the database.
 *
 * `ATTRIBUTION_FIX_DEPLOYED_AT` already exists as an environment variable -
 * monitor-attribution-capture.cjs reads it and refuses to report a post-deploy
 * capture rate when the marker predates the deployed artefacts. That variable
 * is the one the monitor judges against and this script does NOT touch it; it
 * lives in apps/admin/.env.local and, because pm2 keeps its own env dump, has
 * to be updated there and re-dumped by hand.
 *
 * What this adds is the durable, queryable half: the env var says "when", but
 * nothing recorded what the deploy actually did. A row here carries the count
 * and date range of the backfill alongside the timestamp, so a later analysis
 * can draw the before/after line without anyone having to remember.
 *
 * Why a new collection: there is no general-purpose key/value config store in
 * this database. `settings` is a single strict-schema document describing the
 * storefront (menus, SMTP, popups) and `crmconfigs` holds CRM option lists.
 * Adding an ops marker to either would mean widening a schema that the live app
 * validates against, to hold something the app never reads.
 *
 * Usage (from apps/admin):
 *   node scripts/set-attribution-fix-marker.cjs                      # dry run
 *   node scripts/set-attribution-fix-marker.cjs --execute
 *   node scripts/set-attribution-fix-marker.cjs --at 2026-09-08T21:30:00+05:30 --execute
 *
 * Run it AFTER the deploy, never before: the monitor compares the marker
 * against the mtime of the deployed files, so a marker set first is invalid the
 * moment the new build lands.
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const { MongoClient } = require(path.join(ROOT, "node_modules", "mongodb"));

const EXECUTE = process.argv.includes("--execute");
function argValue(flag, fallback = "") {
  const index = process.argv.indexOf(flag);
  return index > -1 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

const KEY = "ATTRIBUTION_FIX_DEPLOYED_AT";

function loadEnv(file) {
  const out = {};
  if (!fs.existsSync(file)) return out;
  fs.readFileSync(file, "utf8").split(/\r?\n/).forEach((line) => {
    const t = line.trim();
    if (!t || t.startsWith("#")) return;
    const eq = t.indexOf("=");
    if (eq === -1) return;
    let v = t.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    out[t.slice(0, eq).trim()] = v;
  });
  return out;
}

/** ISO 8601 with an explicit +05:30 offset, so the value reads as IST wall clock. */
function toIstIso(date) {
  const ist = new Date(date.getTime() + 5.5 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return (
    `${ist.getUTCFullYear()}-${p(ist.getUTCMonth() + 1)}-${p(ist.getUTCDate())}` +
    `T${p(ist.getUTCHours())}:${p(ist.getUTCMinutes())}:${p(ist.getUTCSeconds())}+05:30`
  );
}

(async () => {
  const env = loadEnv(path.join(ROOT, ".env.local"));
  const uri = process.env.MONGODB_URI || env.MONGODB_URI;
  if (!uri) {
    console.error("MONGODB_URI not found in environment or apps/admin/.env.local");
    process.exit(1);
  }

  const atRaw = argValue("--at", "");
  const at = atRaw ? new Date(atRaw) : new Date();
  if (Number.isNaN(at.getTime())) {
    console.error(`--at "${atRaw}" is not a valid date.`);
    process.exit(1);
  }
  const value = toIstIso(at);

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 20000, family: 4 });
  await client.connect();
  const db = client.db(process.env.MONGODB_DB || env.MONGODB_DB || "laptopex");
  const configs = db.collection("systemconfigs");

  // The count is read from the queue rather than passed in, so the record
  // cannot claim a backfill size that never happened.
  const backfilled = await db.collection("conversionuploadqueues").countDocuments({
    context: "backlog_backfill_2026_09",
    status: "sent",
  });

  const existing = await configs.findOne({ key: KEY });

  // Overridable, because the note is the one field that goes stale: it
  // describes what a particular deploy did, and re-running the script for a
  // later deploy would otherwise silently reassert an older description.
  const note =
    argValue("--note", "") ||
    existing?.note ||
    "PL backlog backfill + pipeline-liveness health-check cron";

  const doc = {
    key: KEY,
    value,
    note,
    backfilled_lead_count: backfilled,
    backfill_date_range: "2026-08-29 to 2026-09-08",
    updatedAt: new Date(),
  };

  console.log(`database          : ${db.databaseName}`);
  console.log(`mode              : ${EXECUTE ? "EXECUTE" : "DRY RUN"}`);
  console.log(`existing record   : ${existing ? JSON.stringify({ value: existing.value, backfilled_lead_count: existing.backfilled_lead_count }) : "none"}`);
  console.log(`env marker        : ${(process.env.ATTRIBUTION_FIX_DEPLOYED_AT || env.ATTRIBUTION_FIX_DEPLOYED_AT) || "NOT SET"}`);
  console.log(`\nrecord to write:`);
  console.log(JSON.stringify(doc, null, 2));

  if (!EXECUTE) {
    console.log(`\nDRY RUN - nothing written. Add --execute to apply.`);
    await client.close();
    return;
  }

  await configs.createIndex({ key: 1 }, { unique: true });
  const result = await configs.updateOne({ key: KEY }, { $set: doc, $setOnInsert: { createdAt: new Date() } }, { upsert: true });
  console.log(`\nwritten: matched=${result.matchedCount} modified=${result.modifiedCount} upserted=${result.upsertedCount}`);
  console.log(JSON.stringify(await configs.findOne({ key: KEY }), null, 2));

  await client.close();
})().catch((e) => {
  console.error("marker write failed:", e.message);
  process.exit(1);
});
