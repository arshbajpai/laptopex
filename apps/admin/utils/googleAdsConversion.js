import connectToDatabase from "@/lib/mongodb";
import CrmLead from "@/models/CrmLead";
import VisitorEvent from "@/models/VisitorEvent";
import ConversionUploadQueue from "@/models/ConversionUploadQueue";
import { normalizeText, normalizeRfid } from "@/utils/adminCrm";
import { resolveLeadCity } from "@/utils/cityNormalizer";
import { buildGoogleAdsSearchStreamUrl, checkGoogleAdsApiVersion } from "@/utils/googleAdsApiVersion";
import { enqueueConversion } from "@/utils/conversionQueue";
import { buildUserIdentifiers } from "@/utils/identifierHashing";
import { resolveCustomVariableId } from "@/config/conversion-custom-variables";
import { allowsAdUserData, normalizeConsentState } from "@/utils/consentState";

// Three independent offline conversion actions, all type UPLOAD_CLICKS.
// customers/8653181901/conversionActions/7693471828 (SalesQualified_Offline_220726)
// customers/8653181901/conversionActions/7715458957 (PotentialLead_Offline_100826)
// customers/8653181901/conversionActions/7722847400 (WhatsApp Offline Conversion)
//
// They are deliberately NOT mutually exclusive. A lead can be RFID-matched to a
// WhatsApp click, then marked Potential by an agent, then reach sales_qualified,
// and all three conversions must reach Google - a later one never replaces or
// cancels an earlier one.
const SALES_QUALIFIED_CONVERSION_ACTION_ID = "7693471828";
const POTENTIAL_LEAD_CONVERSION_ACTION_ID = "7715458957";
// Hardcoded, never resolved by name. The account still holds several REMOVED
// actions with similar names ("WhatsApp Conversion Feb 2024",
// "WhatsApp_Chat_140426", "Whtsapp-LaptopEx-Arsh"); a name lookup could pick any
// of them and the upload would fail or, worse, report against a dead action.
const WHATSAPP_MAPPED_CONVERSION_ACTION_ID = "7722847400";

// Google migrated offline click-conversion import to the Data Manager API and
// blocked new integrations on the legacy Google Ads API
// ConversionUploadService.uploadClickConversions starting June 15, 2026
// (confirmed via CUSTOMER_NOT_ALLOWLISTED_FOR_THIS_FEATURE during Step E
// testing). This uses the Data Manager API's events:ingest instead.
const DATA_MANAGER_INGEST_ENDPOINT = "https://datamanager.googleapis.com/v1/events:ingest";

// Read-only Google Ads API access, used ONLY for the custom-variable pre-flight
// below. Nothing is ever uploaded through this host - the June 2026 block makes
// that impossible anyway. The version lives in @/utils/googleAdsApiVersion so
// there is exactly one place to bump when a version sunsets.

export const CONVERSION_KIND = {
  POTENTIAL_LEAD: "potential_lead",
  SALES_QUALIFIED: "sales_qualified",
  WHATSAPP_MAPPED: "whatsapp_mapped",
};

/**
 * Everything that differs between the two conversions lives here, including
 * which CrmLead columns hold their state.
 *
 * The separate column sets matter: a shared googleConversionSkipReason would
 * let a PotentialLead failure overwrite a SalesQualified failure and vice
 * versa, which is precisely the silent-gap failure mode this pipeline already
 * suffered once.
 */
const CONVERSION_KINDS = {
  [CONVERSION_KIND.POTENTIAL_LEAD]: {
    kind: CONVERSION_KIND.POTENTIAL_LEAD,
    actionName: "PotentialLead_Offline_100826",
    actionId: POTENTIAL_LEAD_CONVERSION_ACTION_ID,
    corporateValue: 2000,
    standardValue: 500,
    fields: {
      sent: "potentialLeadConversionSent",
      sentAt: "potentialLeadSentAt",
      skipReason: "potentialLeadSkipReason",
      lastAttemptAt: "potentialLeadLastAttemptAt",
      attempts: "potentialLeadAttempts",
    },
  },
  [CONVERSION_KIND.WHATSAPP_MAPPED]: {
    kind: CONVERSION_KIND.WHATSAPP_MAPPED,
    actionName: "WhatsApp Offline Conversion",
    actionId: WHATSAPP_MAPPED_CONVERSION_ACTION_ID,
    // The action is configured "no value" in Google Ads, so this one reports a
    // flat zero and never consults clientType. corporateValue/standardValue are
    // absent on purpose: fixedValue is what resolveConversionValue reads, and
    // leaving the pair out means a future edit cannot accidentally give this
    // conversion a bid signal it is not supposed to carry.
    fixedValue: 0,
    fields: {
      sent: "whatsappMappedConversionSent",
      sentAt: "whatsappMappedConversionSentAt",
      skipReason: "whatsappMappedSkipReason",
      lastAttemptAt: "whatsappMappedLastAttemptAt",
      attempts: "whatsappMappedAttempts",
    },
  },
  [CONVERSION_KIND.SALES_QUALIFIED]: {
    kind: CONVERSION_KIND.SALES_QUALIFIED,
    actionName: "SalesQualified_Offline_220726",
    actionId: SALES_QUALIFIED_CONVERSION_ACTION_ID,
    corporateValue: 5000,
    standardValue: 1000,
    fields: {
      sent: "googleConversionSent",
      sentAt: "googleConversionSentAt",
      skipReason: "googleConversionSkipReason",
      lastAttemptAt: "googleConversionLastAttemptAt",
      attempts: "googleConversionAttempts",
    },
  },
};

