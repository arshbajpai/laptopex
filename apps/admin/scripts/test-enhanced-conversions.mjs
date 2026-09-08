/**
 * Asserts that Enhanced Conversions were added without changing what a
 * click-id conversion sends.
 *
 * The whole risk of this change is regression, not the new feature: conversions
 * are uploading correctly today, and a lead that carries a gclid must produce
 * the exact same request body it produced before userIdentifiers existed. Case 1
 * is that assertion, spelled out field by field rather than by snapshot, so a
 * failure names the field that moved.
 *
 * Run from apps/admin:
 *   node --import ./scripts/test-alias-loader.mjs scripts/test-enhanced-conversions.mjs
 *
 * No database and no network - buildIngestRequestBody is pure.
 */
import assert from "node:assert";

const { buildIngestRequestBody } = await import("@/utils/googleAdsConversion");
const { buildUserIdentifiers, hashPhone, hashEmail } = await import("@/utils/identifierHashing");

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

const LEAD = {
  _id: { toString: () => "6a9024eb85647691a305cc02" },
  mobile: "919876543210",
  email: "buyer@example.com",
  clientType: "individual",
  source: "form",
  location: { city: "Bangalore" },
};

const BASE = {
  lead: LEAD,
  conversionDateTime: new Date("2026-08-29T08:45:28.634Z"),
  customerId: "8653181901",
  managerCustomerId: "1234567890",
  actionId: "7715458957",
  kind: "potential_lead",
  snapshot: {
    value: 500,
    currency: "INR",
    customVariables: [
      { variable: "client_type", value: "individual" },
      { variable: "lead_source", value: "form" },
      { variable: "city", value: "bangalore" },
    ],
  },
};

const CLICK = { type: "gclid", value: "Cj0KCQjw_TEST" };

console.log("\nEnhanced Conversions - request body\n");

test("1. click id + NO consent sends exactly what it always sent", () => {
  const body = buildIngestRequestBody({ ...BASE, clickId: CLICK, userIdentifiers: [], consentGranted: false });
  const event = body.events[0];

  assert.deepStrictEqual(event.adIdentifiers, { gclid: "Cj0KCQjw_TEST" }, "adIdentifiers changed");
  assert.ok(!("userIdentifiers" in event), "userIdentifiers must be absent without consent");
  assert.ok(!("consent" in event), "consent must be absent without consent");

  // The full field set, so an added key is caught rather than tolerated.
  assert.deepStrictEqual(
    Object.keys(event).sort(),
    ["adIdentifiers", "conversionValue", "currency", "customVariables", "eventSource", "eventTimestamp", "transactionId"],
    "the event gained or lost a field",
  );
  assert.strictEqual(event.conversionValue, 500);
  assert.strictEqual(event.currency, "INR");
  assert.strictEqual(event.transactionId, "6a9024eb85647691a305cc02");
  assert.strictEqual(event.eventTimestamp, "2026-08-29T14:15:28+05:30");
});

test("2. click id + consent sends BOTH identifier kinds", () => {
  const identifiers = buildUserIdentifiers(LEAD);
  const body = buildIngestRequestBody({ ...BASE, clickId: CLICK, userIdentifiers: identifiers, consentGranted: true });
  const event = body.events[0];

  assert.deepStrictEqual(event.adIdentifiers, { gclid: "Cj0KCQjw_TEST" }, "click id must survive");
  // Event.userData.userIdentifiers[], with the Data Manager API's own field
  // names. An earlier version sent a flat `userIdentifiers` with the Google Ads
  // API's names and every upload was rejected with "Unknown name
  // userIdentifiers at events[0]". These assertions are that bug's tombstone.
  assert.ok(event.userData, "identifiers must be nested under userData");
  assert.ok(!("userIdentifiers" in event), "userIdentifiers must NOT be a top-level event field");
  assert.strictEqual(event.userData.userIdentifiers.length, 2);
  assert.strictEqual(event.userData.userIdentifiers[0].phoneNumber, hashPhone("919876543210"));
  assert.strictEqual(event.userData.userIdentifiers[1].emailAddress, hashEmail("buyer@example.com"));
  assert.deepStrictEqual(event.consent, {
    adUserData: "CONSENT_GRANTED",
    adPersonalization: "CONSENT_GRANTED",
  });
});

