/**
 * Builds the lead-level Google Ads offline conversion upload file.
 *
 * Values are FLAT and controlled (corporate Rs 5,000, everything else
 * Rs 1,000) and match utils/googleAdsConversion.js exactly. The real order
 * value is never used - see resolveConversionValue() below for why.
 *
 * A conversion is uploadable ONLY when a sales_qualified lead joins to a click
 * identifier that actually exists. The join is attempted four ways - lead
 * columns, lead attribution, rfid, sessionId, mobile - and leads with no match
 * are excluded. Click identifiers are never inferred or guessed.
 *
 * Conversion time comes from qualifiedAt, falling back to the timeline
 * status_changed -> sales_qualified entry, then conversion.convertedAt.
 * createdAt is deliberately NOT a fallback: for manually entered leads it can
 * predate the click, which Google rejects.
 *
 * Usage:
 *   node scripts/build-offline-conversion-upload.cjs
 *   node scripts/build-offline-conversion-upload.cjs --from 2026-07-28 --to 2026-08-09
 *   node scripts/build-offline-conversion-upload.cjs --apply   # also stamp leads
 */
const fs = require("fs");
const path = require("path");
const { MongoClient } = require("mongodb");

const APPLY = process.argv.includes("--apply");
const argValue = (flag) => {
  const i = process.argv.indexOf(flag);
  return i === -1 ? null : process.argv[i + 1];
};
const FROM = new Date(argValue("--from") || "2026-07-28T00:00:00+05:30");
const TO = new Date(argValue("--to") || "2026-08-09T23:59:59.999+05:30");
const OUT_DIR = argValue("--out") || path.join(__dirname, "..", "..", "..", "reports", "crm-exports");

// customers/8653181901/conversionActions/7693471828 (SalesQualified_Offline_220726)
const CONVERSION_ACTION_ID = "7693471828";
const CONVERSION_ACTION_NAME = "SalesQualified_Offline_220726";
const CLICK_ID_PRIORITY = ["gclid", "gbraid", "wbraid"];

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

const normalizeText = (v) => String(v || "").trim();