function getKindConfig(kind) {
  return CONVERSION_KINDS[kind] || CONVERSION_KINDS[CONVERSION_KIND.SALES_QUALIFIED];
}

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
 * Which click paid for this sale.
 *
 * Last touch, bounded by the conversion time. The visitor's own event history
 * is consulted first because it is the only record that keeps moving: a lead
 * row is a snapshot of the visit that created it, while the events know that
 * the same visitor came back through a different campaign last week. Bounding
 * on conversionAt is what keeps it honest in the other direction - a click that
 * happened AFTER the sale did not cause it, and Google rejects a conversion
 * older than its own click anyway.
 *
 * `carried` is preferred over `attribution` within a matched event. Both are
 * present on paid landings and identical there; on an organic return visit only
 * `carried` still holds the earlier ad click, which is exactly the case this
 * has to keep crediting.
 *
 * The lead's own columns are the fallback, for WhatsApp and phone leads typed
 * in by an agent days later with no matching events. Nothing is ever guessed;
 * absence returns null.
 *
 * Exported for the regression harness, on the same reasoning as
 * buildIngestRequestBody: which click a conversion is attributed to is the
 * decision most worth asserting, and asserting it must not require calling
 * Google.
 */
export async function resolveClickId(lead, { conversionAt = null } = {}) {
  const rfid = normalizeRfid(lead?.rfid);
  const sessionId = normalizeText(lead?.sessionId);
  const matchers = [];
  if (rfid) {
    matchers.push({ rfid });
  }
  if (sessionId) {
    matchers.push({ sessionId });
  }

  if (matchers.length > 0) {
    const upperBound = toDate(conversionAt);
    const event = await VisitorEvent.findOne({
      $and: [
        matchers.length === 1 ? matchers[0] : { $or: matchers },
        {
          $or: [
            { "carried.gclid": { $nin: ["", null] } },
            { "carried.gbraid": { $nin: ["", null] } },
            { "carried.wbraid": { $nin: ["", null] } },
            { "attribution.gclid": { $nin: ["", null] } },
            { "attribution.gbraid": { $nin: ["", null] } },
            { "attribution.wbraid": { $nin: ["", null] } },
          ],
        },
        ...(upperBound ? [{ eventAt: { $lte: upperBound } }] : []),
      ],
    })
      .sort({ eventAt: -1 })
      .select(
        "attribution.gclid attribution.gbraid attribution.wbraid " +
          "carried.gclid carried.gbraid carried.wbraid eventAt rfid sessionId",
      )
      .lean();

    const fromEvent = pickClickId(event?.carried) || pickClickId(event?.attribution);
    if (fromEvent) {
      // eventAt is needed to prove a createdAt-as-qualification time is after
      // the click before it can be used.
      return { ...fromEvent, source: "visitor_event_last_touch", eventAt: event?.eventAt || null };
    }
  }

  const direct = pickClickId(lead);
  if (direct) {
    return { ...direct, source: "lead" };
  }

  const fromAttribution = pickClickId(lead?.attribution);
  if (fromAttribution) {
    return { ...fromAttribution, source: "lead.attribution" };
  }

  return null;
}

/**
 * One sale, one conversion.
 *
 * An order qualifies its own CrmLead and every earlier form/WhatsApp lead for
 * the same visitor, and each of those used to report independently. The
 * transactionId sent to Google is the lead id, so Google saw them as unrelated
 * events and counted every one - the same purchase paid for twice, and when the
 * visitor had switched campaigns in between, once to each campaign.
 *
 * Matching on the order number rather than on rfid or mobile is deliberate: it
 * is an exact statement that two rows describe one purchase, so a genuine
 * repeat customer still reports a second sale.
 *
 * permanent_failed and skipped rows do NOT suppress a sibling. Those will never
 * reach Google, and a sibling that can is the only remaining way to report a
 * sale that really happened.
 */
