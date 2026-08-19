/**
 * The queue path, end to end, without SQS or a database.
 *
 * Production runs NEXT_PUBLIC_TRACKING_QUEUE_ENABLED=true, so a landing page
 * view travels client -> /api/track -> SQS -> worker -> Mongo, NOT through
 * /api/visitor/track. The per-visit split has to survive all four hops; testing
 * only the direct endpoint would have shipped a change that does nothing live.
 *
 * Each hop's real normalizer is called in order and the final document is
 * asserted, so a field dropped at any hop fails here.
 *
 * Run from apps/frontend:
 *   node --import ./scripts/test-alias-loader.mjs scripts/test-queue-path-attribution.mjs
 */
import assert from "node:assert";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

const { validateAndNormalizeEvent } = await import("@/utils/trackingEventSchema");
const worker = require("./workers/tracking-sqs-worker.cjs");
const compat = require("./workers/tracking-mongo-compat.cjs");

const SEARCH_GCLID = "Cj0_QUEUE_SEARCH_CLICK";
const PMAX_GCLID = "Cj0_QUEUE_PMAX_CLICK";

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`  FAIL  ${name}\n        ${error.message}`);
  }
}

/** Walks one browser payload through every hop and returns the Mongo document. */
function throughQueue(clientPayload) {
  const validated = validateAndNormalizeEvent(clientPayload, {
    ipAddress: "1.2.3.4",
    userAgent: "queue-harness/1.0",
  });
  assert.ok(validated.valid, `schema rejected the event: ${validated.reason}`);

  // SQS is a JSON pipe; round-tripping proves nothing depends on object identity.
  const fromQueue = JSON.parse(JSON.stringify(validated.event));
  const normalized = worker.__testables.normalizeEvent(fromQueue);
  assert.ok(normalized, "worker rejected the event");

  return compat.__testables.normalizeEventDoc(normalized);
}

function clientEvent({ pagePath, carried, visit }) {
  return {
    eventId: `evt-${pagePath}`,
    eventType: "landing_page_view",
    sessionId: "LAPXS-QUEUE-TEST",
    pagePath,
    referrer: carried.referrerUrl || "",
    utm: {
      source: carried.utmSource || "",
      medium: carried.utmMedium || "",
      campaign: carried.utmCampaign || "",
      term: "",
      content: "",
      id: "",
    },
    clickIds: {
      gclid: carried.gclid || "",
      gbraid: "",
      wbraid: "",
      msclkid: "",
      srsltid: "",
      gadCampaignId: carried.gadCampaignId || "",
      gadSource: "",
      adGroupId: "",
    },
    landingPageUrl: carried.landingPageUrl || "",
    visit,
    timestamp: new Date().toISOString(),
    metadata: { rfid: "LAPX-QUEUETEST1" },
  };
}

console.log("\nQueue path (client -> schema -> SQS -> worker -> Mongo doc)\n");

// ------------------------------------------------------------ paid landing
const paidCarried = {
  utmSource: "google",
  utmMedium: "cpc",
  gclid: SEARCH_GCLID,
  gadCampaignId: "22781491160",
  referrerUrl: "https://www.google.com/",
  landingPageUrl: `https://www.laptopex.com/lp/delhi?gclid=${SEARCH_GCLID}`,
};

const visit1 = throughQueue(
  clientEvent({
    pagePath: `/lp/delhi?gclid=${SEARCH_GCLID}`,
    carried: paidCarried,
    visit: { ...paidCarried },
  }),
);

test("visit 1 (Search ad) reads paid", () =>
  assert.strictEqual(visit1.attribution.trafficType, "paid"));
test("visit 1 keeps its own click id", () =>
  assert.strictEqual(visit1.attribution.gclid, SEARCH_GCLID));
test("visit 1 writes the carried block", () =>
  assert.strictEqual(visit1.carried.gclid, SEARCH_GCLID));

// -------------------------------------------------------- organic return
const visit2 = throughQueue(
  clientEvent({
    pagePath: "/refurbished-laptops",
    // The browser still carries the ad click.
    carried: paidCarried,
    visit: {
      referrerUrl: "https://www.google.com/",
      landingPageUrl: "https://www.laptopex.com/refurbished-laptops",
    },
  }),
);

test("visit 2 (organic return) does NOT read paid", () =>
  assert.notStrictEqual(visit2.attribution.trafficType, "paid"));
test("visit 2 claims no click id of its own", () =>
  assert.strictEqual(visit2.attribution.gclid, ""));
test("visit 2 still credits the original ad click", () =>
  assert.strictEqual(visit2.carried.gclid, SEARCH_GCLID));
test("visit 2 keeps its real landing page", () =>
  assert.match(visit2.pagePath, /refurbished-laptops/));

// ------------------------------------------------------ different campaign
const pmaxCarried = {
  gclid: PMAX_GCLID,
  gadCampaignId: "24125608314",
  landingPageUrl: `https://www.laptopex.com/deals?gclid=${PMAX_GCLID}`,
};

const visit3 = throughQueue(
  clientEvent({
    pagePath: `/deals?gclid=${PMAX_GCLID}`,
    carried: pmaxCarried,
    visit: { ...pmaxCarried },
  }),
);

test("visit 3 (different campaign) reads paid", () =>
  assert.strictEqual(visit3.attribution.trafficType, "paid"));
test("visit 3 moves the credit to the newer campaign", () =>
  assert.strictEqual(visit3.carried.gclid, PMAX_GCLID));
test("visit 3 moves the carried campaign id too", () =>
  assert.strictEqual(visit3.carried.campaignId, "24125608314"));

// ---------------------------------------------- older bundle, no visit block
const legacy = throughQueue(
  clientEvent({ pagePath: `/lp/delhi?gclid=${SEARCH_GCLID}`, carried: paidCarried, visit: null }),
);

test("an event with no visit block still classifies (old bundle)", () =>
  assert.strictEqual(legacy.attribution.trafficType, "paid"));
test("an event with no visit block still gets a carried block", () =>
  assert.strictEqual(legacy.carried.gclid, SEARCH_GCLID));

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed > 0 ? 1 : 0);