function toIstIso(value) {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const ist = new Date(d.getTime() + 5.5 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return `${ist.getUTCFullYear()}-${p(ist.getUTCMonth() + 1)}-${p(ist.getUTCDate())}T${p(ist.getUTCHours())}:${p(ist.getUTCMinutes())}:${p(ist.getUTCSeconds())}+05:30`;
}

function pickClickId(source = {}) {
  for (const key of CLICK_ID_PRIORITY) {
    const value = normalizeText(source?.[key]);
    if (value) return { type: key, value };
  }
  return null;
}

/**
 * Flat, controlled values - identical to the live pipeline in
 * utils/googleAdsConversion.js.
 *
 * The real orderValue is deliberately NOT used, and this file previously did
 * use it. Mixing the two schemes would show Smart Bidding twelve historical
 * conversions at true order value and every later one at a flat value, i.e.
 * two different definitions of what a qualified lead is worth. Consistency
 * matters more than precision here, because the whole design is built on
 * controlled values.
 *
 * The value is ALWAYS present. There is no blank/action-default row any more.
 */
const SALES_QUALIFIED_CORPORATE_VALUE = 5000;
const SALES_QUALIFIED_STANDARD_VALUE = 1000;

function resolveConversionValue(lead) {
  const isCorporate = normalizeText(lead?.clientType).toLowerCase() === "corporate";
  return {
    value: String(isCorporate ? SALES_QUALIFIED_CORPORATE_VALUE : SALES_QUALIFIED_STANDARD_VALUE),
    currency: "INR",
    mode: isCorporate ? "corporate" : "standard",
  };
}

/** createdAt and lastStatusUpdatedAt are written by the same request. */
const SAME_REQUEST_TOLERANCE_MS = 5000;

function toDate(value) {
  if (!value) return null;
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * qualifiedAt -> timeline -> convertedAt -> (narrowly) createdAt.
 *
 * There is no generic createdAt fallback. It applies only to a lead entered
 * directly at sales_qualified, which never undergoes a status change and so
 * leaves no timeline entry - there, createdAt IS the qualification moment.
 * Requires createdAt strictly after the click, else Google rejects the upload.
 */
function resolveQualifiedAt(lead, clickEventAt = null) {
  const evidence = deriveQualifiedAtFromEvidence(lead, clickEventAt);
  const direct = toDate(lead?.qualifiedAt);
  if (direct) {
    // A stamped lead keeps its stored timestamp, but the reported source stays
    // the underlying evidence so the row remains auditable after stamping.
    return {
      at: direct,
      source: normalizeText(lead?.qualifiedAtSource) || evidence.source || "qualifiedAt",
      blockedReason: undefined,
    };
  }
  return evidence;
}

function deriveQualifiedAtFromEvidence(lead, clickEventAt = null) {
  const timeline = Array.isArray(lead?.timeline) ? lead.timeline : [];
  const change = [...timeline]
    .filter((t) => t?.metadata?.to === "sales_qualified" || t?.actionType === "sales_qualified")
    .sort((a, b) => new Date(b?.createdAt || 0) - new Date(a?.createdAt || 0))[0];
  const changeAt = toDate(change?.createdAt);
  if (changeAt) return { at: changeAt, source: "timeline" };

  const converted = toDate(lead?.conversion?.convertedAt);
  if (converted) return { at: converted, source: "convertedAt" };

  const createdAt = toDate(lead?.createdAt);
  const lastStatusUpdatedAt = toDate(lead?.lastStatusUpdatedAt);
  const clickAt = toDate(clickEventAt);
  const statusChangeCount = timeline.filter((t) => t?.actionType === "status_changed").length;

  if (
    normalizeText(lead?.leadStatus) === "sales_qualified" &&
    statusChangeCount === 0 &&
    createdAt &&
    lastStatusUpdatedAt &&
    Math.abs(lastStatusUpdatedAt.getTime() - createdAt.getTime()) <= SAME_REQUEST_TOLERANCE_MS &&
    clickAt &&
    createdAt.getTime() > clickAt.getTime()
  ) {
    return { at: createdAt, source: "created_at_at_qualification" };
  }

  if (createdAt && clickAt && createdAt.getTime() <= clickAt.getTime()) {
    return { at: null, source: "", blockedReason: "created_at_precedes_click" };
  }
  return { at: null, source: "" };
}

const csvCell = (v) => {
  const t = normalizeText(v);
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

(async () => {
  const env = loadEnv(path.join(__dirname, "..", ".env.local"));
  const client = new MongoClient(env.MONGODB_URI, { serverSelectionTimeoutMS: 20000, family: 4 });
  await client.connect();
  const db = client.db(env.MONGODB_DB || "laptopex");

  const leads = await db
    .collection("crmleads")
    .find({ leadStatus: "sales_qualified", createdAt: { $gte: FROM, $lte: TO } })
    .sort({ createdAt: 1 })
    .toArray();

  console.log(`sales_qualified leads in window: ${leads.length}`);

  // ---- build the four join indexes ----
  const rfids = [...new Set(leads.map((l) => l.rfid).filter(Boolean))];
  const sessionIds = [...new Set(leads.map((l) => l.sessionId).filter(Boolean))];
  const mobiles = [...new Set(leads.map((l) => l.mobile).filter(Boolean))];

  const hasClickId = {
    $or: [
      { "attribution.gclid": { $nin: ["", null] } },
      { "attribution.gbraid": { $nin: ["", null] } },
      { "attribution.wbraid": { $nin: ["", null] } },
    ],
  };

  const matchers = [];
  if (rfids.length) matchers.push({ rfid: { $in: rfids } });
  if (sessionIds.length) matchers.push({ sessionId: { $in: sessionIds } });

  const events = matchers.length
    ? await db
        .collection("visitorevents")
        .find({ $and: [matchers.length === 1 ? matchers[0] : { $or: matchers }, hasClickId] })
        .sort({ eventAt: 1 })
        .project({ rfid: 1, sessionId: 1, attribution: 1, eventAt: 1 })
        .toArray()
    : [];

  const byRfid = new Map();
  const bySession = new Map();
  events.forEach((e) => {
    if (e.rfid && !byRfid.has(e.rfid)) byRfid.set(e.rfid, e);
    if (e.sessionId && !bySession.has(e.sessionId)) bySession.set(e.sessionId, e);
  });

  // Mobile join: any other CRM lead with the same mobile that carries a click id.
  const siblingLeads = mobiles.length
    ? await db
        .collection("crmleads")
        .find({
          mobile: { $in: mobiles },
          $or: [
            { gclid: { $nin: ["", null] } },
            { gbraid: { $nin: ["", null] } },
            { wbraid: { $nin: ["", null] } },
            { "attribution.gclid": { $nin: ["", null] } },
            { "attribution.gbraid": { $nin: ["", null] } },
            { "attribution.wbraid": { $nin: ["", null] } },
          ],
        })
        .project({ mobile: 1, gclid: 1, gbraid: 1, wbraid: 1, attribution: 1 })
        .toArray()
    : [];
  const byMobile = new Map();
  siblingLeads.forEach((l) => {
    if (!byMobile.has(l.mobile)) byMobile.set(l.mobile, l);
  });

  const rows = [];
  const excluded = [];
  const joinCounts = { lead: 0, "lead.attribution": 0, rfid: 0, sessionId: 0, mobile: 0 };
  const typeCounts = { gclid: 0, gbraid: 0, wbraid: 0 };
  const timeSourceCounts = {};
  const leadStamps = [];

  for (const lead of leads) {
    let hit = pickClickId(lead);
    let joinedVia = hit ? "lead" : "";

    if (!hit) {
      hit = pickClickId(lead.attribution);
      if (hit) joinedVia = "lead.attribution";
    }
    if (!hit && lead.rfid && byRfid.has(lead.rfid)) {
      hit = pickClickId(byRfid.get(lead.rfid).attribution);
      if (hit) joinedVia = "rfid";
    }
    if (!hit && lead.sessionId && bySession.has(lead.sessionId)) {
      hit = pickClickId(bySession.get(lead.sessionId).attribution);
      if (hit) joinedVia = "sessionId";
    }
    if (!hit && lead.mobile && byMobile.has(lead.mobile)) {
      const sibling = byMobile.get(lead.mobile);
      hit = pickClickId(sibling) || pickClickId(sibling.attribution);
      if (hit) joinedVia = "mobile";
    }

    // Earliest click event for this visitor - the maps are built from an
    // ascending sort, so the stored entry is already the earliest.
    const clickEventAt =
      byRfid.get(lead.rfid)?.eventAt || bySession.get(lead.sessionId)?.eventAt || null;
    const {
      at: qualifiedAt,
      source: timeSource,
      blockedReason,
    } = resolveQualifiedAt(lead, clickEventAt);

    if (!hit) {
      excluded.push({ lead, reason: "no_click_id_on_any_join" });
      continue;
    }
    if (!qualifiedAt) {
      excluded.push({ lead, reason: blockedReason || "no_qualified_at" });
      continue;
    }

    const conversionValue = resolveConversionValue(lead);
    joinCounts[joinedVia] += 1;
    typeCounts[hit.type] += 1;
    timeSourceCounts[timeSource] = (timeSourceCounts[timeSource] || 0) + 1;

    rows.push({
      lead_id: lead._id.toString(),
      name: lead.name || "",
      mobile: lead.mobile || "",
      source: lead.source || "",
      click_id_type: hit.type,
      click_id: hit.value,
      joined_via: joinedVia,
      conversion_action_id: CONVERSION_ACTION_ID,
      conversion_action_name: CONVERSION_ACTION_NAME,
      conversion_date_time: toIstIso(qualifiedAt),
      qualified_at_source: timeSource,
      click_event_at: toIstIso(clickEventAt),
      conversion_after_click:
        clickEventAt && qualifiedAt
          ? qualifiedAt.getTime() > new Date(clickEventAt).getTime()
            ? "TRUE"
            : "FALSE"
          : "UNKNOWN",
      // Always populated now, never blank. See resolveConversionValue().
      conversion_value: conversionValue.value,
      value_mode: conversionValue.mode,
      currency: conversionValue.currency,
      // Included so every value in the file can be checked against the rule
      // that produced it.
      client_type: normalizeText(lead?.clientType) || "not_specified",
      order_number: lead?.conversion?.orderNumber || "",
      campaign_id: lead?.attribution?.campaignId || lead?.attribution?.utmCampaign || "",
      utm_term: lead?.attribution?.utmTerm || "",
      already_uploaded: lead.googleConversionSent ? "TRUE" : "FALSE",
      lead_created_at: toIstIso(lead.createdAt),
    });

    leadStamps.push({
      updateOne: {
        filter: { _id: lead._id },
        update: { $set: { [hit.type]: hit.value, qualifiedAt, qualifiedAtSource: timeSource } },
      },
    });
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const headers = Object.keys(rows[0] || { lead_id: "" });
  const csv = [headers.join(","), ...rows.map((r) => headers.map((h) => csvCell(r[h])).join(","))]
    .join("\r\n");
  // Written alongside the original rather than over it: the old file is the
  // record of what the order-value scheme would have uploaded.
  const file = path.join(OUT_DIR, "google-ads-offline-conversions-upload-flat-values.csv");
  fs.writeFileSync(file, `﻿${csv}`, "utf8");

  console.log(`\nuploadable conversions: ${rows.length} / ${leads.length}`);
  console.log(`excluded (left out, never guessed): ${excluded.length}`);
  console.log(`\nfile: ${file}`);

  console.log("\n--- joined via ---");
  Object.entries(joinCounts).forEach(([k, v]) => v && console.log(`  ${k.padEnd(18)} ${v}`));
  console.log("\n--- click id type ---");
  Object.entries(typeCounts).forEach(([k, v]) => console.log(`  ${k.padEnd(18)} ${v}`));
  console.log("\n--- conversion time source ---");
  Object.entries(timeSourceCounts).forEach(([k, v]) => console.log(`  ${k.padEnd(26)} ${v}`));

  const alreadySent = rows.filter((r) => r.already_uploaded === "TRUE").length;
  const explicitRows = rows.filter((r) => r.value_mode === "corporate");
  const defaultRows = rows.filter((r) => r.value_mode === "standard");
  const value = rows.reduce((s, r) => s + Number(r.conversion_value || 0), 0);
  console.log(`\nalready uploaded : ${alreadySent}`);
  console.log(`pending upload   : ${rows.length - alreadySent}`);
  console.log(`corporate (5000) : ${explicitRows.length} rows`);
  console.log(`standard  (1000) : ${defaultRows.length} rows`);
  console.log(`total value      : Rs ${value.toLocaleString("en-IN")}`);
  console.log(`every row carries a value - no blank/action-default rows remain`);

  const byReason = {};
  excluded.forEach((e) => {
    byReason[e.reason] = (byReason[e.reason] || 0) + 1;
  });
  console.log("\n--- exclusions ---");
  Object.entries(byReason).forEach(([k, v]) => console.log(`  ${k.padEnd(28)} ${v}`));

  if (APPLY && leadStamps.length) {
    await db.collection("crmleads").bulkWrite(leadStamps, { ordered: false });
    console.log(`\nstamped ${leadStamps.length} leads with click id + qualifiedAt`);
  } else if (leadStamps.length) {
    console.log(`\nRe-run with --apply to stamp ${leadStamps.length} leads with click id + qualifiedAt.`);
  }

  await client.close();
})().catch((error) => {
  console.error("FAILED:", error.message);
  process.exit(1);
});