async function findSiblingConversionForSameOrder(lead, kind) {
  const orderNumber = normalizeText(lead?.conversion?.orderNumber);
  if (!orderNumber) {
    return null;
  }

  const siblings = await CrmLead.find({
    _id: { $ne: lead._id },
    "conversion.orderNumber": orderNumber,
  })
    .select("_id googleConversionSent googleOfflineConversionSent")
    .lean();

  if (siblings.length === 0) {
    return null;
  }

  if (kind === CONVERSION_KIND.SALES_QUALIFIED) {
    // Covers the July/August rows uploaded by hand, which have the sent flags
    // but no queue row behind them.
    const alreadySent = siblings.find(
      (item) => item.googleConversionSent || item.googleOfflineConversionSent,
    );
    if (alreadySent) {
      return { leadId: alreadySent._id, status: "sent" };
    }
  }

  const queued = await ConversionUploadQueue.findOne({
    leadId: { $in: siblings.map((item) => item._id) },
    conversionKind: kind,
    status: { $in: ["pending", "sent", "failed"] },
  })
    .select("leadId status")
    .lean();

  return queued || null;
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

/**
 * The moment the agent pressed "Mark as Potential Lead". Unlike qualification
 * there is nothing to reconstruct - the button write IS the event - so the only
 * job here is to refuse a timestamp that predates the click, which Google would
 * reject anyway.
 */
export function resolvePotentialLeadAt(lead, { clickEventAt = null } = {}) {
  const markedAt = toDate(lead?.potentialLeadMarkedAt);
  if (!markedAt) {
    return { at: null, source: "" };
  }
  const clickAt = toDate(clickEventAt);
  if (clickAt && markedAt.getTime() < clickAt.getTime()) {
    return { at: null, source: "marked_before_click" };
  }
  return { at: markedAt, source: "potentialLeadMarkedAt" };
}

/** Skips used to vanish into an empty catch. They are now persisted and logged. */
async function recordSkip(leadId, reason, extra = {}, kind = CONVERSION_KIND.SALES_QUALIFIED) {
  const config = getKindConfig(kind);
  if (leadId) {
    await CrmLead.updateOne(
      { _id: leadId },
      {
        $set: {
          [config.fields.skipReason]: reason,
          [config.fields.lastAttemptAt]: new Date(),
        },
        $inc: { [config.fields.attempts]: 1 },
      },
    ).catch(() => {});
  }
  console.warn(
    `[google-ads-conversion] skipped kind=${config.kind} lead=${leadId || "-"} reason=${reason}`,
    Object.keys(extra).length ? extra : "",
  );
  return { skipped: true, kind: config.kind, reason, ...extra };
}

/**
 * An order that was cancelled must never report a sale.
 *
 * upsertOrderCrmLead already gates qualification on isSalesQualifiedOrderStatus,
 * and the 13 cancelled orders in the sample correctly produced zero qualified
 * leads. This is a second, independent guard at the upload boundary so a future
 * change to that gate cannot quietly start paying Google for cancellations.
 *
 * It deliberately does NOT apply to PotentialLead: an agent re-engaging a
 * customer whose earlier order fell through is making a fresh, legitimate
 * judgement about a new opportunity.
 */
function isCancelledOrderLead(lead) {
  return normalizeText(lead?.metadata?.orderStatus).toLowerCase() === "cancelled";
}

/**
 * Has this exact conversion already reached Google?
 *
 * Checked explicitly at BOTH the enqueue and the upload boundary rather than
 * relying on Google's own transaction-id de-duplication. Google's dedup is a
 * safety net owned by someone else; a double upload that it silently absorbs
 * still looks like a successful second conversion from our side and would be
 * indistinguishable from a real one in our own reporting.
 *
 * For SalesQualified both flags are consulted. googleConversionSent is what the
 * live path writes; googleOfflineConversionSent is the older mirror column that
 * the July/August manual uploads stamped. The four leads already uploaded on
 * 28 Jul, 1 Aug and 8 Aug carry both, but a lead carrying only the legacy one
 * must never be re-sent either.
 */
function alreadyUploaded(lead, kind) {
  const config = getKindConfig(kind);
  if (lead?.[config.fields.sent]) {
    return true;
  }
  return (
    config.kind === CONVERSION_KIND.SALES_QUALIFIED && Boolean(lead?.googleOfflineConversionSent)
  );
}

/**
 * Flat, controlled values. The real orderValue is deliberately NOT used.
 *
 * Sending the order total taught Smart Bidding to chase big-ticket individual
 * sales, which is the opposite of the goal. Corporate leads are worth 7x more
 * per lead (Rs 12,372 vs Rs 1,778) and close 5x better (26% vs 5.4%), so the
 * only distinction the bidder is given is corporate vs everything else.
 *
 * The value is ALWAYS present. Omitting it would hand control back to the
 * conversion action's default and erase the corporate signal entirely.
 */
export function resolveConversionValue(lead, kind = CONVERSION_KIND.SALES_QUALIFIED) {
  const config = getKindConfig(kind);
  // A kind may pin its value regardless of who the customer is. Checked before
  // clientType is read at all, so a fixed-value conversion cannot drift into
  // carrying the corporate signal.
  if (Number.isFinite(config.fixedValue)) {
    return { hasValue: true, value: config.fixedValue, currency: "INR", mode: "fixed" };
  }
  const isCorporate = normalizeText(lead?.clientType).toLowerCase() === "corporate";
  return {
    hasValue: true,
    value: isCorporate ? config.corporateValue : config.standardValue,
    currency: "INR",
    mode: isCorporate ? "corporate" : "standard",
  };
}

/**
 * Segmentation for future PMax and Display campaigns.
 *
 * Google matches these by name and, per the Data Manager reference, "if the
 * variable is not found for the given destination, it will be ignored" - no
 * error, no warning. verifyConversionCustomVariables() below exists precisely
 * because that silence is indistinguishable from success.
 */
export const CONVERSION_CUSTOM_VARIABLE_NAMES = Object.freeze([
  "client_type",
  "lead_source",
  "city",
]);

export function buildCustomVariables(lead) {
  return [
    // not_specified is a real, honest answer here: order-source leads are
    // exempt from the client-type gate and genuinely have no value set.
    {
      variable: "client_type",
      value: normalizeText(lead?.clientType).toLowerCase() || "not_specified",
    },
    // All six CrmLead source values pass through as-is. walk_in and manual are
    // unused today but are in the schema enum, so they are not collapsed.
    { variable: "lead_source", value: normalizeText(lead?.source).toLowerCase() || "unknown" },
    { variable: "city", value: resolveLeadCity(lead) },
  ];
}

/**
 * Pre-flight: are client_type, lead_source and city actually live in Google Ads?
 *
 * Data Manager silently drops unknown custom variables, so without this check a
 * completely unconfigured account and a perfectly configured one produce byte
 * identical success responses. This queries the Google Ads API (read-only) and
 * shouts when the variables are missing.
 *
 * It never blocks an upload. A conversion with missing segmentation is still a
 * conversion worth having; losing it because a reporting dimension is absent
 * would be the worse failure.
 */
const CUSTOM_VARIABLE_CACHE_TTL_MS = 10 * 60 * 1000;
let customVariableCache = { checkedAt: 0, result: null };

export async function verifyConversionCustomVariables({ accessToken = "", force = false } = {}) {
  const now = Date.now();
  if (!force && customVariableCache.result && now - customVariableCache.checkedAt < CUSTOM_VARIABLE_CACHE_TTL_MS) {
    return customVariableCache.result;
  }

  const developerToken = normalizeText(process.env.GOOGLE_ADS_DEVELOPER_TOKEN);
  const customerId = normalizeText(process.env.GOOGLE_ADS_CUSTOMER_ID);
  const managerCustomerId = normalizeText(process.env.GOOGLE_ADS_MANAGER_CUSTOMER_ID);

  const fail = (reason, extra = {}) => {
    const result = { checked: false, ok: false, reason, ...extra };
    customVariableCache = { checkedAt: now, result };
    console.error(
      `[google-ads-conversion] CUSTOM VARIABLE PRE-FLIGHT UNVERIFIED reason=${reason}. ` +
        `Conversions still upload, but client_type/lead_source/city segmentation may be silently discarded.`,
      extra,
    );
    return result;
  };

  if (!developerToken || !customerId) {
    return fail("google_ads_api_not_configured");
  }

  // Checked before the request, not after, so a sunset version reports itself
  // as a version problem instead of arriving as a generic UNSUPPORTED_VERSION
  // that reads like a credential or custom-variable fault. Deliberately worded
  // and coded differently from every custom-variable message below.
  const versionCheck = checkGoogleAdsApiVersion();
  if (!versionCheck.ok) {
    const result = {
      checked: false,
      ok: false,
      reason: versionCheck.code,
      versionReason: versionCheck.reason,
      version: versionCheck.version,
    };
    customVariableCache = { checkedAt: now, result };
    console.error(`[google-ads-api-version] ${versionCheck.message}`);
    return result;
  }

  let token = accessToken;
  try {
    if (!token) {
      token = await getAccessToken();
    }
    const response = await fetch(
      buildGoogleAdsSearchStreamUrl(customerId, versionCheck.version),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          "developer-token": developerToken,
          ...(managerCustomerId ? { "login-customer-id": managerCustomerId } : {}),
        },
        body: JSON.stringify({
          query:
            "SELECT conversion_custom_variable.name, conversion_custom_variable.status " +
            "FROM conversion_custom_variable",
        }),
      },
    );

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const message =
        (Array.isArray(data) ? data[0]?.error?.message : data?.error?.message) ||
        `HTTP ${response.status}`;
      return fail(`google_ads_api_error_${response.status}`, { error: message });
    }

    // searchStream returns an array of chunks, each with its own results array.
    const chunks = Array.isArray(data) ? data : [data];
    const found = new Map();
    chunks.forEach((chunk) => {
      (chunk?.results || []).forEach((row) => {
        const variable = row?.conversionCustomVariable;
        const name = normalizeText(variable?.name).toLowerCase();
        if (name) {
          found.set(name, normalizeText(variable?.status).toUpperCase());
        }
      });
    });

    const missing = CONVERSION_CUSTOM_VARIABLE_NAMES.filter((name) => !found.has(name));
    const disabled = CONVERSION_CUSTOM_VARIABLE_NAMES.filter(
      (name) => found.has(name) && found.get(name) !== "ENABLED",
    );
    const ok = missing.length === 0 && disabled.length === 0;

    const result = {
      checked: true,
      ok,
      missing,
      disabled,
      present: CONVERSION_CUSTOM_VARIABLE_NAMES.filter((name) => found.has(name)),
      reason: ok ? "" : "custom_variables_not_ready",
    };
    customVariableCache = { checkedAt: now, result };

    if (!ok) {
      console.error(
        `[google-ads-conversion] CUSTOM VARIABLE PRE-FLIGHT FAILED - Google will silently discard ` +
          `these values. missing=[${missing.join(", ") || "none"}] ` +
          `notEnabled=[${disabled.join(", ") || "none"}]. ` +
          `Create/enable them in Google Ads (Tools > Conversions > Custom variables).`,
      );
    } else {
      console.info("[google-ads-conversion] custom variable pre-flight OK: client_type, lead_source, city");
    }
    return result;
  } catch (error) {
    return fail("preflight_exception", { error: error?.message || "unknown_error" });
  }
}

