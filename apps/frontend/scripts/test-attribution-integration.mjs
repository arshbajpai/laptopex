/**
 * Tier B: assertions 4 and 5 against the real application modules and the real
 * database.
 *
 * These drive the exact server-side code path a form submit and a WhatsApp
 * click take - normalizeCrmTrackingContext -> createCrmLeadEntry /
 * upsertProvisionalWhatsappLead -> the CrmLead model - and read the documents
 * back to prove the click identifier survived. The HTTP layer is deliberately
 * not involved: /api/contact sits behind reCAPTCHA, and adding a bypass to
 * production code to make a test pass would be a worse trade than testing the
 * layer where the bug actually lived.
 *
 * Everything it writes is deleted again at the end, keyed on a unique test RFID.
 *
 * Run via: node --import ./scripts/test-alias-loader.mjs scripts/test-attribution-integration.mjs
 */
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";

// .env.local is loaded by Next at runtime; standalone we load it ourselves.
const envFile = path.resolve(import.meta.dirname, "..", ".env.local");
fs.readFileSync(envFile, "utf8").split(/\r?\n/).forEach((line) => {
  const t = line.trim();
  if (!t || t.startsWith("#")) return;
  const eq = t.indexOf("=");
  if (eq === -1) return;
  let v = t.slice(eq + 1).trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    v = v.slice(1, -1);
  }
  if (!(t.slice(0, eq).trim() in process.env)) {
    process.env[t.slice(0, eq).trim()] = v;
  }
});

const { default: connectToDatabase } = await import("@/lib/mongodb");
const { default: CrmLead } = await import("@/models/CrmLead");
const { normalizeCrmTrackingContext } = await import("@/utils/visitorTrackingServer");
const { createCrmLeadEntry, upsertProvisionalWhatsappLead, findMergeableLead, claimProvisionalLead } =
  await import("@/utils/crmLead");

const GCLID = "Cj0KCQjwg5zTBhCLARIsAP2AFU4Xn_TEST_HARNESS";
const GBRAID = "0AAAAACgksluV98hsrL9vm3iFDhfOI7-Wz";
const CAMPAIGN_ID = "24071276590";
const stamp = Date.now().toString(36).toUpperCase();
const RFID_FORM = `LAPX-T${stamp}F`;
const RFID_WA = `LAPX-T${stamp}W`;
const TEST_MOBILE = "919999900001";
const LANDING_URL =
  `https://www.laptopex.com/lp/second-hand-laptop-delhi/?utm_source=google&utm_medium=g` +
  `&utm_term=second+hand+laptop&utm_campaign=&utm_content=818311913950` +
  `&gad_source=1&gad_campaignid=${CAMPAIGN_ID}&gbraid=${GBRAID}&gclid=${GCLID}`;

// normalizeCrmTrackingContext expects a Request-like object for headers/cookies.
const fakeRequest = {
  headers: new Headers({ "user-agent": "attribution-harness/1.0", referer: "" }),
  cookies: { get: () => undefined },
};

let passed = 0;
let failed = 0;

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

async function cleanup() {
  const result = await CrmLead.deleteMany({ rfid: { $in: [RFID_FORM, RFID_WA] } });
  return result?.deletedCount || 0;
}

await connectToDatabase();
console.log("\nTier B - real modules, real database (writes are cleaned up)\n");

const tracking = normalizeCrmTrackingContext(
  {
    rfid: RFID_FORM,
    sessionId: `LAPXS-${stamp}-HARNESS`,
    pageUrl: LANDING_URL,
    tracking: {
      utmSource: "google",
      utmMedium: "g",
      utmCampaign: "",
      gclid: GCLID,
      gbraid: GBRAID,
      gadCampaignId: CAMPAIGN_ID,
    },
  },
  fakeRequest,
);

