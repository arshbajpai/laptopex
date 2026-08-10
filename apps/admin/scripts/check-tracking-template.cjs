#!/usr/bin/env node
/**
 * Verifies what Google Ads tracking templates actually put on the landing URL.
 *
 * Reads the raw query string off the stored event, NOT the parsed attribution
 * columns. A parser gap would hide exactly the failure this checks for - that
 * is how utm_medium=g and an empty utm_campaign survived on the NCR campaigns
 * for months. Both are printed so a mismatch between them is visible too.
 *
 * Usage:
 *   node scripts/check-tracking-template.cjs
 *   node scripts/check-tracking-template.cjs --since 2026-08-10T04:40:14+05:30
 *   node scripts/check-tracking-template.cjs --campaign 22781491160 --since now-2h
 */
const fs = require("fs");
const path = require("path");
const { MongoClient } = require("mongodb");

const KNOWN = [
  { id: "24071276590", label: "Noida-Ghaziabad" },
  { id: "24071232133", label: "Gurgaon" },
  { id: "24061720968", label: "Delhi" },
  { id: "24071356927", label: "Faridabad" },
  { id: "22781491160", label: "Bangalore" },
];

// Everything the account-level template is supposed to append. adgroupid,
// matchtype, network and device are the four that a campaign-level override
// silently drops - they are what tell you which match type is burning budget
// and how mobile differs from desktop.
const EXPECTED = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_id",
  "utm_term",
  "utm_content",
  "adgroupid",
  "matchtype",
  "network",
  "device",
];

function argValue(flag, fallback = "") {
  const i = process.argv.indexOf(flag);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

function loadEnv(file) {
  const out = {};
  if (!fs.existsSync(file)) return out;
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

function resolveSince(raw) {
  const text = String(raw || "").trim();
  const rel = text.match(/^now-(\d+)([hd])$/i);
  if (rel) {
    const n = Number(rel[1]);
    const ms = rel[2].toLowerCase() === "h" ? n * 3600000 : n * 86400000;
    return new Date(Date.now() - ms);
  }
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? new Date(Date.now() - 24 * 3600000) : parsed;
}

function qs(url, key) {
  const m = String(url || "").match(new RegExp("[?&]" + key + "=([^&#]*)"));
  return m ? decodeURIComponent(m[1].replace(/\+/g, " ")) : "";
}

function tally(values) {
  const counts = {};
  values.forEach((v) => {
    const k = v === "" ? "(empty)" : v;
    counts[k] = (counts[k] || 0) + 1;
  });
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `${k}=${n}`)
    .join("  ");
}

(async () => {
  const env = loadEnv(path.join(__dirname, "..", ".env.local"));
  const uri = process.env.MONGODB_URI || env.MONGODB_URI;
  if (!uri) {
    console.error("MONGODB_URI not found");
    process.exit(1);
  }

  const since = resolveSince(argValue("--since", "now-24h"));
  const only = argValue("--campaign", "");
  const targets = only ? [{ id: only, label: KNOWN.find((k) => k.id === only)?.label || "campaign" }] : KNOWN;

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 20000, family: 4 });
  await client.connect();
  const db = client.db(process.env.MONGODB_DB || env.MONGODB_DB || "laptopex");

  console.log(`since : ${since.toISOString()}   (${((Date.now() - since) / 3600000).toFixed(1)}h window)`);
  console.log(`now   : ${new Date().toISOString()}\n`);

  let problems = 0;

  for (const c of targets) {
    const rows = await db
      .collection("visitorevents")
      .find({ createdAt: { $gte: since }, pagePath: { $regex: `gad_campaignid=${c.id}(&|$)` } })
      .project({ pagePath: 1, attribution: 1, createdAt: 1 })
      .toArray();

    console.log(`${c.label}  [${c.id}]   clicks: ${rows.length}`);
    if (rows.length === 0) {
      console.log("   no traffic in this window\n");
      continue;
    }

    const missing = [];
    for (const key of EXPECTED) {
      const values = rows.map((r) => qs(r.pagePath, key));
      const empty = values.filter((v) => !v).length;
      const flag = empty === rows.length ? "  <-- MISSING ENTIRELY" : empty > 0 ? `  <-- ${empty}/${rows.length} empty` : "";
      if (empty === rows.length) missing.push(key);
      console.log(`   ${key.padEnd(13)}: ${tally(values).slice(0, 80)}${flag}`);
    }

    // The two failures that started all of this.
    const mediumG = rows.filter((r) => qs(r.pagePath, "utm_medium") === "g").length;
    const emptyCampaign = rows.filter((r) => !qs(r.pagePath, "utm_campaign")).length;
    if (mediumG > 0) {
      console.log(`   ** REGRESSION: utm_medium=g on ${mediumG} click(s) **`);
      problems += 1;
    }
    if (emptyCampaign > 0) {
      console.log(`   ** REGRESSION: utm_campaign empty on ${emptyCampaign} click(s) **`);
      problems += 1;
    }
    if (missing.length > 0) {
      console.log(`   missing parameters: ${missing.join(", ")}`);
      console.log(`   -> this campaign is not using the account-level template`);
    }
    console.log("");
  }

  console.log(problems === 0 ? "RESULT: no utm_medium=g and no empty utm_campaign" : `RESULT: ${problems} regression(s) found`);
  await client.close();
  process.exit(problems === 0 ? 0 : 1);
})().catch((e) => {
  console.error("failed:", e.message);
  process.exit(1);
});