export async function sendGoogleAdsConversion(
  lead,
  { kind = CONVERSION_KIND.SALES_QUALIFIED, snapshot = null, conversionDateTimeOverride = null } = {},
) {
  const config = getKindConfig(kind);

  if (!lead || !lead._id) {
    return { skipped: true, kind: config.kind, reason: "no_lead" };
  }

  if (alreadyUploaded(lead, config.kind)) {
    // One press, one conversion. Pressing the button again is a no-op.
    return { skipped: true, kind: config.kind, reason: "already_sent" };
  }

  if (config.kind === CONVERSION_KIND.SALES_QUALIFIED && isCancelledOrderLead(lead)) {
    return recordSkip(lead._id, "order_cancelled", {}, config.kind);
  }

  await connectToDatabase();

  // Bound the last-touch lookup before the conversion time is finally resolved.
  // A queued row carries the time it was judged at, which is the normal path;
  // the stamped qualifiedAt covers a direct in-process call. Absent both, the
  // lookup runs unbounded, which is the behaviour this replaced.
  const conversionAtHint =
    toDate(conversionDateTimeOverride) ||
    toDate(lead?.qualifiedAt) ||
    toDate(lead?.potentialLeadMarkedAt) ||
    toDate(lead?.conversion?.convertedAt) ||
    null;

  const clickId = await resolveClickId(lead, { conversionAt: conversionAtHint });

  // Enhanced Conversions. Purely additive: a lead WITH a click id takes exactly
  // the path it always took, and only gains hashed identifiers when consent was
  // actually granted. What changes is that a lead WITHOUT one is no longer
  // automatically unreachable - the phone_call path has 2.5% click-id coverage,
  // so those conversions were being dropped rather than measured.
  //
  // The queue snapshot wins over re-deriving, for the same reason the value and
  // custom variables do: the conversion was judged once, on the data as it stood
  // then, and a retry must not quietly send something else.
  // Empty keys are stripped, not merely ignored. A UserIdentifier is "a single
  // identifier for the user", and the stored snapshot comes back from mongoose
  // with every schema field present - so a phone-only row reads as
  // { phoneNumber: "<hash>", emailAddress: "" } and would put an empty string
  // where Google expects a SHA-256 digest.
  const cleanIdentifier = (item) => {
    const out = {};
    if (normalizeText(item?.phoneNumber)) out.phoneNumber = normalizeText(item.phoneNumber);
    if (normalizeText(item?.emailAddress)) out.emailAddress = normalizeText(item.emailAddress);
    return out;
  };
  const snapshotIdentifiers = Array.isArray(snapshot?.userIdentifiers)
    ? snapshot.userIdentifiers.map(cleanIdentifier).filter((item) => Object.keys(item).length > 0)
    : null;
  const consentGranted = snapshot
    ? normalizeConsentState(snapshot.adUserDataConsent) === "granted"
    : allowsAdUserData(lead);
  const userIdentifiers = !consentGranted
    ? []
    : snapshotIdentifiers && snapshotIdentifiers.length
      ? snapshotIdentifiers
      : buildUserIdentifiers(lead).map(cleanIdentifier).filter((item) => Object.keys(item).length > 0);

  if (!clickId && userIdentifiers.length === 0) {
    // Nothing Google could match this to. The two cases are recorded apart
    // because they need different fixes: one is a tracking gap, the other is a
    // consent gap, and a single reason string would hide which.
    const hasContactDetail = Boolean(normalizeText(lead?.mobile) || normalizeText(lead?.email));
    return recordSkip(
      lead._id,
      hasContactDetail ? "no_click_id_no_consent" : "no_identifiers_at_all",
      {},
      config.kind,
    );
  }

  const clickEventAt = clickId?.eventAt || (await findEarliestClickEventAt(lead));
  // A queued row already resolved its conversion time at enqueue. Re-deriving
  // it on a retry could move it, so the stored value wins.
  const resolved = conversionDateTimeOverride
    ? { at: toDate(conversionDateTimeOverride), source: "queue_snapshot" }
    : config.kind === CONVERSION_KIND.POTENTIAL_LEAD
      ? resolvePotentialLeadAt(lead, { clickEventAt })
      : resolveQualifiedAt(lead, { clickEventAt });
  const { at: conversionDateTime, source: conversionTimeSource } = resolved;

  if (!conversionDateTime) {
    const reason =
      conversionTimeSource === "marked_before_click"
        ? "marked_before_click"
        : config.kind === CONVERSION_KIND.POTENTIAL_LEAD
          ? "no_potential_lead_at"
          : "no_qualified_at";
    return recordSkip(lead._id, reason, { clickIdType: clickId?.type || "none" }, config.kind);
  }

  const customerId = normalizeText(process.env.GOOGLE_ADS_CUSTOMER_ID);
  const managerCustomerId = normalizeText(process.env.GOOGLE_ADS_MANAGER_CUSTOMER_ID);
  const clientId = normalizeText(process.env.GOOGLE_ADS_CLIENT_ID);
  const clientSecret = normalizeText(process.env.GOOGLE_ADS_CLIENT_SECRET);
  const refreshToken = normalizeText(process.env.GOOGLE_ADS_REFRESH_TOKEN);

  if (!customerId || !clientId || !clientSecret || !refreshToken) {
    return recordSkip(lead._id, "google_ads_not_configured", {}, config.kind);
  }

  const actionId = config.actionId;

  let accessToken;
  try {
    accessToken = await getAccessToken();
  } catch (error) {
    await recordSkip(lead._id, "oauth_failed", { error: error.message }, config.kind);
    return { success: false, kind: config.kind, error: error.message };
  }

  // Loud, cached, and non-blocking. See verifyConversionCustomVariables().
  const customVariableStatus = await verifyConversionCustomVariables({ accessToken });

  const requestBody = buildIngestRequestBody({
    lead,
    clickId,
    conversionDateTime,
    customerId,
    managerCustomerId,
    actionId,
    kind: config.kind,
    snapshot,
    userIdentifiers,
    consentGranted,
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
    await recordSkip(lead._id, "network_error", { error: error.message }, config.kind);
    return { success: false, kind: config.kind, error: error.message };
  }

  return finalizeIngestResponse({
    lead,
    clickId,
    conversionDateTime,
    conversionTimeSource,
    actionId,
    kind: config.kind,
    customVariableStatus,
    response,
    data,
  });
}

/**
 * Exported so the regression harness can assert the exact payload shape without
 * calling Google. This is where gclid/gbraid/wbraid, the conversion time, the
 * conversion value and the segmentation variables are bound to the request.
 */
export function buildIngestRequestBody({
  lead,
  clickId,
  conversionDateTime,
  customerId,
  managerCustomerId,
  actionId,
  kind = CONVERSION_KIND.SALES_QUALIFIED,
  // Values captured when the conversion was queued. Used in preference to
  // recomputing, so that editing a lead's client type afterwards cannot change
  // the value of a judgement that was already made.
  snapshot = null,
  // Hashed contact details and the consent that permits them. Both already
  // resolved by the caller; an empty array here means click-id only.
  userIdentifiers = [],
  consentGranted = false,
}) {
  const conversionValue = snapshot
    ? { value: snapshot.value, currency: snapshot.currency || "INR" }
    : resolveConversionValue(lead, kind);

  // Names are the currency everywhere in this codebase - on the lead, on the
  // queue row, in the health check. They are translated to numeric ids here, at
  // the last possible moment, because that is the only place the wire format
  // needs them. Doing it earlier would mean a stored id going stale if a
  // variable is ever recreated in the Google Ads UI.
  //
  // Deliberately fail-open. A variable with no id, or with no value, is dropped
  // and the conversion goes without it: losing a reporting dimension is a much
  // smaller loss than losing the conversion, and an empty string here is the
  // same class of bug that broke the user identifiers.
  const customVariables = (snapshot?.customVariables || buildCustomVariables(lead))
    .map((item) => {
      const id = resolveCustomVariableId(item?.variable);
      const value = normalizeText(item?.value);
      if (!id) {
        console.warn(
          `[google-ads-conversion] custom variable "${item?.variable}" has no configured id - sending the conversion without it`,
        );
        return null;
      }
      if (!value) {
        return null;
      }
      return { variable: id, value };
    })
    .filter(Boolean);

  const sendsUserData = Boolean(consentGranted && userIdentifiers.length);

  return {
    // Required whenever the request carries UserData, and ignored otherwise -
    // the API rejects a UserData upload without it, with a bare "There was a
    // problem with the request." and no field path to point at. HEX because
    // hashPhone/hashEmail produce hex digests.
    ...(sendsUserData ? { encoding: "HEX" } : {}),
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
        // Conversion time, not lead-creation time. See resolveQualifiedAt() and
        // resolvePotentialLeadAt().
        eventTimestamp: formatEventTimestamp(conversionDateTime),
        // Google Ads calls this order_id. The two conversions share it on
        // purpose: they target different conversion actions, so there is no
        // dedup collision, and (order_id + conversion_action) is exactly the
        // pair a Phase 2 RETRACTION needs to identify this row.
        transactionId: lead._id.toString(),
        // Always present, always flat. See resolveConversionValue().
        conversionValue: conversionValue.value,
        currency: conversionValue.currency,
        eventSource: "WEB",
        // Exactly one of gclid / gbraid / wbraid, whichever the click carried.
        // Omitted entirely when there is none, which is the Enhanced Conversions
        // case - the event is then matched on the hashed identifiers below.
        ...(clickId
          ? {
              adIdentifiers: {
                [clickId.type]: clickId.value,
              },
            }
          : {}),
        // Sent alongside the click id when both exist, because Google matches on
        // either and two chances beat one. Present ONLY when consent was
        // granted, so a conversion for a lead without consent is byte-identical
        // to what this function has always produced.
        //
        // Shape is the Data Manager API's Event.userData, not the Google Ads
        // API's flat userIdentifiers. Sending the flat form is rejected with
        // "Unknown name userIdentifiers at events[0]" - the identifiers have to
        // be nested one level down.
        ...(consentGranted && userIdentifiers.length
          ? {
              userData: { userIdentifiers },
              consent: {
                adUserData: "CONSENT_GRANTED",
                adPersonalization: "CONSENT_GRANTED",
              },
            }
          : {}),
        ...(customVariables.length ? { customVariables } : {}),
      },
    ],
  };
}

