function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeUrl(value) {
  const text = normalizeText(value);
  if (!text) {
    return "";
  }

  try {
    const parsed = new URL(text);
    return parsed.toString();
  } catch {
    return "";
  }
}

function parseUrlLike(value) {
  const text = normalizeText(value);
  if (!text) {
    return null;
  }

  try {
    return new URL(text);
  } catch {
    try {
      return new URL(text, "https://laptopex.local");
    } catch {
      return null;
    }
  }
}

function normalizeUtmValue(value) {
  return normalizeText(value).toLowerCase().slice(0, 160);
}

function normalizeSourceToken(value) {
  return normalizeText(value)
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function hasAnyUtm({
  utmSource = "",
  utmMedium = "",
  utmCampaign = "",
  utmTerm = "",
  utmContent = "",
} = {}) {
  return Boolean(
    normalizeUtmValue(utmSource) ||
      normalizeUtmValue(utmMedium) ||
      normalizeUtmValue(utmCampaign) ||
      normalizeUtmValue(utmTerm) ||
      normalizeUtmValue(utmContent),
  );
}

function parseQueryParams(pageUrl = "", pagePath = "") {
  const fromUrl = parseUrlLike(pageUrl);
  if (fromUrl) {
    return fromUrl.searchParams;
  }

  const fromPath = parseUrlLike(pagePath);
  if (fromPath) {
    return fromPath.searchParams;
  }

  return new URLSearchParams();
}

function hasSearchParam(context = {}, key = "") {
  if (!key) {
    return false;
  }
  const params = parseQueryParams(context.pageUrl, context.pagePath);
  if (params.has(key)) {
    return true;
  }

  const pageUrl = normalizeText(context.pageUrl).toLowerCase();
  const pagePath = normalizeText(context.pagePath).toLowerCase();
  return pageUrl.includes(`${key.toLowerCase()}=`) || pagePath.includes(`${key.toLowerCase()}=`);
}

export function parseUtmFromUrl(value) {
  const normalizedUrl = normalizeUrl(value);
  if (!normalizedUrl) {
    return {};
  }

  try {
    const parsed = new URL(normalizedUrl);
    const params = parsed.searchParams;
    return {
      utmSource: normalizeUtmValue(params.get("utm_source")),
      utmMedium: normalizeUtmValue(params.get("utm_medium")),
      utmCampaign: normalizeUtmValue(params.get("utm_campaign")),
      utmTerm: normalizeUtmValue(params.get("utm_term")),
      utmContent: normalizeUtmValue(params.get("utm_content")),
      gclid: normalizeText(params.get("gclid")).slice(0, 200),
    };
  } catch {
    return {};
  }
}

function getHostFromUrl(value) {
  const parsed = parseUrlLike(value);
  if (!parsed) {
    return "";
  }
  return normalizeText(parsed.hostname).toLowerCase().replace(/^www\./, "");
}

function isSearchEngineHost(host) {
  return /(google\.|bing\.|yahoo\.|duckduckgo\.|ecosia\.)/i.test(host);
}

function resolveSearchEngine(host) {
  if (/google\./i.test(host)) {
    return "google";
  }
  if (/bing\./i.test(host)) {
    return "bing";
  }
  if (/yahoo\./i.test(host)) {
    return "yahoo";
  }
  if (/duckduckgo\./i.test(host)) {
    return "duckduckgo";
  }
  if (/ecosia\./i.test(host)) {
    return "ecosia";
  }
  return "";
}

function detectAiSource(host) {
  const normalized = normalizeText(host).toLowerCase();
  if (!normalized) {
    return "";
  }
  if (normalized === "chatgpt.com" || normalized.endsWith(".chatgpt.com")) {
    return "chatgpt";
  }
  if (normalized === "perplexity.ai" || normalized.endsWith(".perplexity.ai")) {
    return "perplexity";
  }
  if (normalized === "gemini.google.com" || normalized.endsWith(".gemini.google.com")) {
    return "gemini";
  }
  return "";
}

function buildLegacyTrafficFields(trafficType, source, referrerHost) {
  const normalizedSource = normalizeSourceToken(source);

  if (trafficType === "paid") {
    return {
      trafficSource: `${normalizedSource || "unknown_paid"}_ads`,
      sourceType: "paid",
      searchEngine: resolveSearchEngine(normalizedSource) || "",
    };
  }

  if (trafficType === "organic") {
    const searchEngine = resolveSearchEngine(referrerHost) || "search_engine";
    return {
      trafficSource: `${searchEngine}_organic`,
      sourceType: "organic_search",
      searchEngine,
    };
  }

  if (trafficType === "ai") {
    return {
      trafficSource: `${normalizedSource || "ai"}_ai`,
      sourceType: "ai",
      searchEngine: "",
    };
  }

  if (trafficType === "referral") {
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

function buildClassification({
  trafficType = "direct",
  isPaid = false,
  source = "direct",
  campaign = "direct_default",
  referrerHost = "",
  ruleMatched = "",
}) {
  const legacy = buildLegacyTrafficFields(trafficType, source, referrerHost);
  return {
    trafficType,
    isPaid,
    source,
    campaign,
    referrerHost,
    ruleMatched,
    ...legacy,
  };
}

export function isUnpaidTrafficType(value) {
  const trafficType = normalizeText(value).toLowerCase();
  return trafficType === "organic" || trafficType === "referral" || trafficType === "direct" || trafficType === "ai";
}

export function classifyTrafficSource({
  utmSource = "",
  utmMedium = "",
  utmCampaign = "",
  utmTerm = "",
  utmContent = "",
  referrerUrl = "",
  pageUrl = "",
  pagePath = "",
} = {}) {
  const source = normalizeUtmValue(utmSource).slice(0, 120);
  const medium = normalizeUtmValue(utmMedium).slice(0, 120);
  const campaign = normalizeUtmValue(utmCampaign).slice(0, 160);
  const term = normalizeUtmValue(utmTerm).slice(0, 160);
  const content = normalizeUtmValue(utmContent).slice(0, 160);
  const referrer = normalizeUrl(referrerUrl);
  const referrerHost = getHostFromUrl(referrer);
  const hasUtm = hasAnyUtm({
    utmSource: source,
    utmMedium: medium,
    utmCampaign: campaign,
    utmTerm: term,
    utmContent: content,
  });
  const hasSrsltid = hasSearchParam({ pageUrl, pagePath }, "srsltid");
  const hasFbclid = hasSearchParam({ pageUrl, pagePath }, "fbclid");
  const aiSource = detectAiSource(referrerHost);

  // RULE 1: PAID TRAFFIC
  if (["cpc", "ppc", "paid", "ads"].includes(medium) || campaign) {
    return buildClassification({
      trafficType: "paid",
      isPaid: true,
      source: normalizeSourceToken(source) || "unknown_paid",
      campaign: normalizeSourceToken(campaign) || "paid_default",
      referrerHost,
      ruleMatched: "rule_1_paid",
    });
  }

  // RULE 2: ORGANIC SEARCH
  if (!hasUtm && (hasSrsltid || isSearchEngineHost(referrerHost))) {
    return buildClassification({
      trafficType: "organic",
      isPaid: false,
      source: "search_engine",
      campaign: "organic_default",
      referrerHost,
      ruleMatched: hasSrsltid ? "rule_2_organic_srsltid" : "rule_2_organic_referrer",
    });
  }

  // RULE 3: AI TRAFFIC
  if (aiSource) {
    return buildClassification({
      trafficType: "ai",
      isPaid: false,
      source: aiSource,
      campaign: "ai_default",
      referrerHost,
      ruleMatched: "rule_3_ai",
    });
  }

  // EXTRA LOGIC: Facebook ad clicks without UTM.
  if (!hasUtm && referrerHost.includes("facebook.") && hasFbclid) {
    return buildClassification({
      trafficType: "paid",
      isPaid: true,
      source: "facebook",
      campaign: "fb_paid_unknown",
      referrerHost,
      ruleMatched: "edge_facebook_fbclid_paid",
    });
  }

  // RULE 4: REFERRAL
  if (referrerHost) {
    return buildClassification({
      trafficType: "referral",
      isPaid: false,
      source: normalizeSourceToken(referrerHost) || "referral",
      campaign: "referral_default",
      referrerHost,
      ruleMatched: "rule_4_referral",
    });
  }

  // RULE 5: DIRECT
  if (!hasUtm && !referrerHost) {
    return buildClassification({
      trafficType: "direct",
      isPaid: false,
      source: "direct",
      campaign: "direct_default",
      referrerHost: "",
      ruleMatched: "rule_5_direct",
    });
  }

  // Fallback for partial UTM payloads that don't match strict rules.
  return buildClassification({
    trafficType: "paid",
    isPaid: true,
    source: normalizeSourceToken(source) || "unknown_paid",
    campaign: normalizeSourceToken(campaign) || "paid_default",
    referrerHost,
    ruleMatched: "fallback_partial_utm_paid",
  });
}

export function normalizeAttributionPayload(raw = {}, fallbackPageUrl = "") {
  const pageUrl = normalizeUrl(raw?.pageUrl || raw?.page_url || fallbackPageUrl);
  const pagePath = normalizeText(raw?.pagePath || raw?.page_path || "");
  const referrerUrl = normalizeUrl(raw?.referrerUrl || raw?.referrer_url || raw?.referrer);
  const fromUrl = parseUtmFromUrl(pageUrl);

  const utmSource = normalizeUtmValue(raw?.utmSource || raw?.utm_source || fromUrl.utmSource).slice(
    0,
    120,
  );
  const utmMedium = normalizeUtmValue(raw?.utmMedium || raw?.utm_medium || fromUrl.utmMedium).slice(
    0,
    120,
  );
  const utmCampaign = normalizeUtmValue(
    raw?.utmCampaign || raw?.utm_campaign || fromUrl.utmCampaign,
  ).slice(0, 160);
  const utmTerm = normalizeUtmValue(raw?.utmTerm || raw?.utm_term || fromUrl.utmTerm).slice(
    0,
    160,
  );
  const utmContent = normalizeUtmValue(
    raw?.utmContent || raw?.utm_content || fromUrl.utmContent,
  ).slice(0, 160);
  const gclid = normalizeText(raw?.gclid || fromUrl.gclid).slice(0, 200);

  const classified = classifyTrafficSource({
    utmSource,
    utmMedium,
    utmCampaign,
    utmTerm,
    utmContent,
    referrerUrl,
    pageUrl,
    pagePath,
  });

  return {
    trafficSource: classified.trafficSource,
    sourceType: classified.sourceType,
    trafficType: classified.trafficType,
    isPaid: Boolean(classified.isPaid),
    referrerUrl,
    referrerHost: classified.referrerHost,
    searchEngine: classified.searchEngine,
    utmSource,
    utmMedium,
    utmCampaign,
    utmTerm,
    utmContent,
    gclid,
  };
}

export function mapTrafficSourceLabel(value) {
  const source = normalizeUtmValue(value);
  if (!source || source === "direct") {
    return "Direct";
  }
  if (source === "social") {
    return "Social";
  }
  if (source === "referral") {
    return "Referral";
  }
  if (source === "email") {
    return "Email";
  }
  if (source.endsWith("_ads")) {
    return `${source.replace(/_ads$/, "").toUpperCase()} Ads`;
  }
  if (source.endsWith("_organic")) {
    return `${source.replace(/_organic$/, "").toUpperCase()} Organic`;
  }
  if (source.endsWith("_ai")) {
    return `${source.replace(/_ai$/, "").toUpperCase()} AI`;
  }
  return source.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

export function normalizeTrafficDateRange(range) {
  const normalized = normalizeText(range).toLowerCase();
  if (normalized === "today") {
    return "today";
  }
  if (normalized === "30d") {
    return "30d";
  }
  return "7d";
}
