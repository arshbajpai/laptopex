// "g" is what Google writes into utm_medium on NCR/auto-tagged traffic.
const PAID_MEDIUMS = new Set(["cpc", "ppc", "paid", "ads", "g"]);
const SEARCH_ENGINE_DOMAINS = ["google.", "bing.", "yahoo.", "duckduckgo.", "ecosia."];
const AI_DOMAIN_RULES = [
  { match: "chatgpt.com", source: "chatgpt" },
  { match: "perplexity.ai", source: "perplexity" },
  { match: "gemini.google.com", source: "gemini" },
];

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeLower(value) {
  return normalizeText(value).toLowerCase();
}

function normalizeUtm(value, max = 160) {
  return normalizeLower(value).slice(0, max);
}

function normalizeSource(value) {
  return normalizeLower(value).replace(/[^a-z0-9._-]+/g, "_").replace(/^_+|_+$/g, "");
}

function toUrl(value, fallbackOrigin = "https://laptopex.local") {
  const text = normalizeText(value);
  if (!text) {
    return null;
  }

  try {
    return new URL(text);
  } catch {
    try {
      return new URL(text, fallbackOrigin);
    } catch {
      return null;
    }
  }
}

function hostWithoutWww(hostname) {
  return normalizeLower(hostname).replace(/^www\./, "");
}

function getReferrerHost(referrerUrl) {
  const parsed = toUrl(referrerUrl);
  if (!parsed) {
    return "";
  }
  return hostWithoutWww(parsed.hostname);
}

function getPageSearchParams({ pageUrl = "", pagePath = "" } = {}) {
  const fromUrl = toUrl(pageUrl);
  if (fromUrl) {
    return fromUrl.searchParams;
  }

  const fromPath = toUrl(pagePath);
  if (fromPath) {
    return fromPath.searchParams;
  }

  return new URLSearchParams();
}

function hasUtmValues(utm = {}) {
  return Boolean(
    normalizeUtm(utm.source) ||
      normalizeUtm(utm.medium) ||
      normalizeUtm(utm.campaign) ||
      normalizeUtm(utm.term) ||
      normalizeUtm(utm.content),
  );
}

function detectSearchEngine(host) {
  const normalized = normalizeLower(host);
  if (!normalized) {
    return "";
  }
  if (normalized.includes("google.")) {
    return "google";
  }
  if (normalized.includes("bing.")) {
    return "bing";
  }
  if (normalized.includes("yahoo.")) {
    return "yahoo";
  }
  if (normalized.includes("duckduckgo.")) {
    return "duckduckgo";
  }
  if (normalized.includes("ecosia.")) {
    return "ecosia";
  }
  return "";
}

function isSearchEngineHost(host) {
  const normalized = normalizeLower(host);
  if (!normalized) {
    return false;
  }
  return SEARCH_ENGINE_DOMAINS.some((domain) => normalized.includes(domain));
}

function detectAiSource(host) {
  const normalized = normalizeLower(host);
  if (!normalized) {
    return "";
  }
  const rule = AI_DOMAIN_RULES.find(
    (item) => normalized === item.match || normalized.endsWith(`.${item.match}`),
  );
  return rule ? rule.source : "";
}

function containsSrsltid(context = {}) {
  const params = getPageSearchParams(context);
  if (params.has("srsltid")) {
    return true;
  }

  const pageUrl = normalizeLower(context.pageUrl);
  const pagePath = normalizeLower(context.pagePath);
  return pageUrl.includes("srsltid=") || pagePath.includes("srsltid=");
}

function containsFbclid(context = {}) {
  const params = getPageSearchParams(context);
  if (params.has("fbclid")) {
    return true;
  }

  const pageUrl = normalizeLower(context.pageUrl);
  const pagePath = normalizeLower(context.pagePath);
  return pageUrl.includes("fbclid=") || pagePath.includes("fbclid=");
}

/** Query-string names for every identifier we persist. */
const CLICK_ID_PARAMS = {
  gclid: "gclid",
  gbraid: "gbraid",
  wbraid: "wbraid",
  msclkid: "msclkid",
  srsltid: "srsltid",
  gadCampaignId: "gad_campaignid",
  gadSource: "gad_source",
  adGroupId: "adgroupid",
};

/**
 * Click identifiers are case-sensitive and must never be lowercased.
 * Values sent by the producer win; the page query string is the fallback so
 * already-queued messages and cached browser bundles still resolve.
 */
function normalizeClickIds(raw = {}, pagePath = "", pageUrl = "") {
  const params = getPageSearchParams({ pageUrl, pagePath });
  const source = raw && typeof raw === "object" ? raw : {};
  const nested = source.clickIds && typeof source.clickIds === "object" ? source.clickIds : {};
  const output = {};
  Object.entries(CLICK_ID_PARAMS).forEach(([key, param]) => {
    const provided = nested[key] ?? nested[param] ?? source[key] ?? source[param];
    output[key] = normalizeText(provided || params.get(param) || "").slice(0, 512);
  });
  return output;
}