test("3. no click id + consent sends userIdentifiers and NO adIdentifiers", () => {
  const body = buildIngestRequestBody({
    ...BASE,
    clickId: null,
    userIdentifiers: buildUserIdentifiers(LEAD),
    consentGranted: true,
  });
  const event = body.events[0];

  assert.ok(!("adIdentifiers" in event), "adIdentifiers must be omitted, not sent empty");
  assert.strictEqual(event.userData.userIdentifiers.length, 2);
  assert.ok(event.consent, "consent must accompany user identifiers");
});

test("4. identifiers present but consent false sends neither", () => {
  const body = buildIngestRequestBody({
    ...BASE,
    clickId: CLICK,
    userIdentifiers: buildUserIdentifiers(LEAD),
    consentGranted: false,
  });
  const event = body.events[0];
  assert.ok(!("userData" in event), "consent false must veto the identifiers");
  assert.ok(!("consent" in event));
});

test("5. no raw contact detail appears anywhere in the payload", () => {
  const body = buildIngestRequestBody({
    ...BASE,
    clickId: CLICK,
    userIdentifiers: buildUserIdentifiers(LEAD),
    consentGranted: true,
  });
  const serialized = JSON.stringify(body);
  assert.ok(!serialized.includes("9876543210"), "raw phone number leaked into the payload");
  assert.ok(!serialized.includes("buyer@example.com"), "raw email leaked into the payload");
});

test("6. event field names match the Data Manager API contract", () => {
  // Every name here comes from https://datamanager.googleapis.com/$discovery/rest?version=v1
  // (schemas Event, UserData, UserIdentifier, Consent). The API rejects the
  // whole request on an unknown field, so a rename is a total outage for these
  // uploads, not a degraded one.
  const body = buildIngestRequestBody({
    ...BASE,
    clickId: null,
    userIdentifiers: buildUserIdentifiers(LEAD),
    consentGranted: true,
  });
  const event = body.events[0];
  assert.ok(Array.isArray(event.userData.userIdentifiers));
  const keys = event.userData.userIdentifiers.flatMap((i) => Object.keys(i)).sort();
  assert.deepStrictEqual(keys, ["emailAddress", "phoneNumber"]);
  assert.deepStrictEqual(Object.keys(event.consent).sort(), ["adPersonalization", "adUserData"]);
  assert.ok(["CONSENT_GRANTED", "CONSENT_DENIED", "CONSENT_STATUS_UNSPECIFIED"].includes(event.consent.adUserData));
});

test("7. empty identifier fields are stripped, never sent blank", () => {
  // Mongoose returns a stored snapshot with every schema field present, so a
  // phone-only row reads back as { phoneNumber: "<hash>", emailAddress: "" }.
  // Sending that puts an empty string where Google expects a SHA-256 digest.
  const body = buildIngestRequestBody({
    ...BASE,
    clickId: null,
    consentGranted: true,
    snapshot: {
      ...BASE.snapshot,
      adUserDataConsent: "granted",
      userIdentifiers: [
        { phoneNumber: "a".repeat(64), emailAddress: "" },
        { phoneNumber: "", emailAddress: "b".repeat(64) },
        { phoneNumber: "", emailAddress: "" },
      ],
    },
    userIdentifiers: [
      { phoneNumber: "a".repeat(64) },
      { emailAddress: "b".repeat(64) },
    ],
  });
  const ids = body.events[0].userData.userIdentifiers;
  assert.strictEqual(ids.length, 2, "the all-empty identifier must be dropped");
  assert.deepStrictEqual(Object.keys(ids[0]), ["phoneNumber"]);
  assert.deepStrictEqual(Object.keys(ids[1]), ["emailAddress"]);
  const serialized = JSON.stringify(body);
  assert.ok(!/:\s*""/.test(serialized), "no empty-string value may appear anywhere in the payload");
});

