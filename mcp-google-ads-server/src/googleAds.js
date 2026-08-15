// Thin Google Ads API client: GAQL reads (runGaql) and mutates (runMutate).
// Mirrors the auth pattern in apps/admin/utils/googleAdsConversion.js:
// OAuth refresh-token grant + login-customer-id header set to the MCC.
//
// runGaql is read-only. runMutate CAN change live account state and spend real
// money — it is deliberately NOT called by anything except writeTools.js, which
// enforces the budget ceiling and writes the audit record first.

// Single source of truth for the API version - every tool in tools.js goes
// through runGaql() below, so there is exactly one place to bump.
//
// v21 passed its sunset date on 5 August 2026. It still answers today, but it
// is past end-of-life and will start returning UNSUPPORTED_VERSION without
// further notice. v25 released 22 July 2026 and is supported into ~July 2027.
// Deliberately NOT v22 - that sunsets October 2026, two months out.
const API_VERSION = process.env.GOOGLE_ADS_API_VERSION || "v25";
const OAUTH_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";

function req(name) {
  const value = (process.env[name] || "").trim();
  if (!value) throw new Error(`Missing required env var: ${name}`);
  return value;
}

let cachedToken = null;
let cachedTokenExpiry = 0;

// Access tokens live ~1h; cache and refresh a minute early.
async function getAccessToken() {
  const now = Date.now();
  if (cachedToken && now < cachedTokenExpiry - 60_000) return cachedToken;

  const response = await fetch(OAUTH_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: req("GOOGLE_ADS_CLIENT_ID"),
      client_secret: req("GOOGLE_ADS_CLIENT_SECRET"),
      refresh_token: req("GOOGLE_ADS_REFRESH_TOKEN"),
      grant_type: "refresh_token",
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data?.access_token) {
    throw new Error(
      data?.error_description || data?.error || "Failed to obtain Google OAuth access token.",
    );
  }
  cachedToken = data.access_token;
  cachedTokenExpiry = now + (Number(data.expires_in) || 3600) * 1000;
  return cachedToken;
}

// One POST against the operating customer, with the auth headers every Google
// Ads call in this hierarchy needs. login-customer-id is the MCC (manager)
// account, exactly as the offline-conversion integration requires.
// Returns the parsed body; callers shape it (searchStream returns an array of
// batches, mutate returns a single object).
async function postToGoogleAds(endpoint, payload) {
  const customerId = req("GOOGLE_ADS_CUSTOMER_ID");
  const managerCustomerId = req("GOOGLE_ADS_MANAGER_CUSTOMER_ID");
  const developerToken = req("GOOGLE_ADS_DEVELOPER_TOKEN");
  const accessToken = await getAccessToken();

  const url = `https://googleads.googleapis.com/${API_VERSION}/customers/${customerId}/${endpoint}`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "developer-token": developerToken,
      "login-customer-id": managerCustomerId,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const raw = await response.text();
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new Error(`Google Ads API returned non-JSON (HTTP ${response.status}): ${raw.slice(0, 500)}`);
  }

  if (!response.ok) {
    // Errors come back as an object (or an array whose first item has .error).
    const err = Array.isArray(body) ? body[0]?.error : body?.error;
    const message = err?.message || err?.status || `Google Ads API error (HTTP ${response.status})`;
    const detail = err?.details ? ` :: ${JSON.stringify(err.details).slice(0, 800)}` : "";
    throw new Error(`${message}${detail}`);
  }

  return body;
}

// Runs a GAQL query via searchStream and returns a flat array of result rows.
export async function runGaql(query) {
  const body = await postToGoogleAds("googleAds:searchStream", { query });
  // searchStream yields an array of batches; each batch has a `results` array.
  const batches = Array.isArray(body) ? body : [body];
  return batches.flatMap((b) => b?.results || []);
}

// Runs a mutate against one service, e.g. "campaigns" or "campaignBudgets".
//
// validateOnly asks Google to run the full server-side validation and then
// throw the request away. It is the dry run every write tool offers: identical
// error surface, zero state change, and it still costs an API operation.
//
// partialFailure stays false on purpose. For campaign building, half-applied
// operations are worse than a clean failure — an ad group with three of five
// keywords looks successful and silently is not.
export async function runMutate(service, operations, { validateOnly = false } = {}) {
  const body = await postToGoogleAds(`${service}:mutate`, {
    operations,
    validateOnly,
    partialFailure: false,
  });
  return {
    validate_only: validateOnly,
    // Google returns no resourceNames for a validateOnly call — nothing was made.
    results: (body?.results || []).map((r) => r?.resourceName).filter(Boolean),
    raw: body,
  };
}

// Getter for customerId: ES module imports are evaluated before server.js runs
// dotenv.config(), so reading process.env eagerly here would capture undefined.
export const config = {
  apiVersion: API_VERSION,
  get customerId() {
    return (process.env.GOOGLE_ADS_CUSTOMER_ID || "").trim();
  },
  // Writes stay off unless explicitly switched on. Deploying this code must not
  // by itself expose mutate tools on a publicly reachable MCP endpoint.
  get writesEnabled() {
    return (process.env.GOOGLE_ADS_ENABLE_WRITES || "").trim().toLowerCase() === "true";
  },
  // Hard ceilings, in account currency (INR). Any create/update above these is
  // rejected here and never reaches Google.
  get maxDailyBudget() {
    return Number(process.env.GOOGLE_ADS_MAX_DAILY_BUDGET || 5000);
  },
  get maxCpcBid() {
    return Number(process.env.GOOGLE_ADS_MAX_CPC_BID || 500);
  },
};

// ---- helpers shared by tools ----
export const micros = (v) => (v === undefined || v === null ? null : Number(v) / 1_000_000);
export const num = (v) => (v === undefined || v === null ? null : Number(v));
// int64 fields go over REST as strings; rounding avoids float dust like 199999999.
export const toMicros = (amount) => String(Math.round(Number(amount) * 1_000_000));
export const resourceName = (collection, ...ids) =>
  `customers/${config.customerId}/${collection}/${ids.join("~")}`;
