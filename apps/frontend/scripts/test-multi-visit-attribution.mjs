/**
 * The multi-visit rules, against the real modules and the real database.
 *
 * Covers the two behaviours the single-visit harness cannot reach:
 *
 *   1. A visitor who arrives on an ad and returns organically still credits the
 *      original click.
 *   2. A visitor who returns through a DIFFERENT campaign credits the newer one.
 *
 * plus the "one sale, one conversion" guard and the per-visit/carried split
 * that the journey reads.
 *
 * Nothing here calls Google. resolveClickId is asserted directly, and the
 * sibling-suppression test seeds a queue row that is already `sent`, so the
 * drain can never claim anything this writes.
 *
 * Everything is deleted again at the end, keyed on unique test RFIDs.
 *
 * Run from apps/frontend:
 *   node --import ./scripts/test-alias-loader.mjs scripts/test-multi-visit-attribution.mjs
 */
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";

// .env.local is loaded by Next at runtime; standalone we load it ourselves.
const envFile = path.resolve(import.meta.dirname, "..", ".env.local");
fs.readFileSync(envFile, "utf8")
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
    if (!(t.slice(0, eq).trim() in process.env)) {
      process.env[t.slice(0, eq).trim()] = v;
    }
  });

const { default: connectToDatabase } = await import("@/lib/mongodb");
const { default: CrmLead } = await import("@/models/CrmLead");
const { default: VisitorEvent } = await import("@/models/VisitorEvent");
const { default: ConversionUploadQueue } = await import("@/models/ConversionUploadQueue");
const { recordVisitorEvent } = await import("@/utils/visitorTrackingServer");
const { upsertProvisionalWhatsappLead } = await import("@/utils/crmLead");
const { resolveClickId } = await import("@/utils/googleAdsConversion");

const SEARCH_GCLID = "Cj0_TEST_HARNESS_SEARCH_CLICK";
const PMAX_GCLID = "Cj0_TEST_HARNESS_PMAX_CLICK";
const SEARCH_CAMPAIGN = "24071276590";
const PMAX_CAMPAIGN = "24099999999";

const stamp = Date.now().toString(36).toUpperCase();
const RFID_ORGANIC = `LAPX-M${stamp}O`;
const RFID_SWITCH = `LAPX-M${stamp}S`;
const RFID_ORDER = `LAPX-M${stamp}D`;
const ORDER_NUMBER = `TEST-ORD-${stamp}`;
const TEST_RFIDS = [RFID_ORGANIC, RFID_SWITCH, RFID_ORDER];