test("8. custom variables are sent as numeric ids, not names", () => {
  // Google's own contract calls CustomVariable.variable "the name of the custom
  // variable", but sending a name returns "String is not a valid number." on
  // every ingest and the variable never arrives. Established empirically by
  // scripts/probe-custom-variable-shape.mjs. This pins the shape that produced
  // zero warnings.
  const body = buildIngestRequestBody({ ...BASE, clickId: CLICK, userIdentifiers: [], consentGranted: false });
  const vars = body.events[0].customVariables;
  assert.strictEqual(vars.length, 3);
  vars.forEach((v) => {
    assert.ok(/^\d+$/.test(v.variable), `variable must be a numeric id, got "${v.variable}"`);
    assert.ok(v.value, "value must not be empty");
  });
  assert.deepStrictEqual(
    vars.map((v) => v.variable),
    ["27493833", "27366760", "27493836"],
    "client_type, lead_source, city ids",
  );
});

test("9. an unmapped variable is dropped, the conversion still goes", () => {
  // Fail-open. A reporting dimension is worth less than the conversion.
  const body = buildIngestRequestBody({
    ...BASE,
    clickId: CLICK,
    userIdentifiers: [],
    consentGranted: false,
    snapshot: {
      ...BASE.snapshot,
      customVariables: [
        { variable: "client_type", value: "corporate" },
        { variable: "a_variable_nobody_configured", value: "x" },
        { variable: "city", value: "delhi" },
      ],
    },
  });
  const event = body.events[0];
  assert.strictEqual(event.customVariables.length, 2, "the unmapped one is dropped");
  assert.deepStrictEqual(event.customVariables.map((v) => v.variable), ["27493833", "27493836"]);
  assert.strictEqual(event.conversionValue, 500, "the conversion itself is unaffected");
  assert.ok(event.adIdentifiers.gclid, "and still carries its click id");
});

test("10. an empty value is dropped rather than sent blank", () => {
  const body = buildIngestRequestBody({
    ...BASE,
    clickId: CLICK,
    userIdentifiers: [],
    consentGranted: false,
    snapshot: {
      ...BASE.snapshot,
      customVariables: [
        { variable: "client_type", value: "corporate" },
        { variable: "city", value: "" },
        { variable: "lead_source", value: "   " },
      ],
    },
  });
  const event = body.events[0];
  assert.strictEqual(event.customVariables.length, 1);
  assert.strictEqual(event.customVariables[0].variable, "27493833");
  assert.ok(!/:\s*""/.test(JSON.stringify(body)), "no empty-string value anywhere in the payload");
});

test("11. every variable unmapped means no customVariables key at all", () => {
  const body = buildIngestRequestBody({
    ...BASE,
    clickId: CLICK,
    userIdentifiers: [],
    consentGranted: false,
    snapshot: { ...BASE.snapshot, customVariables: [{ variable: "nope", value: "x" }] },
  });
  const event = body.events[0];
  assert.ok(!("customVariables" in event), "an empty array must not be sent");
  assert.strictEqual(event.conversionValue, 500, "the conversion still goes");
});

test("12. destinations block is untouched", () => {
  const body = buildIngestRequestBody({ ...BASE, clickId: CLICK, userIdentifiers: [], consentGranted: false });
  assert.deepStrictEqual(body.destinations, [
    {
      loginAccount: { accountType: "GOOGLE_ADS", accountId: "1234567890" },
      operatingAccount: { accountType: "GOOGLE_ADS", accountId: "8653181901" },
      productDestinationId: "7715458957",
    },
  ]);
});

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