await test("4. a form submit on that session produces a lead carrying the gclid", async () => {
  assert.strictEqual(tracking.attribution.gclid, GCLID, "tracking context lost the gclid");

  await createCrmLeadEntry({
    source: "form",
    sourceRefId: `harness-${stamp}`,
    rfid: RFID_FORM,
    gclid: tracking.attribution.gclid,
    sessionId: tracking.sessionId,
    name: "Attribution Harness",
    mobile: "919999900002",
    pageUrl: LANDING_URL,
    attribution: tracking.attribution,
    metadata: { harness: true },
  });

  const stored = await CrmLead.findOne({ rfid: RFID_FORM }).lean();
  assert.ok(stored, "no lead was created");
  assert.strictEqual(stored.gclid, GCLID, "lead.gclid was not persisted");
  assert.strictEqual(stored.attribution.gclid, GCLID, "attribution.gclid was not persisted");
  assert.strictEqual(stored.attribution.gbraid, GBRAID, "attribution.gbraid was not persisted");
  assert.strictEqual(stored.gbraid, GBRAID, "lead.gbraid was not persisted");
  assert.strictEqual(
    stored.attribution.campaignId,
    CAMPAIGN_ID,
    "campaign_id did not resolve from gad_campaignid",
  );
  assert.strictEqual(stored.attribution.isPaid, true, "an ad click was not marked paid");
  assert.strictEqual(stored.attribution.trafficType, "paid");
});

await test("5. a whatsapp click produces a provisional lead, and merging clears the flag", async () => {
  const waTracking = normalizeCrmTrackingContext(
    {
      rfid: RFID_WA,
      sessionId: `LAPXS-${stamp}-WA`,
      pageUrl: LANDING_URL,
      tracking: { gclid: GCLID, gadCampaignId: CAMPAIGN_ID, utmSource: "google", utmMedium: "g" },
    },
    fakeRequest,
  );

  const created = await upsertProvisionalWhatsappLead({
    rfid: RFID_WA,
    sessionId: waTracking.sessionId,
    pageUrl: LANDING_URL,
    attribution: waTracking.attribution,
  });
  assert.ok(created?.created, `provisional lead was not created: ${JSON.stringify(created)}`);

  const provisional = await CrmLead.findOne({ rfid: RFID_WA }).lean();
  assert.ok(provisional, "no provisional lead found");
  assert.strictEqual(provisional.isProvisional, true, "isProvisional flag not set");
  assert.strictEqual(provisional.source, "whatsapp");
  assert.strictEqual(provisional.leadStatus, "not_contacted");
  assert.strictEqual(provisional.mobile, "", "a provisional lead must not have a mobile yet");
  assert.strictEqual(provisional.gclid, GCLID, "provisional lead lost the gclid");
  assert.strictEqual(provisional.attribution.campaignId, CAMPAIGN_ID);

  // A second click for the same visitor must enrich, never duplicate.
  const again = await upsertProvisionalWhatsappLead({
    rfid: RFID_WA,
    sessionId: waTracking.sessionId,
    pageUrl: LANDING_URL,
    attribution: waTracking.attribution,
  });
  assert.ok(!again?.created, "a second click created a duplicate provisional lead");
  assert.strictEqual(await CrmLead.countDocuments({ rfid: RFID_WA }), 1, "duplicate row created");

  // The agent's manual entry finds it by RFID and merges.
  const { lead: mergeable, matchedOn } = await findMergeableLead({ mobile: TEST_MOBILE, rfid: RFID_WA });
  assert.ok(mergeable, "manual entry could not find the provisional lead");
  assert.strictEqual(matchedOn, "rfid");

  await claimProvisionalLead({
    leadId: mergeable._id,
    name: "Harness Customer",
    mobile: TEST_MOBILE,
    leadStatus: "contacted",
    attribution: {},
  });

  const merged = await CrmLead.findById(mergeable._id).lean();
  assert.strictEqual(merged.isProvisional, false, "isProvisional was not cleared after merge");
  assert.strictEqual(merged.mobile, TEST_MOBILE, "mobile was not applied");
  assert.strictEqual(merged.gclid, GCLID, "click-time attribution was lost during the merge");
  assert.strictEqual(
    merged.attribution.campaignId,
    CAMPAIGN_ID,
    "campaign id was lost during the merge",
  );
  assert.strictEqual(await CrmLead.countDocuments({ rfid: RFID_WA }), 1, "merge created a duplicate");
});

const deleted = await cleanup();
console.log(`\n  cleanup: removed ${deleted} test document(s)`);
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
