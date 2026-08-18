import mongoose from "mongoose";
import CrmLead from "@/models/CrmLead";
import GoogleAdsCampaign from "@/models/GoogleAdsCampaign";
import User from "@/models/User";
import VisitorEvent from "@/models/VisitorEvent";
import { CRM_LEAD_ASSIGNABLE_ROLE_IDS } from "@/config/user-access";
import { syncGoogleAdsCampaigns } from "@/utils/googleAdsCampaignSync";

export const CRM_LEAD_SOURCE_OPTIONS = ["form", "whatsapp", "order", "phone_call", "walk_in", "manual"];
export const CRM_FOLLOW_UP_TYPES = ["call", "whatsapp", "meeting", "demo", "other"];
export const CRM_FOLLOW_UP_STATUSES = ["pending", "completed", "cancelled"];

export function normalizeText(value) {
  return String(value || "").trim();
}

export function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

export function normalizePhone(value) {
  let digits = normalizeText(value).replace(/\D+/g, "");
  if (!digits) {
    return "";
  }

  if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }

  if (digits.length === 10) {
    digits = `91${digits}`;
  }

  if (!/^\d{11,15}$/.test(digits)) {
    return "";
  }

  return digits;
}

export function normalizeRfid(value) {
  const text = normalizeText(value).toUpperCase();
  if (!text) {
    return "";
  }
  if (!/^LAPX-[A-Z0-9]{6,32}$/.test(text)) {
    return "";
  }
  return text;
}

export function normalizeSource(value) {
  const source = normalizeText(value).toLowerCase();
  return CRM_LEAD_SOURCE_OPTIONS.includes(source) ? source : "";
}

export function normalizeLeadStatus(value, fallback = "") {
  const status = normalizeText(value).toLowerCase();
  if (/^[a-z0-9_]{2,40}$/.test(status)) {
    return status;
  }
  return fallback;
}

export function normalizeLeadQuality(value, fallback = "") {
  const quality = normalizeText(value).toLowerCase();
  if (/^[a-z0-9_]{2,40}$/.test(quality)) {
    return quality;
  }
  return fallback;
}

export function normalizeCrmKey(value, fallback = "") {
  const key = normalizeText(value).toLowerCase().replace(/\s+/g, "_");
  if (/^[a-z0-9_]{2,80}$/.test(key)) {
    return key;
  }
  return fallback;
}

export function normalizeFollowUpType(value, fallback = "") {
  const next = normalizeText(value).toLowerCase();
  if (CRM_FOLLOW_UP_TYPES.includes(next)) {
    return next;
  }
  return fallback;
}

export function normalizeFollowUpStatus(value, fallback = "") {
  const next = normalizeText(value).toLowerCase();
  if (CRM_FOLLOW_UP_STATUSES.includes(next)) {
    return next;
  }
  return fallback;
}

export function toObjectId(value) {
  const text = normalizeText(value);
  if (!text || !mongoose.Types.ObjectId.isValid(text)) {
    return null;
  }
  return new mongoose.Types.ObjectId(text);
}

export function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildVisitorAttributionSearchQuery(value) {
  const text = normalizeText(value).slice(0, 160);
  if (!text) {
    return null;
  }

  const regex = new RegExp(escapeRegex(text), "i");
  return {
    $or: [
      { "attribution.utmCampaign": regex },
      { "attribution.utmTerm": regex },
      { "attribution.utmContent": regex },
      { "attribution.utmSource": regex },
      { "attribution.trafficSource": regex },
      { "attribution.sourceType": regex },
      { "attribution.referrerHost": regex },
    ],
  };
}

function buildAttributionDirectSearchConditions(regex) {
  return [
    { "attribution.utmCampaign": regex },
    { "attribution.utmTerm": regex },
    { "attribution.utmContent": regex },
    { "attribution.utmSource": regex },
    { "attribution.trafficSource": regex },
    { "attribution.sourceType": regex },
    { "attribution.referrerHost": regex },
  ];
}

function uniqueNonEmpty(values = []) {
  return [...new Set(values.map((item) => normalizeText(item)).filter(Boolean))];
}

