#!/usr/bin/env node
/**
 * End-to-end health check for the ad-click -> Google Ads conversion pipeline.
 *
 * Every serious failure this system has had was silent: gclid was dropped for
 * six months, the order path skipped every upload, values went out as zero,
 * and nothing complained. This script exists to force those things to make a
 * noise. It prefers "NO DATA" or "INSUFFICIENT DATA" over a comforting PASS,
 * and it reads raw URL query strings rather than parsed columns, because a
 * parser bug would hide exactly what is being looked for.
 *
 * Usage:
 *   node scripts/pipeline-health-check.cjs
 *   node scripts/pipeline-health-check.cjs --days 7
 *   node scripts/pipeline-health-check.cjs --json
 *
 * Exit 1 if any section FAILs, so it can be run from cron.
 */
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const { MongoClient } = require("mongodb");

const ROOT = path.join(__dirname, "..");
const JSON_OUT = process.argv.includes("--json");
const DAYS = (() => {
  const i = process.argv.indexOf("--days");
  const n = i > -1 ? Number(process.argv[i + 1]) : 7;
  return Number.isFinite(n) && n > 0 ? n : 7;
})();

// ---------------------------------------------------------------- thresholds
const T = {
  captureRatePct: 95,
  captureMinSample: 50,
  paramFillPct: 95,
  provisionalRatio: 0.8,
  queuePendingMax: 10,
  queueOldestPendingMinutes: 60,
  minSampleForPass: 2, // n=1 is never a PASS
  whatsappUploadRatePct: 80, // of rfid merges that actually had a click id
  // Fixed, not derived from --days. The liveness question is "is the pipeline
  // being fed right now", and a 7-day default window would have kept answering
  // yes for most of the week the PotentialLead button went unused.
  // --liveness-hours overrides it, which is also how the FAIL path gets
  // exercised on a healthy system without waiting two days for one.
  livenessHours: (() => {
    const i = process.argv.indexOf("--liveness-hours");
    const n = i > -1 ? Number(process.argv[i + 1]) : 48;
    return Number.isFinite(n) && n > 0 ? n : 48;
  })(),
};

const CAMPAIGNS = [
  { id: "22781491160", label: "Bangalore" },
  { id: "24071276590", label: "Noida-Ghaziabad" },
  { id: "24071232133", label: "Gurgaon" },
  { id: "24061720968", label: "Delhi" },
  { id: "24071356927", label: "Faridabad" },
];

const TEMPLATE_PARAMS = [
  "utm_source", "utm_medium", "utm_campaign", "utm_id", "utm_term",
  "utm_content", "adgroupid", "matchtype", "network", "device",
];

const CUSTOM_VARIABLES = ["client_type", "lead_source", "city"];

// ---------------------------------------------------------------- helpers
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

function qs(url, key) {
  const m = String(url || "").match(new RegExp("[?&]" + key + "=([^&#]*)"));
  return m ? decodeURIComponent(m[1].replace(/\+/g, " ")) : "";
}

function pct(n, d) {
  return d === 0 ? null : Number(((n / d) * 100).toFixed(2));
}

function sh(cmd) {
  try {
    return execSync(cmd, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 30000 }).trim();
  } catch {
    return "";
  }
}

const results = [];
function record(section, status, headline, detail = {}) {
  results.push({ section, status, headline, detail });
}

const out = [];
const say = (s = "") => out.push(s);