async function finalizeIngestResponse({
  lead,
  clickId,
  conversionDateTime,
  conversionTimeSource = "",
  actionId,
  kind = CONVERSION_KIND.SALES_QUALIFIED,
  customVariableStatus = null,
  response,
  data,
}) {
  const config = getKindConfig(kind);

  if (!response.ok) {
    const message = data?.error?.message || "Google Data Manager API request failed.";
    await recordSkip(lead._id, `api_error_${response.status}`, { error: message }, config.kind);
    return {
      success: false,
      kind: config.kind,
      status: response.status,
      error: message,
      raw: data,
    };
  }

  const now = new Date();
  const update = {
    $set: {
      // Only when there was a click id. An Enhanced Conversions upload matched
      // on a hashed number learns nothing about which click paid for it, and
      // writing a blank one would erase a value another path may have found.
      ...(clickId ? { [clickId.type]: clickId.value } : {}),
      [config.fields.sent]: true,
      [config.fields.sentAt]: now,
      [config.fields.skipReason]: "",
      [config.fields.lastAttemptAt]: now,
    },
    $inc: { [config.fields.attempts]: 1 },
  };

  if (config.kind === CONVERSION_KIND.SALES_QUALIFIED) {
    update.$set.qualifiedAt = conversionDateTime;
    update.$set.qualifiedAtSource = conversionTimeSource;
    // Legacy mirror columns, kept so existing reports keep working.
    update.$set.googleOfflineConversionSent = true;
    update.$set.googleOfflineConversionSentAt = now;
  }

  await CrmLead.updateOne({ _id: lead._id }, update);

  const conversionValue = resolveConversionValue(lead, config.kind);
  return {
    success: true,
    kind: config.kind,
    clickIdType: clickId?.type || "",
    clickIdSource: clickId?.source || "enhanced_conversion",
    conversionDateTime: conversionDateTime.toISOString(),
    conversionTimeSource,
    // Kept under the old key so existing callers and logs keep reading.
    qualifiedAtSource: conversionTimeSource,
    conversionValue: conversionValue.value,
    conversionValueMode: conversionValue.mode,
    customVariables: buildCustomVariables(lead),
    customVariableStatus,
    actionId,
    requestId: data?.requestId,
    // Flattened to strings so they can be stored and grepped without a schema
    // for Google's warning shape.
    fieldWarnings: Array.isArray(data?.fieldWarnings)
      ? data.fieldWarnings.map((w) => `${w?.field || "?"}: ${w?.description || "?"}`)
      : [],
    response: data,
  };
}