function hasUsefulAttribution(attribution = {}) {
  return [
    attribution?.trafficSource,
    attribution?.sourceType,
    attribution?.trafficType,
    attribution?.utmSource,
    attribution?.utmMedium,
    attribution?.utmCampaign,
    attribution?.utmTerm,
    attribution?.utmContent,
    attribution?.referrerHost,
    attribution?.searchEngine,
    // An event carrying only a click id is the most useful kind there is.
    attribution?.gclid,
    attribution?.gbraid,
    attribution?.wbraid,
    attribution?.campaignId,
    attribution?.gadCampaignId,
  ].some((value) => Boolean(normalizeText(value)));
}

/**
 * Used to pick between several events for the same visitor. A click id or a
 * resolved campaign id outranks a bare utm_campaign, which is empty on
 * auto-tagged Google traffic.
 */
function hasCampaignAttribution(attribution = {}) {
  return Boolean(
    normalizeText(attribution?.gclid) ||
      normalizeText(attribution?.gbraid) ||
      normalizeText(attribution?.wbraid) ||
      normalizeText(attribution?.campaignId) ||
      normalizeText(attribution?.utmCampaign),
  );
}

function setPreferredAttribution(map, key, attribution) {
  if (!key || !hasUsefulAttribution(attribution)) {
    return;
  }
  const existing = map.get(key);
  if (!existing || (!hasCampaignAttribution(existing) && hasCampaignAttribution(attribution))) {
    map.set(key, attribution);
  }
}

function mergeAttributionWithFallback(primary = {}, fallback = {}) {
  if (!fallback || typeof fallback !== "object" || !hasUsefulAttribution(fallback)) {
    return primary || {};
  }

  const merged = { ...(primary || {}) };
  [
    "trafficSource",
    "sourceType",
    "trafficType",
    "isPaid",
    "referrerUrl",
    "referrerHost",
    "searchEngine",
    "utmSource",
    "utmMedium",
    "utmCampaign",
    "utmTerm",
    "utmContent",
    // Click identifiers live on the visitor event for manually created leads,
    // so the fallback has to carry them or the CRM shows "none" for a lead
    // that demonstrably came from an ad.
    "utmId",
    "gclid",
    "gbraid",
    "wbraid",
    "msclkid",
    "srsltid",
    "gadCampaignId",
    "gadSource",
    "adGroupId",
    "campaignId",
    "campaignName",
    "adGroupName",
    "landingPage",
  ].forEach((key) => {
    const hasPrimaryValue =
      key === "isPaid"
        ? typeof merged[key] === "boolean"
        : Boolean(normalizeText(merged[key]));
    if (!hasPrimaryValue && fallback[key] !== undefined && fallback[key] !== null) {
      merged[key] = fallback[key];
    }
  });

  return merged;
}

export async function resolveVisitorAttributionMatches(value) {
  const query = buildVisitorAttributionSearchQuery(value);
  if (!query) {
    return { rfids: [], sessionIds: [] };
  }

  const eventQuery = { ...query, eventType: "landing_page_view" };
  const [eventRfids, eventSessionIds] = await Promise.all([
    VisitorEvent.distinct("rfid", eventQuery),
    VisitorEvent.distinct("sessionId", eventQuery),
  ]);

  return {
    rfids: uniqueNonEmpty(eventRfids),
    sessionIds: uniqueNonEmpty(eventSessionIds),
  };
}

