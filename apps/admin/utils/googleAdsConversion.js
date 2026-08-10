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

/**
 * Google accepts exactly one click identifier per event. gclid is preferred;
 * gbraid/wbraid are what iOS and app inventory send instead, and a conversion
 * carrying only those is just as uploadable.
 */
const CLICK_ID_PRIORITY = ["gclid", "gbraid", "wbraid"];

export function pickClickId(source = {}) {
  for (const key of CLICK_ID_PRIORITY) {
    const value = normalizeText(source?.[key]);
    if (value) {
      return { type: key, value };
    }
  }
  return null;
}

/**
 * A WhatsApp/Call CrmLead is often created manually by sales staff long after
 * the click, so the identifier may only exist on the VisitorEvent. Resolution
 * order: lead columns -> lead attribution -> VisitorEvent by rfid -> by
 * sessionId. Nothing is ever guessed; absence returns null.
 */
async function resolveClickId(lead) {
  const direct = pickClickId(lead);
  if (direct) {
    return { ...direct, source: "lead" };
  }

  const fromAttribution = pickClickId(lead?.attribution);
  if (fromAttribution) {
    return { ...fromAttribution, source: "lead.attribution" };
  }

  const rfid = normalizeRfid(lead?.rfid);
  const sessionId = normalizeText(lead?.sessionId);
  const matchers = [];
  if (rfid) {
    matchers.push({ rfid });
  }
  if (sessionId) {
    matchers.push({ sessionId });
  }
  if (matchers.length === 0) {
    return null;
  }

  const event = await VisitorEvent.findOne({
    $and: [
      matchers.length === 1 ? matchers[0] : { $or: matchers },
      {
        $or: [
          { "attribution.gclid": { $nin: ["", null] } },
          { "attribution.gbraid": { $nin: ["", null] } },
          { "attribution.wbraid": { $nin: ["", null] } },
        ],
      },
    ],
  })
    .sort({ eventAt: -1 })
    .select("attribution.gclid attribution.gbraid attribution.wbraid rfid sessionId")
    .lean();

  const fromEvent = pickClickId(event?.attribution);
  if (fromEvent) {
    // eventAt is needed to prove a createdAt-as-qualification time is after
    // the click before it can be used.
    return { ...fromEvent, source: "visitor_event", eventAt: event?.eventAt || null };
  }
  return null;
}

/** Earliest click event for this lead, used to validate the conversion time. */
async function findEarliestClickEventAt(lead) {
  const rfid = normalizeRfid(lead?.rfid);
  const sessionId = normalizeText(lead?.sessionId);
  const matchers = [];
  if (rfid) matchers.push({ rfid });
  if (sessionId) matchers.push({ sessionId });
  if (matchers.length === 0) return null;

  const event = await VisitorEvent.findOne({
    $and: [
      matchers.length === 1 ? matchers[0] : { $or: matchers },
      {
        $or: [
          { "attribution.gclid": { $nin: ["", null] } },
          { "attribution.gbraid": { $nin: ["", null] } },
          { "attribution.wbraid": { $nin: ["", null] } },
        ],
      },
    ],
  })
    .sort({ eventAt: 1 })
    .select("eventAt")
    .lean();

  return event?.eventAt || null;
}

/**
 * createdAt and lastStatusUpdatedAt are written by the same request, so they
 * land a few milliseconds apart rather than exactly equal.
 */
const SAME_REQUEST_TOLERANCE_MS = 5000;

