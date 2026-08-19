import { normalizeCityName, UNKNOWN_CITY } from "@/utils/cityNormalizer";

/**
 * The aggregation stages every CRM report is built on.
 *
 * Extracted so "sales qualified" has exactly one definition. It used to live
 * inline in the reports route only, which meant any second report would have
 * quietly invented its own - and two pages disagreeing about how many sales
 * there were is worse than having no second page.
 */

function normalizeText(value) {
  return String(value || "").trim();
}

/**
 * A WhatsApp click is not a lead.
 *
 * `upsertProvisionalWhatsappLead` banks a CrmLead the moment somebody taps
 * WhatsApp, so the click id survives while it still exists. That row has no
 * mobile number and nobody can work it; it only becomes a lead when a sales
 * agent maps it by RFID and a number arrives, which is what clears the flag.
 *
 * Counting those rows as leads is not a rounding error - 421 of the last seven
 * days' 749 rows are unmapped clicks. It also lands unevenly per agent, so a
 * sales comparison built on the raw count is measuring how many clicks each
 * agent was assigned, not how many leads they worked.
 *
 * The all-leads list has always applied this. Every other count is being
 * brought in line with it, which is why this lives here rather than being
 * repeated per route.
 */
export const REAL_LEAD_MATCH = { isProvisional: { $ne: true } };

/**
 * Adds the guard to a $match. Any `isProvisional` the caller passed is
 * deliberately overridden - the guard is not negotiable, and a route that
 * genuinely wants unmapped clicks (whatsapp-clicks, the journey) must query
 * for them directly rather than talk this one out of it.
 */
export function withRealLeads(match = {}) {
  return { ...match, ...REAL_LEAD_MATCH };
}

/** Statuses that mean a human has actually worked the lead. */
export const CONTACTED_STATUSES = [
  "contacted",
  "interested",
  "follow_up",
  "negotiation",
  "sales_qualified",
  "converted",
  "not_interested",
  "lost",
];

/** Statuses that closed without a sale. */
export const LOST_STATUSES = ["lost", "not_interested"];

/**
 * A lead counts as sales qualified when:
 *
 *  - it came from an order, and that order is neither pending nor cancelled; or
 *  - it did not come from an order, and its status says qualified or converted.
 *
 * The order lookup is what stops a cancelled order from reporting a sale, and
 * it is why status alone is not enough.
 */
