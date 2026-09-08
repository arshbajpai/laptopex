/**
 * Which custom-variable shape does the Data Manager API actually accept?
 *
 * The published contract and the runtime disagree, so neither is taken on
 * trust. CustomVariable.variable is documented as:
 *
 *   "The name of the custom variable to set. If the variable is not found for
 *    the given destination, it will be ignored."
 *
 * ...yet every ingest returns a warning on that exact field:
 *
 *   "String is not a valid number." at events[0].custom_variables[N].variable
 *
 * All three variables exist on the account and are ENABLED, with names that
 * match what is being sent, so "not found" is not the explanation. This probe
 * sends each candidate shape with validateOnly and prints the warnings, which
 * settles it without writing a conversion.
 *
 * Run from apps/admin:
 *   node --import ./scripts/test-alias-loader.mjs scripts/probe-custom-variable-shape.mjs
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

const CUSTOMER_ID = process.env.GOOGLE_ADS_CUSTOMER_ID;
const MANAGER_ID = process.env.GOOGLE_ADS_MANAGER_CUSTOMER_ID;
const ACTION_ID = "7693471828";

// From: SELECT conversion_custom_variable.id, .name FROM conversion_custom_variable
const IDS = { client_type: "27493833", lead_source: "27366760", city: "27493836" };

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

function body(customVariables) {
  return {
    destinations: [
      {
        loginAccount: { accountType: "GOOGLE_ADS", accountId: MANAGER_ID },
        operatingAccount: { accountType: "GOOGLE_ADS", accountId: CUSTOMER_ID },
        productDestinationId: ACTION_ID,
      },
    ],
    events: [
      {
        eventTimestamp: "2026-08-29T14:15:28+05:30",
        transactionId: "probe-custom-variable-shape",
        conversionValue: 1000,
        currency: "INR",
        eventSource: "WEB",
        adIdentifiers: { gclid: "Cj0KCQjw_PROBE_ONLY" },
        ...(customVariables ? { customVariables } : {}),
      },
    ],
    validateOnly: true,
  };
}

const CASES = [
  ["A. no customVariables at all (baseline)", null],
  [
    "B. variable = NAME (what we send today)",
    [
      { variable: "client_type", value: "individual" },
      { variable: "lead_source", value: "phone_call" },
      { variable: "city", value: "bangalore" },
    ],
  ],
  [
    "C. variable = NUMERIC ID as string",
    [
      { variable: IDS.client_type, value: "individual" },
      { variable: IDS.lead_source, value: "phone_call" },
      { variable: IDS.city, value: "bangalore" },
    ],
  ],
  [
    "D. variable = resource name",
    [{ variable: `customers/${CUSTOMER_ID}/conversionCustomVariables/${IDS.client_type}`, value: "individual" }],
  ],
];

const token = await accessToken();

for (const [label, customVariables] of CASES) {
  const res = await fetch("https://datamanager.googleapis.com/v1/events:ingest", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body(customVariables)),
  });
  const data = await res.json().catch(() => ({}));
  const warnings = data?.fieldWarnings || [];
  console.log(`\n--- ${label} ---`);
  console.log(`HTTP ${res.status}  ${res.ok ? "ACCEPTED" : "REJECTED"}`);
  if (warnings.length === 0) {
    console.log(`  warnings: NONE`);
  } else {
    warnings.forEach((w) => console.log(`  WARN ${w.field}: ${w.description}`));
  }
  if (!res.ok) console.log(JSON.stringify(data?.error?.details || data, null, 2).slice(0, 900));
}

console.log("\nThe shape with no warnings is the one to send.");
