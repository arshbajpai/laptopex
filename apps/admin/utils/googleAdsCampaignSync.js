/**
 * Keeps the googleadscampaigns id -> name lookup in step with the account.
 *
 * Auto-tagged Google traffic sends only a numeric campaign id, so the CRM can
 * show a campaign name only if that id is in the lookup. The lookup used to be
 * seeded from a hand-exported CSV, which meant every new campaign showed up in
 * the CRM as a bare number until somebody remembered to re-export - campaign
 * 24144120641 (Arsh_MaxConversion_160826) sat unnamed on 30 leads that way.
 *
 * So the lookup refreshes itself: enrichCrmLeadsWithCampaignNames calls this
 * when it meets a numeric id it cannot resolve, and one GAQL call re-syncs the
 * whole account. A new campaign is therefore named the first time a lead from
 * it is looked at, with no CSV and nothing to re-run.
 *
 * Two guards, because this sits in a page read path:
 *   - a cooldown, so an id that genuinely has no name (a campaign from another
 *     account, a malformed utm_id) cannot hit Google on every page load
 *   - it never throws. A Google outage must degrade the campaign column to a
 *     bare id, exactly as before, and never break the CRM leads page.
 */
import connectToDatabase from "@/lib/mongodb";
import GoogleAdsCampaign from "@/models/GoogleAdsCampaign";
import {
  buildGoogleAdsSearchStreamUrl,
  checkGoogleAdsApiVersion,
} from "@/utils/googleAdsApiVersion";
import { getGoogleAdsAccessToken } from "@/utils/googleAdsAuth";

// REMOVED and PAUSED campaigns are pulled too. Historical leads reference ids
// that stopped serving long ago, and a report full of bare numbers for last
// year's campaigns is the same problem this module exists to solve.
const CAMPAIGN_QUERY =
  "SELECT campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type " +
  "FROM campaign";

/**
 * A new campaign appears at most a few times a week, and the sync is a fallback
 * for ids the lookup missed - not a freshness requirement. Ten minutes keeps a
 * burst of page loads down to one API call.
 */
const SYNC_COOLDOWN_MS = 10 * 60 * 1000;

let lastAttemptAt = 0;
// Concurrent requests must share one sync, not fire one API call each.
let inFlight = null;

const trim = (value) => String(value || "").trim();

async function fetchCampaigns() {
  const versionCheck = checkGoogleAdsApiVersion();
  if (!versionCheck.ok) {
    throw new Error(versionCheck.message);
  }

  const customerId = trim(process.env.GOOGLE_ADS_CUSTOMER_ID);
  const developerToken = trim(process.env.GOOGLE_ADS_DEVELOPER_TOKEN);
  const managerCustomerId = trim(process.env.GOOGLE_ADS_MANAGER_CUSTOMER_ID);
  if (!customerId || !developerToken) {
    throw new Error("Google Ads credentials are not configured.");
  }

  const accessToken = await getGoogleAdsAccessToken();
  const response = await fetch(buildGoogleAdsSearchStreamUrl(customerId, versionCheck.version), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
      "developer-token": developerToken,
      ...(managerCustomerId ? { "login-customer-id": managerCustomerId } : {}),
    },
    body: JSON.stringify({ query: CAMPAIGN_QUERY }),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      (Array.isArray(data) ? data[0]?.error?.message : data?.error?.message) ||
      `HTTP ${response.status}`;
    throw new Error(message);
  }

  // searchStream answers with an array of chunks, each holding its own results.
  const chunks = Array.isArray(data) ? data : [data];
  const campaigns = [];
  chunks.forEach((chunk) => {
    (chunk?.results || []).forEach((row) => {
      const campaignId = trim(row?.campaign?.id);
      const campaignName = trim(row?.campaign?.name);
      if (!campaignId || !campaignName) {
        return;
      }
      campaigns.push({
        campaignId,
        campaignName,
        status: trim(row?.campaign?.status).toUpperCase(),
        advertisingChannelType: trim(row?.campaign?.advertisingChannelType).toUpperCase(),
        customerId,
      });
    });
  });
  return campaigns;
}

async function runSync() {
  const campaigns = await fetchCampaigns();
  if (campaigns.length === 0) {
    return { ok: true, ran: true, fetched: 0, written: 0 };
  }

  await connectToDatabase();
  const result = await GoogleAdsCampaign.bulkWrite(
    campaigns.map((campaign) => ({
      updateOne: {
        filter: { campaignId: campaign.campaignId },
        update: { $set: { ...campaign, syncedAt: new Date(), source: "google_ads_api" } },
        upsert: true,
      },
    })),
    { ordered: false },
  );

  return {
    ok: true,
    ran: true,
    fetched: campaigns.length,
    // Renames count as well as new campaigns - both change what the CRM shows.
    written: (result?.upsertedCount || 0) + (result?.modifiedCount || 0),
    added: result?.upsertedCount || 0,
  };
}

/**
 * Pulls every campaign from the account into the lookup.
 *
 * Returns a result rather than throwing, and `ran: false` when the cooldown
 * skipped it - the caller uses that to decide whether re-reading the lookup
 * could tell it anything new. Pass force to bypass the cooldown.
 */
export async function syncGoogleAdsCampaigns({ force = false } = {}) {
  // Checked before the cooldown: a caller that arrives mid-sync should wait for
  // that sync's result, not be told to come back in ten minutes.
  if (inFlight) {
    return inFlight;
  }
  const now = Date.now();
  if (!force && now - lastAttemptAt < SYNC_COOLDOWN_MS) {
    return { ok: true, ran: false, reason: "cooldown", fetched: 0, written: 0 };
  }

  // Stamped before the call, not after: a failing sync must back off too, or a
  // dead credential turns every page load into a doomed round trip to Google.
  lastAttemptAt = now;
  inFlight = runSync()
    .catch((error) => {
      console.error("[google-ads-campaign-sync] failed:", error?.message || error);
      return {
        ok: false,
        ran: true,
        reason: "sync_failed",
        error: error?.message || "unknown_error",
        fetched: 0,
        written: 0,
      };
    })
    .finally(() => {
      inFlight = null;
    });

  return inFlight;
}
