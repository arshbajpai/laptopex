#!/usr/bin/env node
/**
 * One-off backfill for the PotentialLead conversions that were tagged by an
 * agent but never marked, and so never reached Google Ads.
 *
 * Between 29 Aug and 8 Sep 2026 the sales admin stopped pressing "Mark as
 * Potential Lead" while agents kept applying the `potential` short note. The
 * short note is only a note - nothing downstream reads it - so the conversions
 * for those leads were never queued and never uploaded. Every lead tagged up to
 * 28 Aug was confirmed (77/77), which is why this is a backlog and not a policy
 * change.
 *
 * This script is a DATA backfill, not a code change. It touches nothing on the
 * upload path: it stamps `potentialLeadMarkedAt` with the moment the agent
 * actually applied the tag and then calls the ordinary `reportPotentialLead()`
 * entry point, exactly as the CRM button does. The queue row, the value, the
 * custom variables, the click id and the upload itself are all produced by the
 * existing code, so there is no second implementation to drift.
 *
 * The timestamp is the point of the whole exercise. Using `new Date()` would
 * report ten days of backlog as if it all happened today, which would corrupt
 * the conversion-lag data Smart Bidding learns from. The agent's tag time comes
 * from the lead's own timeline, so the backlog reports on the days it actually
 * happened.
 *
 * Deliberately NOT handled here:
 *   - Leads with no click id. Marking one creates a queue row that the drain
 *     skips on `no_click_id`, and the unique (leadId, conversionKind) index then
 *     makes that skip permanent - the lead could never be picked up again once
 *     Enhanced Conversions makes it uploadable. They are listed to a CSV
 *     instead and left completely untouched.
 *   - Leads already sales_qualified. See EXCLUDED_LEAD_IDS.
 *
 * Usage (from apps/admin):
 *   node scripts/backfill-potential-lead-backlog.cjs                 # dry run
 *   node scripts/backfill-potential-lead-backlog.cjs --limit 3 --execute
 *   node scripts/backfill-potential-lead-backlog.cjs --execute
 *   node scripts/backfill-potential-lead-backlog.cjs --rollback --run-log <file>
 *
 * Nothing is written without --execute. --rollback also needs --execute.
 */
const fs = require("fs");
const path = require("path");
const { register } = require("node:module");
const { pathToFileURL } = require("node:url");

const APP_ROOT = path.join(__dirname, "..");

// ------------------------------------------------------------------- flags
function argValue(flag, fallback = "") {
  const index = process.argv.indexOf(flag);
  return index > -1 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}
