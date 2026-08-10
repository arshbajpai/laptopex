/**
 * Regression harness for the attribution pipeline.
 *
 * Guards the P0 bug where landing_page_view persisted 0% of gclids while
 * whatsapp_click and form_submit persisted 100%. The loss happened at three
 * layers (client payload -> track schema -> worker), so every layer is asserted
 * separately: a fix at one layer must not be able to mask a regression at
 * another.
 *
 * Tier A (default, no dependencies) covers assertions 1, 2, 3 and 6 against the
 * real transformation code.
 * Tier B (--e2e) covers 4 and 5 against the real application modules and the
 * real database, creating and then deleting its own documents. It needs no
 * server: /api/contact sits behind reCAPTCHA whose secret lives in the
 * database, and weakening captcha in production code to make a test pass is a
 * worse trade than testing the layer the bug was actually in.
 *
 * Usage:
 *   node scripts/test-attribution-pipeline.cjs
 *   node scripts/test-attribution-pipeline.cjs --e2e
 */
const assert = require("assert");
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const {
  classifyTrafficContext,
  normalizeClickIds,
  resolveCampaignId,
} = require("./workers/traffic-classification.cjs");

const E2E = process.argv.includes("--e2e");
const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3006";

// The synthetic click under test: gclid + gbraid + gad_campaignid, utm_campaign
// deliberately EMPTY, which is exactly the NCR auto-tagged shape that used to
// be misclassified as organic.
const GCLID = "Cj0KCQjwg5zTBhCLARIsAP2AFU4Xn_TEST_HARNESS";
const GBRAID = "0AAAAACgksluV98hsrL9vm3iFDhfOI7-Wz";
const CAMPAIGN_ID = "24071276590";
const LANDING_PATH =
  `/lp/second-hand-laptop-delhi/?utm_source=google&utm_medium=g` +
  `&utm_term=second+hand+laptop&utm_campaign=&utm_content=818311913950` +
  `&gad_source=1&gad_campaignid=${CAMPAIGN_ID}&gbraid=${GBRAID}&gclid=${GCLID}`;

let passed = 0;
let failed = 0;
const skipped = [];

function test(name, fn) {
  try {
    const result = fn();
    if (result && typeof result.then === "function") {
      return result.then(
        () => {
          passed += 1;
          console.log(`  PASS  ${name}`);
        },
        (error) => {
          failed += 1;
          console.error(`  FAIL  ${name}\n        ${error.message}`);
        },
      );
    }
    passed += 1;
    console.log(`  PASS  ${name}`);
    return Promise.resolve();
  } catch (error) {
    failed += 1;
    console.error(`  FAIL  ${name}\n        ${error.message}`);
    return Promise.resolve();
  }
}

/** Replays the exact producer -> queue -> writer chain the live site uses. */
function runWorkerChain() {
  const clickIds = normalizeClickIds({}, LANDING_PATH);
  const utm = {
    source: "google",
    medium: "g",
    campaign: "",
    term: "second hand laptop",
    content: "818311913950",
    id: "",
  };
  const campaignId = resolveCampaignId({
    utmId: utm.id,
    utmCampaign: utm.campaign,
    gadCampaignId: clickIds.gadCampaignId,
  });
  const classification = classifyTrafficContext({
    utm,
    clickIds,
    pagePath: LANDING_PATH,
    referrerUrl: "",
  });
  return { clickIds, campaignId, classification };
}