export async function enrichCrmLeadsWithVisitorAttribution(leads = []) {
  const items = Array.isArray(leads) ? leads : [];
  if (items.length === 0) {
    return items;
  }

  const rfids = uniqueNonEmpty(items.map((lead) => lead?.rfid));
  const sessionIds = uniqueNonEmpty(items.map((lead) => lead?.sessionId));
  if (rfids.length === 0 && sessionIds.length === 0) {
    return items;
  }

  const matchConditions = [];
  if (rfids.length > 0) {
    matchConditions.push({ rfid: { $in: rfids } });
  }
  if (sessionIds.length > 0) {
    matchConditions.push({ sessionId: { $in: sessionIds } });
  }

  const match = matchConditions.length === 1 ? matchConditions[0] : { $or: matchConditions };
  const events = await VisitorEvent.find({ ...match, eventType: "landing_page_view" })
    .sort({ eventAt: -1, createdAt: -1 })
    .select({ rfid: 1, sessionId: 1, attribution: 1 })
    .limit(1000)
    .lean();

  const attributionByRfid = new Map();
  const attributionBySession = new Map();
  events.forEach((item) => {
    if (!hasUsefulAttribution(item?.attribution)) {
      return;
    }
    const rfid = normalizeText(item?.rfid);
    const sessionId = normalizeText(item?.sessionId);
    setPreferredAttribution(attributionByRfid, rfid, item.attribution);
    setPreferredAttribution(attributionBySession, sessionId, item.attribution);
  });

  return items.map((lead) => {
    const fallback =
      attributionByRfid.get(normalizeText(lead?.rfid)) ||
      attributionBySession.get(normalizeText(lead?.sessionId)) ||
      null;
    if (!fallback) {
      return lead;
    }
    return {
      ...lead,
      attribution: mergeAttributionWithFallback(lead?.attribution, fallback),
    };
  });
}

/** One lookup read: campaign id -> name, for the ids that still need one. */
async function loadCampaignNames(campaignIds = []) {
  if (campaignIds.length === 0) {
    return new Map();
  }
  const rows = await GoogleAdsCampaign.find({ campaignId: { $in: campaignIds } })
    .select({ campaignId: 1, campaignName: 1 })
    .lean();
  return new Map(
    rows
      .filter((row) => normalizeText(row?.campaignName))
      .map((row) => [normalizeText(row.campaignId), normalizeText(row.campaignName)]),
  );
}

/**
 * Fills in attribution.campaignName from the googleadscampaigns lookup.
 *
 * Auto-tagged Google traffic supplies only a numeric campaign id, so a lead
 * from it shows a bare number. seed-google-ads-campaigns.cjs backfills the
 * stored rows, but that only fixes history - a lead created tomorrow would
 * carry an empty name again. Resolving here covers both, so the lookup stays
 * the single source of truth and there is nothing to re-run.
 *
 * An id the lookup has never seen means a campaign built after the lookup was
 * last filled, so the lookup re-syncs itself from the Google Ads API and the
 * name resolves on the same request. See googleAdsCampaignSync.js - it is
 * cooldown-guarded and never throws, so the worst case here is the bare id
 * that would have been shown anyway.
 *
 * Manually tagged traffic already puts a readable slug in utm_campaign, so a
 * non-numeric id is left exactly as it is - it IS the name.
 */
export async function enrichCrmLeadsWithCampaignNames(leads = []) {
  const items = Array.isArray(leads) ? leads : [];
  if (items.length === 0) {
    return items;
  }

  const pending = uniqueNonEmpty(
    items.map((lead) => {
      if (normalizeText(lead?.attribution?.campaignName)) {
        return "";
      }
      const id = normalizeText(lead?.attribution?.campaignId);
      return /^\d+$/.test(id) ? id : "";
    }),
  );
  if (pending.length === 0) {
    return items;
  }

  const nameById = await loadCampaignNames(pending);

  const missing = pending.filter((id) => !nameById.has(id));
  if (missing.length > 0) {
    const sync = await syncGoogleAdsCampaigns();
    // Re-reading is pointless when the cooldown skipped the sync - the lookup
    // is exactly what it was a moment ago.
    if (sync?.ran && sync?.written > 0) {
      (await loadCampaignNames(missing)).forEach((name, id) => nameById.set(id, name));
    }
  }

  if (nameById.size === 0) {
    return items;
  }

  return items.map((lead) => {
    if (normalizeText(lead?.attribution?.campaignName)) {
      return lead;
    }
    const name = nameById.get(normalizeText(lead?.attribution?.campaignId));
    if (!name) {
      return lead;
    }
    return { ...lead, attribution: { ...(lead.attribution || {}), campaignName: name } };
  });
}

export function parsePositiveInt(value, fallback = 1, min = 1, max = Number.MAX_SAFE_INTEGER) {
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, parsed));
}

export const IST_OFFSET_MINUTES = 330;

export function toStartOfDay(date) {
  const shifted = new Date(date.getTime() + IST_OFFSET_MINUTES * 60_000);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - IST_OFFSET_MINUTES * 60_000);
}

