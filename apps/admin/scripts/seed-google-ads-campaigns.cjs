/**
 * Seeds the googleadscampaigns lookup from a campaign id -> name CSV, then
 * backfills attribution.campaignName on visitor events and CRM leads.
 *
 * Auto-tagged Google traffic supplies only a numeric campaign id, so without
 * this lookup every report shows a bare number. REMOVED and PAUSED campaigns
 * are imported too - historical events reference ids that no longer serve.
 *
 * Column names are detected from the header, so any reasonable export works
 * (campaign_id / Campaign ID / id, campaign_name / Campaign / name, status).
 *
 * Usage:
 *   node scripts/seed-google-ads-campaigns.cjs --file ../../reports/crm-exports/google-ads-campaign-id-name-map.csv
 *   node scripts/seed-google-ads-campaigns.cjs --file <path> --apply
 */
const fs = require("fs");
const path = require("path");
const { MongoClient } = require("mongodb");

const APPLY = process.argv.includes("--apply");
const argValue = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  return i === -1 ? fallback : process.argv[i + 1];
};
const FILE = argValue(
  "--file",
  path.join(__dirname, "..", "..", "..", "reports", "crm-exports", "google-ads-campaign-id-name-map.csv"),
);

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

/** Minimal RFC4180 parser - campaign names contain commas and quotes. */
function parseCsv(text) {
  const rows = [];
  let field = "";
  let row = [];
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\r") {
      // ignore
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const norm = (v) => String(v || "").trim();
const key = (v) => norm(v).toLowerCase().replace(/[^a-z0-9]/g, "");

function findColumn(headers, candidates) {
  const normalized = headers.map(key);
  for (const candidate of candidates) {
    const index = normalized.indexOf(key(candidate));
    if (index !== -1) return index;
  }
  return -1;
}

(async () => {
  if (!fs.existsSync(FILE)) {
    console.error(`Campaign map not found: ${FILE}`);
    console.error("Pass --file <path>, or drop the export at that location.");
    process.exit(1);
  }

  const rows = parseCsv(fs.readFileSync(FILE, "utf8").replace(/^﻿/, "")).filter(
    (r) => r.some((c) => norm(c)),
  );
  if (rows.length < 2) throw new Error("Campaign map has no data rows.");

  const headers = rows[0];
  const idIndex = findColumn(headers, ["campaign_id", "campaignid", "id", "campaign id"]);
  const nameIndex = findColumn(headers, ["campaign_name", "campaignname", "campaign", "name"]);
  const statusIndex = findColumn(headers, ["status", "campaign_status", "campaignstatus"]);
  const typeIndex = findColumn(headers, [
    "advertising_channel_type",
    "channel_type",
    "campaign_type",
    "type",
  ]);

  if (idIndex === -1 || nameIndex === -1) {
    throw new Error(
      `Could not find id/name columns. Header was: ${headers.join(", ")}`,
    );
  }

  const campaigns = [];
  const seen = new Set();
  rows.slice(1).forEach((row) => {
    const campaignId = norm(row[idIndex]).replace(/\D+/g, "");
    const campaignName = norm(row[nameIndex]);
    if (!campaignId || seen.has(campaignId)) return;
    seen.add(campaignId);
    campaigns.push({
      campaignId,
      campaignName,
      status: statusIndex === -1 ? "" : norm(row[statusIndex]).toUpperCase(),
      advertisingChannelType: typeIndex === -1 ? "" : norm(row[typeIndex]).toUpperCase(),
    });
  });

  console.log(`${APPLY ? "APPLY" : "DRY RUN"} - campaigns parsed: ${campaigns.length}`);
  const byStatus = {};
  campaigns.forEach((c) => {
    byStatus[c.status || "(none)"] = (byStatus[c.status || "(none)"] || 0) + 1;
  });
  Object.entries(byStatus).forEach(([k, v]) => console.log(`  ${k.padEnd(12)} ${v}`));

  const env = loadEnv(path.join(__dirname, "..", ".env.local"));
  const client = new MongoClient(env.MONGODB_URI, { serverSelectionTimeoutMS: 20000, family: 4 });
  await client.connect();
  const db = client.db(env.MONGODB_DB || "laptopex");

  const nameById = new Map(campaigns.map((c) => [c.campaignId, c.campaignName]));

  // How many stored rows can this actually resolve?
  const coverage = async (collection) => {
    const ids = await db.collection(collection).distinct("attribution.campaignId", {
      "attribution.campaignId": { $nin: ["", null] },
    });
    const numeric = ids.filter((id) => /^\d+$/.test(String(id)));
    const resolvable = numeric.filter((id) => nameById.has(String(id)));
    return { distinct: numeric.length, resolvable: resolvable.length, ids: resolvable };
  };

  const eventCoverage = await coverage("visitorevents");
  const leadCoverage = await coverage("crmleads");
  console.log(`\ndistinct numeric campaign ids stored:`);
  console.log(`  visitorevents: ${eventCoverage.distinct} (${eventCoverage.resolvable} resolvable)`);
  console.log(`  crmleads     : ${leadCoverage.distinct} (${leadCoverage.resolvable} resolvable)`);

  if (!APPLY) {
    console.log("\nRe-run with --apply to seed the lookup and backfill campaignName.");
    await client.close();
    return;
  }

  await db.collection("googleadscampaigns").bulkWrite(
    campaigns.map((c) => ({
      updateOne: {
        filter: { campaignId: c.campaignId },
        update: { $set: { ...c, syncedAt: new Date(), source: "csv_import" } },
        upsert: true,
      },
    })),
    { ordered: false },
  );
  console.log(`\nseeded ${campaigns.length} campaigns into googleadscampaigns`);

  let eventsUpdated = 0;
  let leadsUpdated = 0;
  for (const [campaignId, campaignName] of nameById.entries()) {
    if (!campaignName) continue;
    const filter = { "attribution.campaignId": campaignId };
    const update = { $set: { "attribution.campaignName": campaignName } };
    const [e, l] = await Promise.all([
      db.collection("visitorevents").updateMany(filter, update),
      db.collection("crmleads").updateMany(filter, update),
    ]);
    eventsUpdated += e.modifiedCount || 0;
    leadsUpdated += l.modifiedCount || 0;
  }

  console.log(`campaignName backfilled: ${eventsUpdated} visitor events, ${leadsUpdated} CRM leads`);

  const unresolved = await db.collection("visitorevents").distinct("attribution.campaignId", {
    "attribution.campaignId": { $nin: ["", null] },
    $or: [{ "attribution.campaignName": "" }, { "attribution.campaignName": null }],
  });
  if (unresolved.length) {
    console.log(`\ncampaign ids with no name in the map (${unresolved.length}):`);
    unresolved.slice(0, 20).forEach((id) => console.log(`  ${id}`));
    if (unresolved.length > 20) console.log(`  ... +${unresolved.length - 20} more`);
  }

  await client.close();
})().catch((error) => {
  console.error("FAILED:", error.message);
  process.exit(1);
});