function toDate(value) {
  if (!value) return null;
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Google requires the time the conversion happened, not the time the lead row
 * was created. A blanket createdAt fallback is wrong: for a form lead qualified
 * days later, createdAt is the form fill, not the conversion.
 *
 * The one exception is a lead entered directly at sales_qualified. It never
 * undergoes a status *change*, so it leaves no timeline entry, and its
 * createdAt IS the moment of qualification. That case is matched narrowly:
 * no status changes at all, lastStatusUpdatedAt written by the same request,
 * and createdAt strictly after the click. If createdAt precedes the click the
 * lead stays blocked - Google rejects a conversion older than its click.
 *
 * Returns { at, source } so every uploaded row can be audited.
 */
export function resolveQualifiedAt(lead, { clickEventAt = null } = {}) {
  const direct = toDate(lead?.qualifiedAt);
  if (direct) {
    return { at: direct, source: "qualifiedAt" };
  }

  const timeline = Array.isArray(lead?.timeline) ? lead.timeline : [];
  const statusChange = [...timeline]
    .filter(
      (item) =>
        item?.metadata?.to === "sales_qualified" || item?.actionType === "sales_qualified",
    )
    .sort((a, b) => new Date(b?.createdAt || 0) - new Date(a?.createdAt || 0))[0];
  const statusChangeAt = toDate(statusChange?.createdAt);
  if (statusChangeAt) {
    return { at: statusChangeAt, source: "timeline" };
  }

  const convertedAt = toDate(lead?.conversion?.convertedAt);
  if (convertedAt) {
    return { at: convertedAt, source: "convertedAt" };
  }

  const createdAt = toDate(lead?.createdAt);
  const lastStatusUpdatedAt = toDate(lead?.lastStatusUpdatedAt);
  const clickAt = toDate(clickEventAt);
  const statusChangeCount = timeline.filter((item) => item?.actionType === "status_changed").length;

  if (
    normalizeText(lead?.leadStatus) === "sales_qualified" &&
    statusChangeCount === 0 &&
    createdAt &&
    lastStatusUpdatedAt &&
    Math.abs(lastStatusUpdatedAt.getTime() - createdAt.getTime()) <= SAME_REQUEST_TOLERANCE_MS &&
    clickAt &&
    createdAt.getTime() > clickAt.getTime()
  ) {
    return { at: createdAt, source: "created_at_at_qualification" };
  }

  return { at: null, source: "" };
}

/** Skips used to vanish into an empty catch. They are now persisted and logged. */
async function recordSkip(leadId, reason, extra = {}) {
  if (leadId) {
    await CrmLead.updateOne(
      { _id: leadId },
      {
        $set: {
          googleConversionSkipReason: reason,
          googleConversionLastAttemptAt: new Date(),
        },
        $inc: { googleConversionAttempts: 1 },
      },
    ).catch(() => {});
  }
  console.warn(
    `[google-ads-conversion] skipped lead=${leadId || "-"} reason=${reason}`,
    Object.keys(extra).length ? extra : "",
  );
  return { skipped: true, reason, ...extra };
}

export async function sendGoogleAdsConversion(lead) {
  if (!lead || !lead._id) {
    return { skipped: true, reason: "no_lead" };
  }

  if (lead.googleConversionSent) {
    return { skipped: true, reason: "already_sent" };
  }

  await connectToDatabase();

  const clickId = await resolveClickId(lead);
  if (!clickId) {
    // No click identifier anywhere: this lead did not originate from an ad.
    // Never invent one - an unattributable conversion must stay unuploaded.
    return recordSkip(lead._id, "no_click_id");
  }

  const clickEventAt = clickId.eventAt || (await findEarliestClickEventAt(lead));
  const { at: conversionDateTime, source: qualifiedAtSource } = resolveQualifiedAt(lead, {
    clickEventAt,
  });
  if (!conversionDateTime) {
    return recordSkip(lead._id, "no_qualified_at", { clickIdType: clickId.type });
  }

  const customerId = normalizeText(process.env.GOOGLE_ADS_CUSTOMER_ID);
  const managerCustomerId = normalizeText(process.env.GOOGLE_ADS_MANAGER_CUSTOMER_ID);
  const clientId = normalizeText(process.env.GOOGLE_ADS_CLIENT_ID);
  const clientSecret = normalizeText(process.env.GOOGLE_ADS_CLIENT_SECRET);
  const refreshToken = normalizeText(process.env.GOOGLE_ADS_REFRESH_TOKEN);

  if (!customerId || !clientId || !clientSecret || !refreshToken) {
    return recordSkip(lead._id, "google_ads_not_configured");
  }

  const actionId = SALES_QUALIFIED_CONVERSION_ACTION_ID;

  let accessToken;
  try {
    accessToken = await getAccessToken();
  } catch (error) {
    await recordSkip(lead._id, "oauth_failed", { error: error.message });
    return { success: false, error: error.message };
  }

  const requestBody = buildIngestRequestBody({
    lead,
    clickId,
    conversionDateTime,
    customerId,
    managerCustomerId,
    actionId,
  });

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
    await recordSkip(lead._id, "network_error", { error: error.message });
    return { success: false, error: error.message };
  }

  return finalizeIngestResponse({
    lead,
    clickId,
    conversionDateTime,
    qualifiedAtSource,
    actionId,
    response,
    data,
  });
}

/**
 * Exported so the regression harness can assert the exact payload shape without
 * calling Google. This is where gclid/gbraid/wbraid, the conversion time and
 * the conversion value are bound to the request.
 */
/**
 * Sending 0 and sending nothing are different instructions to Google.
 *
 * A qualified lead with no order yet is not worth zero - we simply do not know
 * what it is worth. Sending conversionValue: 0 records it as worthless and
 * teaches Smart Bidding to avoid whatever produced it. Omitting the field lets
 * the conversion action's own default value apply instead.
 *
 * So: a real order value is sent verbatim; anything else omits both the value
 * and the currency, because a currency with no amount means nothing.
 */
