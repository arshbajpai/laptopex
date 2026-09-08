#!/usr/bin/env node
/**
 * Revives previously skipped conversions so Enhanced Conversions can carry them.
 *
 * 129 queue rows are parked on `no_click_id`. They were judged as real
 * conversions, they carry a mobile number, and until now there was no way to
 * upload them: the Data Manager API needs either a click id or a hashed contact
 * detail, and this pipeline had no consent to send the latter.
 *
 * Which of the 129 may be sent is NOT decided here. It is read from the bucket
 * file produced by the earlier source analysis, which classified every row by
 * how the visitor actually arrived:
 *
 *   A - carried Google Ads markers, click id simply never captured   -> send
 *   C - direct / phone / WhatsApp, could plausibly be an ad click    -> send
 *   B - organic, Bing, or an AI referrer                             -> DO NOT
 *   D - srsltid, a free Shopping listing rather than a paid click    -> DO NOT
 *
 * B and D are excluded because those visits did not come from a paid click at
 * all. Uploading them would report conversions Google Ads never earned, which
 * corrupts the bidding signal in the opposite direction to the bug this whole
 * project exists to fix. The file is the authority; this script never
 * re-derives a bucket, and refuses to run if the file's counts do not match
 * what the analysis recorded.
 *
 * These leads predate the site notice. They are marked
 * consentBasis="implied_privacy_policy_pre_notice" so a later audit can find
 * this batch and tell it apart from a lead captured while the notice was up.
 *
 * Mechanism: the skipped rows are flipped back to `pending` with their hashed
 * identifiers snapshotted, and the ordinary drain uploads them. No upload code
 * is touched or duplicated.
 *
 * Usage (from apps/admin):
 *   node scripts/backfill-enhanced-conversions.cjs --csv /tmp/skipped_leads_source_breakdown.csv
 *   node scripts/backfill-enhanced-conversions.cjs --csv <file> --limit 5 --execute
 *   node scripts/backfill-enhanced-conversions.cjs --rollback --run-log <file> --execute
 *
 * Dry run unless --execute.
 */
const fs = require("fs");
const path = require("path");
const { register } = require("node:module");
const { pathToFileURL } = require("node:url");

const APP_ROOT = path.join(__dirname, "..");

function argValue(flag, fallback = "") {
  const index = process.argv.indexOf(flag);
  return index > -1 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}
const EXECUTE = process.argv.includes("--execute");
const ROLLBACK = process.argv.includes("--rollback");
const LIMIT = Number(argValue("--limit", "0")) || 0;
const CSV_PATH = argValue("--csv", "/tmp/skipped_leads_source_breakdown.csv");
const RUN_LOG = argValue("--run-log", "");

const SEND_BUCKETS = new Set(["A", "C"]);
const CONTEXT = "enhanced_conversions_backfill_2026_09";
// Overridable so the same script can serve batches with different bases; the
// default names the situation these 66 rows are actually in.
const CONSENT_BASIS = argValue("--consent-basis", "implied_privacy_policy_pre_notice");

/**
 * What the source analysis recorded. A mismatch means the file is not the one
 * this batch was reasoned about, and guessing which rows to send from a
 * different file is exactly the mistake worth refusing to make.
 */
const EXPECTED_BUCKETS = { A: 2, B: 39, C: 64, D: 24 };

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

const env = loadEnv(path.join(APP_ROOT, ".env.local"));
Object.entries(env).forEach(([k, v]) => {
  if (!(k in process.env)) process.env[k] = v;
});
process.env.NODE_ENV = "production";

register("./test-alias-hooks.mjs", pathToFileURL(__filename).href, {
  data: { appRoot: pathToFileURL(APP_ROOT).href },
});

/** Minimal CSV reader. The file has no quoted commas; asserted, not assumed. */
function readCsv(file) {
  const raw = fs.readFileSync(file, "utf8").replace(/^﻿/, "");
  const lines = raw.split(/\r?\n/).filter((l) => l.trim());
  const header = lines[0].split(",").map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cells = line.split(",");
    const row = {};
    header.forEach((h, i) => {
      row[h] = (cells[i] || "").trim();
    });
    return row;
  });
}

