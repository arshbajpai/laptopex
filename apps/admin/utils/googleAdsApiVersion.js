/**
 * One definition of the Google Ads API version, for every caller.
 *
 * This exists because the version was previously hardcoded at the call site and
 * silently went stale: v21 was sunset on 5 August 2026 and every request after
 * that returned UNSUPPORTED_VERSION. Nothing about the credentials changed, so
 * the failure looked like an auth problem and wasted a diagnosis cycle.
 *
 * v25 released 22 July 2026 and is supported into roughly July 2027. v22 is
 * deliberately NOT the target - it sunsets October 2026, which would mean
 * repeating this migration two months from now. v23 (Feb 2027) and v24 (May
 * 2027) are intermediate.
 *
 * This ONLY affects Google Ads API calls (currently just the conversion custom
 * variable pre-flight). The Data Manager API is a separate API pinned at v1;
 * conversion uploads are unaffected by anything in this file.
 *
 * Duplicated verbatim in apps/frontend/utils/googleAdsApiVersion.js - see
 * reports/FOLLOW-UP-shared-attribution-module.md.
 */

export const GOOGLE_ADS_API_HOST = "https://googleads.googleapis.com";

/** Bump this, not the call sites. */
export const DEFAULT_GOOGLE_ADS_API_VERSION = "v25";

/**
 * Versions known to be past their sunset date. Requests to these are refused
 * locally instead of being sent and coming back as UNSUPPORTED_VERSION, so the
 * error names the real cause.
 */
const SUNSET_GOOGLE_ADS_API_VERSIONS = new Set([
  "v13", "v14", "v15", "v16", "v17", "v18", "v19", "v20", "v21",
]);

/** Distinct from every other failure code so the two never read alike. */
export const GOOGLE_ADS_VERSION_ERROR_CODE = "google_ads_api_version_blocked";

function normalize(value) {
  return String(value == null ? "" : value).trim().toLowerCase();
}

export function resolveGoogleAdsApiVersion() {
  return normalize(process.env.GOOGLE_ADS_API_VERSION) || DEFAULT_GOOGLE_ADS_API_VERSION;
}

/**
 * Checked before any Google Ads API request. Returns a result rather than
 * throwing - a dead version must not take down the conversion path, which runs
 * on the Data Manager API and does not care about this at all.
 */
export function checkGoogleAdsApiVersion(version = resolveGoogleAdsApiVersion()) {
  const normalized = normalize(version);

  if (!/^v\d+$/.test(normalized)) {
    return {
      ok: false,
      version: normalized,
      code: GOOGLE_ADS_VERSION_ERROR_CODE,
      reason: "malformed_version",
      message:
        `GOOGLE_ADS_API_VERSION is "${version}", which is not a version string like "v25". ` +
        `Google Ads API calls are disabled until this is corrected.`,
    };
  }

  if (SUNSET_GOOGLE_ADS_API_VERSIONS.has(normalized)) {
    return {
      ok: false,
      version: normalized,
      code: GOOGLE_ADS_VERSION_ERROR_CODE,
      reason: "sunset_version",
      message:
        `Google Ads API ${normalized} is past its sunset date and is blocked by Google. ` +
        `Set GOOGLE_ADS_API_VERSION to ${DEFAULT_GOOGLE_ADS_API_VERSION} (or remove it to use the default). ` +
        `This is NOT a credential or custom-variable problem.`,
    };
  }

  return { ok: true, version: normalized, code: "", reason: "", message: "" };
}

export function buildGoogleAdsSearchStreamUrl(customerId, version = resolveGoogleAdsApiVersion()) {
  return `${GOOGLE_ADS_API_HOST}/${normalize(version)}/customers/${customerId}/googleAds:searchStream`;
}