/**
 * Everything below queues. Nothing below talks to Google.
 *
 * The request path used to upload inline, which meant a slow or failing Google
 * call delayed the agent, and a failure was final - there was no retry
 * anywhere. Now the conversion is written to ConversionUploadQueue and the
 * drain endpoint uploads it, with backoff, out of band.
 */
async function queueConversion(lead, kind, conversionAt, context) {
  const config = getKindConfig(kind);

  // Explicit re-upload guard, checked before a row is even created. See
  // alreadyUploaded() - we do not lean on Google's transaction-id dedup.
  if (alreadyUploaded(lead, config.kind)) {
    console.info(
      `[google-ads-conversion] not queued kind=${config.kind} lead=${lead._id} reason=already_uploaded`,
    );
    return { queued: false, kind: config.kind, reason: "already_uploaded" };
  }

  const conversionValue = resolveConversionValue(lead, config.kind);
  const customVariables = buildCustomVariables(lead);
  const byName = customVariables.reduce((accumulator, item) => {
    accumulator[item.variable] = item.value;
    return accumulator;
  }, {});

  // Enhanced Conversions, added alongside the click id rather than instead of
  // it. Hashed here, at enqueue, so the digest matches the contact detail the
  // lead had when the conversion was judged - see the schema comment on
  // ConversionUploadQueue.userIdentifiers.
  //
  // Gated on consent, and only "granted" opens the gate. A lead whose consent
  // is unknown or denied produces an empty array and therefore a queue row
  // byte-identical to what this code has always written.
  const consentGranted = allowsAdUserData(lead);
  const userIdentifiers = consentGranted ? buildUserIdentifiers(lead) : [];

  const result = await enqueueConversion({
    leadId: lead._id,
    conversionKind: config.kind,
    actionId: config.actionId,
    value: conversionValue.value,
    currency: conversionValue.currency,
    conversionAt,
    clientType: byName.client_type,
    leadSource: byName.lead_source,
    city: byName.city,
    context,
    userIdentifiers,
    adUserDataConsent: normalizeConsentState(lead?.adUserDataConsent),
    adPersonalizationConsent: normalizeConsentState(lead?.adPersonalizationConsent),
    consentBasis: String(lead?.consentBasis || ""),
  });

  if (result.queued) {
    console.info(
      `[google-ads-conversion] queued kind=${config.kind} lead=${lead._id} value=${conversionValue.value} mode=${conversionValue.mode} context=${context || "unknown"}`,
    );
  } else {
    console.info(
      `[google-ads-conversion] not queued kind=${config.kind} lead=${lead._id} reason=${result.reason}`,
    );
  }

  return {
    queued: result.queued,
    kind: config.kind,
    reason: result.reason,
    conversionValue: conversionValue.value,
    conversionValueMode: conversionValue.mode,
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
    // Second, independent guard. A cancelled order must never report a sale,
    // whatever the lead status says.
    if (isCancelledOrderLead(lead)) {
      console.warn(
        `[google-ads-conversion] refused kind=sales_qualified lead=${lead._id} reason=order_cancelled`,
      );
      return { skipped: true, reason: "order_cancelled" };
    }

    // One sale, one conversion. See findSiblingConversionForSameOrder().
    const sibling = await findSiblingConversionForSameOrder(lead, CONVERSION_KIND.SALES_QUALIFIED);
    if (sibling) {
      console.info(
        `[google-ads-conversion] not queued kind=sales_qualified lead=${lead._id} ` +
          `reason=same_order_already_reported by=${sibling.leadId} status=${sibling.status}`,
      );
      return {
        queued: false,
        kind: CONVERSION_KIND.SALES_QUALIFIED,
        reason: "same_order_already_reported",
        reportedByLeadId: sibling.leadId?.toString?.() || "",
      };
    }

    // Stamp the conversion time once, at the moment we first see it qualified.
    if (!lead.qualifiedAt) {
      const clickEventAt = await findEarliestClickEventAt(lead);
      const { at, source } = resolveQualifiedAt(lead, { clickEventAt });
      const resolved = at || new Date();
      await CrmLead.updateOne(
        { _id: lead._id },
        { $set: { qualifiedAt: resolved, qualifiedAtSource: source || "enqueue_fallback" } },
      );
      lead.qualifiedAt = resolved;
    }

    return await queueConversion(lead, CONVERSION_KIND.SALES_QUALIFIED, lead.qualifiedAt, context);
  } catch (error) {
    console.error("[google-ads-conversion] unexpected failure:", error?.message || error);
    return { success: false, error: error?.message || "unknown_error" };
  }
}

