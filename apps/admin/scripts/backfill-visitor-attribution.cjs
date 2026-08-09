/**
 * Rebuilds attribution on landing_page_view visitor events from the query
 * string still stored on pagePath.
 *
 * Background: the queue write path dropped every click identifier before
 * persistence (eventTrackerClient -> trackingEventSchema -> mongo-compat), so
 * attribution.gclid was empty on 100% of landing_page_view rows. The raw query
 * string survived on pagePath, which makes the loss fully recoverable - nothing
 * here is guessed or inferred.
 *
 * Also recomputes trafficType/isPaid with the corrected classifier, which keys
 * off click identifiers instead of utm_campaign.
 *
 * Usage:
 *   node scripts/backfill-visitor-attribution.cjs             # dry run
 *   node scripts/backfill-visitor-attribution.cjs --apply     # write
 *   node scripts/backfill-visitor-attribution.cjs --apply --from 2026-07-01
 */
const fs = require("fs");
const path = require("path");
const { MongoClient } = require("mongodb");
const {
  classifyTrafficContext,
  normalizeClickIds,
  resolveCampaignId,
} = require("./workers/traffic-classification.cjs");

const APPLY = process.argv.includes("--apply");
const FROM_ARG = (() => {
  const index = process.argv.indexOf("--from");
  if (index === -1) return null;
  const parsed = new Date(process.argv[index + 1]);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
})();
const BATCH_SIZE = 500;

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

function normalizeText(value) {
  return String(value || "").trim();
}

function readParams(pagePath) {
  const text = normalizeText(pagePath);
  const q = text.indexOf("?");
  if (q === -1) return new URLSearchParams();
  try {
    return new URLSearchParams(text.slice(q + 1));
  } catch {
    return new URLSearchParams();
  }
}

const TRACKED_FIELDS = [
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
];

(async () => {
  const env = loadEnv(path.join(__dirname, "..", ".env.local"));
  if (!env.MONGODB_URI) throw new Error("MONGODB_URI missing from apps/admin/.env.local");

  const client = new MongoClient(env.MONGODB_URI, { serverSelectionTimeoutMS: 20000, family: 4 });
  await client.connect();
  const db = client.db(env.MONGODB_DB || "laptopex");
  const collection = db.collection("visitorevents");

  const query = { eventType: "landing_page_view" };
  if (FROM_ARG) query.eventAt = { $gte: FROM_ARG };

  const total = await collection.countDocuments(query);
  console.log(`${APPLY ? "APPLY" : "DRY RUN"} - landing_page_view events to scan: ${total}`);
  if (FROM_ARG) console.log(`  restricted to eventAt >= ${FROM_ARG.toISOString()}`);

  const recovered = Object.fromEntries(TRACKED_FIELDS.map((f) => [f, 0]));
  let scanned = 0;
  let touched = 0;
  let reclassifiedPaid = 0;
  let reclassifiedUnpaid = 0;
  const campaignSource = { utm_id: 0, utm_campaign: 0, gad_campaignid: 0, none: 0 };

  const cursor = collection.find(query).project({
    pagePath: 1,
    pageUrl: 1,
    attribution: 1,
    eventAt: 1,
  });

  let ops = [];
  const flush = async () => {
    if (!APPLY || ops.length === 0) {
      ops = [];
      return;
    }
    await collection.bulkWrite(ops, { ordered: false });
    ops = [];
  };

  while (await cursor.hasNext()) {
    const doc = await cursor.next();
    scanned += 1;

    const pagePath = doc.pagePath || doc.pageUrl || "";
    const params = readParams(pagePath);
    const ids = normalizeClickIds({}, pagePath, doc.pageUrl);
    const utmId = normalizeText(params.get("utm_id"));
    const utmCampaign = normalizeText(doc.attribution?.utmCampaign || params.get("utm_campaign"));
    const campaignId = resolveCampaignId({
      utmId,
      utmCampaign,
      gadCampaignId: ids.gadCampaignId,
    });

    if (utmId) campaignSource.utm_id += 1;
    else if (utmCampaign) campaignSource.utm_campaign += 1;
    else if (ids.gadCampaignId) campaignSource.gad_campaignid += 1;
    else campaignSource.none += 1;

    const classification = classifyTrafficContext({
      utm: {
        source: normalizeText(doc.attribution?.utmSource || params.get("utm_source")),
        medium: normalizeText(doc.attribution?.utmMedium || params.get("utm_medium")),
        campaign: utmCampaign,
        term: normalizeText(doc.attribution?.utmTerm || params.get("utm_term")),
        content: normalizeText(doc.attribution?.utmContent || params.get("utm_content")),
      },
      clickIds: ids,
      referrerUrl: normalizeText(doc.attribution?.referrerUrl),
      pagePath,
      pageUrl: doc.pageUrl || "",
    });

    const next = {
      ...ids,
      utmId,
      campaignId,
      landingPage: pagePath,
    };

    const set = {};
    TRACKED_FIELDS.forEach((field) => {
      const value = normalizeText(next[field]);
      const current = normalizeText(doc.attribution?.[field]);
      if (value && value !== current) {
        set[`attribution.${field}`] = value;
        recovered[field] += 1;
      }
    });

    const wasPaid = Boolean(doc.attribution?.isPaid);
    const nowPaid = Boolean(classification.isPaid);
    if (wasPaid !== nowPaid) {
      set["attribution.isPaid"] = nowPaid;
      set["attribution.trafficType"] = classification.trafficType;
      set["attribution.trafficSource"] = classification.trafficSource;
      set["attribution.sourceType"] = classification.sourceType;
      if (nowPaid) reclassifiedPaid += 1;
      else reclassifiedUnpaid += 1;
    }

    if (Object.keys(set).length > 0) {
      touched += 1;
      ops.push({ updateOne: { filter: { _id: doc._id }, update: { $set: set } } });
      if (ops.length >= BATCH_SIZE) await flush();
    }

    if (scanned % 20000 === 0) {
      console.log(`  scanned ${scanned}/${total}...`);
    }
  }
  await flush();

  console.log(`\nscanned : ${scanned}`);
  console.log(`modified: ${touched}${APPLY ? "" : " (dry run - nothing written)"}`);
  console.log("\n--- per-field recovery ---");
  TRACKED_FIELDS.forEach((f) => {
    const pct = scanned ? ((recovered[f] / scanned) * 100).toFixed(1) : "0.0";
    console.log(`  ${f.padEnd(16)} ${String(recovered[f]).padStart(7)}  (${pct}%)`);
  });
  console.log("\n--- reclassification (FIX 4) ---");
  console.log(`  organic/other -> paid : ${reclassifiedPaid}`);
  console.log(`  paid -> unpaid        : ${reclassifiedUnpaid}`);
  console.log("\n--- campaign_id resolution source ---");
  Object.entries(campaignSource).forEach(([k, v]) => console.log(`  ${k.padEnd(16)} ${v}`));

  if (!APPLY) {
    console.log("\nRe-run with --apply to write these changes.");
  }

  await client.close();
})().catch((error) => {
  console.error("FAILED:", error.message);
  process.exit(1);
});
