/**
 * Backfills CRM lead attribution from the visitor events that produced them.
 *
 * Leads created before the fix carry at best a raw utm_campaign; the click
 * identifiers and the resolved campaign id only ever existed on the visitor
 * event. Without this, lead-level campaign reporting stays empty even after the
 * campaign id -> name lookup is seeded.
 *
 * Join order is rfid, then sessionId. Only empty fields are filled - a value
 * already on the lead is first-touch truth and is never overwritten. Click
 * identifiers are copied, never invented: a lead with no matching event keeps
 * its empty columns.
 *
 * Usage:
 *   node scripts/backfill-lead-attribution.cjs           # dry run
 *   node scripts/backfill-lead-attribution.cjs --apply
 */
const fs = require("fs");
const path = require("path");
const { MongoClient } = require("mongodb");

const APPLY = process.argv.includes("--apply");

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

const norm = (v) => String(v || "").trim();

const COPY_FIELDS = [
  "gclid",
  "gbraid",
  "wbraid",
  "msclkid",
  "srsltid",
  "gadCampaignId",
  "gadSource",
  "adGroupId",
  "utmId",
  "campaignId",
  "landingPage",
  "utmSource",
  "utmMedium",
  "utmCampaign",
  "utmTerm",
  "utmContent",
];

(async () => {
  const env = loadEnv(path.join(__dirname, "..", ".env.local"));
  const client = new MongoClient(env.MONGODB_URI, { serverSelectionTimeoutMS: 20000, family: 4 });
  await client.connect();
  const db = client.db(env.MONGODB_DB || "laptopex");

  const leads = await db
    .collection("crmleads")
    .find({ $or: [{ rfid: { $nin: ["", null] } }, { sessionId: { $nin: ["", null] } }] })
    .project({ rfid: 1, sessionId: 1, attribution: 1, gclid: 1, gbraid: 1, wbraid: 1 })
    .toArray();

  console.log(`${APPLY ? "APPLY" : "DRY RUN"} - leads with an rfid or sessionId: ${leads.length}`);

  const rfids = [...new Set(leads.map((l) => l.rfid).filter(Boolean))];
  const sessionIds = [...new Set(leads.map((l) => l.sessionId).filter(Boolean))];
  const matchers = [];
  if (rfids.length) matchers.push({ rfid: { $in: rfids } });
  if (sessionIds.length) matchers.push({ sessionId: { $in: sessionIds } });

  const events = matchers.length
    ? await db
        .collection("visitorevents")
        .find({
          $and: [
            matchers.length === 1 ? matchers[0] : { $or: matchers },
            { eventType: "landing_page_view" },
          ],
        })
        .sort({ eventAt: 1 })
        .project({ rfid: 1, sessionId: 1, attribution: 1, eventAt: 1 })
        .toArray()
    : [];

  console.log(`matching landing_page_view events: ${events.length}`);

  // First event wins - first touch, matching how attribution is meant to work.
  const byRfid = new Map();
  const bySession = new Map();
  events.forEach((e) => {
    if (e.rfid && !byRfid.has(e.rfid)) byRfid.set(e.rfid, e.attribution || {});
    if (e.sessionId && !bySession.has(e.sessionId)) bySession.set(e.sessionId, e.attribution || {});
  });

  const filled = Object.fromEntries(COPY_FIELDS.map((f) => [f, 0]));
  let matched = 0;
  let touched = 0;
  let ops = [];

  const flush = async () => {
    if (!APPLY || ops.length === 0) {
      ops = [];
      return;
    }
    await db.collection("crmleads").bulkWrite(ops, { ordered: false });
    ops = [];
  };

  for (const lead of leads) {
    const source = byRfid.get(lead.rfid) || bySession.get(lead.sessionId) || null;
    if (!source) continue;
    matched += 1;

    const set = {};
    COPY_FIELDS.forEach((field) => {
      const incoming = norm(source[field]);
      const current = norm(lead.attribution?.[field]);
      if (incoming && !current) {
        set[`attribution.${field}`] = incoming;
        filled[field] += 1;
      }
    });

    // Mirror the click ids onto the top-level columns the upload job reads.
    ["gclid", "gbraid", "wbraid"].forEach((field) => {
      const incoming = norm(source[field]);
      if (incoming && !norm(lead[field])) {
        set[field] = incoming;
      }
    });

    if (Object.keys(set).length > 0) {
      touched += 1;
      ops.push({ updateOne: { filter: { _id: lead._id }, update: { $set: set } } });
      if (ops.length >= 500) await flush();
    }
  }
  await flush();

  console.log(`\nleads matched to an event : ${matched}`);
  console.log(`leads modified            : ${touched}${APPLY ? "" : " (dry run)"}`);
  console.log("\n--- fields filled ---");
  COPY_FIELDS.forEach((f) => {
    if (filled[f]) console.log(`  ${f.padEnd(16)} ${filled[f]}`);
  });

  if (!APPLY) console.log("\nRe-run with --apply to write these changes.");
  await client.close();
})().catch((error) => {
  console.error("FAILED:", error.message);
  process.exit(1);
});