const fakeRequest = {
  headers: new Headers({ "user-agent": "multi-visit-harness/1.0", referer: "" }),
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

/**
 * One landing_page_view, exactly as the browser sends it: `tracking` is the
 * carried block, `visitTracking` is what this visit really carried.
 */
async function landing({ rfid, sessionId, at, pagePath, visit, carried }) {
  const pageUrl = `https://www.laptopex.com${pagePath}`;
  await recordVisitorEvent({
    request: fakeRequest,
    eventType: "landing_page_view",
    payload: {
      rfid,
      sessionId,
      pageUrl,
      pagePath,
      timestamp: at.toISOString(),
      tracking: carried,
      visitTracking: visit,
    },
  });
  // recordVisitorEvent stamps its own eventAt from `timestamp`, but the ordering
  // assertions below depend on it exactly, so it is pinned rather than trusted.
  await VisitorEvent.updateOne({ rfid, sessionId }, { $set: { eventAt: at } });
}

async function cleanup() {
  const leads = await CrmLead.find({ rfid: { $in: TEST_RFIDS } }).select("_id").lean();
  const results = await Promise.all([
    VisitorEvent.deleteMany({ rfid: { $in: TEST_RFIDS } }),
    ConversionUploadQueue.deleteMany({ leadId: { $in: leads.map((item) => item._id) } }),
    CrmLead.deleteMany({ rfid: { $in: TEST_RFIDS } }),
  ]);
  return results.reduce((total, item) => total + (item?.deletedCount || 0), 0);
}

await connectToDatabase();
await cleanup();

console.log("\nMulti-visit attribution - real modules, real database (writes are cleaned up)\n");

const HOUR = 60 * 60 * 1000;
const t0 = new Date(Date.now() - 30 * 24 * HOUR);

try {
  // ------------------------------------------------------------------ objective 1
  await test("1. an organic return visit records organic but still credits the ad click", async () => {
    const paidVisit = {
      utmSource: "google",
      utmMedium: "cpc",
      gclid: SEARCH_GCLID,
      gadCampaignId: SEARCH_CAMPAIGN,
      referrerUrl: "https://www.google.com/",
      landingPageUrl: `https://www.laptopex.com/lp/delhi?gclid=${SEARCH_GCLID}`,
    };
    await landing({
      rfid: RFID_ORGANIC,
      sessionId: `LAPXS-${stamp}-O1`,
      at: new Date(t0.getTime()),
      pagePath: `/lp/delhi?gclid=${SEARCH_GCLID}`,
      visit: paidVisit,
      carried: paidVisit,
    });

    // Two days later, straight from a Google search result. No click id in the
    // URL - only the carried block still knows about the ad.
    await landing({
      rfid: RFID_ORGANIC,
      sessionId: `LAPXS-${stamp}-O2`,
      at: new Date(t0.getTime() + 48 * HOUR),
      pagePath: "/refurbished-laptops",
      visit: {
        referrerUrl: "https://www.google.com/",
        landingPageUrl: "https://www.laptopex.com/refurbished-laptops",
      },
      carried: paidVisit,
    });

    const events = await VisitorEvent.find({ rfid: RFID_ORGANIC }).sort({ eventAt: 1 }).lean();
    assert.strictEqual(events.length, 2, "expected one event per visit");

    assert.strictEqual(events[0].attribution.trafficType, "paid", "visit 1 should read paid");
    assert.strictEqual(
      events[1].attribution.trafficType,
      "organic",
      "visit 2 came from a search result and must not read paid",
    );
    assert.strictEqual(
      events[1].attribution.gclid,
      "",
      "visit 2 carried no click id of its own and must not claim one",
    );
    assert.strictEqual(
      events[1].carried.gclid,
      SEARCH_GCLID,
      "the ad click must survive on the carried block",
    );

    // What the conversion would actually be sent with, if the sale happened now.
    const resolved = await resolveClickId(
      { rfid: RFID_ORGANIC },
      { conversionAt: new Date(t0.getTime() + 72 * HOUR) },
    );
    assert.ok(resolved, "no click id resolved for a visitor who clicked an ad");
    assert.strictEqual(resolved.type, "gclid");
    assert.strictEqual(
      resolved.value,
      SEARCH_GCLID,
      "an organic return must still credit the original ad click",
    );
  });

  // ------------------------------------------------------------------ objective 2
  await test("2. a return through a different campaign credits the newer one", async () => {
    const searchVisit = {
      utmMedium: "cpc",
      gclid: SEARCH_GCLID,
      gadCampaignId: SEARCH_CAMPAIGN,
      landingPageUrl: `https://www.laptopex.com/lp/delhi?gclid=${SEARCH_GCLID}`,
    };
    await landing({
      rfid: RFID_SWITCH,
      sessionId: `LAPXS-${stamp}-S1`,
      at: new Date(t0.getTime()),
      pagePath: `/lp/delhi?gclid=${SEARCH_GCLID}`,
      visit: searchVisit,
      carried: searchVisit,
    });

    const pmaxVisit = {
      gclid: PMAX_GCLID,
      gadCampaignId: PMAX_CAMPAIGN,
      landingPageUrl: `https://www.laptopex.com/deals?gclid=${PMAX_GCLID}`,
    };
    await landing({
      rfid: RFID_SWITCH,
      sessionId: `LAPXS-${stamp}-S2`,
      at: new Date(t0.getTime() + 96 * HOUR),
      pagePath: `/deals?gclid=${PMAX_GCLID}`,
      visit: pmaxVisit,
      // The browser's carried block has already moved to the newer click.
      carried: pmaxVisit,
    });

    const nowSale = await resolveClickId(
      { rfid: RFID_SWITCH },
      { conversionAt: new Date(t0.getTime() + 120 * HOUR) },
    );
    assert.strictEqual(nowSale?.value, PMAX_GCLID, "the newest campaign must get the conversion");

    // A sale that happened BEFORE the second click cannot belong to it.
    const earlierSale = await resolveClickId(
      { rfid: RFID_SWITCH },
      { conversionAt: new Date(t0.getTime() + 24 * HOUR) },
    );
    assert.strictEqual(
      earlierSale?.value,
      SEARCH_GCLID,
      "a conversion must never be credited to a click that happened after it",
    );
  });

  // ------------------------------------------------------------ lead click identity
  await test("3. a later ad click moves the stored lead onto the newer campaign", async () => {
    const first = await upsertProvisionalWhatsappLead({
      rfid: RFID_SWITCH,
      sessionId: `LAPXS-${stamp}-S1`,
      pageUrl: "https://www.laptopex.com/lp/delhi",
      attribution: { gclid: SEARCH_GCLID, gadCampaignId: SEARCH_CAMPAIGN, isPaid: true },
    });
    assert.ok(first?.created, "provisional lead was not created");

    const before = await CrmLead.findOne({ rfid: RFID_SWITCH }).lean();
    assert.strictEqual(before.gclid, SEARCH_GCLID, "first click was not stored");

    // Same visitor clicks a different campaign and taps WhatsApp again.
    await upsertProvisionalWhatsappLead({
      rfid: RFID_SWITCH,
      sessionId: `LAPXS-${stamp}-S2`,
      pageUrl: "https://www.laptopex.com/deals",
      attribution: { gclid: PMAX_GCLID, gadCampaignId: PMAX_CAMPAIGN, isPaid: true },
    });

    const after = await CrmLead.findOne({ rfid: RFID_SWITCH }).lean();
    assert.strictEqual(after.gclid, PMAX_GCLID, "the lead did not move to the newer click");
    assert.strictEqual(after.attribution.gclid, PMAX_GCLID, "attribution block did not move with it");
    assert.strictEqual(
      after.attribution.campaignId,
      PMAX_CAMPAIGN,
      "campaign id was left pointing at the old campaign",
    );
    assert.ok(after.attributionUpdatedAt, "the move was not stamped");
    assert.strictEqual(
      await CrmLead.countDocuments({ rfid: RFID_SWITCH }),
      1,
      "the second click created a duplicate lead",
    );
  });

  await test("4. an organic return leaves the stored click identity alone", async () => {
    const beforeDoc = await CrmLead.findOne({ rfid: RFID_SWITCH }).lean();

    await upsertProvisionalWhatsappLead({
      rfid: RFID_SWITCH,
      sessionId: `LAPXS-${stamp}-S3`,
      pageUrl: "https://www.laptopex.com/contact",
      // Organic: no click id at all.
      attribution: { trafficType: "organic", utmSource: "", isPaid: false },
    });

    const afterDoc = await CrmLead.findOne({ rfid: RFID_SWITCH }).lean();
    assert.strictEqual(
      afterDoc.gclid,
      beforeDoc.gclid,
      "an organic visit must not clear the click id the sale is credited to",
    );
    assert.strictEqual(
      afterDoc.attribution.campaignId,
      beforeDoc.attribution.campaignId,
      "an organic visit must not move the campaign",
    );
  });

  // ------------------------------------------------------------ one sale, one upload
  await test("5. two leads for one order produce one conversion, not two", async () => {
    const { reportSalesQualified } = await import("@/utils/googleAdsConversion");

    const shared = {
      rfid: RFID_ORDER,
      mobile: "919999900002",
      leadStatus: "sales_qualified",
      qualifiedAt: new Date(),
      gclid: SEARCH_GCLID,
      conversion: {
        isConverted: true,
        conversionType: "order",
        orderNumber: ORDER_NUMBER,
        orderValue: 45000,
        convertedAt: new Date(),
      },
    };

    const orderLead = await CrmLead.create({ ...shared, source: "order", sourceRefId: ORDER_NUMBER });
    const formLead = await CrmLead.create({ ...shared, source: "form", sourceRefId: `${ORDER_NUMBER}-F` });

    // Stand in for the order lead's conversion having already been queued and
    // uploaded. `sent` is used deliberately: the drain only ever claims
    // `pending`, so nothing this test writes can reach Google.
    await ConversionUploadQueue.create({
      leadId: orderLead._id,
      conversionKind: "sales_qualified",
      actionId: "7693471828",
      value: 1,
      currency: "INR",
      conversionAt: new Date(),
      status: "sent",
      sentAt: new Date(),
      context: "harness_seed",
    });

    const result = await reportSalesQualified(formLead._id, { context: "harness" });
    assert.strictEqual(
      result?.reason,
      "same_order_already_reported",
      `the second lead for the same order was not suppressed (got ${JSON.stringify(result)})`,
    );

    const rows = await ConversionUploadQueue.countDocuments({
      leadId: { $in: [orderLead._id, formLead._id] },
      conversionKind: "sales_qualified",
    });
    assert.strictEqual(rows, 1, "one order produced more than one queued conversion");
  });

  await test("6. a different order for the same visitor is still reported", async () => {
    const { reportSalesQualified } = await import("@/utils/googleAdsConversion");

    const repeat = await CrmLead.create({
      source: "order",
      sourceRefId: `${ORDER_NUMBER}-REPEAT`,
      rfid: RFID_ORDER,
      mobile: "919999900002",
      leadStatus: "sales_qualified",
      qualifiedAt: new Date(),
      gclid: SEARCH_GCLID,
      conversion: {
        isConverted: true,
        conversionType: "order",
        // A genuinely different purchase by the same customer.
        orderNumber: `${ORDER_NUMBER}-REPEAT`,
        orderValue: 52000,
        convertedAt: new Date(),
      },
    });

    const result = await reportSalesQualified(repeat._id, { context: "harness" });
    assert.notStrictEqual(
      result?.reason,
      "same_order_already_reported",
      "a repeat customer's second purchase was wrongly suppressed",
    );
  });
} finally {
  const deleted = await cleanup();
  console.log(`\n  cleanup: removed ${deleted} test document(s)`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