// ---------------------------------------------------------------- main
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

  const since = new Date(Date.now() - DAYS * 86400000);
  const events = db.collection("visitorevents");
  const leads = db.collection("crmleads");
  const queue = db.collection("conversionuploadqueues");

  // When the attribution fix went live. Printed on every run so a reader always
  // knows which side of the fix the numbers below sit on - the same marker
  // monitor-attribution-capture.cjs judges its post-deploy window against.
  const markerEnv = process.env.ATTRIBUTION_FIX_DEPLOYED_AT || env.ATTRIBUTION_FIX_DEPLOYED_AT || "";
  const markerDoc = await db
    .collection("systemconfigs")
    .findOne({ key: "ATTRIBUTION_FIX_DEPLOYED_AT" })
    .catch(() => null);

  say(`LaptopEx conversion pipeline health check`);
  say(`window : last ${DAYS} day(s)  (since ${since.toISOString()})`);
  say(`now    : ${new Date().toISOString()}`);
  say(`ATTRIBUTION_FIX_DEPLOYED_AT`);
  say(`  env  : ${markerEnv || "NOT SET"}`);
  say(`  db   : ${markerDoc?.value || "NOT SET"}${markerDoc?.note ? `   (${markerDoc.note})` : ""}`);
  if (markerEnv && markerDoc?.value && new Date(markerEnv).getTime() !== new Date(markerDoc.value).getTime()) {
    say(`  ** env and db markers disagree - monitor-attribution-capture.cjs reads the env one **`);
  }
  say("");

  // ============================================================= A. CAPTURE
  say("=".repeat(70));
  say("A. CAPTURE - is the click id being stored?");
  say("=".repeat(70));

  const landing = await events
    .find({ createdAt: { $gte: since }, eventType: "landing_page_view" })
    .project({ pagePath: 1, attribution: 1, eventType: 1 })
    .toArray();

  const CLICK_KEYS = ["gclid", "gbraid", "wbraid"];
  const withClickInUrl = landing.filter((e) => CLICK_KEYS.some((k) => qs(e.pagePath, k)));
  const stored = withClickInUrl.filter((e) =>
    CLICK_KEYS.some((k) => String(e.attribution?.[k] || "").trim()),
  );
  const captureRate = pct(stored.length, withClickInUrl.length);

  say(`  landing_page_view events   : ${landing.length}`);
  say(`  with a click id in the URL : ${withClickInUrl.length}`);
  say(`  click id actually stored   : ${stored.length}`);
  say(`  capture rate               : ${captureRate === null ? "n/a" : captureRate + "%"}   (threshold >= ${T.captureRatePct}%)`);

  // Where is it dropping, if it is?
  const dropped = withClickInUrl.filter((e) => !CLICK_KEYS.some((k) => String(e.attribution?.[k] || "").trim()));
  if (dropped.length) {
    const byType = dropped.reduce((m, e) => { m[e.eventType] = (m[e.eventType] || 0) + 1; return m; }, {});
    say(`  dropping on eventType      : ${JSON.stringify(byType)}`);
  }

  let aStatus;
  if (withClickInUrl.length === 0) aStatus = "NO DATA";
  else if (withClickInUrl.length < T.captureMinSample) aStatus = "INSUFFICIENT DATA";
  else aStatus = captureRate >= T.captureRatePct ? "PASS" : "FAIL";
  record("A. Capture", aStatus, `${captureRate ?? "n/a"}% of ${withClickInUrl.length} paid views`, { captureRate, sample: withClickInUrl.length, dropped: dropped.length });

  // the monitor, verbatim
  const monitorOut = sh(`cd ${JSON.stringify(ROOT)} && node scripts/monitor-attribution-capture.cjs --days ${DAYS} 2>&1`);
  const invalidMarker = /INVALID_MARKER/.test(monitorOut);
  const monitorStatus = (monitorOut.match(/status\s*:\s*(\w+)/) || [])[1] || "?";
  say(`  monitor status             : ${monitorStatus}${invalidMarker ? "   ** INVALID_MARKER - marker needs resetting **" : ""}`);
  say("");

  // ============================================== B. CAMPAIGN ATTRIBUTION
  say("=".repeat(70));
  say("B. CAMPAIGN ATTRIBUTION - tracking template on 5 campaigns");
  say("=".repeat(70));

  const campaignRows = [];
  for (const c of CAMPAIGNS) {
    const rows = await events
      .find({ createdAt: { $gte: since }, pagePath: { $regex: `gad_campaignid=${c.id}(&|$)` } })
      .project({ pagePath: 1 })
      .toArray();

    const fills = {};
    TEMPLATE_PARAMS.forEach((p) => {
      const filled = rows.filter((r) => qs(r.pagePath, p)).length;
      fills[p] = pct(filled, rows.length);
    });
    const mediumCpc = rows.filter((r) => qs(r.pagePath, "utm_medium") === "cpc").length;
    const campaignFilled = rows.filter((r) => qs(r.pagePath, "utm_campaign")).length;
    const missing = TEMPLATE_PARAMS.filter((p) => rows.length > 0 && (fills[p] ?? 0) < T.paramFillPct);

    let st;
    if (rows.length === 0) st = "NO DATA";
    else if (rows.length < T.minSampleForPass) st = "INSUFFICIENT DATA";
    else if (mediumCpc !== rows.length || campaignFilled !== rows.length) st = "FAIL";
    else st = missing.length === 0 ? "PASS" : "FAIL";

    campaignRows.push({ ...c, clicks: rows.length, fills, missing, status: st });
    say(`  ${c.label.padEnd(17)} [${c.id}]  clicks=${String(rows.length).padEnd(5)} ${st}`);
    if (rows.length > 0) {
      say(`      ${TEMPLATE_PARAMS.map((p) => `${p}=${fills[p]}%`).join("  ")}`);
      if (missing.length) say(`      below ${T.paramFillPct}%: ${missing.join(", ")}`);
    }
  }
  const bFail = campaignRows.filter((r) => r.status === "FAIL");
  const bNoData = campaignRows.filter((r) => r.status === "NO DATA" || r.status === "INSUFFICIENT DATA");
  record(
    "B. Campaign attribution",
    bFail.length ? "FAIL" : bNoData.length === CAMPAIGNS.length ? "NO DATA" : "PASS",
    `${campaignRows.filter((r) => r.status === "PASS").length}/${CAMPAIGNS.length} campaigns clean`,
    { campaigns: campaignRows },
  );
  say("");

  // ================================================== C. LEAD CREATION
  say("=".repeat(70));
  say("C. LEAD CREATION - is the WhatsApp leak closed?");
  say("=".repeat(70));

  const waClicks = await events
    .find({ createdAt: { $gte: since }, eventType: "whatsapp_click" })
    .project({ rfid: 1, sessionId: 1 })
    .toArray();
  const waLeads = await leads
    .find({ createdAt: { $gte: since }, source: "whatsapp" })
    .project({ isProvisional: 1, mobile: 1, provisionalArchivedAt: 1, metadata: 1, rfid: 1 })
    .toArray();

  // A person clicks WhatsApp several times; one lead per person is correct,
  // not one per click. The deduplicated ratio is the meaningful one, so both
  // are reported rather than letting a raw ratio look like a failure.
  const uniqueClickers = new Set(waClicks.map((e) => e.rfid || e.sessionId).filter(Boolean)).size;
  const provisional = waLeads.filter((l) => l.isProvisional === true);
  const rawRatio = waClicks.length ? Number((waLeads.length / waClicks.length).toFixed(3)) : null;
  const dedupRatio = uniqueClickers ? Number((waLeads.length / uniqueClickers).toFixed(3)) : null;

  say(`  whatsapp_click events      : ${waClicks.length}`);
  say(`  unique clickers (rfid/sid) : ${uniqueClickers}`);
  say(`  whatsapp leads created     : ${waLeads.length}   (of which provisional now: ${provisional.length})`);
  say(`  leads / clicks             : ${rawRatio}`);
  say(`  leads / unique clicker     : ${dedupRatio}   (threshold >= ${T.provisionalRatio})`);

  const merged = waLeads.filter((l) => l.isProvisional === false && String(l.mobile || "").trim()).length;
  const orphan30 = await leads.countDocuments({
    source: "whatsapp",
    isProvisional: true,
    provisionalArchivedAt: null,
    createdAt: { $lt: new Date(Date.now() - 30 * 86400000) },
  });
  const ambiguous = waLeads.filter((l) => l.metadata && l.metadata.provisionalMergeAmbiguous).length;
  say(`  provisional -> got a mobile: ${merged}`);
  say(`  orphan > 30 days, unarchived: ${orphan30}`);
  say(`  provisionalMergeAmbiguous  : ${ambiguous}`);

  let cStatus;
  if (waClicks.length === 0) cStatus = "NO DATA";
  else if (dedupRatio === null) cStatus = "NO DATA";
  else cStatus = dedupRatio >= T.provisionalRatio ? "PASS" : "FAIL";
  record("C. Lead creation", cStatus, `${dedupRatio} leads per unique clicker`, {
    clicks: waClicks.length, uniqueClickers, leads: waLeads.length, rawRatio, dedupRatio, merged, orphan30, ambiguous,
  });
  say("");

  // ================================================ D. CLIENT TYPE GATE
  say("=".repeat(70));
  say("D. CLIENT TYPE GATE - is the corporate signal intact?");
  say("=".repeat(70));

  const usable = (v) => { const k = String(v || "").trim().toLowerCase(); return k && k !== "not_specified"; };

  const qualified = await leads
    .find({ leadStatus: "sales_qualified", lastStatusUpdatedAt: { $gte: since } })
    .project({ clientType: 1, source: 1, timeline: 1 })
    .toArray();
  const qNonOrder = qualified.filter((l) => l.source !== "order");
  const qFilled = qNonOrder.filter((l) => usable(l.clientType));

  const potential = await leads
    .find({ potentialLeadMarkedAt: { $gte: since } })
    .project({ clientType: 1, source: 1 })
    .toArray();
  const pNonOrder = potential.filter((l) => l.source !== "order");
  const pFilled = pNonOrder.filter((l) => usable(l.clientType));

  say(`  sales_qualified in window  : ${qualified.length}   (order-source, exempt: ${qualified.length - qNonOrder.length})`);
  say(`    gated leads with clientType: ${qFilled.length}/${qNonOrder.length}${qNonOrder.length ? `  (${pct(qFilled.length, qNonOrder.length)}%)` : ""}`);
  say(`  PotentialLead marked       : ${potential.length}   (order-source, exempt: ${potential.length - pNonOrder.length})`);
  say(`    gated leads with clientType: ${pFilled.length}/${pNonOrder.length}${pNonOrder.length ? `  (${pct(pFilled.length, pNonOrder.length)}%)` : ""}`);

  const breakdown = {};
  [...qualified, ...potential].forEach((l) => {
    const k = String(l.clientType || "not_specified").toLowerCase();
    breakdown[k] = (breakdown[k] || 0) + 1;
  });
  say(`  clientType breakdown       : ${JSON.stringify(breakdown)}`);

  // Which flow let a bypass through, if any?
  const bypass = qNonOrder.filter((l) => !usable(l.clientType));
  if (bypass.length) {
    const flows = {};
    bypass.forEach((l) => {
      const t = (Array.isArray(l.timeline) ? l.timeline : []).slice().reverse()
        .find((x) => x?.actionType === "status_changed" || x?.actionType === "pipeline_move" || x?.actionType === "manual_lead");
      const k = t?.actionType || "unknown";
      flows[k] = (flows[k] || 0) + 1;
    });
    say(`  ** BYPASSED, by flow       : ${JSON.stringify(flows)}`);
  }

  const dTotal = qNonOrder.length + pNonOrder.length;
  let dStatus;
  if (dTotal === 0) dStatus = "NO DATA";
  else dStatus = qFilled.length === qNonOrder.length && pFilled.length === pNonOrder.length ? "PASS" : "FAIL";
  record("D. Client type gate", dStatus, `${qFilled.length + pFilled.length}/${dTotal} gated leads have a client type`, {
    qualified: qualified.length, qNonOrder: qNonOrder.length, qFilled: qFilled.length,
    potential: potential.length, pNonOrder: pNonOrder.length, pFilled: pFilled.length,
    breakdown, bypassCount: bypass.length,
  });
  say("");

  // ================================================= E. CONVERSION QUEUE
  say("=".repeat(70));
  say("E. CONVERSION QUEUE - are messages getting out?");
  say("=".repeat(70));

  const allQueue = await queue.find({}).toArray();
  const byStatus = allQueue.reduce((m, r) => { m[r.status] = (m[r.status] || 0) + 1; return m; }, {});
  const byKind = allQueue.reduce((m, r) => { m[r.conversionKind] = (m[r.conversionKind] || 0) + 1; return m; }, {});
  const pending = allQueue.filter((r) => r.status === "pending" || r.status === "failed");
  const oldestPending = pending.length
    ? Math.round((Date.now() - Math.min(...pending.map((r) => +new Date(r.createdAt)))) / 60000)
    : 0;
  const permFailed = allQueue.filter((r) => r.status === "permanent_failed");
  const sentRows = allQueue.filter((r) => r.status === "sent");

  say(`  total rows                 : ${allQueue.length}`);
  say(`  by status                  : ${JSON.stringify(byStatus)}`);
  say(`  by kind                    : ${JSON.stringify(byKind)}`);
  say(`  pending/failed awaiting    : ${pending.length}   (threshold < ${T.queuePendingMax})`);
  say(`  oldest pending             : ${oldestPending} min   (threshold < ${T.queueOldestPendingMinutes})`);
  say(`  permanent_failed           : ${permFailed.length}   (threshold = 0)`);

  const failErrors = allQueue.filter((r) => r.status === "failed" || r.status === "permanent_failed")
    .reduce((m, r) => { const k = (r.lastError || "?").slice(0, 60); m[k] = (m[k] || 0) + 1; return m; }, {});
  const skipReasons = allQueue.filter((r) => r.status === "skipped")
    .reduce((m, r) => { const k = r.lastError || "?"; m[k] = (m[k] || 0) + 1; return m; }, {});
  say(`  failed lastError breakdown : ${JSON.stringify(failErrors)}`);
  say(`  skipped reason breakdown   : ${JSON.stringify(skipReasons)}`);

  const latencies = sentRows.filter((r) => r.sentAt && r.createdAt)
    .map((r) => (+new Date(r.sentAt) - +new Date(r.createdAt)) / 1000);
  const avgLatency = latencies.length ? Number((latencies.reduce((a, b) => a + b, 0) / latencies.length).toFixed(1)) : null;
  say(`  enqueue -> sent, average   : ${avgLatency === null ? "n/a" : avgLatency + "s"}   (n=${latencies.length})`);

  let eStatus;
  if (allQueue.length === 0) eStatus = "NO DATA";
  else if (permFailed.length > 0) eStatus = "FAIL";
  else if (pending.length >= T.queuePendingMax || oldestPending >= T.queueOldestPendingMinutes) eStatus = "FAIL";
  else eStatus = "PASS";
  record("E. Conversion queue", eStatus, `${allQueue.length} rows, ${pending.length} pending, ${permFailed.length} permanent_failed`, {
    byStatus, byKind, pending: pending.length, oldestPendingMin: oldestPending, permFailed: permFailed.length, failErrors, skipReasons, avgLatencySec: avgLatency,
  });
  say("");

  // ============================================== F. VALUE CORRECTNESS
  say("=".repeat(70));
  say("F. VALUE CORRECTNESS - is Google getting the right amount?");
  say("=".repeat(70));

  const valueBuckets = sentRows.reduce((m, r) => { const v = String(r.value ?? "null"); m[v] = (m[v] || 0) + 1; return m; }, {});
  say(`  sent rows                  : ${sentRows.length}`);
  say(`  value distribution         : ${JSON.stringify(valueBuckets)}`);

  const EXPECTED = {
    sales_qualified: { corporate: 5000, standard: 1000 },
    potential_lead: { corporate: 2000, standard: 500 },
    // Configured "no value" in Google Ads, so zero is the CORRECT amount here,
    // not a missing one. Without this entry the section fails permanently from
    // the first WhatsApp conversion onward - twice over, since a kind absent
    // from EXPECTED also counts as a rule mismatch below. A monitor that cries
    // wolf about correct behaviour is a monitor people stop reading.
    whatsapp_mapped: { fixed: 0 },
  };
  const isFixedValue = (r) => Number.isFinite(EXPECTED[r.conversionKind]?.fixed);

  const zeroValue = sentRows.filter((r) => !isFixedValue(r) && (!r.value || Number(r.value) === 0));
  const mismatched = sentRows.filter((r) => {
    const rule = EXPECTED[r.conversionKind];
    if (!rule) return true;
    if (Number.isFinite(rule.fixed)) return Number(r.value) !== rule.fixed;
    const want = String(r.clientType || "").toLowerCase() === "corporate" ? rule.corporate : rule.standard;
    return Number(r.value) !== want;
  });
  say(`  value = 0 or null          : ${zeroValue.length}   (threshold = 0, fixed-value kinds excluded)`);
  say(`  value not matching the rule: ${mismatched.length}`);
  mismatched.slice(0, 5).forEach((r) => say(`      lead=${r.leadId} kind=${r.conversionKind} clientType=${r.clientType} value=${r.value}`));

  // Google can accept an upload and still say something about it. Every
  // conversion sent before 9 Sep 2026 carried three warnings reporting that the
  // custom variables were malformed, and the segmentation silently never
  // arrived - nothing was reading the response past its status code.
  const warned = sentRows.filter((r) => Array.isArray(r.fieldWarnings) && r.fieldWarnings.length > 0);
  const warningKinds = warned
    .flatMap((r) => r.fieldWarnings)
    .reduce((m, w) => { const k = String(w).slice(0, 80); m[k] = (m[k] || 0) + 1; return m; }, {});
  say(`  sent WITH warnings         : ${warned.length}/${sentRows.length}   (threshold = 0)`);
  Object.entries(warningKinds).slice(0, 5).forEach(([w, n]) => say(`      ${n}x  ${w}`));
  if (warned.length === 0) {
    say(`      (rows uploaded before warning capture shipped have none recorded)`);
  }

  let fStatus;
  if (sentRows.length === 0) fStatus = "NO DATA";
  else fStatus = zeroValue.length === 0 && mismatched.length === 0 && warned.length === 0 ? "PASS" : "FAIL";
  record("F. Value correctness", fStatus, `${sentRows.length} sent, ${zeroValue.length} zero-value, ${mismatched.length} rule mismatches, ${warned.length} with warnings`, { valueBuckets, zero: zeroValue.length, mismatched: mismatched.length, warned: warned.length, warningKinds });
  say("");

  // ============================================== G. CUSTOM VARIABLES
  say("=".repeat(70));
  say("G. CUSTOM VARIABLES - are the tags going out?");
  say("=".repeat(70));

  const withAll = sentRows.filter((r) =>
    String(r.clientType || "").trim() && String(r.leadSource || "").trim() && String(r.city || "").trim());
  say(`  sent rows carrying all 3   : ${withAll.length}/${sentRows.length}`);

  const cityValues = allQueue.map((r) => r.city).filter(Boolean);
  const unknownCity = cityValues.filter((c) => c === "unknown").length;
  const CANON = ["bangalore", "noida", "gurgaon", "delhi", "ghaziabad", "faridabad", "mumbai", "pune", "chennai", "hyderabad", "ahmedabad", "jaipur", "lucknow", "unknown"];
  const unmappedCity = cityValues.filter((c) => !CANON.includes(c));
  say(`  city = "unknown"           : ${unknownCity}/${cityValues.length}`);
  say(`  city unmapped (passthrough): ${unmappedCity.length}${unmappedCity.length ? "  -> " + [...new Set(unmappedCity)].slice(0, 8).join(", ") : ""}`);

  // Live pre-flight against Google Ads, using the same version constant the
  // pipeline uses - imported rather than duplicated so it cannot drift.
  let preflight = { ok: false, reason: "not_run", detail: "" };
  try {
    const verMod = await import(`file://${path.join(ROOT, "utils", "googleAdsApiVersion.js").replace(/\\/g, "/")}`);
    const version = verMod.resolveGoogleAdsApiVersion();
    const check = verMod.checkGoogleAdsApiVersion(version);
    if (!check.ok) {
      preflight = { ok: false, reason: check.code, detail: check.message };
    } else {
      const rootEnv = loadEnv("/var/www/laptopex/.env");
      const pick = (k) => process.env[k] || env[k] || rootEnv[k] || "";
      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: pick("GOOGLE_ADS_CLIENT_ID"),
          client_secret: pick("GOOGLE_ADS_CLIENT_SECRET"),
          refresh_token: pick("GOOGLE_ADS_REFRESH_TOKEN"),
          grant_type: "refresh_token",
        }),
      });
      const tok = await tokenRes.json();
      if (!tok.access_token) throw new Error("oauth failed");
      const res = await fetch(verMod.buildGoogleAdsSearchStreamUrl(pick("GOOGLE_ADS_CUSTOMER_ID"), version), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tok.access_token}`,
          "developer-token": pick("GOOGLE_ADS_DEVELOPER_TOKEN"),
          "login-customer-id": pick("GOOGLE_ADS_MANAGER_CUSTOMER_ID"),
        },
        body: JSON.stringify({ query: "SELECT conversion_custom_variable.name, conversion_custom_variable.status FROM conversion_custom_variable" }),
      });
      const data = await res.json();
      const chunks = Array.isArray(data) ? data : [data];
      const found = new Map();
      chunks.forEach((c) => (c?.results || []).forEach((r) => {
        const v = r.conversionCustomVariable;
        if (v?.name) found.set(String(v.name).toLowerCase(), String(v.status || "").toUpperCase());
      }));
      const missing = CUSTOM_VARIABLES.filter((n) => !found.has(n));
      const notEnabled = CUSTOM_VARIABLES.filter((n) => found.has(n) && found.get(n) !== "ENABLED");
      preflight = {
        ok: missing.length === 0 && notEnabled.length === 0,
        reason: missing.length || notEnabled.length ? "custom_variables_not_ready" : "",
        detail: CUSTOM_VARIABLES.map((n) => `${n}=${found.get(n) || "MISSING"}`).join("  "),
        version,
      };
    }
  } catch (e) {
    preflight = { ok: false, reason: "preflight_exception", detail: e.message };
  }
  say(`  pre-flight                 : ${preflight.ok ? "PASS" : "FAIL (" + preflight.reason + ")"}`);
  say(`      ${preflight.detail}`);

  let gStatus;
  if (sentRows.length === 0) gStatus = preflight.ok ? "NO DATA" : "FAIL";
  else gStatus = preflight.ok && withAll.length === sentRows.length ? "PASS" : "FAIL";
  record("G. Custom variables", gStatus, `pre-flight ${preflight.ok ? "PASS" : "FAIL"}, ${withAll.length}/${sentRows.length} sent rows carry all 3`, { preflight, withAll: withAll.length, unknownCity, unmappedCity: [...new Set(unmappedCity)] });
  say("");

  // ================================================ H. RECONCILIATION
  say("=".repeat(70));
  say("H. RECONCILIATION - does CRM tally with Google?");
  say("=".repeat(70));

  const qIds = qualified.map((l) => l._id);
  const qLeadDocs = await leads
    .find({ _id: { $in: qIds } })
    .project({ gclid: 1, gbraid: 1, wbraid: 1, attribution: 1, source: 1, googleConversionSent: 1, googleOfflineConversionSent: 1, googleConversionSkipReason: 1 })
    .toArray();

  const hasClick = qLeadDocs.filter((l) =>
    CLICK_KEYS.some((k) => String(l[k] || "").trim() || String(l.attribution?.[k] || "").trim()));
  const qQueued = await queue.countDocuments({ leadId: { $in: qIds }, conversionKind: "sales_qualified" });
  const qSent = await queue.countDocuments({ leadId: { $in: qIds }, conversionKind: "sales_qualified", status: "sent" });
  const qSkipped = await queue.find({ leadId: { $in: qIds }, conversionKind: "sales_qualified", status: "skipped" }).toArray();
  const alreadyUploaded = qLeadDocs.filter((l) => l.googleConversionSent || l.googleOfflineConversionSent).length;

  say(`  sales_qualified in window  : ${qualified.length}`);
  say(`  ...with a click id         : ${hasClick.length}`);
  say(`  ...queued                  : ${qQueued}`);
  say(`  ...sent to Google          : ${qSent}`);
  say(`  ...skipped                 : ${qSkipped.length}   ${JSON.stringify(qSkipped.reduce((m, r) => { m[r.lastError || "?"] = (m[r.lastError || "?"] || 0) + 1; return m; }, {}))}`);
  say(`  (leads already uploaded before this window: ${alreadyUploaded})`);

  const accounted = qSent + qSkipped.length;
  const gap = hasClick.length - accounted;
  say(`  unexplained gap            : ${gap}   (with-click-id ${hasClick.length} - sent ${qSent} - skipped ${qSkipped.length})`);
  if (gap > 0) {
    const queuedIds = new Set((await queue.find({ leadId: { $in: qIds }, conversionKind: "sales_qualified" }).project({ leadId: 1 }).toArray()).map((r) => String(r.leadId)));
    const missing = hasClick.filter((l) => !queuedIds.has(String(l._id)));
    say(`  ** never reached the queue : ${missing.length}`);
    missing.slice(0, 5).forEach((l) => say(`      ${l._id}  source=${l.source}  skipReason=${l.googleConversionSkipReason || "-"}  alreadySent=${!!(l.googleConversionSent || l.googleOfflineConversionSent)}`));
  }

  let hStatus;
  if (qualified.length === 0) hStatus = "NO DATA";
  else hStatus = gap <= 0 ? "PASS" : "FAIL";
  record("H. Reconciliation", hStatus, `${hasClick.length} with click id -> ${qSent} sent + ${qSkipped.length} skipped, gap ${gap}`, {
    qualified: qualified.length, hasClick: hasClick.length, queued: qQueued, sent: qSent, skipped: qSkipped.length, gap, alreadyUploaded,
  });
  say("");

  // ================================================ I. INFRASTRUCTURE
  say("=".repeat(70));
  say("I. INFRASTRUCTURE - is everything alive?");
  say("=".repeat(70));

  const cron = sh("crontab -l 2>/dev/null");
  const drainCron = /drain-conversion-queue\.cjs/.test(cron);
  const monitorCron = /monitor-attribution-capture\.cjs/.test(cron);
  say(`  drain cron installed       : ${drainCron ? "yes" : "NO"}`);
  say(`  monitor cron installed     : ${monitorCron ? "yes" : "NO"}`);

  const drainLog = "/var/log/laptopex/conversion-queue.log";
  if (fs.existsSync(drainLog)) {
    const st = fs.statSync(drainLog);
    const lastLines = fs.readFileSync(drainLog, "utf8").trim().split("\n").slice(-2);
    say(`  drain log last modified    : ${st.mtime.toISOString()}`);
    lastLines.filter(Boolean).forEach((l) => say(`      ${l.slice(0, 110)}`));
  } else {
    say(`  drain log                  : NOT FOUND at ${drainLog}`);
  }

  let procs = [];
  try {
    procs = JSON.parse(sh("pm2 jlist") || "[]")
      .filter((p) => /laptopex-(admin|frontend|track-worker)/.test(p.name))
      .map((p) => ({
        name: p.name,
        status: p.pm2_env?.status,
        restarts: p.pm2_env?.restart_time,
        uptimeMin: p.pm2_env?.pm_uptime ? Math.round((Date.now() - p.pm2_env.pm_uptime) / 60000) : 0,
      }));
  } catch { /* pm2 not present */ }
  procs.forEach((p) => say(`  ${p.name.padEnd(24)} ${String(p.status).padEnd(9)} uptime ${p.uptimeMin}m  restarts ${p.restarts}`));
  const allOnline = procs.length === 3 && procs.every((p) => p.status === "online");
  if (procs.length === 0) say(`  pm2                        : not reachable from here`);

  let apiVersion = "?";
  try {
    const verMod = await import(`file://${path.join(ROOT, "utils", "googleAdsApiVersion.js").replace(/\\/g, "/")}`);
    apiVersion = verMod.resolveGoogleAdsApiVersion();
  } catch { /* ignore */ }
  say(`  Google Ads API version     : ${apiVersion}   (expected v25)`);

  const wantIndexes = [
    ["crmleads", "clientType_1_createdAt_-1"],
    ["crmleads", "potentialLeadConversionSent_1"],
    ["crmleads", "potentialLeadDoubleCounted_1"],
    ["conversionuploadqueues", "leadId_1_conversionKind_1"],
    ["conversionuploadqueues", "status_1_nextAttemptAt_1"],
  ];
  const missingIdx = [];
  for (const [coll, name] of wantIndexes) {
    const idx = await db.collection(coll).indexes().catch(() => []);
    if (!idx.find((i) => i.name === name)) missingIdx.push(`${coll}.${name}`);
  }
  const uniqueIdx = (await db.collection("conversionuploadqueues").indexes().catch(() => []))
    .find((i) => i.name === "leadId_1_conversionKind_1");
  say(`  required indexes missing   : ${missingIdx.length ? missingIdx.join(", ") : "none"}`);
  say(`  queue unique index         : ${uniqueIdx?.unique ? "unique  OK" : "NOT UNIQUE - idempotency is not guaranteed"}`);

  const iOk = drainCron && monitorCron && (procs.length === 0 || allOnline) && apiVersion === "v25" && missingIdx.length === 0 && !!uniqueIdx?.unique;
  record("I. Infrastructure", iOk ? "PASS" : "FAIL", `crons ${drainCron && monitorCron ? "ok" : "missing"}, ${procs.filter((p) => p.status === "online").length}/${procs.length || "?"} online, ${apiVersion}`, {
    drainCron, monitorCron, procs, apiVersion, missingIdx, queueUnique: !!uniqueIdx?.unique,
  });
  say("");

  // ==================================================== J. WHATSAPP RFID JOIN
  say("=".repeat(70));
  say("J. WHATSAPP RFID JOIN - agent-entered RFID -> offline conversion");
  say("=".repeat(70));

  // The merge stamp is the event. A lead carrying it was matched on RFID and
  // nothing else writes it, so it counts the joins exactly.
  const waMerged = await leads
    .find({ whatsappMappedAt: { $gte: since } })
    .project({
      whatsappMappedAt: 1,
      whatsappMappedConversionSent: 1,
      whatsappMappedSkipReason: 1,
      gclid: 1,
      gbraid: 1,
      wbraid: 1,
      attribution: 1,
      rfid: 1,
    })
    .toArray();

  // reportWhatsAppMapped only stamps whatsappMappedAt AFTER resolveClickId()
  // succeeded, so every stamped lead had a click id at merge time. This
  // re-derives it independently rather than trusting that, which is the point of
  // a health check - if the two ever disagree the resolution chain has changed.
  const waHasClick = waMerged.filter(
    (l) =>
      l.gclid || l.gbraid || l.wbraid ||
      l.attribution?.gclid || l.attribution?.gbraid || l.attribution?.wbraid,
  );
  const waSent = waMerged.filter((l) => l.whatsappMappedConversionSent);
  const waSkipped = waMerged.filter((l) => l.whatsappMappedSkipReason);

  // Skips recorded WITHOUT a merge stamp: resolveClickId found nothing, so the
  // join happened but the conversion was never claimable.
  const waNoClickSkips = await leads.countDocuments({
    whatsappMappedSkipReason: "no_click_id",
    whatsappMappedLastAttemptAt: { $gte: since },
    whatsappMappedAt: null,
  });

  const waQueue = await db
    .collection("conversionuploadqueues")
    .find({ conversionKind: "whatsapp_mapped", createdAt: { $gte: since } })
    .project({ status: 1, value: 1 })
    .toArray();
  const waNonZero = waQueue.filter((r) => Number(r.value) !== 0);

  const waUploadRate = waHasClick.length ? pct(waSent.length, waHasClick.length) : null;

  say(`  rfid merges (joins)        : ${waMerged.length}`);
  say(`  ...of which had a click id : ${waHasClick.length}`);
  say(`  ...uploaded to Google      : ${waSent.length}`);
  say(`  upload rate                : ${waUploadRate === null ? "n/a" : waUploadRate + "%"}   (threshold >= ${T.whatsappUploadRatePct}%)`);
  say(`  skips on merged leads      : ${waSkipped.length}`);
  say(`  no_click_id, never merged  : ${waNoClickSkips}`);
  say(`  queue rows                 : ${waQueue.length}   (non-zero value: ${waNonZero.length})`);

  // whatsapp_lead_created_no_rfid_match leaves no database row by design - no
  // merge happened, so there is no lead to flag. It is a log line only; grep the
  // pm2 log for it when this section shows an unexpectedly low join count.
  say(`  unmatched-RFID attempts    : log-only, grep pm2 for whatsapp_lead_created_no_rfid_match`);

  let jStatus;
  if (waMerged.length === 0) {
    jStatus = "NO DATA";
  } else if (waHasClick.length < T.minSampleForPass) {
    jStatus = "INSUFFICIENT DATA";
  } else if (waNonZero.length > 0) {
    // This conversion action is configured "no value" in Google Ads. A non-zero
    // row means the fixedValue guard has been bypassed somewhere.
    jStatus = "FAIL";
  } else {
    jStatus = waUploadRate >= T.whatsappUploadRatePct ? "PASS" : "FAIL";
  }
  record("J. WhatsApp RFID join", jStatus, `${waSent.length}/${waHasClick.length} of joins with a click id uploaded`, {
    joins: waMerged.length,
    withClickId: waHasClick.length,
    uploaded: waSent.length,
    uploadRate: waUploadRate,
    skipped: waSkipped.length,
    noClickIdNeverMerged: waNoClickSkips,
    queueRows: waQueue.length,
    nonZeroValueRows: waNonZero.length,
  });
  say("");

  // ================================================ K. PIPELINE LIVENESS
  say("=".repeat(70));
  say(`K. PIPELINE LIVENESS - is anything still being marked? (last ${T.livenessHours}h)`);
  say("=".repeat(70));

  // The failure this section exists for: between 29 Aug and 8 Sep 2026 agents
  // kept tagging leads `potential` while nobody pressed the button, so 35
  // conversions were never queued. Every other section stayed green throughout
  // - a queue with nothing in it drains perfectly. Only the absence of new
  // marks would have shown it, and nothing was counting that.
  const liveSince = new Date(Date.now() - T.livenessHours * 3600000);

  const plRecent = await leads.countDocuments({ potentialLeadMarkedAt: { $gte: liveSince } });
  const sqRecent = await leads.countDocuments({
    leadStatus: "sales_qualified",
    lastStatusUpdatedAt: { $gte: liveSince },
  });
  // The upstream supply, so "0 marks" can be told apart from "0 leads to mark".
  const leadsRecent = await leads.countDocuments({
    createdAt: { $gte: liveSince },
    isProvisional: { $ne: true },
  });
  const taggedRecent = await leads.countDocuments({
    shortNotes: "potential",
    createdAt: { $gte: liveSince },
  });

  say(`  real leads created         : ${leadsRecent}`);
  say(`  tagged "potential"         : ${taggedRecent}`);
  say(`  PotentialLead marked       : ${plRecent}   (threshold > 0)`);
  say(`  SalesQualified reached     : ${sqRecent}   (threshold > 0, warn only)`);

  // Leads carrying the short note but never marked. A standing backlog here is
  // the exact shape of the original break, so it is surfaced even when the
  // count above is non-zero.
  const taggedUnmarked = await leads.countDocuments({
    shortNotes: "potential",
    potentialLeadMarkedAt: null,
    potentialLeadConversionSent: { $ne: true },
  });
  say(`  tagged but never marked    : ${taggedUnmarked}   (all-time backlog)`);

  const kFailures = [];
  if (plRecent === 0) {
    kFailures.push(
      `no PotentialLead has been marked in ${T.livenessHours}h` +
        (leadsRecent > 0 ? ` while ${leadsRecent} real lead(s) were created` : ""),
    );
  }
  let kStatus;
  if (plRecent === 0) {
    kStatus = "FAIL";
    say(`  ** FAIL: PotentialLead marking has stopped **`);
  } else if (sqRecent === 0) {
    kStatus = "WARN";
    say(`  ** WARN: no lead reached sales_qualified in ${T.livenessHours}h **`);
  } else {
    kStatus = "PASS";
  }
  record("K. Pipeline liveness", kStatus, `${plRecent} PotentialLead, ${sqRecent} SalesQualified in ${T.livenessHours}h`, {
    windowHours: T.livenessHours, potentialLeadMarked: plRecent, salesQualified: sqRecent,
    realLeadsCreated: leadsRecent, taggedPotential: taggedRecent, taggedButNeverMarked: taggedUnmarked,
  });
  say("");

  // ==================================================== SUMMARY
  say("=".repeat(70));
  say("SUMMARY");
  say("=".repeat(70));
  results.forEach((r) => say(`  ${r.section.padEnd(26)} ${r.status.padEnd(19)} ${r.headline}`));
  say("");

  const fails = results.filter((r) => r.status === "FAIL");
  const warns = results.filter((r) => r.status === "WARN");
  const noData = results.filter((r) => r.status === "NO DATA" || r.status === "INSUFFICIENT DATA");
  const passes = results.length - fails.length - warns.length - noData.length;
  const verdict = fails.length === 0 ? (noData.length > 2 ? "DEGRADED" : "HEALTHY") : fails.length >= 3 ? "BROKEN" : "DEGRADED";
  say(`  VERDICT: ${verdict}   (${fails.length} FAIL, ${warns.length} WARN, ${noData.length} NO DATA, ${passes} PASS)`);
  say("");

  // Named explicitly rather than left to be inferred from the table. A cron log
  // is read in a hurry, usually by someone who has just been told something is
  // wrong, and "which check" is the first question.
  if (fails.length || warns.length) {
    say("=".repeat(70));
    say("WHAT FAILED");
    say("=".repeat(70));
    fails.forEach((r) => say(`  FAIL  ${r.section} - ${r.headline}`));
    kFailures.forEach((reason) => say(`        -> ${reason}`));
    warns.forEach((r) => say(`  WARN  ${r.section} - ${r.headline}`));
    say("");
  }

  // ---------------------------------------------------------------- alerting
  //
  // What already exists in this repo: a non-zero exit code plus stderr, which
  // is how monitor-attribution-capture.cjs signals, and SMTP through
  // utils/emailSender.js (enabled, smtp.hostinger.com, from hello@laptopex.com).
  // There is no Slack or webhook integration anywhere.
  //
  // Both are used. The exit code is the guarantee - it needs no configuration
  // and cannot fail. The email is opt-in via PIPELINE_HEALTH_ALERT_EMAIL and is
  // deliberately best-effort: a monitor that dies because its mailer is down
  // reports nothing at all, which is the failure mode this whole script exists
  // to remove.
  const alertTo = process.env.PIPELINE_HEALTH_ALERT_EMAIL || env.PIPELINE_HEALTH_ALERT_EMAIL || "";
  let alertResult = { sent: false, reason: "not attempted" };
  if (fails.length && !process.argv.includes("--no-email")) {
    if (!alertTo) {
      alertResult = { sent: false, reason: "PIPELINE_HEALTH_ALERT_EMAIL is not set" };
    } else {
      try {
        const smtp = await db
          .collection("settings")
          .findOne({}, { projection: { smtpEnabled: 1, smtpHost: 1, smtpPort: 1, smtpSecure: 1, smtpUsername: 1, smtpPassword: 1, smtpFromName: 1, smtpFromEmail: 1, smtpReplyToEmail: 1 } });
        const { sendEmail } = await import(
          `file://${path.join(ROOT, "utils", "emailSender.js").replace(/\\/g, "/")}`
        );
        alertResult = await sendEmail(
          {
            to: alertTo,
            subject: `[LaptopEx] conversion pipeline ${verdict} - ${fails.length} check(s) failing`,
            text: out.join("\n"),
          },
          {
            // Passed in from the raw driver connection this script already holds,
            // so emailSender never opens its own mongoose connection.
            transportConfig: smtp
              ? {
                  enabled: smtp.smtpEnabled, host: smtp.smtpHost, port: smtp.smtpPort,
                  secure: smtp.smtpSecure, username: smtp.smtpUsername, password: smtp.smtpPassword,
                  fromName: smtp.smtpFromName, fromEmail: smtp.smtpFromEmail,
                  replyToEmail: smtp.smtpReplyToEmail,
                }
              : null,
          },
        );
      } catch (error) {
        alertResult = { sent: false, reason: error?.message || "send failed" };
      }
    }
    say(`  alert email: ${alertResult.sent ? `sent to ${alertTo}` : `NOT SENT (${alertResult.reason})`}`);
    say("");
  }

  await client.close();

  if (JSON_OUT) {
    console.log(JSON.stringify({ window: { days: DAYS, since: since.toISOString() }, verdict, results, failedChecks: fails.map((r) => r.section), alert: alertResult }, null, 2));
  } else {
    console.log(out.join("\n"));
  }
  // stderr as well as stdout: cron redirects stdout to a log nobody opens until
  // something is already wrong, and stderr is what surfaces first.
  if (fails.length) {
    console.error(`\n[pipeline-health] ${verdict}: ${fails.map((r) => r.section).join(", ")} failing.`);
    kFailures.forEach((reason) => console.error(`[pipeline-health] ${reason}`));
  }
  process.exit(fails.length ? 1 : 0);
})().catch((e) => {
  console.error("health check failed:", e.message);
  console.error(e.stack);
  process.exit(1);
});
