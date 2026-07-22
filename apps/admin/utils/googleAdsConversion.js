import connectToDatabase from "@/lib/mongodb";
import CrmLead from "@/models/CrmLead";
import VisitorEvent from "@/models/VisitorEvent";
import { normalizeText, normalizeRfid } from "@/utils/adminCrm";

// Single "SalesQualified" conversion action (type UPLOAD_CLICKS), used as
// productDestinationId for all sources (whatsapp, form, phone_call, add_to_cart).
// customers/8653181901/conversionActions/7693471828 (SalesQualified_Offline_220726)
const SALES_QUALIFIED_CONVERSION_ACTION_ID = "7693471828";

// Google migrated offline click-conversion import to the Data Manager API and
// blocked new integrations on the legacy Google Ads API
// ConversionUploadService.uploadClickConversions starting June 15, 2026
// (confirmed via CUSTOMER_NOT_ALLOWLISTED_FOR_THIS_FEATURE during Step E
// testing). This uses the Data Manager API's events:ingest instead.
const DATA_MANAGER_INGEST_ENDPOINT = "https://datamanager.googleapis.com/v1/events:ingest";

function formatEventTimestamp(dateInput) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  // Convert to IST (UTC+5:30) wall-clock time regardless of the server's own timezone.
  const ist = new Date(safeDate.getTime() + 5.5 * 60 * 60 * 1000);
  const pad = (value) => String(value).padStart(2, "0");
  const yyyy = ist.getUTCFullYear();
  const mm = pad(ist.getUTCMonth() + 1);
  const dd = pad(ist.getUTCDate());
  const hh = pad(ist.getUTCHours());
  const min = pad(ist.getUTCMinutes());
  const ss = pad(ist.getUTCSeconds());
  // RFC 3339 with explicit +05:30 offset (Data Manager API accepts non-Z offsets).
  return `${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}+05:30`;
}

async function getAccessToken() {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: normalizeText(process.env.GOOGLE_ADS_CLIENT_ID),
      client_secret: normalizeText(process.env.GOOGLE_ADS_CLIENT_SECRET),
      refresh_token: normalizeText(process.env.GOOGLE_ADS_REFRESH_TOKEN),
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

// The rfid at click-time only lands on a VisitorEvent (whatsapp_click / call_click),
// not directly on the CrmLead - a WhatsApp/Call CrmLead is created later, manually,
// by sales staff. This backfills gclid from the matching VisitorEvent by rfid so
// leads that were manually created still carry the original click's gclid.
async function backfillGclidFromVisitorEvent(lead) {
  const existingGclid = normalizeText(lead?.gclid);
  if (existingGclid) {
    return existingGclid;
  }

  const rfid = normalizeRfid(lead?.rfid);
  if (!rfid) {
    return "";
  }

  const event = await VisitorEvent.findOne({
    rfid,
    "attribution.gclid": { $nin: ["", null] },
  })
    .sort({ eventAt: -1 })
    .select("attribution.gclid")
    .lean();

  return normalizeText(event?.attribution?.gclid);
}

export async function sendGoogleAdsConversion(lead) {
  if (!lead || !lead._id) {
    return { skipped: true, reason: "no_lead" };
  }

  if (lead.googleConversionSent) {
    return { skipped: true, reason: "already_sent" };
  }

  await connectToDatabase();

  const gclid = await backfillGclidFromVisitorEvent(lead);
  if (!gclid) {
    // Organic lead - no gclid means it didn't originate from a Google Ads click.
    return { skipped: true, reason: "no_gclid" };
  }

  const customerId = normalizeText(process.env.GOOGLE_ADS_CUSTOMER_ID);
  const managerCustomerId = normalizeText(process.env.GOOGLE_ADS_MANAGER_CUSTOMER_ID);
  const clientId = normalizeText(process.env.GOOGLE_ADS_CLIENT_ID);
  const clientSecret = normalizeText(process.env.GOOGLE_ADS_CLIENT_SECRET);
  const refreshToken = normalizeText(process.env.GOOGLE_ADS_REFRESH_TOKEN);

  if (!customerId || !clientId || !clientSecret || !refreshToken) {
    return { skipped: true, reason: "google_ads_not_configured" };
  }

  const actionId = SALES_QUALIFIED_CONVERSION_ACTION_ID;

  let accessToken;
  try {
    accessToken = await getAccessToken();
  } catch (error) {
    return { success: false, error: error.message };
  }

  const requestBody = {
    destinations: [
      {
        // Access is inherited via the MCC hierarchy (bajpaiarsh7@gmail.com has
        // admin access to the client account through the manager account, not
        // directly), so loginAccount must be the manager account per Google's
        // Destination docs - otherwise events:ingest returns 403 PERMISSION_DENIED.
        ...(managerCustomerId
          ? {
              loginAccount: {
                accountType: "GOOGLE_ADS",
                accountId: managerCustomerId,
              },
            }
          : {}),
        operatingAccount: {
          accountType: "GOOGLE_ADS",
          accountId: customerId,
        },
        productDestinationId: actionId,
      },
    ],
    events: [
      {
        eventTimestamp: formatEventTimestamp(lead.createdAt),
        transactionId: lead._id.toString(),
        conversionValue: 0.0,
        currency: "INR",
        eventSource: "WEB",
        adIdentifiers: {
          gclid,
        },
      },
    ],
  };

  let response;
  let data;
  try {
    response = await fetch(DATA_MANAGER_INGEST_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(requestBody),
    });
    data = await response.json().catch(() => ({}));
  } catch (error) {
    return { success: false, error: error.message };
  }

  if (!response.ok) {
    return {
      success: false,
      status: response.status,
      error: data?.error?.message || "Google Data Manager API request failed.",
      raw: data,
    };
  }

  await CrmLead.updateOne(
    { _id: lead._id },
    {
      $set: {
        gclid,
        googleConversionSent: true,
        googleConversionSentAt: new Date(),
        googleOfflineConversionSent: true,
        googleOfflineConversionSentAt: new Date(),
      },
    },
  );

  return { success: true, gclid, actionId, requestId: data?.requestId, response: data };
}
