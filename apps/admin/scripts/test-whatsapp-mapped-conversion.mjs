/**
 * Regression harness for the WhatsApp Offline Conversion
 * (customers/8653181901/conversionActions/7722847400).
 *
 * The conversion fires on exactly one event: an agent's manually entered RFID
 * matching the provisional lead banked at WhatsApp-click time, i.e.
 * findMergeableLead() returning matchedOn === "rfid". Everything this harness
 * asserts is a way that trigger can go wrong:
 *
 *   1. a real RFID join queues exactly one conversion, value 0, dated at the
 *      MERGE, not at the original click
 *   2. a second manual add re-matching the same lead queues nothing
 *   3. an RFID matching nothing queues nothing and is logged, not swallowed
 *   4. a matched lead with no click id anywhere queues nothing and persists
 *      no_click_id
 *   5. a mobile match — which merges a lead but proves nothing about an ad
 *      click — queues nothing
 *
 * It exercises the REAL modules and the REAL database, creating and deleting
 * its own documents. Nothing is uploaded to Google: reportWhatsAppMapped()
 * queues, and the queue rows are asserted and then removed. There is no server
 * to start.
 *
 * IT WRITES TO THE REAL DATABASE, so it is gated behind --write. The queue row
 * it creates is live: the drain cron claims due rows every minute and does not
 * know a fixture from a real conversion. An earlier run of this harness had a
 * row drained out from under it 65 seconds after it was created. Every queue row
 * is therefore deleted inside the test that made it, not at the end of the run.
 *
 * Usage:
 *   node --import ./scripts/test-alias-loader.mjs scripts/test-whatsapp-mapped-conversion.mjs --write
 */
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";

const APP_ROOT = path.resolve(import.meta.dirname, "..");

// .env.local before any application module loads — they read process.env at
// import time, and a missing MONGODB_URI fails as a confusing connect error.
fs.readFileSync(path.join(APP_ROOT, ".env.local"), "utf8")
  .split(/\r?\n/)
  .forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return;
    const eq = trimmed.indexOf("=");
    if (eq === -1) return;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  });

const connectToDatabase = (await import("@/lib/mongodb")).default;
const CrmLead = (await import("@/models/CrmLead")).default;
const ConversionUploadQueue = (await import("@/models/ConversionUploadQueue")).default;
const VisitorEvent = (await import("@/models/VisitorEvent")).default;
const { findMergeableLead } = await import("@/utils/crmLead");
const { normalizePhone } = await import("@/utils/adminCrm");
const { reportWhatsAppMapped, logWhatsAppRfidJoinFailure, CONVERSION_KIND } = await import(
  "@/utils/googleAdsConversion"
);

// normalizeRfid() enforces /^LAPX-[A-Z0-9]{6,32}$/ and returns "" for anything
// else — an invalid fixture would be silently dropped and every rfid assertion
// would fail for the wrong reason. Base36 of the clock keeps these unique per
// run and inside the character class.
const STAMP = Date.now().toString(36).toUpperCase();
const RUN = `wamtest-${STAMP}`;
const RFID_MATCHED = `LAPX-${STAMP}AA`;
const RFID_NOCLICK = `LAPX-${STAMP}BB`;
const RFID_UNMATCHED = `LAPX-${STAMP}CC`;
const GCLID = `Cj0KCQ_${RUN}`;
// The click is deliberately old. Test 1 asserts the conversion is dated at the
// merge, and a click from "just now" would pass that assertion by accident.
const CLICK_AT = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);

if (!process.argv.includes("--write")) {
  console.error(
    "This harness writes to the live database and briefly creates a real, drainable " +
      "queue row. Re-run with --write once you have read the header comment.",
  );
  process.exit(2);
}

let passed = 0;
let failed = 0;
const createdLeadIds = [];

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`  FAIL  ${name}\n        ${error.message}`);
  }
}

/** A provisional lead exactly as the WhatsApp click path banks it. */
async function createProvisionalLead({ rfid, withClickId }) {
  const lead = await CrmLead.create({
    source: "whatsapp",
    sourceRefId: `${RUN}-${rfid}`,
    rfid,
    sessionId: `${RUN}-session-${rfid}`,
    name: "",
    mobile: "",
    isProvisional: true,
    createdAt: CLICK_AT,
    ...(withClickId
      ? { gclid: GCLID, attribution: { gclid: GCLID, utmSource: "google", utmMedium: "cpc" } }
      : { attribution: { utmSource: "whatsapp", utmMedium: "organic" } }),
  });
  createdLeadIds.push(lead._id);
  return lead;
}

