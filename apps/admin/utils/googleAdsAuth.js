/**
 * OAuth refresh-token grant for Google's ad APIs.
 *
 * Its own module so the campaign-name sync can get a token without importing
 * googleAdsConversion.js. That module pulls in the models, the conversion queue
 * and adminCrm.js - and since the sync is called FROM adminCrm.js, importing it
 * there would close an import cycle. A token grant has no business dragging the
 * whole conversion pipeline in behind it.
 */
const OAUTH_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";

const trim = (value) => String(value || "").trim();

export async function getGoogleAdsAccessToken() {
  const response = await fetch(OAUTH_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: trim(process.env.GOOGLE_ADS_CLIENT_ID),
      client_secret: trim(process.env.GOOGLE_ADS_CLIENT_SECRET),
      refresh_token: trim(process.env.GOOGLE_ADS_REFRESH_TOKEN),
      grant_type: "refresh_token",
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data?.access_token) {
    throw new Error(
      data?.error_description || data?.error || "Failed to obtain Google OAuth access token.",
    );
  }
  return data.access_token;
}
