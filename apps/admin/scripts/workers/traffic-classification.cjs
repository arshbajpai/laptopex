const PAID_MEDIUMS = new Set(["cpc", "ppc", "paid", "ads"]);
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

  // RULE 1: Paid traffic (highest priority)
  if (PAID_MEDIUMS.has(normalizedUtm.medium) || normalizedUtm.campaign) {
    const source = normalizeSource(normalizedUtm.source) || "unknown_paid";
    const campaign = normalizeSource(normalizedUtm.campaign) || "paid_default";
    return {
      trafficType: "paid",
      isPaid: true,
      source,
      campaign,
      referrerHost,
      ruleMatched: "rule_1_paid",
      isUnpaid: false,
      ...buildLegacyAttributionFields(
        { trafficType: "paid", source, campaign },
        referrerHost,
        normalizedUtm.source,
      ),
    };
  }

  // RULE 2: Organic search (srsltid force-organic when no UTM)
  if (!hasUtm && (containsSrsltid(pageContext) || isSearchEngineHost(referrerHost))) {
    return {
      trafficType: "organic",
      isPaid: false,
      source: "search_engine",
      campaign: "organic_default",
      referrerHost,
      ruleMatched: containsSrsltid(pageContext) ? "rule_2_organic_srsltid" : "rule_2_organic_referrer",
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
      ruleMatched: "rule_5_direct",
      isUnpaid: true,
      ...buildLegacyAttributionFields(
        { trafficType: "direct", source: "direct", campaign: "direct_default" },
        "",
        normalizedUtm.source,
      ),
    };
  }

  // Backward-safe fallback for partial UTM payloads that do not match a strict rule.
  const fallbackSource = normalizeSource(normalizedUtm.source) || "unknown_paid";
  const fallbackCampaign = normalizeSource(normalizedUtm.campaign) || "paid_default";
  return {
    trafficType: "paid",
    isPaid: true,
    source: fallbackSource,
    campaign: fallbackCampaign,
    referrerHost,
    ruleMatched: "fallback_partial_utm_paid",
    isUnpaid: false,
    ...buildLegacyAttributionFields(
      { trafficType: "paid", source: fallbackSource, campaign: fallbackCampaign },
      referrerHost,
      normalizedUtm.source,
    ),
  };
}

module.exports = {
  classifyTrafficContext,
  isUnpaidTrafficType,
};