async function tierA() {
  console.log("\nTier A - transformation layers (no dependencies)\n");

  await test("1. landing_page_view carries gclid through every layer", () => {
    // Layer 1: the browser payload must include the click ids.
    const source = fs.readFileSync(
      path.join(__dirname, "..", "utils", "eventTrackerClient.js"),
      "utf8",
    );
    assert.ok(
      /clickIds:\s*{[\s\S]*?gclid:/.test(source),
      "eventTrackerClient.buildEventPayload does not emit clickIds.gclid",
    );

    // Layer 2 + 3: the worker chain must surface it.
    const { clickIds } = runWorkerChain();
    assert.strictEqual(clickIds.gclid, GCLID, "gclid lost in the worker chain");
    assert.strictEqual(clickIds.gbraid, GBRAID, "gbraid lost in the worker chain");
    assert.strictEqual(clickIds.gadCampaignId, CAMPAIGN_ID, "gad_campaignid lost");
  });

  await test("2. the event is classified paid / google_ads", () => {
    const { classification } = runWorkerChain();
    assert.strictEqual(classification.isPaid, true, "click with a gclid was not marked paid");
    assert.strictEqual(classification.channel, "google_ads");
    assert.strictEqual(classification.trafficType, "paid");
  });

  await test("3. campaign_id resolves from gad_campaignid when utm_campaign is empty", () => {
    const { campaignId } = runWorkerChain();
    assert.strictEqual(campaignId, CAMPAIGN_ID);
    // Resolution order must be honoured: utm_id wins over both others.
    assert.strictEqual(
      resolveCampaignId({ utmId: "UTMID", utmCampaign: "CAMP", gadCampaignId: "GAD" }),
      "UTMID",
    );
    assert.strictEqual(
      resolveCampaignId({ utmId: "", utmCampaign: "CAMP", gadCampaignId: "GAD" }),
      "CAMP",
    );
    assert.strictEqual(resolveCampaignId({ utmId: "", utmCampaign: "", gadCampaignId: "GAD" }), "GAD");
  });

  await test("3b. utm_campaign alone never implies paid", () => {
    const classification = classifyTrafficContext({
      utm: { source: "newsletter", medium: "email", campaign: "august_blast" },
      clickIds: {},
      pagePath: "/blog/?utm_campaign=august_blast",
      referrerUrl: "",
    });
    assert.strictEqual(classification.isPaid, false, "utm_campaign alone was treated as paid");
  });

  await test("3c. srsltid with no click id is a free listing, not paid", () => {
    const pagePath = "/p/x/?srsltid=AfmBOoq";
    const classification = classifyTrafficContext({
      utm: {},
      clickIds: normalizeClickIds({}, pagePath),
      pagePath,
      referrerUrl: "",
    });
    assert.strictEqual(classification.isPaid, false);
    assert.strictEqual(classification.channel, "google_free_listing");
  });

  await test("6. offline conversion payload carries click id, qualified_at and value", async () => {
    const mod = await loadConversionModule();
    const qualifiedAt = new Date("2026-08-05T10:30:00+05:30");
    const lead = {
      _id: { toString: () => "test-lead-id" },
      gclid: GCLID,
      qualifiedAt,
      conversion: { orderValue: 42500 },
      createdAt: new Date("2026-08-01T00:00:00+05:30"),
      timeline: [],
    };

    const clickId = mod.pickClickId(lead);
    assert.strictEqual(clickId.type, "gclid");

    const resolved = mod.resolveQualifiedAt(lead);
    assert.strictEqual(resolved.source, "qualifiedAt");
    assert.strictEqual(
      resolved.at.getTime(),
      qualifiedAt.getTime(),
      "conversion time did not come from qualifiedAt",
    );

    const body = mod.buildIngestRequestBody({
      lead,
      clickId,
      conversionDateTime: resolved.at,
      customerId: "8653181901",
      managerCustomerId: "",
      actionId: "7693471828",
    });
    const event = body.events[0];
    assert.strictEqual(event.adIdentifiers.gclid, GCLID);
    // Flat and controlled: the Rs 42,500 order value is deliberately NOT reported.
    assert.strictEqual(event.conversionValue, 1000, "non-corporate SalesQualified must report Rs 1,000");
    assert.notStrictEqual(event.conversionValue, 42500, "orderValue must never reach Google");
    assert.ok(
      event.eventTimestamp.startsWith("2026-08-05T10:30:00"),
      `conversion time wrong: ${event.eventTimestamp}`,
    );
    assert.ok(
      !event.eventTimestamp.startsWith("2026-08-01"),
      "conversion time fell back to createdAt",
    );
  });

  await test("6b. gbraid-only lead is still uploadable", async () => {
    const mod = await loadConversionModule();
    const lead = { gbraid: GBRAID, conversion: { orderValue: 0 } };
    const clickId = mod.pickClickId(lead);
    assert.strictEqual(clickId.type, "gbraid");
    const body = mod.buildIngestRequestBody({
      lead: { ...lead, _id: { toString: () => "x" } },
      clickId,
      conversionDateTime: new Date(),
      customerId: "1",
      managerCustomerId: "",
      actionId: "1",
    });
    assert.strictEqual(body.events[0].adIdentifiers.gbraid, GBRAID);
    assert.ok(!("gclid" in body.events[0].adIdentifiers), "gbraid event must not carry a gclid key");
  });

  await test("6f. conversion value is flat, corporate-aware and never the order value", async () => {
    const mod = await loadConversionModule();
    const base = {
      _id: { toString: () => "x" },
      gclid: GCLID,
      qualifiedAt: new Date("2026-08-05T10:30:00+05:30"),
      // A large real order must never leak into the reported value.
      conversion: { orderValue: 250000 },
    };

    const cases = [
      { clientType: "corporate", kind: mod.CONVERSION_KIND.SALES_QUALIFIED, expected: 5000, mode: "corporate" },
      { clientType: "individual", kind: mod.CONVERSION_KIND.SALES_QUALIFIED, expected: 1000, mode: "standard" },
      { clientType: "reseller", kind: mod.CONVERSION_KIND.SALES_QUALIFIED, expected: 1000, mode: "standard" },
      { clientType: "not_specified", kind: mod.CONVERSION_KIND.SALES_QUALIFIED, expected: 1000, mode: "standard" },
      { clientType: "", kind: mod.CONVERSION_KIND.SALES_QUALIFIED, expected: 1000, mode: "standard" },
      { clientType: "corporate", kind: mod.CONVERSION_KIND.POTENTIAL_LEAD, expected: 2000, mode: "corporate" },
      { clientType: "individual", kind: mod.CONVERSION_KIND.POTENTIAL_LEAD, expected: 500, mode: "standard" },
      { clientType: "", kind: mod.CONVERSION_KIND.POTENTIAL_LEAD, expected: 500, mode: "standard" },
    ];

    for (const item of cases) {
      const lead = { ...base, clientType: item.clientType };
      const event = mod.buildIngestRequestBody({
        lead,
        clickId: mod.pickClickId(lead),
        conversionDateTime: lead.qualifiedAt,
        customerId: "1",
        managerCustomerId: "",
        actionId: "1",
        kind: item.kind,
      }).events[0];

      assert.strictEqual(
        event.conversionValue,
        item.expected,
        `${item.kind} / ${item.clientType || "blank"} must report ${item.expected}`,
      );
      assert.strictEqual(event.currency, "INR");
      assert.notStrictEqual(event.conversionValue, 250000, "orderValue must never be reported");
      assert.strictEqual(mod.resolveConversionValue(lead, item.kind).mode, item.mode);
    }
  });

  await test("6g. every conversion carries client_type, lead_source and a normalised city", async () => {
    const mod = await loadConversionModule();
    const build = (lead) =>
      Object.fromEntries(
        mod
          .buildIngestRequestBody({
            lead,
            clickId: mod.pickClickId(lead),
            conversionDateTime: new Date(),
            customerId: "1",
            managerCustomerId: "",
            actionId: "1",
          })
          .events[0].customVariables.map((item) => [item.variable, item.value]),
      );

    const vars = build({
      _id: { toString: () => "x" },
      gclid: GCLID,
      clientType: "corporate",
      source: "whatsapp",
      location: { city: "Bengaluru" },
    });
    assert.deepStrictEqual(Object.keys(vars).sort(), ["city", "client_type", "lead_source"]);
    assert.strictEqual(vars.client_type, "corporate");
    assert.strictEqual(vars.lead_source, "whatsapp");
    assert.strictEqual(vars.city, "bangalore", "Bengaluru must canonicalise to bangalore");

    // Blank values are still SENT, never omitted - an absent variable and an
    // unknown one are different things in reporting.
    const blank = build({
      _id: { toString: () => "x" },
      gclid: GCLID,
      clientType: "",
      source: "",
      location: { city: "  " },
    });
    assert.strictEqual(blank.city, "unknown");
    assert.strictEqual(blank.client_type, "not_specified");
    assert.strictEqual(blank.lead_source, "unknown");

    // walk_in and manual are real enum values and must pass through unchanged.
    for (const source of ["form", "whatsapp", "order", "phone_call", "walk_in", "manual"]) {
      const out = build({ _id: { toString: () => "x" }, gclid: GCLID, source });
      assert.strictEqual(out.lead_source, source, `${source} must not be collapsed`);
    }
  });

  await test("6h. potential lead uses the press time and refuses a pre-click time", async () => {
    const mod = await loadConversionModule();
    const markedAt = new Date("2026-08-09T15:00:00+05:30");

    const ok = mod.resolvePotentialLeadAt(
      { potentialLeadMarkedAt: markedAt },
      { clickEventAt: new Date("2026-08-01T00:00:00+05:30") },
    );
    assert.strictEqual(ok.source, "potentialLeadMarkedAt");
    assert.strictEqual(ok.at.getTime(), markedAt.getTime());

    // Google rejects a conversion older than its click - refuse, do not send.
    const bad = mod.resolvePotentialLeadAt(
      { potentialLeadMarkedAt: markedAt },
      { clickEventAt: new Date("2026-08-10T00:00:00+05:30") },
    );
    assert.strictEqual(bad.at, null);
    assert.strictEqual(bad.source, "marked_before_click");

    // Never synthesised: no button press means no potential conversion.
    assert.strictEqual(mod.resolvePotentialLeadAt({}).at, null);
  });

  await test("6i. the two conversions are independent and both retraction-identifiable", async () => {
    const mod = await loadConversionModule();
    const lead = {
      _id: { toString: () => "lead-1" },
      gclid: GCLID,
      clientType: "corporate",
      source: "form",
      location: { city: "Gurugram" },
    };
    const build = (kind, actionId) =>
      mod.buildIngestRequestBody({
        lead,
        clickId: mod.pickClickId(lead),
        conversionDateTime: new Date(),
        customerId: "1",
        managerCustomerId: "",
        actionId,
        kind,
      });

    const potential = build(mod.CONVERSION_KIND.POTENTIAL_LEAD, "7715458957");
    const qualified = build(mod.CONVERSION_KIND.SALES_QUALIFIED, "7693471828");

    // Different conversion actions, so both can be live at once for one lead.
    assert.strictEqual(
      potential.destinations[0].productDestinationId,
      "7715458957",
    );
    assert.strictEqual(
      qualified.destinations[0].productDestinationId,
      "7693471828",
    );

    // Same order_id on purpose: no dedup collision across different actions,
    // and (order_id + conversion_action) is exactly what a phase 2 RETRACTION
    // needs to find this row.
    assert.strictEqual(potential.events[0].transactionId, "lead-1");
    assert.strictEqual(qualified.events[0].transactionId, "lead-1");

    assert.strictEqual(potential.events[0].conversionValue, 2000);
    assert.strictEqual(qualified.events[0].conversionValue, 5000);
  });

  await test("6j. city normaliser maps the known spellings and invents nothing", async () => {
    const mod = await loadConversionModule();
    const cases = [
      ["Bengaluru", "bangalore"],
      ["banglore", "bangalore"],
      ["BLR", "bangalore"],
      ["Karnataka", "bangalore"],
      ["Greater Noida", "noida"],
      ["Noida Sector 62", "noida"],
      ["Gurugram", "gurgaon"],
      ["gurgoan", "gurgaon"],
      ["New Delhi", "delhi"],
      ["Pitampura", "delhi"],
      ["Ghazipur", "delhi"],
      ["Navi Mumbai", "mumbai"],
      ["Ghaziabad", "ghaziabad"],
      // NCR district and locality names customers actually type. Confirmed
      // against real lead data before mapping - never guessed.
      ["Gautam Buddha Nagar", "noida"],
      ["Noida extension", "noida"],
      ["G Noida west", "noida"],
      ["Dadri", "noida"],
      ["Badshahpur", "gurgaon"],
      // Every blank-equivalent collapses to unknown; none is ever sent as-is.
      ["not known", "unknown"],
      ["Unknown", "unknown"],
      ["Not known", "unknown"],
      ["", "unknown"],
      // Unknown cities are lowercased and passed through, never guessed into
      // one of the canonical thirteen.
      ["Kolkata", "kolkata"],
      ["Siliguri", "siliguri"],
      // Genuinely ambiguous input is left alone rather than resolved by luck.
      ["Delhi Gurgaon", "delhi gurgaon"],
    ];
    for (const [input, expected] of cases) {
      assert.strictEqual(
        mod.normalizeCityName(input),
        expected,
        `${JSON.stringify(input)} should normalise to ${expected}`,
      );
    }
  });

  await test("6c. qualified_at falls back to timeline before anything else", async () => {
    const mod = await loadConversionModule();
    const statusChangedAt = new Date("2026-08-06T12:00:00+05:30");
    const withTimeline = {
      createdAt: new Date("2026-08-01T00:00:00+05:30"),
      timeline: [
        { actionType: "status_changed", metadata: { to: "sales_qualified" }, createdAt: statusChangedAt },
      ],
    };
    const resolved = mod.resolveQualifiedAt(withTimeline);
    assert.strictEqual(resolved.at.getTime(), statusChangedAt.getTime());
    assert.strictEqual(resolved.source, "timeline");
  });

  await test("6d. generic createdAt fallback is still forbidden", async () => {
    const mod = await loadConversionModule();
    // A lead that DID change status (so createdAt is the form fill, not the
    // qualification) must never resolve to createdAt, even with a click time.
    const formLead = {
      leadStatus: "sales_qualified",
      createdAt: new Date("2026-08-01T00:00:00+05:30"),
      lastStatusUpdatedAt: new Date("2026-08-06T00:00:00+05:30"),
      timeline: [{ actionType: "status_changed", metadata: { to: "contacted" } }],
    };
    const resolved = mod.resolveQualifiedAt(formLead, {
      clickEventAt: new Date("2026-07-31T00:00:00+05:30"),
    });
    assert.strictEqual(resolved.at, null, "createdAt was used for a lead that changed status");
  });

  await test("6e. created-at-at-qualification rule unblocks direct-entry leads", async () => {
    const mod = await loadConversionModule();
    const createdAt = new Date("2026-08-05T12:14:27+05:30");
    const directEntry = {
      leadStatus: "sales_qualified",
      createdAt,
      // Same request writes these milliseconds apart, never exactly equal.
      lastStatusUpdatedAt: new Date(createdAt.getTime() - 3),
      timeline: [{ actionType: "lead_created" }, { actionType: "manual_lead" }],
    };

    const afterClick = mod.resolveQualifiedAt(directEntry, {
      clickEventAt: new Date("2026-08-04T19:35:19+05:30"),
    });
    assert.strictEqual(afterClick.source, "created_at_at_qualification");
    assert.strictEqual(afterClick.at.getTime(), createdAt.getTime());

    // Guard rail: createdAt BEFORE the click must stay blocked.
    const beforeClick = mod.resolveQualifiedAt(directEntry, {
      clickEventAt: new Date("2026-08-06T00:00:00+05:30"),
    });
    assert.strictEqual(
      beforeClick.at,
      null,
      "a conversion time preceding the click must stay blocked",
    );

    // Guard rail: no click time at all means no fallback.
    assert.strictEqual(mod.resolveQualifiedAt(directEntry).at, null);
  });
}

/** googleAdsConversion.js is ESM with @/ aliases; rewrite them to load it standalone. */
let cachedModule = null;
async function loadConversionModule() {
  if (cachedModule) return cachedModule;
  // googleAdsConversion imports resolveLeadCity from cityNormalizer. Every
  // import line is stripped below, so the util is concatenated in ahead of it
  // rather than left as an undefined binding.
  const citySrc = fs.readFileSync(
    path.join(__dirname, "..", "utils", "cityNormalizer.js"),
    "utf8",
  );
  const src = (
    citySrc +
    "\n" +
    fs.readFileSync(path.join(__dirname, "..", "utils", "googleAdsConversion.js"), "utf8")
  )
    // The harness only exercises pure functions, so the DB-bound imports are stubbed.
    .replace(/^import .*?from ".*?";$/gm, "")
    .replace(/^\s*await connectToDatabase\(\);$/gm, "")
    .concat(`
export const __normalizeText = (v) => String(v || "").trim();
`)
    .replace(/normalizeText\(/g, "__nt(")
    .replace(/export const __normalizeText = \(v\) => String\(v \|\| ""\)\.trim\(\);/, "")
    .concat(`
function __nt(v) { return String(v || "").trim(); }
`);
  const tmp = path.join(__dirname, `.harness-conversion-${process.pid}.mjs`);
  fs.writeFileSync(tmp, src, "utf8");
  try {
    cachedModule = await import(`file://${tmp.replace(/\\/g, "/")}`);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
  return cachedModule;
}

/**
 * Assertions 4 and 5 run against the real application modules and the real
 * database, in the frontend app where those modules live. They are not driven
 * over HTTP: /api/contact sits behind reCAPTCHA whose secret lives in the
 * database, and weakening captcha in production code to make a test pass would
 * be a worse trade than testing the layer the bug was actually in.
 */
function tierB() {
  console.log("\nTier B - real modules, real database\n");

  const frontendDir = path.join(__dirname, "..", "..", "frontend");
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      "./scripts/test-alias-loader.mjs",
      "scripts/test-attribution-integration.mjs",
    ],
    { cwd: frontendDir, encoding: "utf8" },
  );

  const output = `${result.stdout || ""}${result.stderr || ""}`
    .split("\n")
    .filter((line) => !/MODULE_TYPELESS|Reparsing|To eliminate|trace-warnings/.test(line))
    .join("\n")
    .trim();

  output.split("\n").forEach((line) => {
    if (line.trim()) console.log(`  ${line.trim()}`);
  });

  const passes = (output.match(/^\s*PASS/gm) || []).length;
  const fails = (output.match(/^\s*FAIL/gm) || []).length;
  passed += passes;
  failed += fails;

  if (result.status !== 0 && fails === 0) {
    failed += 1;
    console.error("  FAIL  Tier B did not complete");
  }
}

(async () => {
  console.log("Attribution pipeline regression harness");
  console.log(`landing URL under test: ${LANDING_PATH}`);

  await tierA();
  if (E2E) {
    tierB();
  } else {
    skipped.push("4 and 5: re-run with --e2e against a dev server");
    console.log("\n  SKIP  Tier B (4, 5) - re-run with --e2e");
  }

  console.log(`\n${passed} passed, ${failed} failed, ${skipped.length} skipped`);
  skipped.forEach((s) => console.log(`  skipped: ${s}`));
  process.exit(failed > 0 ? 1 : 0);
})();