export function buildLeadAnalyticsStages() {
  return [
    {
      $addFields: {
        normalizedSource: { $toLower: { $ifNull: ["$source", ""] } },
        normalizedLeadStatus: { $toLower: { $ifNull: ["$leadStatus", ""] } },
        normalizedLeadQuality: { $toLower: { $ifNull: ["$leadQuality", ""] } },
        normalizedConversionType: { $toLower: { $ifNull: ["$conversion.conversionType", ""] } },
        sourceRefOrderId: {
          $cond: [
            {
              $regexMatch: {
                input: { $ifNull: ["$sourceRefId", ""] },
                regex: /^[a-fA-F0-9]{24}$/,
              },
            },
            { $toObjectId: "$sourceRefId" },
            null,
          ],
        },
      },
    },
    {
      $lookup: {
        from: "orders",
        let: {
          conversionOrderId: "$conversion.orderId",
          sourceOrderId: "$sourceRefOrderId",
        },
        pipeline: [
          {
            $match: {
              $expr: {
                $or: [
                  { $eq: ["$_id", "$$conversionOrderId"] },
                  { $eq: ["$_id", "$$sourceOrderId"] },
                ],
              },
            },
          },
          { $project: { _id: 1, orderStatus: 1 } },
          { $limit: 1 },
        ],
        as: "linkedOrderDocs",
      },
    },
    {
      $addFields: {
        linkedOrderStatus: {
          $toLower: { $ifNull: [{ $first: "$linkedOrderDocs.orderStatus" }, ""] },
        },
        isOrderRelatedLead: {
          $or: [
            { $eq: ["$normalizedSource", "order"] },
            { $eq: ["$normalizedConversionType", "order"] },
          ],
        },
        isSalesQualifiedStatus: {
          $in: ["$normalizedLeadStatus", ["sales_qualified", "converted"]],
        },
      },
    },
    {
      $addFields: {
        isQualifiedLead: {
          $or: [
            {
              $and: [
                { $eq: ["$isOrderRelatedLead", true] },
                { $ne: ["$linkedOrderStatus", ""] },
                { $ne: ["$linkedOrderStatus", "pending"] },
                { $ne: ["$linkedOrderStatus", "cancelled"] },
              ],
            },
            {
              $and: [
                { $eq: ["$isOrderRelatedLead", false] },
                { $eq: ["$isSalesQualifiedStatus", true] },
              ],
            },
          ],
        },
        // Deliberately broader than attribution.isPaid alone. 2,010 leads carry
        // the flag while only 1,891 carry trafficType "paid", and auto-tagged
        // traffic can arrive with neither - a click id is proof on its own.
        isPaidLead: {
          $or: [
            { $eq: ["$attribution.isPaid", true] },
            { $eq: [{ $toLower: { $ifNull: ["$attribution.trafficType", ""] } }, "paid"] },
            { $ne: [{ $ifNull: ["$attribution.gclid", ""] }, ""] },
            { $ne: [{ $ifNull: ["$attribution.gbraid", ""] }, ""] },
            { $ne: [{ $ifNull: ["$attribution.wbraid", ""] }, ""] },
            { $ne: [{ $ifNull: ["$gclid", ""] }, ""] },
            { $ne: [{ $ifNull: ["$gbraid", ""] }, ""] },
            { $ne: [{ $ifNull: ["$wbraid", ""] }, ""] },
            {
              $in: [
                { $toLower: { $ifNull: ["$attribution.utmMedium", ""] } },
                ["cpc", "ppc", "paid", "ads", "g"],
              ],
            },
          ],
        },
        isContactedLead: { $in: ["$normalizedLeadStatus", CONTACTED_STATUSES] },
        isLostLead: { $in: ["$normalizedLeadStatus", LOST_STATUSES] },
        // campaignId is already resolved utm_id -> utm_campaign -> gad_campaignid
        // upstream, but 4,523 leads have it null while utm_campaign still holds
        // a readable slug, so the slug is the fallback rather than a blank row.
        campaignKey: {
          $let: {
            vars: {
              cid: { $trim: { input: { $ifNull: ["$attribution.campaignId", ""] } } },
              utm: { $trim: { input: { $ifNull: ["$attribution.utmCampaign", ""] } } },
            },
            in: { $cond: [{ $ne: ["$$cid", ""] }, "$$cid", "$$utm"] },
          },
        },
        keywordKey: { $toLower: { $trim: { input: { $ifNull: ["$attribution.utmTerm", ""] } } } },
        cityKey: { $trim: { input: { $ifNull: ["$location.city", ""] } } },
        trafficTypeKey: { $toLower: { $ifNull: ["$attribution.trafficType", ""] } },
        orderValue: { $ifNull: ["$conversion.orderValue", 0] },
      },
    },
  ];
}

/** Revenue only counts on a lead that actually qualified. */
export const REVENUE_SUM = {
  $sum: { $cond: ["$isQualifiedLead", { $ifNull: ["$conversion.orderValue", 0] }, 0] },
};

export const QUALIFIED_SUM = { $sum: { $cond: ["$isQualifiedLead", 1, 0] } };

export function percent(value, total) {
  const denominator = Number(total) || 0;
  if (!denominator) {
    return 0;
  }
  return Number(((Number(value) / denominator) * 100).toFixed(1));
}

/**
 * Turns a stored campaign key into something a human can act on.
 *
 * Auto-tagged traffic stores a bare numeric id and manually tagged traffic
 * stores a slug, so the SAME campaign can appear under two keys. Both are run
 * through the id->name lookup and then folded together on the resolved name,
 * which is the only thing that can prove they are one campaign.
 */