function queueRowsFor(leadId) {
  return ConversionUploadQueue.find({
    leadId,
    conversionKind: CONVERSION_KIND.WHATSAPP_MAPPED,
  }).lean();
}

(async () => {
  console.log(`WhatsApp Offline Conversion harness   run=${RUN}\n`);
  await connectToDatabase();

  // -------------------------------------------------------------- 1
  await test("rfid join queues exactly one conversion, value 0, dated at the merge", async () => {
    const provisional = await createProvisionalLead({ rfid: RFID_MATCHED, withClickId: true });

    const { lead: matched, matchedOn } = await findMergeableLead({
      mobile: "",
      rfid: RFID_MATCHED,
      assignedUserId: null,
    });
    assert.ok(matched?._id, "findMergeableLead did not match the provisional lead by rfid");
    assert.strictEqual(matchedOn, "rfid", `expected matchedOn "rfid", got "${matchedOn}"`);

    const mergedAt = new Date();
    const result = await reportWhatsAppMapped(matched._id, {
      context: "test_harness",
      mergedAt,
    });
    assert.strictEqual(result.queued, true, `not queued: ${result.reason || result.error}`);

    const rows = await queueRowsFor(provisional._id);
    assert.strictEqual(rows.length, 1, `expected 1 queue row, found ${rows.length}`);
    assert.strictEqual(Number(rows[0].value), 0, `expected value 0, got ${rows[0].value}`);
    assert.strictEqual(rows[0].currency, "INR");
    assert.strictEqual(rows[0].actionId, "7722847400", "wrong conversion action id");

    // The merge time, not the click time. Three days apart, so a regression that
    // reached for the click cannot slip through on clock skew.
    const delta = Math.abs(new Date(rows[0].conversionAt).getTime() - mergedAt.getTime());
    assert.ok(delta < 5000, `conversionAt is ${delta}ms from the merge time`);
    assert.ok(
      new Date(rows[0].conversionAt).getTime() - CLICK_AT.getTime() > 24 * 60 * 60 * 1000,
      "conversionAt was taken from the original click, not the merge",
    );

    const stored = await CrmLead.findById(provisional._id).lean();
    assert.ok(stored.whatsappMappedAt, "whatsappMappedAt was not stamped");

    // Everything above has been asserted, so the row's job is done. Delete it
    // here rather than in the run-level cleanup: the drain claims due rows on a
    // one-minute cron, and a fixture left sitting in the queue for the rest of
    // the run is a fixture the cron will happily upload to Google.
    await ConversionUploadQueue.deleteMany({ leadId: provisional._id });
  });

  // -------------------------------------------------------------- 2
  await test("second manual add re-matching the same lead queues nothing", async () => {
    const lead = await CrmLead.findOne({ rfid: RFID_MATCHED }).lean();
    assert.ok(lead?.whatsappMappedAt, "test 1 did not leave a merge stamp to guard against");

    const result = await reportWhatsAppMapped(lead._id, {
      context: "test_harness_repeat",
      mergedAt: new Date(),
    });

    assert.strictEqual(result.queued, false, "a second conversion was queued");
    assert.strictEqual(result.reason, "already_sent", `expected already_sent, got ${result.reason}`);
    // The guard must hold on the merge stamp alone, with no queue row present —
    // that is the real deploy-window case, where the drain has already taken the
    // first row away but the lead has not been marked sent yet.
    const after = (await queueRowsFor(lead._id)).length;
    assert.strictEqual(after, 0, `a re-fire created ${after} queue row(s)`);
  });

  // -------------------------------------------------------------- 3
  await test("unmatched rfid queues nothing and is logged", async () => {
    const { lead: matched, matchedOn } = await findMergeableLead({
      mobile: "",
      rfid: RFID_UNMATCHED,
      assignedUserId: null,
    });
    assert.strictEqual(matched, null, "an rfid that matches nothing returned a lead");
    assert.strictEqual(matchedOn, "", `expected empty matchedOn, got "${matchedOn}"`);

    const warnings = [];
    const originalWarn = console.warn;
    console.warn = (...args) =>
      warnings.push(
        args
          .map((arg) => (typeof arg === "object" && arg !== null ? JSON.stringify(arg) : String(arg)))
          .join(" "),
      );
    try {
      const logged = logWhatsAppRfidJoinFailure(RFID_UNMATCHED, { context: "test_harness" });
      assert.strictEqual(logged.logged, true);
      assert.strictEqual(logged.reason, "whatsapp_lead_created_no_rfid_match");
    } finally {
      console.warn = originalWarn;
    }

    assert.ok(
      warnings.some((line) => line.includes("whatsapp_lead_created_no_rfid_match")),
      "the failed join produced no log line",
    );
    assert.ok(
      warnings.some((line) => line.includes(RFID_UNMATCHED)),
      "the log line did not carry the attempted rfid",
    );

    // No lead exists for this rfid, so the only queue rows that can exist are
    // the ones earlier tests created deliberately.
    const rows = await ConversionUploadQueue.countDocuments({
      conversionKind: CONVERSION_KIND.WHATSAPP_MAPPED,
      leadId: { $in: createdLeadIds },
    });
    assert.strictEqual(rows, 0, `an unmatched rfid produced ${rows} queue row(s)`);
  });

  // -------------------------------------------------------------- 4
  await test("matched lead with no click id skips as no_click_id and queues nothing", async () => {
    const provisional = await createProvisionalLead({ rfid: RFID_NOCLICK, withClickId: false });

    // Prove the fallback chain really is exhausted: no VisitorEvent for this
    // rfid or session either, so the skip is the resolver's verdict and not a
    // shortcut taken before it ran.
    const events = await VisitorEvent.countDocuments({
      $or: [{ rfid: RFID_NOCLICK }, { sessionId: `${RUN}-session-${RFID_NOCLICK}` }],
    });
    assert.strictEqual(events, 0, "the fixture unexpectedly has a VisitorEvent");

    const { lead: matched, matchedOn } = await findMergeableLead({
      mobile: "",
      rfid: RFID_NOCLICK,
      assignedUserId: null,
    });
    assert.strictEqual(matchedOn, "rfid", "fixture did not match by rfid");

    const result = await reportWhatsAppMapped(matched._id, {
      context: "test_harness_noclick",
      mergedAt: new Date(),
    });

    assert.strictEqual(result.skipped, true, "expected a skip");
    assert.strictEqual(result.reason, "no_click_id", `expected no_click_id, got ${result.reason}`);

    const stored = await CrmLead.findById(provisional._id).lean();
    assert.strictEqual(stored.whatsappMappedSkipReason, "no_click_id", "skip reason not persisted");
    assert.ok(stored.whatsappMappedLastAttemptAt, "attempt timestamp not persisted");
    assert.strictEqual(stored.whatsappMappedAttempts, 1, "attempt counter not incremented");
    assert.strictEqual(
      stored.whatsappMappedAt,
      null,
      "a skipped merge stamped whatsappMappedAt, which would block a later legitimate retry",
    );

    const rows = await queueRowsFor(provisional._id);
    assert.strictEqual(rows.length, 0, "a lead with no click id was queued");
  });

  // -------------------------------------------------------------- 5
  await test("mobile match is not an rfid join and fires nothing", async () => {
    const mobile = normalizePhone("9" + String(Date.now()).slice(-9));
    const lead = await CrmLead.create({
      source: "whatsapp",
      sourceRefId: `${RUN}-mobile`,
      rfid: `${RUN}-mobile-rfid`,
      mobile,
      name: "Mobile Match Fixture",
      gclid: GCLID,
      isProvisional: false,
    });
    createdLeadIds.push(lead._id);

    const { matchedOn } = await findMergeableLead({ mobile, rfid: "", assignedUserId: null });
    assert.strictEqual(matchedOn, "mobile", `expected a mobile match, got "${matchedOn}"`);

    // The route only calls reportWhatsAppMapped when matchedOn === "rfid", so
    // this asserts the gate rather than the reporter.
    assert.notStrictEqual(matchedOn, "rfid", "a mobile match would have triggered the conversion");
    const rows = await queueRowsFor(lead._id);
    assert.strictEqual(rows.length, 0, "a mobile match produced a queue row");
  });

  // ------------------------------------------------------------- cleanup
  const removedQueue = await ConversionUploadQueue.deleteMany({ leadId: { $in: createdLeadIds } });
  const removedLeads = await CrmLead.deleteMany({ _id: { $in: createdLeadIds } });
  console.log(
    `\ncleanup: ${removedLeads.deletedCount} leads, ${removedQueue.deletedCount} queue rows removed`,
  );

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch(async (error) => {
  console.error("harness failed:", error?.message || error);
  console.error(error?.stack);
  try {
    await ConversionUploadQueue.deleteMany({ leadId: { $in: createdLeadIds } });
    await CrmLead.deleteMany({ _id: { $in: createdLeadIds } });
  } catch {
    // Cleanup is best effort; the run id makes any leftovers findable.
  }
  process.exit(1);
});