export function resolveConversionValue(lead) {
  const orderValue = Number(lead?.conversion?.orderValue);
  if (Number.isFinite(orderValue) && orderValue > 0) {
    return { hasValue: true, value: orderValue, currency: "INR", mode: "explicit" };
  }
  return { hasValue: false, value: null, currency: "", mode: "action_default" };
}

export function buildIngestRequestBody({
  lead,
  clickId,
  conversionDateTime,
  customerId,
  managerCustomerId,
  actionId,
}) {
  const conversionValue = resolveConversionValue(lead);

  return {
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
        // Conversion time, not lead-creation time. See resolveQualifiedAt().
        eventTimestamp: formatEventTimestamp(conversionDateTime),
        transactionId: lead._id.toString(),
        // Present only when there is a real order value. See
        // resolveConversionValue() - omitting is not the same as sending 0.
        ...(conversionValue.hasValue
          ? { conversionValue: conversionValue.value, currency: conversionValue.currency }
          : {}),
        eventSource: "WEB",
        // Exactly one of gclid / gbraid / wbraid, whichever the click carried.
        adIdentifiers: {
          [clickId.type]: clickId.value,
        },
      },
    ],
  };
}

async function finalizeIngestResponse({
  lead,
  clickId,
  conversionDateTime,
  qualifiedAtSource = "",
  actionId,
  response,
  data,
}) {
  if (!response.ok) {
    const message = data?.error?.message || "Google Data Manager API request failed.";
    await recordSkip(lead._id, `api_error_${response.status}`, { error: message });
    return {
      success: false,
      status: response.status,
      error: message,
      raw: data,
    };
  }

  await CrmLead.updateOne(
    { _id: lead._id },
    {
      $set: {
        [clickId.type]: clickId.value,
        qualifiedAt: conversionDateTime,
        googleConversionSent: true,
        googleConversionSentAt: new Date(),
        googleOfflineConversionSent: true,
        googleOfflineConversionSentAt: new Date(),
        googleConversionSkipReason: "",
        googleConversionLastAttemptAt: new Date(),
      },
      $inc: { googleConversionAttempts: 1 },
    },
  );

  return {
    success: true,
    clickIdType: clickId.type,
    clickIdSource: clickId.source,
    conversionDateTime: conversionDateTime.toISOString(),
    qualifiedAtSource,
    // null means the value was deliberately omitted so the conversion action's
    // default applies - it does not mean the conversion was worth nothing.
    conversionValue: resolveConversionValue(lead).value,
    conversionValueMode: resolveConversionValue(lead).mode,
    actionId,
    requestId: data?.requestId,
    response: data,
  };
}

/**
 * Single entry point for every path that can move a lead to sales_qualified.
 * Accepts an id or a document, stamps qualifiedAt if it is missing, and never
 * throws - callers must not have to guard it, but they DO get a result back.
 */
export async function reportSalesQualified(leadOrId, { context = "" } = {}) {
  try {
    await connectToDatabase();
    const id = leadOrId?._id || leadOrId;
    if (!id) {
      return { skipped: true, reason: "no_lead" };
    }

    const lead = await CrmLead.findById(id).lean();
    if (!lead) {
      return { skipped: true, reason: "lead_not_found" };
    }
    if (normalizeText(lead.leadStatus) !== "sales_qualified") {
      return { skipped: true, reason: "not_sales_qualified" };
    }

    // Stamp the conversion time once, at the moment we first see it qualified.
    if (!lead.qualifiedAt) {
      const clickEventAt = await findEarliestClickEventAt(lead);
      const { at } = resolveQualifiedAt(lead, { clickEventAt });
      const resolved = at || new Date();
      await CrmLead.updateOne({ _id: lead._id }, { $set: { qualifiedAt: resolved } });
      lead.qualifiedAt = resolved;
    }

    const result = await sendGoogleAdsConversion(lead);
    if (result?.skipped) {
      console.warn(
        `[google-ads-conversion] context=${context || "unknown"} lead=${lead._id} skipped=${result.reason}`,
      );
    } else if (result?.success) {
      console.info(
        `[google-ads-conversion] context=${context || "unknown"} lead=${lead._id} uploaded ${result.clickIdType} value=${result.conversionValue === null ? "action_default" : result.conversionValue}`,
      );
    }
    return result;
  } catch (error) {
    console.error("[google-ads-conversion] unexpected failure:", error?.message || error);
    return { success: false, error: error?.message || "unknown_error" };
  }
}