export function toEndOfDay(date) {
  const shifted = new Date(date.getTime() + IST_OFFSET_MINUTES * 60_000);
  shifted.setUTCHours(23, 59, 59, 999);
  return new Date(shifted.getTime() - IST_OFFSET_MINUTES * 60_000);
}

export function parseDate(value) {
  const text = normalizeText(value);
  if (!text) {
    return null;
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed;
}

export function getRangeStart(range = "7d") {
  const normalized = normalizeText(range).toLowerCase();
  const now = new Date();
  if (normalized === "today") {
    return toStartOfDay(now);
  }

  const days = normalized === "30d" ? 30 : 7;
  const start = new Date(now);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return toStartOfDay(start);
}

export function normalizeDateRangeFromParams(searchParams) {
  const dateFrom = parseDate(searchParams.get("dateFrom") || searchParams.get("from"));
  const dateTo = parseDate(searchParams.get("dateTo") || searchParams.get("to"));

  if (!dateFrom && !dateTo) {
    return null;
  }

  const from = dateFrom ? toStartOfDay(dateFrom) : null;
  const to = dateTo ? toEndOfDay(dateTo) : null;

  return {
    from,
    to,
  };
}

export function toTimelineItem({
  actionType = "note",
  title = "",
  description = "",
  metadata = {},
  createdBy = null,
} = {}) {
  return {
    actionType: normalizeText(actionType).toLowerCase() || "note",
    title: normalizeText(title),
    description: normalizeText(description),
    metadata: metadata && typeof metadata === "object" ? metadata : {},
    createdBy: toObjectId(createdBy),
    createdAt: new Date(),
  };
}

export function formatCrmLeadPayload(doc) {
  const lead = doc?._doc ? doc._doc : doc;
  const followUps = Array.isArray(lead?.followUps)
    ? lead.followUps
        .map((item) => ({
          id: item?._id?.toString?.() || "",
          followUpType: normalizeText(item?.followUpType),
          nextFollowUpAt: item?.nextFollowUpAt ? new Date(item.nextFollowUpAt).toISOString() : "",
          note: normalizeText(item?.note),
          status: normalizeText(item?.status) || "pending",
          completedAt: item?.completedAt ? new Date(item.completedAt).toISOString() : "",
          completedBy: item?.completedBy ? String(item.completedBy) : "",
          createdBy: item?.createdBy ? String(item.createdBy) : "",
          createdAt: item?.createdAt ? new Date(item.createdAt).toISOString() : "",
          updatedAt: item?.updatedAt ? new Date(item.updatedAt).toISOString() : "",
        }))
        .sort((a, b) => new Date(b.nextFollowUpAt || 0).getTime() - new Date(a.nextFollowUpAt || 0).getTime())
    : [];

  const timeline = Array.isArray(lead?.timeline)
    ? lead.timeline
        .map((item) => ({
          actionType: normalizeText(item?.actionType),
          title: normalizeText(item?.title),
          description: normalizeText(item?.description),
          metadata: item?.metadata && typeof item.metadata === "object" ? item.metadata : {},
          createdBy: item?.createdBy ? String(item.createdBy) : "",
          createdAt: item?.createdAt ? new Date(item.createdAt).toISOString() : "",
        }))
        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
    : [];

  return {
    id: lead?._id?.toString?.() || "",
    source: normalizeText(lead?.source),
    sourceRefId: normalizeText(lead?.sourceRefId),
    leadAssignmentId: lead?.leadAssignmentId ? String(lead.leadAssignmentId) : "",
    rfid: normalizeText(lead?.rfid),
    sessionId: normalizeText(lead?.sessionId),
    isProvisional: Boolean(lead?.isProvisional),
    provisionalArchivedAt: lead?.provisionalArchivedAt
      ? new Date(lead.provisionalArchivedAt).toISOString()
      : "",
    name: normalizeText(lead?.name),
    mobile: normalizeText(lead?.mobile),
    email: normalizeText(lead?.email),
    pageUrl: normalizeText(lead?.pageUrl),
    location: {
      address: normalizeText(lead?.location?.address),
      city: normalizeText(lead?.location?.city),
      state: normalizeText(lead?.location?.state),
      country: normalizeText(lead?.location?.country),
      pincode: normalizeText(lead?.location?.pincode),
      locationSource: normalizeText(lead?.location?.locationSource),
    },
    attribution: {
      trafficSource: normalizeText(lead?.attribution?.trafficSource),
      sourceType: normalizeText(lead?.attribution?.sourceType),
      referrerUrl: normalizeText(lead?.attribution?.referrerUrl),
      referrerHost: normalizeText(lead?.attribution?.referrerHost),
      searchEngine: normalizeText(lead?.attribution?.searchEngine),
      utmSource: normalizeText(lead?.attribution?.utmSource),
      utmMedium: normalizeText(lead?.attribution?.utmMedium),
      utmCampaign: normalizeText(lead?.attribution?.utmCampaign),
      utmTerm: normalizeText(lead?.attribution?.utmTerm),
      utmContent: normalizeText(lead?.attribution?.utmContent),
      utmId: normalizeText(lead?.attribution?.utmId),
      // The click identifiers. Kept separate - a gclid is not a campaign id and
      // the two must never be shown in the same field.
      gclid: normalizeText(lead?.gclid) || normalizeText(lead?.attribution?.gclid),
      gbraid: normalizeText(lead?.gbraid) || normalizeText(lead?.attribution?.gbraid),
      wbraid: normalizeText(lead?.wbraid) || normalizeText(lead?.attribution?.wbraid),
      msclkid: normalizeText(lead?.attribution?.msclkid),
      srsltid: normalizeText(lead?.attribution?.srsltid),
      gadCampaignId: normalizeText(lead?.attribution?.gadCampaignId),
      // Resolved: utmId -> utmCampaign -> gadCampaignId.
      campaignId: normalizeText(lead?.attribution?.campaignId),
      campaignName: normalizeText(lead?.attribution?.campaignName),
      adGroupName: normalizeText(lead?.attribution?.adGroupName),
      landingPage: normalizeText(lead?.attribution?.landingPage),
    },
    assignedUser: {
      id: lead?.assignedUserId ? String(lead.assignedUserId) : "",
      name: normalizeText(lead?.assignedUserName),
      phone: normalizeText(lead?.assignedUserPhone),
    },
    requirement: normalizeText(lead?.requirement),
    clientType: normalizeCrmKey(lead?.clientType, "not_specified"),
    clientBudgets: Array.isArray(lead?.clientBudgets)
      ? lead.clientBudgets.map((item) => normalizeCrmKey(item)).filter(Boolean)
      : [],
    shortNotes: Array.isArray(lead?.shortNotes)
      ? lead.shortNotes.map((item) => normalizeCrmKey(item)).filter(Boolean)
      : [],
    lostReasons: Array.isArray(lead?.lostReasons)
      ? lead.lostReasons.map((item) => normalizeCrmKey(item)).filter(Boolean)
      : [],
    manualLeadSource: normalizeText(lead?.manualLeadSource),
    leadStatus: normalizeLeadStatus(lead?.leadStatus, "new"),
    leadQuality: normalizeLeadQuality(lead?.leadQuality, "warm"),
    productSold: normalizeText(lead?.productSold),
    notes: normalizeText(lead?.notes),
    conversion: {
      isConverted: Boolean(lead?.conversion?.isConverted),
      conversionType: normalizeText(lead?.conversion?.conversionType),
      orderId: lead?.conversion?.orderId ? String(lead.conversion.orderId) : "",
      orderNumber: normalizeText(lead?.conversion?.orderNumber),
      orderValue: Number(lead?.conversion?.orderValue) || 0,
      convertedAt: lead?.conversion?.convertedAt
        ? new Date(lead.conversion.convertedAt).toISOString()
        : "",
    },
    // PotentialLead_Offline state. The button is one-shot, so the UI needs
    // to know it has already fired - and why it did not, when it did not.
    potentialLead: {
      // marked = the agent pressed the button. sent = Google accepted the
      // upload. These are now different moments because uploading is queued.
      marked: Boolean(lead?.potentialLeadMarkedAt),
      sent: Boolean(lead?.potentialLeadConversionSent),
      markedAt: lead?.potentialLeadMarkedAt
        ? new Date(lead.potentialLeadMarkedAt).toISOString()
        : "",
      sentAt: lead?.potentialLeadSentAt ? new Date(lead.potentialLeadSentAt).toISOString() : "",
      skipReason: normalizeText(lead?.potentialLeadSkipReason),
      doubleCounted: Boolean(lead?.potentialLeadDoubleCounted),
    },
    followUps,
    timeline,
    createdAt: lead?.createdAt ? new Date(lead.createdAt).toISOString() : "",
    updatedAt: lead?.updatedAt ? new Date(lead.updatedAt).toISOString() : "",
    lastStatusUpdatedAt: lead?.lastStatusUpdatedAt
      ? new Date(lead.lastStatusUpdatedAt).toISOString()
      : "",
    lastStatusUpdatedBy: lead?.lastStatusUpdatedBy ? String(lead.lastStatusUpdatedBy) : "",
  };
}

export async function getCrmAssignableUsers() {
  const users = await User.find({
    role: { $in: CRM_LEAD_ASSIGNABLE_ROLE_IDS },
    isActive: { $ne: false },
    $or: [{ status: "active" }, { status: { $exists: false } }, { status: null }],
  })
    .sort({ name: 1 })
    .select("_id name email role roleName whatsappNumber mobileNumber phone")
    .lean();

  return users.map((item) => ({
    id: item?._id?.toString?.() || "",
    name: normalizeText(item?.name),
    email: normalizeEmail(item?.email),
    role: normalizeText(item?.role),
    roleName: normalizeText(item?.roleName),
    phone: normalizePhone(item?.whatsappNumber || item?.mobileNumber || item?.phone),
  }));
}

export async function buildLeadQuery(searchParams) {
  const source = normalizeSource(searchParams.get("source"));
  const status = normalizeLeadStatus(searchParams.get("status"));
  const quality = normalizeLeadQuality(searchParams.get("quality"));
  const city = normalizeText(searchParams.get("city"));
  const campaign = normalizeText(searchParams.get("campaign"));
  const sales = normalizeText(searchParams.get("sales"));
  const assignedUserId = toObjectId(searchParams.get("assignedUserId") || searchParams.get("assigned_to"));
  const search = normalizeText(searchParams.get("search")).slice(0, 120);
  const clientType = normalizeCrmKey(searchParams.get("clientType"));
  const clientBudget = normalizeCrmKey(searchParams.get("clientBudget"));
  const shortNote = normalizeCrmKey(searchParams.get("shortNote"));
  const lostReason = normalizeCrmKey(searchParams.get("lostReason"));
  const followUpView = normalizeText(searchParams.get("followUp")).toLowerCase();
  const dateRange = normalizeDateRangeFromParams(searchParams);
  const [campaignAttributionMatches, searchAttributionMatches] = await Promise.all([
    campaign ? resolveVisitorAttributionMatches(campaign) : Promise.resolve({ rfids: [], sessionIds: [] }),
    search ? resolveVisitorAttributionMatches(search) : Promise.resolve({ rfids: [], sessionIds: [] }),
  ]);

  const query = {};
  const andConditions = [];

  // Provisional leads are WhatsApp clicks captured before the customer gave a
  // number. They carry the click attribution but are not workable, so they stay
  // out of the sales queue until a mobile arrives. "provisional=include" shows
  // them alongside real leads, "provisional=only" shows just them.
  const provisionalView = normalizeText(searchParams.get("provisional")).toLowerCase();
  if (provisionalView === "only") {
    andConditions.push({ isProvisional: true, provisionalArchivedAt: null });
  } else if (provisionalView === "archived") {
    andConditions.push({ isProvisional: true, provisionalArchivedAt: { $ne: null } });
  } else if (provisionalView !== "include") {
    andConditions.push({ isProvisional: { $ne: true } });
  }

  if (source) {
    andConditions.push({ source });
  }
  if (status) {
    andConditions.push({ leadStatus: status });
  } else {
    andConditions.push({ leadStatus: { $ne: "lost" } });
  }
  if (quality) {
    andConditions.push({ leadQuality: quality });
  }
  if (city) {
    andConditions.push({ "location.city": new RegExp(escapeRegex(city), "i") });
  }
  if (campaign) {
    const regex = new RegExp(escapeRegex(campaign), "i");
    const campaignConditions = [{ "attribution.utmCampaign": regex }];
    if (campaignAttributionMatches.rfids.length > 0) {
      campaignConditions.push({ rfid: { $in: campaignAttributionMatches.rfids } });
    }
    if (campaignAttributionMatches.sessionIds.length > 0) {
      campaignConditions.push({ sessionId: { $in: campaignAttributionMatches.sessionIds } });
    }
    andConditions.push({ $or: campaignConditions });
  }
  if (sales) {
    andConditions.push({ assignedUserName: new RegExp(escapeRegex(sales), "i") });
  }
  if (assignedUserId) {
    andConditions.push({ assignedUserId });
  }
  if (clientType) {
    andConditions.push({ clientType });
  }
  if (clientBudget) {
    andConditions.push({ clientBudgets: clientBudget });
  }
  if (shortNote) {
    andConditions.push({ shortNotes: shortNote });
  }
  if (lostReason) {
    andConditions.push({ lostReasons: lostReason });
  }

  if (dateRange?.from || dateRange?.to) {
    const createdAt = {};
    if (dateRange.from) {
      createdAt.$gte = dateRange.from;
    }
    if (dateRange.to) {
      createdAt.$lte = dateRange.to;
    }
    andConditions.push({ createdAt });
  }

  const now = new Date();
  const endToday = toEndOfDay(now);

  if (followUpView === "today") {
    andConditions.push({
      followUps: {
        $elemMatch: {
          status: "pending",
          nextFollowUpAt: { $gte: now, $lte: endToday },
        },
      },
    });
  }

  if (followUpView === "overdue") {
    andConditions.push({
      followUps: {
        $elemMatch: {
          status: "pending",
          nextFollowUpAt: { $lt: now },
        },
      },
    });
  }

  if (followUpView === "upcoming") {
    andConditions.push({
      followUps: {
        $elemMatch: {
          status: "pending",
          nextFollowUpAt: { $gt: endToday },
        },
      },
    });
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    const searchConditions = [
      { name: regex },
      { mobile: regex },
      { email: regex },
      { rfid: regex },
      { assignedUserName: regex },
      ...buildAttributionDirectSearchConditions(regex),
    ];
    if (searchAttributionMatches.rfids.length > 0) {
      searchConditions.push({ rfid: { $in: searchAttributionMatches.rfids } });
    }
    if (searchAttributionMatches.sessionIds.length > 0) {
      searchConditions.push({ sessionId: { $in: searchAttributionMatches.sessionIds } });
    }
    andConditions.push({ $or: searchConditions });
  }

  if (andConditions.length === 1) {
    return andConditions[0];
  }

  if (andConditions.length > 1) {
    query.$and = andConditions;
  }

  return query;
}

export async function countFollowUpBuckets(match = {}) {
  const now = new Date();
  const endToday = toEndOfDay(now);

  const rows = await CrmLead.aggregate([
    { $match: match },
    { $unwind: "$followUps" },
    { $match: { "followUps.status": "pending" } },
    {
      $group: {
        _id: {
          $switch: {
            branches: [
              {
                case: {
                  $and: [
                    { $gte: ["$followUps.nextFollowUpAt", now] },
                    { $lte: ["$followUps.nextFollowUpAt", endToday] },
                  ],
                },
                then: "today",
              },
              {
                case: { $lt: ["$followUps.nextFollowUpAt", now] },
                then: "overdue",
              },
              {
                case: { $gt: ["$followUps.nextFollowUpAt", endToday] },
                then: "upcoming",
              },
            ],
            default: "other",
          },
        },
        count: { $sum: 1 },
      },
    },
  ]);

  const map = {
    today: 0,
    overdue: 0,
    upcoming: 0,
  };

  rows.forEach((item) => {
    const key = normalizeText(item?._id).toLowerCase();
    if (key in map) {
      map[key] = Number(item?.count) || 0;
    }
  });

  return map;
}