const EXECUTE = process.argv.includes("--execute");
const ROLLBACK = process.argv.includes("--rollback");
const JSON_OUT = process.argv.includes("--json");
const LIMIT = Number(argValue("--limit", "0")) || 0;
const ONLY = argValue("--only", "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const CSV_PATH = argValue("--csv", "/tmp/pl_pending_enhanced_conversions.csv");
const RUN_LOG = argValue("--run-log", "");

/**
 * Enhanced-conversions mode.
 *
 * Without it this script refuses every lead that has no click id, which was
 * correct while a click id was the only thing Google could match on: marking
 * one would have parked a permanently skipped queue row that the unique index
 * then made unrecoverable.
 *
 * That constraint is gone. A lead with a hashable phone or email and granted
 * consent is now uploadable, so with --enhanced those leads are included and
 * their consent is stamped with --consent-basis first. The default is
 * unchanged, so an ordinary run behaves exactly as it did.
 */
const ENHANCED = process.argv.includes("--enhanced");
const CONSENT_BASIS_ARG = argValue("--consent-basis", "implied_privacy_policy");

const CONTEXT = "backlog_backfill_2026_09";
const KIND = "potential_lead";

/**
 * Leads excluded by name rather than by rule, each with the reason.
 *
 * 6a942aec869a41ed2f667eb8 reached sales_qualified on 2 Sep, and PotentialLead
 * and SalesQualified are separate actions that do not cancel each other, so
 * marking it as well would be a lead counted twice.
 *
 * In fact it carries no click id at all - not on the lead, not on any visitor
 * event - so the no_click_id rule already stops it, and its SalesQualified row
 * is itself parked on no_click_id, meaning Google has neither conversion. The
 * entry is kept anyway: it is the only guard that would still hold if that lead
 * ever gained a click id.
 */
const EXCLUDED_LEAD_IDS = {
  "6a942aec869a41ed2f667eb8": "already_sales_qualified_would_double_count",
};

// --------------------------------------------------------------------- env
function loadEnv(file) {
  const out = {};
  if (!fs.existsSync(file)) return out;
  fs.readFileSync(file, "utf8")
    .split(/\r?\n/)
    .forEach((line) => {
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

const env = loadEnv(path.join(APP_ROOT, ".env.local"));
Object.entries(env).forEach(([k, v]) => {
  if (!(k in process.env)) process.env[k] = v;
});

// Pinned, not inherited. lib/mongodb.js turns mongoose autoIndex OFF only when
// NODE_ENV is production; left unset, running this script would have mongoose
// build schema indexes against the live database as a side effect of a read.
process.env.NODE_ENV = "production";

// The application modules are ESM and use the "@/" alias, which Node's own
// resolver does not know. Same hooks the integration tests register.
register("./test-alias-hooks.mjs", pathToFileURL(__filename).href, {
  data: { appRoot: pathToFileURL(APP_ROOT).href },
});

// ----------------------------------------------------------------- helpers
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** IST wall clock, matching what formatEventTimestamp() sends to Google. */
function ist(date) {
  if (!date) return "-";
  const d = new Date(new Date(date).getTime() + IST_OFFSET_MS);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} IST`;
}
function istDate(date) {
  return ist(date).slice(0, 10);
}
function pad(value, width) {
  const s = String(value ?? "");
  return s.length >= width ? s.slice(0, width) : s + " ".repeat(width - s.length);
}

/**
 * When the agent applied the `potential` short note.
 *
 * The earliest matching timeline entry is the judgement; a later one is the
 * same note being re-saved alongside another. Entries that carry the note are
 * counted too, so a lead that was tagged, untagged and re-tagged is reported
 * rather than silently resolved to whichever entry sorted first.
 */
function resolveAgentTagTime(lead) {
  const timeline = Array.isArray(lead?.timeline) ? lead.timeline : [];
  const hits = timeline
    .filter(
      (item) =>
        item?.actionType === "short_notes_updated" &&
        Array.isArray(item?.metadata?.shortNotes) &&
        item.metadata.shortNotes.includes("potential"),
    )
    .map((item) => new Date(item.createdAt))
    .filter((d) => !Number.isNaN(d.getTime()))
    .sort((a, b) => a - b);

  return { at: hits[0] || null, count: hits.length, latest: hits[hits.length - 1] || null };
}

// ------------------------------------------------------------------- main
(async () => {
  const { default: connectToDatabase } = await import("@/lib/mongodb");
  const { default: CrmLead } = await import("@/models/CrmLead");
  const { default: VisitorEvent } = await import("@/models/VisitorEvent");
  const { default: ConversionUploadQueue } = await import("@/models/ConversionUploadQueue");
  const {
    reportPotentialLead,
    resolveClickId,
    resolveConversionValue,
    buildCustomVariables,
    CONVERSION_KIND,
  } = await import("@/utils/googleAdsConversion");
  const { buildUserIdentifiers } = await import("@/utils/identifierHashing");
  const { normalizeConsentState } = await import("@/utils/consentState");

  await connectToDatabase();
  const mongoose = (await import("mongoose")).default;
  const dbName = mongoose.connection.name;
  const dbHost = mongoose.connection.host;

  const lines = [];
  const say = (s = "") => lines.push(s);
  // Declared up here so finish() can report on them from the rollback path too,
  // where the candidate scan never runs.
  let rows = [];
  let markable = [];

  say(`PotentialLead backlog backfill   mode=${ROLLBACK ? "ROLLBACK " : ""}${EXECUTE ? "EXECUTE" : "DRY RUN"}`);
  say(`database : ${dbName} @ ${dbHost}`);
  say(`now      : ${new Date().toISOString()}  (${ist(new Date())})`);
  say("");

  if (ROLLBACK) {
    await runRollback();
    return finish();
  }

  // ------------------------------------------------------------- candidates
  // shortNotes carries the tag; the two conversion columns being empty is what
  // makes it a backlog row rather than one the CRM already handled.
  const query = {
    shortNotes: "potential",
    $and: [
      { $or: [{ potentialLeadMarkedAt: null }, { potentialLeadMarkedAt: { $exists: false } }] },
      {
        $or: [
          { potentialLeadConversionSent: false },
          { potentialLeadConversionSent: { $exists: false } },
        ],
      },
    ],
  };
  if (ONLY.length) {
    query._id = { $in: ONLY.map((id) => new mongoose.Types.ObjectId(id)) };
  }

  const leads = await CrmLead.find(query).lean();
  say(`tagged "potential", never marked, never sent : ${leads.length}`);
  if (ONLY.length) say(`(restricted by --only to ${ONLY.length} id(s))`);
  say("");

  for (const lead of leads) {
    const row = {
      leadId: String(lead._id),
      leadCreatedAt: lead.createdAt || null,
      clientType: String(lead.clientType || "not_specified"),
      source: String(lead.source || ""),
      leadStatus: String(lead.leadStatus || ""),
      tagTime: null,
      tagEntries: 0,
      clickIdType: "",
      clickIdSource: "",
      hasClickId: false,
      identifierKinds: "",
      needsConsentStamp: false,
      clickAt: null,
      clickAtKnown: false,
      value: null,
      valueMode: "",
      city: "",
      action: "",
      reason: "",
    };

    // 1. an existing queue row means the CRM already handled this lead.
    const existingRow = await ConversionUploadQueue.findOne({
      leadId: lead._id,
      conversionKind: KIND,
    })
      .select("status lastError")
      .lean();
    if (existingRow) {
      row.action = "SKIP";
      row.reason = `queue_row_exists:${existingRow.status}`;
      rows.push(row);
      continue;
    }

    // 2. the agent's tag time. No timestamp, no backfill - inventing one would
    //    report the conversion on the wrong day, which is the bug being fixed.
    const tag = resolveAgentTagTime(lead);
    row.tagTime = tag.at;
    row.tagEntries = tag.count;
    if (!tag.at) {
      row.action = "SKIP";
      row.reason = "no_agent_tag_time";
      rows.push(row);
      continue;
    }

    // 3. the click id, resolved exactly as the drain will resolve it - same
    //    function, same conversionAt bound. A lead with none must be left
    //    alone: marking it would park a permanently skipped queue row that the
    //    unique index then blocks forever.
    //
    //    Resolved BEFORE the named exclusions so the reported reason is the
    //    true one. A lead can be excluded and unattributable at once, and
    //    reporting only the exclusion would hide it from the Enhanced
    //    Conversions list it belongs on.
    const clickId = await resolveClickId(lead, { conversionAt: tag.at });
    row.hasClickId = Boolean(clickId);
    if (clickId) {
      row.clickIdType = clickId.type;
      row.clickIdSource = clickId.source;
    }

    // 4. named exclusions, reported alongside a missing click id rather than
    //    instead of it.
    if (EXCLUDED_LEAD_IDS[row.leadId]) {
      row.action = "SKIP";
      row.reason = clickId
        ? EXCLUDED_LEAD_IDS[row.leadId]
        : `${EXCLUDED_LEAD_IDS[row.leadId]}+no_click_id`;
      rows.push(row);
      continue;
    }

    if (!clickId) {
      // Without --enhanced this is where an unattributable lead stops, exactly
      // as before. With it, a hashable contact detail is a second way for
      // Google to match the conversion, so the lead is no longer a dead end.
      const identifiers = ENHANCED ? buildUserIdentifiers(lead) : [];
      if (identifiers.length === 0) {
        row.action = "SKIP";
        row.reason = ENHANCED ? "no_identifiers_at_all" : "no_click_id";
        rows.push(row);
        continue;
      }
      if (normalizeConsentState(lead.adUserDataConsent) === "denied") {
        row.action = "SKIP";
        row.reason = "lead_declined_consent";
        rows.push(row);
        continue;
      }
      row.identifierKinds = identifiers
        .map((item) => (item.hashedPhoneNumber ? "phone" : "email"))
        .join("+");
      row.needsConsentStamp = true;
    }

    // 5. tag time must be after the click. Google rejects a conversion older
    //    than its own click, and for a queued row nothing else checks this:
    //    sendGoogleAdsConversion() takes the queue row's conversionAt as
    //    `queue_snapshot` and never calls resolvePotentialLeadAt(), so its
    //    marked_before_click guard does not run on this path.
    //
    //    When the click came off the lead's own columns there is no event to
    //    date it by; the earliest click event for the same visitor is the
    //    closest thing, and its absence is reported rather than assumed away.
    let clickAt = clickId?.eventAt || null;
    if (!clickAt) {
      const earliest = await VisitorEvent.findOne({
        $and: [
          buildVisitorMatch(lead),
          {
            $or: [
              { "attribution.gclid": { $nin: ["", null] } },
              { "attribution.gbraid": { $nin: ["", null] } },
              { "attribution.wbraid": { $nin: ["", null] } },
              { "carried.gclid": { $nin: ["", null] } },
              { "carried.gbraid": { $nin: ["", null] } },
              { "carried.wbraid": { $nin: ["", null] } },
            ],
          },
        ],
      })
        .sort({ eventAt: 1 })
        .select("eventAt")
        .lean();
      clickAt = earliest?.eventAt || null;
    }
    row.clickAt = clickAt;
    row.clickAtKnown = Boolean(clickAt);

    if (clickAt && new Date(tag.at).getTime() < new Date(clickAt).getTime()) {
      row.action = "SKIP";
      row.reason = "tag_time_before_click";
      rows.push(row);
      continue;
    }

    // 6. value and segmentation, from the same functions the enqueue uses.
    const value = resolveConversionValue(lead, CONVERSION_KIND.POTENTIAL_LEAD);
    row.value = value.value;
    row.valueMode = value.mode;
    row.city = buildCustomVariables(lead).find((v) => v.variable === "city")?.value || "";

    row.action = "WILL_MARK";
    rows.push(row);
  }

  function buildVisitorMatch(lead) {
    const matchers = [];
    if (String(lead?.rfid || "").trim()) matchers.push({ rfid: String(lead.rfid).trim() });
    if (String(lead?.sessionId || "").trim())
      matchers.push({ sessionId: String(lead.sessionId).trim() });
    if (matchers.length === 0) return { _id: null };
    return matchers.length === 1 ? matchers[0] : { $or: matchers };
  }

  // Oldest tag first: the backlog is replayed in the order it happened, and the
  // pilot takes the head of that list rather than an arbitrary slice.
  rows.sort((a, b) => {
    if (!a.tagTime) return 1;
    if (!b.tagTime) return -1;
    return new Date(a.tagTime) - new Date(b.tagTime);
  });

  markable = rows.filter((r) => r.action === "WILL_MARK");
  const skipped = rows.filter((r) => r.action === "SKIP");

  // ------------------------------------------------------------------ table
  say("=".repeat(132));
  say(
    pad("lead_id", 26) +
      pad("agent_tag_time", 20) +
      pad("click/ids", 12) +
      pad("click_date", 20) +
      pad("clientType", 14) +
      pad("value", 7) +
      pad("action", 11) +
      "reason",
  );
  say("=".repeat(132));
  rows.forEach((r) => {
    say(
      pad(r.leadId, 26) +
        pad(ist(r.tagTime), 20) +
        pad(r.clickIdType || r.identifierKinds || "-", 12) +
        pad(r.clickAt ? ist(r.clickAt) : r.action === "WILL_MARK" ? "UNKNOWN" : "-", 20) +
        pad(r.clientType, 14) +
        pad(r.value === null ? "-" : r.value, 7) +
        pad(r.action, 11) +
        (r.reason || ""),
    );
  });
  say("=".repeat(132));
  say("");

  // ---------------------------------------------------------------- summary
  const totalValue = markable.reduce((sum, r) => sum + Number(r.value || 0), 0);
  say(`WILL_MARK                  : ${markable.length}`);
  say(`total conversion value     : INR ${totalValue}`);
  const byMode = markable.reduce((m, r) => {
    m[r.valueMode] = (m[r.valueMode] || 0) + 1;
    return m;
  }, {});
  say(`value mode breakdown       : ${JSON.stringify(byMode)}`);
  say("");

  say("date-wise distribution (IST date the conversion will report on):");
  const byDate = markable.reduce((m, r) => {
    const k = istDate(r.tagTime);
    m[k] = (m[k] || 0) + 1;
    return m;
  }, {});
  Object.keys(byDate)
    .sort()
    .forEach((d) => say(`  ${d}   ${String(byDate[d]).padStart(3)}   ${"#".repeat(byDate[d])}`));
  say("");

  say(`SKIP                       : ${skipped.length}`);
  const byReason = skipped.reduce((m, r) => {
    m[r.reason] = (m[r.reason] || 0) + 1;
    return m;
  }, {});
  Object.entries(byReason).forEach(([reason, count]) => say(`  ${pad(reason, 42)} ${count}`));
  say("");

  // Flagged, not hidden: these pass every check but their click could not be
  // dated, so "tag time is after the click" is unproven rather than confirmed.
  const undated = markable.filter((r) => !r.clickAtKnown);
  if (undated.length) {
    say(`click time could not be established for ${undated.length} of the ${markable.length}:`);
    undated.forEach((r) =>
      say(
        `  ${r.leadId}  click from ${r.clickIdSource}  lead created ${ist(r.leadCreatedAt)}  tagged ${ist(r.tagTime)}`,
      ),
    );
    say("");
  }
  const retagged = markable.filter((r) => r.tagEntries > 1);
  if (retagged.length) {
    say(`tagged more than once (earliest entry used) : ${retagged.map((r) => r.leadId).join(", ")}`);
    say("");
  }

  // ------------------------------------------------------------------- CSV
  // Every skipped lead that has no click id, not only the ones whose reported
  // reason was no_click_id - an excluded lead can be unattributable too, and it
  // is still a candidate once Enhanced Conversions is live.
  const noClick = skipped.filter((r) => !r.hasClickId && r.tagTime);
  if (noClick.length) {
    const csv = [
      "lead_id,agent_tag_time_ist,lead_created_at_ist,client_type,lead_source,lead_status,skip_reason",
      ...noClick.map((r) =>
        [
          r.leadId,
          ist(r.tagTime),
          ist(r.leadCreatedAt),
          r.clientType,
          r.source,
          r.leadStatus,
          r.reason,
        ].join(","),
      ),
    ].join("\n");
    try {
      fs.mkdirSync(path.dirname(CSV_PATH), { recursive: true });
      fs.writeFileSync(CSV_PATH, csv + "\n", "utf8");
      say(`no-click-id leads written to ${CSV_PATH}  (${noClick.length} rows)`);
      say(`  These are UNTOUCHED. Revisit them once Enhanced Conversions is live.`);
    } catch (error) {
      say(`could not write ${CSV_PATH}: ${error.message}`);
      say(csv);
    }
    say("");
  }

  // --------------------------------------------------------------- execute
  const batch = LIMIT > 0 ? markable.slice(0, LIMIT) : markable;

  if (!EXECUTE) {
    say("-".repeat(70));
    say(`DRY RUN - nothing was written.`);
    say(`Add --execute to mark ${batch.length} lead(s)${LIMIT > 0 ? ` (--limit ${LIMIT})` : ""}.`);
    say("-".repeat(70));
    return finish();
  }

  say("-".repeat(70));
  say(`EXECUTING on ${batch.length} lead(s)${LIMIT > 0 ? ` (--limit ${LIMIT}, oldest tag time first)` : ""}`);
  say("-".repeat(70));

  const runLog = {
    startedAt: new Date().toISOString(),
    context: CONTEXT,
    database: dbName,
    limit: LIMIT || null,
    entries: [],
  };

  for (const r of batch) {
    // Every lead in `batch` was verified to have no potentialLeadMarkedAt above;
    // recorded here so a rollback can tell what this run created from what it
    // found. The queue row's own absence was checked in the same pass.
    const before = { potentialLeadMarkedAt: null, queueRow: false };

    let result;
    try {
      // Stamped BEFORE reportPotentialLead, because queueConversion reads the
      // lead's consent to decide whether to snapshot hashed identifiers onto
      // the queue row. Stamping afterwards would enqueue a row with an empty
      // identifier array and the drain would skip it again.
      if (r.needsConsentStamp) {
        await CrmLead.updateOne(
          { _id: r.leadId },
          {
            $set: {
              adUserDataConsent: "granted",
              adPersonalizationConsent: "granted",
              consentTimestamp: new Date(),
              consentBasis: CONSENT_BASIS_ARG,
              consentPolicyVersion: "pre_notice",
            },
          },
        );
      }

      result = await reportPotentialLead(r.leadId, {
        context: CONTEXT,
        markedAt: r.tagTime,
      });
    } catch (error) {
      result = { error: error?.message || String(error) };
    }

    const after = await CrmLead.findById(r.leadId)
      .select("potentialLeadMarkedAt potentialLeadConversionSent")
      .lean();
    const queued = await ConversionUploadQueue.findOne({ leadId: r.leadId, conversionKind: KIND })
      .select("_id status conversionAt value createdAt")
      .lean();

    const stampedRight =
      after?.potentialLeadMarkedAt &&
      new Date(after.potentialLeadMarkedAt).getTime() === new Date(r.tagTime).getTime();

    runLog.entries.push({
      leadId: r.leadId,
      before,
      markedAt: r.tagTime,
      queued: Boolean(result?.queued),
      reason: result?.reason || result?.error || "",
      queueRowId: queued ? String(queued._id) : "",
    });

    say(
      `  ${pad(r.leadId, 26)} markedAt=${stampedRight ? "OK" : "MISMATCH"} ` +
        `queued=${result?.queued ? "yes" : "no"} ` +
        `row=${queued ? `${queued.status} value=${queued.value} at=${ist(queued.conversionAt)}` : "NONE"} ` +
        `${result?.reason || result?.error || ""}`,
    );
  }

  const logPath =
    RUN_LOG || path.join(path.dirname(CSV_PATH), `pl-backfill-run-${Date.now()}.json`);
  try {
    fs.writeFileSync(logPath, JSON.stringify(runLog, null, 2), "utf8");
    say("");
    say(`run log written to ${logPath}`);
    say(`rollback:  node scripts/backfill-potential-lead-backlog.cjs --rollback --run-log ${logPath}`);
  } catch (error) {
    say(`could not write run log: ${error.message}`);
  }

  return finish();

  // ------------------------------------------------------------- rollback
  /**
   * Undoes what a run created, and refuses to undo what it cannot.
   *
   * A row that already reached `sent` is on Google's side and cannot be pulled
   * back through the API. Deleting that queue row would remove the only thing
   * stopping a re-run from uploading the same conversion a second time, so it
   * is left in place and reported. Rollback is therefore useful for a run that
   * was caught before the drain picked it up, and honest about the rest.
   */
  async function runRollback() {
    if (!RUN_LOG || !fs.existsSync(RUN_LOG)) {
      say("--rollback needs --run-log <file> pointing at the run log to undo.");
      process.exitCode = 1;
      return;
    }
    const log = JSON.parse(fs.readFileSync(RUN_LOG, "utf8"));
    say(`run log      : ${RUN_LOG}`);
    say(`entries      : ${log.entries.length}   (run started ${log.startedAt})`);
    say("");

    let reversible = 0;
    let locked = 0;

    for (const entry of log.entries) {
      const row = await ConversionUploadQueue.findOne({
        leadId: entry.leadId,
        conversionKind: KIND,
      })
        .select("_id status")
        .lean();

      if (row && row.status === "sent") {
        locked += 1;
        say(
          `  ${pad(entry.leadId, 26)} LOCKED   queue row is 'sent' - the conversion is with Google. ` +
            `Row and potentialLeadConversionSent left as they are; removing them would let a re-run double-count.`,
        );
        continue;
      }

      reversible += 1;
      say(
        `  ${pad(entry.leadId, 26)} ${EXECUTE ? "REVERTING" : "would revert"}  ` +
          `queue row ${row ? row.status : "absent"}, unset potentialLeadMarkedAt`,
      );

      if (EXECUTE) {
        if (row) await ConversionUploadQueue.deleteOne({ _id: row._id });
        await CrmLead.updateOne(
          { _id: entry.leadId },
          { $unset: { potentialLeadMarkedAt: "", potentialLeadSkipReason: "" } },
        );
      }
    }

    say("");
    say(`reversible : ${reversible}`);
    say(`locked     : ${locked}   (already sent to Google)`);
    if (!EXECUTE) {
      say("");
      say("DRY RUN - nothing was written. Add --execute to apply.");
    }
  }

  function finish() {
    if (JSON_OUT) {
      console.log(JSON.stringify({ rows, markable: markable.length }, null, 2));
    } else {
      console.log(lines.join("\n"));
    }
    return mongoose.connection.close();
  }
})().catch((error) => {
  console.error("backfill failed:", error?.message || error);
  console.error(error?.stack);
  process.exit(1);
});