/**
 * Entry point for the "Mark as Potential Lead" button.
 *
 * Never called automatically. A lead that goes straight to sales_qualified does
 * NOT get a back-filled Potential conversion: the button press is a human
 * judgement, and synthesising one would mean inventing both the judgement and
 * the timestamp it happened at.
 */
export async function reportPotentialLead(leadOrId, { context = "", markedAt = null } = {}) {
  try {
    await connectToDatabase();
    const id = leadOrId?._id || leadOrId;
    if (!id) {
      return { skipped: true, kind: CONVERSION_KIND.POTENTIAL_LEAD, reason: "no_lead" };
    }

    const lead = await CrmLead.findById(id).lean();
    if (!lead) {
      return { skipped: true, kind: CONVERSION_KIND.POTENTIAL_LEAD, reason: "lead_not_found" };
    }

    // The press time is the conversion time. Stamp it once and reuse it on
    // every retry so a failed upload does not drift it forward.
    if (!lead.potentialLeadMarkedAt) {
      const resolved = toDate(markedAt) || new Date();
      await CrmLead.updateOne({ _id: lead._id }, { $set: { potentialLeadMarkedAt: resolved } });
      lead.potentialLeadMarkedAt = resolved;
    }

    return await queueConversion(
      lead,
      CONVERSION_KIND.POTENTIAL_LEAD,
      lead.potentialLeadMarkedAt,
      context,
    );
  } catch (error) {
    console.error("[google-ads-conversion] unexpected failure:", error?.message || error);
    return {
      success: false,
      kind: CONVERSION_KIND.POTENTIAL_LEAD,
      error: error?.message || "unknown_error",
    };
  }
}

/**
 * Entry point for the WhatsApp RFID join.
 *
 * Fires when an agent's manually entered RFID matches a provisional lead banked
 * at WhatsApp-click time — findMergeableLead() returning matchedOn === "rfid".
 * NOT on a mobile or agent-window match: those merge a lead too, but they are
 * not evidence that this particular ad click produced this particular lead,
 * which is the only thing this conversion is allowed to claim.
 *
 * The click id is resolved BEFORE queueing rather than at upload time. The other
 * two kinds discover a missing click id in the drain, which is fine for them
 * because the lead sits there either way; here the merge is the event, and a
 * merge that can never be uploaded should record its skip while the agent's
 * action is still the thing being explained.
 */
export async function reportWhatsAppMapped(leadOrId, { context = "", mergedAt = null } = {}) {
  try {
    await connectToDatabase();
    const id = leadOrId?._id || leadOrId;
    if (!id) {
      return { skipped: true, kind: CONVERSION_KIND.WHATSAPP_MAPPED, reason: "no_lead" };
    }

    const lead = await CrmLead.findById(id).lean();
    if (!lead) {
      return { skipped: true, kind: CONVERSION_KIND.WHATSAPP_MAPPED, reason: "lead_not_found" };
    }

    // Guard on the merge stamp, not only on the sent flag. The upload happens
    // out of band, so between the merge and the drain the sent flag is still
    // false — a second manual add re-matching the same provisional lead in that
    // window would otherwise look like a fresh event.
    if (lead.whatsappMappedAt || alreadyUploaded(lead, CONVERSION_KIND.WHATSAPP_MAPPED)) {
      console.info(
        `[google-ads-conversion] not queued kind=${CONVERSION_KIND.WHATSAPP_MAPPED} lead=${lead._id} reason=already_sent`,
      );
      return { queued: false, kind: CONVERSION_KIND.WHATSAPP_MAPPED, reason: "already_sent" };
    }

    // No click id anywhere in the chain: an organic WhatsApp click, not an ad
    // one. Recorded rather than dropped, and the merge stamp is deliberately NOT
    // written — nothing was claimed, so nothing needs guarding against.
    const clickId = await resolveClickId(lead);
    if (!clickId) {
      return recordSkip(
        lead._id,
        "no_click_id",
        { rfid: normalizeRfid(lead?.rfid) || "-", context },
        CONVERSION_KIND.WHATSAPP_MAPPED,
      );
    }

    // The merge is the event, so the merge time is the conversion time — not the
    // original click and not the provisional lead's createdAt. Stamped once so a
    // retry cannot drift it forward.
    const resolved = toDate(mergedAt) || new Date();
    await CrmLead.updateOne({ _id: lead._id }, { $set: { whatsappMappedAt: resolved } });
    lead.whatsappMappedAt = resolved;

    return await queueConversion(lead, CONVERSION_KIND.WHATSAPP_MAPPED, resolved, context);
  } catch (error) {
    console.error("[google-ads-conversion] unexpected failure:", error?.message || error);
    return {
      success: false,
      kind: CONVERSION_KIND.WHATSAPP_MAPPED,
      error: error?.message || "unknown_error",
    };
  }
}