/** Resolution order is fixed: utm_id -> utm_campaign -> gad_campaignid. */
function resolveCampaignId({ utmId = "", utmCampaign = "", gadCampaignId = "" } = {}) {
  return normalizeText(utmId) || normalizeText(utmCampaign) || normalizeText(gadCampaignId) || "";
}

/** Click ids plus the resolved campaign id, for use inside the classifier. */
function readClickIds(clickIds, pageContext = {}) {
  const params = getPageSearchParams(pageContext);
  const ids = normalizeClickIds(clickIds, pageContext.pagePath, pageContext.pageUrl);
  return {
    ...ids,
    campaignId: resolveCampaignId({
      utmId: normalizeText(clickIds?.utmId || params.get("utm_id")),
      utmCampaign: normalizeText(clickIds?.utmCampaign || params.get("utm_campaign")),
      gadCampaignId: ids.gadCampaignId,
    }),
  };
}

function buildLegacyAttributionFields(classification, referrerHost, utmSource) {
  const normalizedSource = normalizeSource(classification.source || utmSource || "");
  const normalizedType = normalizeLower(classification.trafficType);
  const searchEngine =
    normalizedType === "organic" ? detectSearchEngine(referrerHost) || "search_engine" : "";

  if (normalizedType === "paid") {
    return {
      trafficSource: `${normalizedSource || "unknown_paid"}_ads`,
      sourceType: "paid",
      searchEngine: detectSearchEngine(normalizedSource),
    };
  }

  if (normalizedType === "organic") {
    return {
      trafficSource: `${searchEngine || "search_engine"}_organic`,
      sourceType: "organic_search",
      searchEngine,
    };
  }

  if (normalizedType === "ai") {
    return {
      trafficSource: `${normalizedSource || "ai"}_ai`,
      sourceType: "ai",
      searchEngine: "",
    };
  }

  if (normalizedType === "referral") {
    return {
      trafficSource: "referral",
      sourceType: "referral",
      searchEngine: "",
    };
  }

  return {
    trafficSource: "direct",
    sourceType: "direct",
    searchEngine: "",
  };
}

function isUnpaidTrafficType(trafficType) {
  const normalized = normalizeLower(trafficType);
  return normalized === "organic" || normalized === "referral" || normalized === "direct" || normalized === "ai";
}