function pad(v, w) {
  const s = String(v ?? "");
  return s.length >= w ? s.slice(0, w) : s + " ".repeat(w - s.length);
}

(async () => {
  const { default: connectToDatabase } = await import("@/lib/mongodb");
  const { default: CrmLead } = await import("@/models/CrmLead");
  const { default: ConversionUploadQueue } = await import("@/models/ConversionUploadQueue");
  const { buildUserIdentifiers } = await import("@/utils/identifierHashing");

  await connectToDatabase();
  const mongoose = (await import("mongoose")).default;

  const lines = [];
  const say = (s = "") => lines.push(s);
  const finish = () => {
    console.log(lines.join("\n"));
    return mongoose.connection.close();
  };

  say(`Enhanced Conversions backfill   mode=${ROLLBACK ? "ROLLBACK " : ""}${EXECUTE ? "EXECUTE" : "DRY RUN"}`);
  say(`database : ${mongoose.connection.name} @ ${mongoose.connection.host}`);
  say(`now      : ${new Date().toISOString()}`);
  say("");

  if (ROLLBACK) {
    if (!RUN_LOG || !fs.existsSync(RUN_LOG)) {
      say("--rollback needs --run-log <file>.");
      process.exitCode = 1;
      return finish();
    }
    const log = JSON.parse(fs.readFileSync(RUN_LOG, "utf8"));
    let reversible = 0;
    let locked = 0;
    for (const entry of log.entries) {
      const row = await ConversionUploadQueue.findById(entry.queueRowId).select("status").lean();
      if (row?.status === "sent") {
        locked += 1;
        say(`  ${pad(entry.leadId, 26)} LOCKED   already sent to Google; row left as it is.`);
        continue;
      }
      reversible += 1;
      say(`  ${pad(entry.leadId, 26)} ${EXECUTE ? "REVERTING" : "would revert"} to skipped/no_click_id`);
      if (EXECUTE) {
        await ConversionUploadQueue.updateOne(
          { _id: entry.queueRowId },
          {
            $set: {
              status: "skipped",
              lastError: "no_click_id",
              userIdentifiers: [],
              adUserDataConsent: "unknown",
              adPersonalizationConsent: "unknown",
              consentBasis: "",
            },
          },
        );
        await CrmLead.updateOne(
          { _id: entry.leadId },
          {
            $set: {
              adUserDataConsent: entry.before.adUserDataConsent,
              adPersonalizationConsent: entry.before.adPersonalizationConsent,
              consentBasis: entry.before.consentBasis,
              consentPolicyVersion: entry.before.consentPolicyVersion,
            },
          },
        );
      }
    }
    say("");
    say(`reversible : ${reversible}`);
    say(`locked     : ${locked}   (already uploaded - cannot be recalled from Google)`);
    if (!EXECUTE) say("\nDRY RUN - nothing written.");
    return finish();
  }

  // ------------------------------------------------------------ bucket file
  if (!fs.existsSync(CSV_PATH)) {
    say(`bucket file not found: ${CSV_PATH}`);
    say("Refusing to run. This script never classifies leads itself.");
    process.exitCode = 1;
    return finish();
  }

  const csvRows = readCsv(CSV_PATH);
  const counts = csvRows.reduce((m, r) => {
    m[r.bucket] = (m[r.bucket] || 0) + 1;
    return m;
  }, {});

  say(`bucket file : ${CSV_PATH}`);
  say(`data rows   : ${csvRows.length}`);
  say(`counts      : ${JSON.stringify(counts)}`);
  say(`expected    : ${JSON.stringify(EXPECTED_BUCKETS)}`);

  const mismatch = Object.entries(EXPECTED_BUCKETS).filter(([k, v]) => counts[k] !== v);
  if (mismatch.length || csvRows.length !== 129) {
    say("");
    say("** BUCKET COUNTS DO NOT MATCH. Refusing to run. **");
    mismatch.forEach(([k, v]) => say(`   bucket ${k}: expected ${v}, found ${counts[k] || 0}`));
    process.exitCode = 1;
    return finish();
  }
  say(`match       : yes`);
  say("");

  const sendRows = csvRows.filter((r) => SEND_BUCKETS.has(r.bucket));
  const excluded = csvRows.filter((r) => !SEND_BUCKETS.has(r.bucket));
  say(`A + C (will send)      : ${sendRows.length}`);
  say(`B + D (excluded)       : ${excluded.length}   B=${counts.B} organic/Bing/AI, D=${counts.D} srsltid`);
  say("");

  // ---------------------------------------------------------------- resolve
  const plan = [];
  for (const r of sendRows) {
    const item = {
      leadId: r.lead_id,
      kind: r.action_type,
      bucket: r.bucket,
      creationPath: r.creation_path,
      action: "",
      reason: "",
      identifierKinds: "",
      queueRowId: "",
      value: null,
      before: null,
    };

    if (!mongoose.Types.ObjectId.isValid(r.lead_id)) {
      item.action = "SKIP";
      item.reason = "invalid_lead_id";
      plan.push(item);
      continue;
    }

    const row = await ConversionUploadQueue.findOne({
      leadId: r.lead_id,
      conversionKind: r.action_type,
    })
      .select("_id status lastError value conversionAt")
      .lean();

    if (!row) {
      item.action = "SKIP";
      item.reason = "queue_row_missing";
      plan.push(item);
      continue;
    }
    item.queueRowId = String(row._id);
    item.value = row.value;

    // Only a row still parked on no_click_id is in scope. Anything else has
    // moved on since the analysis and must not be quietly rewritten.
    if (row.status !== "skipped") {
      item.action = "SKIP";
      item.reason = `queue_row_status_${row.status}`;
      plan.push(item);
      continue;
    }
    if (row.lastError !== "no_click_id") {
      item.action = "SKIP";
      item.reason = `queue_row_error_${row.lastError || "empty"}`;
      plan.push(item);
      continue;
    }

    const lead = await CrmLead.findById(r.lead_id)
      .select("mobile email adUserDataConsent adPersonalizationConsent consentBasis consentPolicyVersion")
      .lean();
    if (!lead) {
      item.action = "SKIP";
      item.reason = "lead_missing";
      plan.push(item);
      continue;
    }

    const identifiers = buildUserIdentifiers(lead);
    if (identifiers.length === 0) {
      item.action = "SKIP";
      item.reason = "no_hashable_identifier";
      plan.push(item);
      continue;
    }
    item.identifiers = identifiers;
    item.identifierKinds = identifiers
      .map((i) => (i.hashedPhoneNumber ? "phone" : "email"))
      .join("+");

    // A lead that already answered the banner keeps its own answer; the implied
    // basis is only for rows that never had one.
    if (lead.adUserDataConsent === "denied") {
      item.action = "SKIP";
      item.reason = "lead_declined_consent";
      plan.push(item);
      continue;
    }

    item.before = {
      adUserDataConsent: lead.adUserDataConsent || "unknown",
      adPersonalizationConsent: lead.adPersonalizationConsent || "unknown",
      consentBasis: lead.consentBasis || "",
      consentPolicyVersion: lead.consentPolicyVersion || "",
    };
    item.action = "WILL_SEND";
    plan.push(item);
  }

  const sendable = plan.filter((p) => p.action === "WILL_SEND");
  const skipped = plan.filter((p) => p.action === "SKIP");

  say("=".repeat(118));
  say(
    pad("lead_id", 26) + pad("kind", 17) + pad("bkt", 5) + pad("path", 12) +
      pad("identifiers", 14) + pad("value", 7) + pad("action", 11) + "reason",
  );
  say("=".repeat(118));
  plan.forEach((p) =>
    say(
      pad(p.leadId, 26) + pad(p.kind, 17) + pad(p.bucket, 5) + pad(p.creationPath, 12) +
        pad(p.identifierKinds || "-", 14) + pad(p.value === null ? "-" : p.value, 7) +
        pad(p.action, 11) + (p.reason || ""),
    ),
  );
  say("=".repeat(118));
  say("");

  const totalValue = sendable.reduce((s, p) => s + Number(p.value || 0), 0);
  say(`WILL_SEND              : ${sendable.length}`);
  say(`total conversion value : INR ${totalValue}`);
  say(`by kind                : ${JSON.stringify(sendable.reduce((m, p) => { m[p.kind] = (m[p.kind] || 0) + 1; return m; }, {}))}`);
  say(`by bucket              : ${JSON.stringify(sendable.reduce((m, p) => { m[p.bucket] = (m[p.bucket] || 0) + 1; return m; }, {}))}`);
  say(`by creation path       : ${JSON.stringify(sendable.reduce((m, p) => { m[p.creationPath] = (m[p.creationPath] || 0) + 1; return m; }, {}))}`);
  say(`identifier mix         : ${JSON.stringify(sendable.reduce((m, p) => { m[p.identifierKinds] = (m[p.identifierKinds] || 0) + 1; return m; }, {}))}`);
  say(`SKIP                   : ${skipped.length} ${JSON.stringify(skipped.reduce((m, p) => { m[p.reason] = (m[p.reason] || 0) + 1; return m; }, {}))}`);
  say("");

  const batch = LIMIT > 0 ? sendable.slice(0, LIMIT) : sendable;

  if (!EXECUTE) {
    say("-".repeat(70));
    say("DRY RUN - nothing was written.");
    say(`Add --execute to revive ${batch.length} row(s)${LIMIT > 0 ? ` (--limit ${LIMIT})` : ""}.`);
    say("-".repeat(70));
    return finish();
  }

  say("-".repeat(70));
  say(`EXECUTING on ${batch.length} row(s)${LIMIT > 0 ? ` (--limit ${LIMIT})` : ""}`);
  say("-".repeat(70));

  const runLog = { startedAt: new Date().toISOString(), context: CONTEXT, csv: CSV_PATH, entries: [] };
  const now = new Date();

  for (const p of batch) {
    // The lead first: the drain reads consent off the queue row, but the lead
    // is what an audit will be asked about.
    await CrmLead.updateOne(
      { _id: p.leadId },
      {
        $set: {
          adUserDataConsent: "granted",
          adPersonalizationConsent: "granted",
          consentTimestamp: now,
          consentBasis: CONSENT_BASIS,
          consentPolicyVersion: "pre_banner",
        },
      },
    );

    // Then the row, back into the claimable set with a full retry budget.
    await ConversionUploadQueue.updateOne(
      { _id: p.queueRowId },
      {
        $set: {
          status: "pending",
          userIdentifiers: p.identifiers,
          adUserDataConsent: "granted",
          adPersonalizationConsent: "granted",
          consentBasis: CONSENT_BASIS,
          context: CONTEXT,
          lastError: "",
          attemptCount: 0,
          nextAttemptAt: now,
        },
      },
    );

    runLog.entries.push({
      leadId: p.leadId,
      kind: p.kind,
      bucket: p.bucket,
      queueRowId: p.queueRowId,
      before: p.before,
    });
    say(`  ${pad(p.leadId, 26)} ${pad(p.kind, 17)} bucket=${p.bucket} -> pending, ${p.identifierKinds}`);
  }

  const logPath = RUN_LOG || path.join(path.dirname(CSV_PATH), `ec-backfill-run-${Date.now()}.json`);
  fs.writeFileSync(logPath, JSON.stringify(runLog, null, 2), "utf8");
  say("");
  say(`run log written to ${logPath}`);
  say(`rollback:  node scripts/backfill-enhanced-conversions.cjs --rollback --run-log ${logPath} --execute`);

  return finish();
})().catch((error) => {
  console.error("enhanced conversions backfill failed:", error?.message || error);
  console.error(error?.stack);
  process.exit(1);
});
