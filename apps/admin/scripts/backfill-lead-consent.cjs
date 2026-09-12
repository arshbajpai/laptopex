#!/usr/bin/env node
/**
 * Grants ad consent on every existing lead that does not already carry an
 * answer, under the standing privacy policy.
 *
 * The business decision is that using the site, or dealing with LaptopEx at
 * all, is agreement to the measurement described in the privacy policy. This
 * applies that decision to the rows captured before the code started defaulting
 * the same way.
 *
 * Two things it deliberately does NOT do:
 *
 *   An explicit refusal is never overwritten. A lead carrying
 *   adUserDataConsent="denied" said no - on a call, or through the opt-in
 *   banner the site briefly ran - and a backfill that quietly reverses that is
 *   the one version of this job that would be indefensible. Run with
 *   --include-denied to override, which exists so the choice has to be typed
 *   out rather than defaulted into.
 *
 *   It never flattens the basis. A lead that already carries a real consent -
 *   a notice cookie, an agent's recorded yes - keeps the basis it earned.
 *   Everything this script touches is stamped implied_privacy_policy_default,
 *   which says plainly that no answer was observed and the policy is doing the
 *   work. An audit that needs "who actually agreed" can still get it.
 *
 * Nothing is uploaded to Google by this script. Consent is read at enqueue
 * time, so a lead whose conversion already reached Google is untouched, and a
 * lead parked on a skipped queue row stays skipped - a skip is terminal and
 * only scripts/backfill-enhanced-conversions.cjs revives one. What changes is
 * what happens the next time one of these leads is marked or qualifies.
 *
 * Usage (from apps/admin):
 *   node scripts/backfill-lead-consent.cjs                  # dry run
 *   node scripts/backfill-lead-consent.cjs --execute
 *   node scripts/backfill-lead-consent.cjs --rollback --run-log <file> --execute
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const { MongoClient } = require(path.join(ROOT, "node_modules", "mongodb"));

function argValue(flag, fallback = "") {
  const index = process.argv.indexOf(flag);
  return index > -1 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}
const EXECUTE = process.argv.includes("--execute");
const ROLLBACK = process.argv.includes("--rollback");
const INCLUDE_DENIED = process.argv.includes("--include-denied");
const RUN_LOG = argValue("--run-log", "");
const BATCH = 500;

const GRANTED = "granted";
const DENIED = "denied";
const BASIS = "implied_privacy_policy_default";
const POLICY_VERSION = "2026-09-08";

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

(async () => {
  const env = loadEnv(path.join(ROOT, ".env.local"));
  const uri = process.env.MONGODB_URI || env.MONGODB_URI;
  if (!uri) {
    console.error("MONGODB_URI not found in environment or apps/admin/.env.local");
    process.exit(1);
  }

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 20000, family: 4 });
  await client.connect();
  const db = client.db(process.env.MONGODB_DB || env.MONGODB_DB || "laptopex");
  const L = db.collection("crmleads");

  console.log(`database : ${db.databaseName}`);
  console.log(`mode     : ${ROLLBACK ? "ROLLBACK " : ""}${EXECUTE ? "EXECUTE" : "DRY RUN"}`);
  console.log(`now      : ${new Date().toISOString()}`);
  console.log("");

  // ------------------------------------------------------------- rollback
  if (ROLLBACK) {
    if (!RUN_LOG || !fs.existsSync(RUN_LOG)) {
      console.error("--rollback needs --run-log <file> written by an earlier --execute run.");
      process.exit(1);
    }
    const log = JSON.parse(fs.readFileSync(RUN_LOG, "utf8"));
    console.log(`run log  : ${RUN_LOG}`);
    console.log(`entries  : ${log.entries.length}   (run started ${log.startedAt})`);
    if (!EXECUTE) {
      console.log("\nDRY RUN - would restore each lead to the consent it had before. Add --execute.");
      await client.close();
      return;
    }
    let restored = 0;
    for (let i = 0; i < log.entries.length; i += BATCH) {
      const slice = log.entries.slice(i, i + BATCH);
      const ops = slice.map((e) => ({
        updateOne: {
          filter: { _id: new (require(path.join(ROOT, "node_modules", "mongodb")).ObjectId)(e.id) },
          update: {
            $set: {
              adUserDataConsent: e.before.adUserDataConsent,
              adPersonalizationConsent: e.before.adPersonalizationConsent,
              consentBasis: e.before.consentBasis,
              consentPolicyVersion: e.before.consentPolicyVersion,
              consentTimestamp: e.before.consentTimestamp ? new Date(e.before.consentTimestamp) : null,
            },
          },
        },
      }));
      const res = await L.bulkWrite(ops, { ordered: false });
      restored += res.modifiedCount || 0;
      process.stdout.write(`  restored ${restored}/${log.entries.length}\r`);
    }
    console.log(`\nrestored : ${restored}`);
    await client.close();
    return;
  }

  // -------------------------------------------------------------- current
  const total = await L.countDocuments({});
  const before = await L.aggregate([
    { $group: { _id: { $ifNull: ["$adUserDataConsent", "(unset)"] }, n: { $sum: 1 } } },
    { $sort: { n: -1 } },
  ]).toArray();
  console.log("current consent across ALL leads:");
  before.forEach((r) => console.log(`   ${String(r._id).padEnd(12)} ${String(r.n).padStart(6)}`));
  console.log(`   ${"TOTAL".padEnd(12)} ${String(total).padStart(6)}`);
  console.log("");

  // Everything that is not already granted, minus explicit refusals unless the
  // operator asked for those too.
  const match = INCLUDE_DENIED
    ? { adUserDataConsent: { $ne: GRANTED } }
    : { adUserDataConsent: { $nin: [GRANTED, DENIED] } };

  const target = await L.countDocuments(match);
  const denied = await L.countDocuments({ adUserDataConsent: DENIED });
  const provisional = await L.countDocuments({ ...match, isProvisional: true });

  console.log(`will grant            : ${target}`);
  console.log(`   ...of which provisional (unmapped WhatsApp clicks): ${provisional}`);
  console.log(`explicit "denied"     : ${denied}   ${INCLUDE_DENIED ? "** WILL BE OVERWRITTEN (--include-denied) **" : "-> left alone"}`);
  console.log(`basis stamped         : ${BASIS}`);
  console.log("");

  const bySource = await L.aggregate([
    { $match: match },
    { $group: { _id: { $ifNull: ["$source", "(none)"] }, n: { $sum: 1 } } },
    { $sort: { n: -1 } },
  ]).toArray();
  console.log("by lead source:");
  bySource.forEach((r) => console.log(`   ${String(r._id).padEnd(14)} ${String(r.n).padStart(6)}`));
  console.log("");

  if (!EXECUTE) {
    console.log("-".repeat(64));
    console.log("DRY RUN - nothing written. Add --execute to apply.");
    console.log("-".repeat(64));
    await client.close();
    return;
  }

  // ---------------------------------------------------------------- apply
  const runLog = {
    startedAt: new Date().toISOString(),
    basis: BASIS,
    includeDenied: INCLUDE_DENIED,
    database: db.databaseName,
    entries: [],
  };

  const cursor = L.find(match).project({
    adUserDataConsent: 1,
    adPersonalizationConsent: 1,
    consentBasis: 1,
    consentPolicyVersion: 1,
    consentTimestamp: 1,
  });

  const now = new Date();
  let buffer = [];
  let written = 0;

  async function flush() {
    if (buffer.length === 0) return;
    await L.bulkWrite(
      buffer.map((doc) => ({
        updateOne: {
          filter: { _id: doc._id },
          update: {
            $set: {
              adUserDataConsent: GRANTED,
              adPersonalizationConsent: GRANTED,
              consentTimestamp: doc.consentTimestamp || now,
              consentPolicyVersion: POLICY_VERSION,
              consentBasis: BASIS,
            },
          },
        },
      })),
      { ordered: false },
    );
    written += buffer.length;
    process.stdout.write(`  granted ${written}/${target}\r`);
    buffer = [];
  }

  while (await cursor.hasNext()) {
    const doc = await cursor.next();
    runLog.entries.push({
      id: String(doc._id),
      before: {
        adUserDataConsent: doc.adUserDataConsent || "unknown",
        adPersonalizationConsent: doc.adPersonalizationConsent || "unknown",
        consentBasis: doc.consentBasis || "",
        consentPolicyVersion: doc.consentPolicyVersion || "",
        consentTimestamp: doc.consentTimestamp ? new Date(doc.consentTimestamp).toISOString() : null,
      },
    });
    buffer.push(doc);
    if (buffer.length >= BATCH) await flush();
  }
  await flush();
  console.log("");

  const logPath = RUN_LOG || path.join(require("os").tmpdir(), `lead-consent-backfill-${Date.now()}.json`);
  fs.writeFileSync(logPath, JSON.stringify(runLog, null, 2), "utf8");

  const after = await L.aggregate([
    { $group: { _id: { $ifNull: ["$adUserDataConsent", "(unset)"] }, n: { $sum: 1 } } },
    { $sort: { n: -1 } },
  ]).toArray();
  console.log("consent after:");
  after.forEach((r) => console.log(`   ${String(r._id).padEnd(12)} ${String(r.n).padStart(6)}`));
  console.log("");
  console.log(`granted  : ${written}`);
  console.log(`run log  : ${logPath}`);
  console.log(`rollback : node scripts/backfill-lead-consent.cjs --rollback --run-log ${logPath} --execute`);

  await client.close();
})().catch((e) => {
  console.error("consent backfill failed:", e.message);
  console.error(e.stack);
  process.exit(1);
});