function classifyTrafficContext({
  utm = {},
  clickIds = {},
  referrerUrl = "",
  pageUrl = "",
  pagePath = "",
} = {}) {
  const normalizedUtm = {
    source: normalizeUtm(utm.source, 120),
    medium: normalizeUtm(utm.medium, 120),
    campaign: normalizeUtm(utm.campaign, 160),
    term: normalizeUtm(utm.term, 160),
    content: normalizeUtm(utm.content, 160),
  };
  const referrerHost = getReferrerHost(referrerUrl);
  const hasUtm = hasUtmValues(normalizedUtm);
  const pageContext = { pageUrl, pagePath };
  const ids = readClickIds(clickIds, pageContext);
  const hasGoogleClickId = Boolean(ids.gclid || ids.gbraid || ids.wbraid);

  // RULE 0: A Google click identifier is proof of a paid click. It outranks
  // every other signal because auto-tagged traffic arrives with utm_campaign
  // empty - keying off utm_campaign is what misclassified 3,711 paid visits
  // as organic.
  if (hasGoogleClickId) {
    const campaign = normalizeSource(ids.campaignId) || "paid_default";
    return {
      trafficType: "paid",
      isPaid: true,
      channel: "google_ads",
      source: "google",
      campaign,
      referrerHost,
      ruleMatched: ids.gclid ? "rule_0_gclid" : ids.gbraid ? "rule_0_gbraid" : "rule_0_wbraid",
      isUnpaid: false,
      ...buildLegacyAttributionFields(
        { trafficType: "paid", source: "google", campaign },
        referrerHost,
        normalizedUtm.source,
      ),
    };
  }

  // RULE 0b: gad_campaignid without a click id is still auto-tagged Google Ads.
  if (ids.gadCampaignId) {
    const campaign = normalizeSource(ids.campaignId) || "paid_default";
    return {
      trafficType: "paid",
      isPaid: true,
      channel: "google_ads",
      source: "google",
      campaign,
      referrerHost,
      ruleMatched: "rule_0b_gad_campaignid",
      isUnpaid: false,
      ...buildLegacyAttributionFields(
        { trafficType: "paid", source: "google", campaign },
        referrerHost,
        normalizedUtm.source,
      ),
    };
  }

  // RULE 0c: Microsoft click id. Treated as paid for the same reason as
  // gclid - leaving a known paid click id unclassified repeats the bug.
  if (ids.msclkid) {
    const campaign = normalizeSource(ids.campaignId) || "paid_default";
    return {
      trafficType: "paid",
      isPaid: true,
      channel: "microsoft_ads",
      source: "bing",
      campaign,
      referrerHost,
      ruleMatched: "rule_0c_msclkid",
      isUnpaid: false,
      ...buildLegacyAttributionFields(
        { trafficType: "paid", source: "bing", campaign },
        referrerHost,
        normalizedUtm.source,
      ),
    };
  }

  // RULE 1: Paid medium. NOTE: a non-empty utm_campaign alone is deliberately
  // NOT a paid signal - newsletters and organic social carry campaign tags too.
  if (PAID_MEDIUMS.has(normalizedUtm.medium)) {
    const source = normalizeSource(normalizedUtm.source) || "unknown_paid";
    const campaign = normalizeSource(ids.campaignId) || "paid_default";
    return {
      trafficType: "paid",
      isPaid: true,
      channel: "paid_other",
      source,
      campaign,
      referrerHost,
      ruleMatched: "rule_1_paid_medium",
      isUnpaid: false,
      ...buildLegacyAttributionFields(
        { trafficType: "paid", source, campaign },
        referrerHost,
        normalizedUtm.source,
      ),
    };
  }

  // RULE 1b: srsltid with no click id is a Google free product listing, which
  // is unpaid. Checked before the referrer rules so it cannot fall through.
  if (ids.srsltid) {
    return {
      trafficType: "organic",
      isPaid: false,
      channel: "google_free_listing",
      source: "google",
      campaign: "organic_default",
      referrerHost,
      ruleMatched: "rule_1b_srsltid_free_listing",
      isUnpaid: true,
      ...buildLegacyAttributionFields(
        { trafficType: "organic", source: "google", campaign: "organic_default" },
        referrerHost || "google.com",
        normalizedUtm.source,
      ),
    };
  }

  // RULE 2: Organic search
  if (!hasUtm && isSearchEngineHost(referrerHost)) {
    return {
      trafficType: "organic",
      isPaid: false,
      channel: "google_organic",
      source: "search_engine",
      campaign: "organic_default",
      referrerHost,
      ruleMatched: "rule_2_organic_referrer",
      isUnpaid: true,
      ...buildLegacyAttributionFields(
        { trafficType: "organic", source: "search_engine", campaign: "organic_default" },
        referrerHost,
        normalizedUtm.source,
      ),
    };
  }

  // RULE 3: AI traffic
  const aiSource = detectAiSource(referrerHost);
  if (aiSource) {
    return {
      trafficType: "ai",
      isPaid: false,
      source: aiSource,
      campaign: "ai_default",
      referrerHost,
      channel: "ai",
      ruleMatched: "rule_3_ai",
      isUnpaid: true,
      ...buildLegacyAttributionFields(
        { trafficType: "ai", source: aiSource, campaign: "ai_default" },
        referrerHost,
        normalizedUtm.source,
      ),
    };
  }

  // EXTRA RULE: Facebook paid edge (only when no UTM)
  if (!hasUtm && referrerHost.includes("facebook.") && containsFbclid(pageContext)) {
    return {
      trafficType: "paid",
      isPaid: true,
      source: "facebook",
      campaign: "fb_paid_unknown",
      referrerHost,
      channel: "social_paid",
      ruleMatched: "edge_facebook_fbclid_paid",
      isUnpaid: false,
      ...buildLegacyAttributionFields(
        { trafficType: "paid", source: "facebook", campaign: "fb_paid_unknown" },
        referrerHost,
        normalizedUtm.source,
      ),
    };
  }

  // RULE 4: Referral
  if (referrerHost) {
    const referralSource = normalizeSource(referrerHost) || "referral";
    return {
      trafficType: "referral",
      isPaid: false,
      source: referralSource,
      campaign: "referral_default",
      referrerHost,
      channel: "referral",
      ruleMatched: "rule_4_referral",
      isUnpaid: true,
      ...buildLegacyAttributionFields(
        { trafficType: "referral", source: referralSource, campaign: "referral_default" },
        referrerHost,
        normalizedUtm.source,
      ),
    };
  }

  // RULE 5: Direct
  if (!hasUtm && !referrerHost) {
    return {
      trafficType: "direct",
      isPaid: false,
      source: "direct",
      campaign: "direct_default",
      referrerHost: "",
      channel: "direct",
      ruleMatched: "rule_5_direct",
      isUnpaid: true,
      ...buildLegacyAttributionFields(
        { trafficType: "direct", source: "direct", campaign: "direct_default" },
        "",
        normalizedUtm.source,
      ),
    };
  }

  // Fallback: UTM tags present but no click id and no paid medium. This used
  // to return isPaid:true, which is exactly the "campaign implies paid"
  // inference FIX 4 forbids. Unknown traffic is now unpaid.
  const fallbackSource = normalizeSource(normalizedUtm.source) || "other";
  const fallbackCampaign = normalizeSource(ids.campaignId) || "other_default";
  return {
    trafficType: "other",
    isPaid: false,
    channel: "other",
    source: fallbackSource,
    campaign: fallbackCampaign,
    referrerHost,
    ruleMatched: "fallback_tagged_unpaid",
    isUnpaid: true,
    ...buildLegacyAttributionFields(
      { trafficType: "other", source: fallbackSource, campaign: fallbackCampaign },
      referrerHost,
      normalizedUtm.source,
    ),
  };
}

module.exports = {
  classifyTrafficContext,
  isUnpaidTrafficType,
  normalizeClickIds,
  resolveCampaignId,
  readClickIds,
  CLICK_ID_PARAMS,
};