export function buildCampaignResolver(campaignDocs = []) {
  const byId = new Map();
  campaignDocs.forEach((doc) => {
    const id = normalizeText(doc?.campaignId);
    if (!id) {
      return;
    }
    byId.set(id, {
      name: normalizeText(doc?.campaignName) || id,
      channelType: normalizeText(doc?.advertisingChannelType),
      campaignStatus: normalizeText(doc?.status),
    });
  });

  const byName = new Map();
  campaignDocs.forEach((doc) => {
    const name = normalizeText(doc?.campaignName);
    if (name) {
      byName.set(name.toLowerCase(), byId.get(normalizeText(doc?.campaignId)));
    }
  });

  return function resolveCampaign(rawKey, { isPaid = false, trafficType = "" } = {}) {
    const key = normalizeText(rawKey);

    if (!key) {
      // An unpaid lead has no campaign and never will; labelling it "(none)"
      // hides which unpaid channel it came from, which is half the report.
      const channel = normalizeText(trafficType).toLowerCase();

      // A PAID lead with no campaign tag is a tracking gap worth seeing, not an
      // organic lead. Folding the two together would hide ad spend inside the
      // free traffic row, which is the opposite of what this report is for.
      if (isPaid) {
        return {
          key: "~paid_untagged",
          name: "Paid — campaign not tagged",
          channelType: "",
          campaignStatus: "",
          isTracked: false,
        };
      }

      if (channel) {
        return {
          key: `~${channel}`,
          name: `${channel.charAt(0).toUpperCase()}${channel.slice(1)} (no campaign)`,
          channelType: "",
          campaignStatus: "",
          isTracked: false,
        };
      }

      return {
        key: "~untagged",
        name: "Untagged",
        channelType: "",
        campaignStatus: "",
        isTracked: false,
      };
    }

    const fromId = byId.get(key);
    if (fromId) {
      return { key: fromId.name.toLowerCase(), ...fromId, isTracked: true };
    }

    const fromName = byName.get(key.toLowerCase());
    if (fromName) {
      return { key: fromName.name.toLowerCase(), ...fromName, isTracked: true };
    }

    // A numeric id the lookup does not know is worse than useless on screen -
    // say so rather than printing a number nobody can match to a campaign.
    if (/^\d+$/.test(key)) {
      return {
        key,
        name: `Unknown campaign (${key})`,
        channelType: "",
        campaignStatus: "",
        isTracked: false,
      };
    }

    return { key: key.toLowerCase(), name: key, channelType: "", campaignStatus: "", isTracked: false };
  };
}

/**
 * Folds the 185 free-text city spellings down to the canonical set. Bengaluru,
 * Bangalore, Banglore and bangalore are one row, not four.
 */
export function resolveCityLabel(rawCity) {
  // normalizeCityName takes the string; resolveLeadCity in the same module takes
  // a whole lead. Passing a string to the wrong one silently returns "unknown"
  // for every city, which is exactly what it did here once.
  const resolved = normalizeCityName(rawCity);
  if (!resolved || resolved === UNKNOWN_CITY) {
    return "Unknown";
  }
  return resolved.replace(/\b\w/g, (character) => character.toUpperCase());
}

/** Turns a stored key like `not_contacted` into `Not Contacted`. */
export function humanizeKey(value) {
  const text = normalizeText(value);
  if (!text) {
    return "Unspecified";
  }
  return text
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

/**
 * Merges rows that share a resolved label, summing every numeric field.
 * Used after campaign and city resolution, where two stored keys can collapse
 * into one real thing.
 */
export function foldRows(rows = [], keyOf, mergeExtra) {
  const merged = new Map();
  rows.forEach((row) => {
    const key = keyOf(row);
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, { ...row });
      return;
    }
    Object.entries(row).forEach(([field, value]) => {
      if (typeof value === "number") {
        existing[field] = (Number(existing[field]) || 0) + value;
      }
    });
    if (typeof mergeExtra === "function") {
      mergeExtra(existing, row);
    }
  });
  return [...merged.values()];
}
