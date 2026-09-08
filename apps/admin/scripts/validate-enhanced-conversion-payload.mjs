/**
 * Sends one real Enhanced Conversions payload to Google with validateOnly.
 *
 * The Data Manager API rejects an entire request on any malformed field, and
 * the message it returns is often just "There was a problem with the request."
 * with no field path. Two rounds of staged uploads were burnt discovering
 * field names that way, one lead at a time, through a cron and a queue.
 *
 * validateOnly: true runs the same validation and returns the same errors
 * without ingesting anything, so the payload can be proved correct before a
 * single conversion is written. Use this before every batch that changes the
 * shape of what is sent.
 *
 * Run from apps/admin:
 *   node --import ./scripts/test-alias-loader.mjs scripts/validate-enhanced-conversion-payload.mjs
 */
import fs from "node:fs";
import path from "node:path";

const appRoot = path.resolve(import.meta.dirname, "..");
fs.readFileSync(path.join(appRoot, ".env.local"), "utf8")
  .split(/\r?\n/)
  .forEach((line) => {
    const t = line.trim();
    if (!t || t.startsWith("#")) return;
    const eq = t.indexOf("=");
    if (eq === -1) return;
    let v = t.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (!(t.slice(0, eq).trim() in process.env)) process.env[t.slice(0, eq).trim()] = v;
  });
process.env.NODE_ENV = "production";

const { buildIngestRequestBody } = await import("@/utils/googleAdsConversion");
const { buildUserIdentifiers } = await import("@/utils/identifierHashing");

const LEAD = {
  _id: { toString: () => "6a79cdad797c4809591aa056" },
  mobile: "919876543210",
  email: "validate-only@example.com",
  clientType: "individual",
  source: "phone_call",
  location: { city: "Bangalore" },
};

async function accessToken() {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_ADS_CLIENT_ID,
      client_secret: process.env.GOOGLE_ADS_CLIENT_SECRET,
      refresh_token: process.env.GOOGLE_ADS_REFRESH_TOKEN,
      grant_type: "refresh_token",
    }),
  });
  const data = await res.json();
  if (!data.access_token) throw new Error(`oauth failed: ${JSON.stringify(data)}`);
  return data.access_token;
}

async function validate(label, body) {
  const token = await accessToken();
  const res = await fetch("https://datamanager.googleapis.com/v1/events:ingest", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ ...body, validateOnly: true }),
  });
  const data = await res.json().catch(() => ({}));
  console.log(`\n--- ${label} ---`);
  console.log(`HTTP ${res.status}`);
  if (res.ok) {
    console.log("ACCEPTED", JSON.stringify(data));
  } else {
    console.log("REJECTED");
    console.log(JSON.stringify(data, null, 2).slice(0, 2500));
  }
  return res.ok;
}

const BASE = {
  lead: LEAD,
  conversionDateTime: new Date("2026-08-29T08:45:28.634Z"),
  customerId: process.env.GOOGLE_ADS_CUSTOMER_ID,
  managerCustomerId: process.env.GOOGLE_ADS_MANAGER_CUSTOMER_ID,
  actionId: "7693471828",
  kind: "sales_qualified",
  snapshot: {
    value: 1000,
    currency: "INR",
    customVariables: [
      { variable: "client_type", value: "individual" },
      { variable: "lead_source", value: "phone_call" },
      { variable: "city", value: "bangalore" },
    ],
  },
};

const identifiers = buildUserIdentifiers(LEAD);
console.log("identifiers built:", JSON.stringify(identifiers));

const withUserData = buildIngestRequestBody({
  ...BASE,
  clickId: null,
  userIdentifiers: identifiers,
  consentGranted: true,
});
console.log("\nrequest body (validateOnly will be added):");
console.log(JSON.stringify(withUserData, null, 2));

const okUserData = await validate("Enhanced Conversions: userData only, no click id", withUserData);

const okClickOnly = await validate(
  "Regression: click id only, no consent (must still be accepted)",
  buildIngestRequestBody({
    ...BASE,
    clickId: { type: "gclid", value: "Cj0KCQjw_VALIDATE_ONLY_TEST" },
    userIdentifiers: [],
    consentGranted: false,
  }),
);

console.log("\n================================");
console.log("userData payload accepted :", okUserData);
console.log("click-id payload accepted :", okClickOnly);
process.exit(okUserData && okClickOnly ? 0 : 1);