/**
 * An agent supplied an RFID and it matched nothing.
 *
 * Previously this path was completely silent: findMergeableLead() returned null,
 * a fresh lead was created, and a mistyped or stale RFID looked identical to a
 * WhatsApp lead that never had one. There is no lead to flag — no merge
 * happened — so this logs only, in the same channel as every other skip, which
 * is where anyone debugging this pipeline already looks.
 */
export function logWhatsAppRfidJoinFailure(rfid, { context = "" } = {}) {
  const value = normalizeRfid(rfid);
  if (!value) {
    return { logged: false, reason: "no_rfid" };
  }
  console.warn(
    `[google-ads-conversion] skipped kind=${CONVERSION_KIND.WHATSAPP_MAPPED} lead=- reason=whatsapp_lead_created_no_rfid_match`,
    { rfid: value, context },
  );
  return { logged: true, reason: "whatsapp_lead_created_no_rfid_match", rfid: value };
}

/**
 * Phase 1 knowingly double counts a lead that fired Potential and then
 * SalesQualified, because the Data Manager API has no retraction method. This
 * marks exactly those leads at the moment it happens, so the phase 2 backfill
 * retracts from a real list instead of re-deriving one.
 *
 * The counterpart log - potential_lead_never_marked - measures how often a lead
 * qualifies without an agent ever having judged it promising. If that dominates,
 * the button has not reached the workflow.
 */
async function recordPotentialLeadOverlap(lead) {
  const potentialRow = await ConversionUploadQueue.findOne({
    leadId: lead._id,
    conversionKind: CONVERSION_KIND.POTENTIAL_LEAD,
  })
    .select("status")
    .lean();

  if (potentialRow?.status === "sent") {
    await CrmLead.updateOne(
      { _id: lead._id },
      { $set: { potentialLeadDoubleCounted: true } },
    ).catch(() => {});
    console.warn(
      `[google-ads-conversion] potential_lead_double_counted lead=${lead._id} ` +
        `- both conversions now count. Phase 2 must RETRACT the PotentialLead row ` +
        `(order_id=${lead._id}, action=${POTENTIAL_LEAD_CONVERSION_ACTION_ID}).`,
    );
    return;
  }

  if (!potentialRow) {
    console.info(`[google-ads-conversion] potential_lead_never_marked lead=${lead._id}`);
  }
}

/**
 * Called by the drain endpoint for one claimed queue row.
 *
 * The row's own value, currency, custom variables and conversion time are used
 * verbatim - editing the lead afterwards must not change a conversion that was
 * already judged and queued.
 */
export async function uploadQueuedConversion(row) {
  await connectToDatabase();

  // A queued row whose kind this process does not know must NOT be uploaded.
  //
  // getKindConfig() falls back to SALES_QUALIFIED for an unknown kind, which is
  // a safe default for a direct in-process call but a dangerous one here: the
  // queue outlives the code that wrote it. During a deploy — or a rollback — a
  // row enqueued by a newer build can be claimed by an older one, and the
  // fallback would upload it against the SalesQualified action, with
  // SalesQualified's value rules, stamping SalesQualified's flags on the lead.
  // No error anywhere. Observed exactly once, with a whatsapp_mapped row drained
  // by a build that predated that kind.
  //
  // Marked skipped rather than failed: the row is not retryable by this process,
  // and a deploy of the newer build is the fix, not a retry.
  if (!CONVERSION_KINDS[row.conversionKind]) {
    console.error(
      `[google-ads-conversion] refusing queued row=${row._id} kind=${row.conversionKind} reason=unknown_conversion_kind — this build does not know that kind; deploy the build that enqueued it`,
    );
    return { skipped: true, reason: "unknown_conversion_kind" };
  }

  const lead = await CrmLead.findById(row.leadId).lean();
  if (!lead) {
    return { skipped: true, reason: "lead_not_found" };
  }

  const result = await sendGoogleAdsConversion(lead, {
    kind: row.conversionKind,
    conversionDateTimeOverride: row.conversionAt,
    snapshot: {
      value: row.value,
      currency: row.currency || "INR",
      // Carried verbatim from the row. Re-hashing from the lead here would
      // defeat the point of snapshotting at enqueue.
      userIdentifiers: Array.isArray(row.userIdentifiers) ? row.userIdentifiers : [],
      adUserDataConsent: row.adUserDataConsent || "unknown",
      adPersonalizationConsent: row.adPersonalizationConsent || "unknown",
      customVariables: [
        { variable: "client_type", value: normalizeText(row.clientType) || "not_specified" },
        { variable: "lead_source", value: normalizeText(row.leadSource) || "unknown" },
        { variable: "city", value: normalizeText(row.city) || "unknown" },
      ],
    },
  });

  if (result?.success && row.conversionKind === CONVERSION_KIND.SALES_QUALIFIED) {
    await recordPotentialLeadOverlap(lead);
  }

  return result;
}
