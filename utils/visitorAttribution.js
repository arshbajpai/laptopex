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

function normalizeUtmValue(value) {
  return normalizeText(value).toLowerCase().slice(0, 160);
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
    };
  } catch {
    return {};
  }
}

function getHostFromUrl(value) {
  const normalizedUrl = normalizeUrl(value);
  if (!normalizedUrl) {
    return "";
  }

  try {
    return new URL(normalizedUrl).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function isSearchEngineHost(host) {
  return /(google\.|bing\.|yahoo\.|duckduckgo\.|baidu\.|yandex\.)/i.test(host);
}

function isSocialHost(host) {
  return /(facebook\.|instagram\.|linkedin\.|twitter\.|t\.co|youtube\.|pinterest\.|whatsapp\.|tiktok\.)/i.test(
    host,
  );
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
  return "";
}

export function classifyTrafficSource({
  utmSource = "",
  utmMedium = "",
  referrerUrl = "",
} = {}) {
  const source = normalizeUtmValue(utmSource);
  const medium = normalizeUtmValue(utmMedium);
  const referrer = normalizeUrl(referrerUrl);
  const referrerHost = getHostFromUrl(referrer);

  if (source) {
    if (/(cpc|ppc|paid|ads|display)/i.test(medium)) {
      return {
        trafficSource: `${source}_ads`,
        sourceType: "paid",
        referrerHost,
        searchEngine: resolveSearchEngine(source) || "",
      };
    }
    if (/(social|paid_social)/i.test(medium)) {
      return {
        trafficSource: "social",
        sourceType: "social",
        referrerHost,
        searchEngine: "",
      };
    }
    if (/(email|newsletter)/i.test(medium)) {
      return {
        trafficSource: "email",
        sourceType: "email",
        referrerHost,
        searchEngine: "",
      };
    }
    if (/(organic|seo)/i.test(medium)) {
      return {
        trafficSource: `${source}_organic`,
        sourceType: "organic_search",
        referrerHost,
        searchEngine: resolveSearchEngine(source) || "",
      };
    }
    return {
      trafficSource: source,
      sourceType: "campaign",
      referrerHost,
      searchEngine: resolveSearchEngine(source) || "",
    };
  }

  if (!referrerHost) {
    return {
      trafficSource: "direct",
      sourceType: "direct",
      referrerHost: "",
      searchEngine: "",
    };
  }

  if (isSearchEngineHost(referrerHost)) {
    return {
      trafficSource: `${resolveSearchEngine(referrerHost) || "search"}_organic`,
      sourceType: "organic_search",
      referrerHost,
      searchEngine: resolveSearchEngine(referrerHost),
    };
  }

  if (isSocialHost(referrerHost)) {
    return {
      trafficSource: "social",
      sourceType: "social",
      referrerHost,
      searchEngine: "",
    };
  }

  return {
    trafficSource: "referral",
    sourceType: "referral",
    referrerHost,
    searchEngine: "",
  };
}

export function normalizeAttributionPayload(raw = {}, fallbackPageUrl = "") {
  const pageUrl = normalizeUrl(raw?.pageUrl || raw?.page_url || fallbackPageUrl);
  const referrerUrl = normalizeUrl(raw?.referrerUrl || raw?.referrer_url || raw?.referrer);
  const fromUrl = parseUtmFromUrl(pageUrl);

  const utmSource = normalizeUtmValue(raw?.utmSource || raw?.utm_source || fromUrl.utmSource);
  const utmMedium = normalizeUtmValue(raw?.utmMedium || raw?.utm_medium || fromUrl.utmMedium);
  const utmCampaign = normalizeUtmValue(
    raw?.utmCampaign || raw?.utm_campaign || fromUrl.utmCampaign,
  );
  const utmTerm = normalizeUtmValue(raw?.utmTerm || raw?.utm_term || fromUrl.utmTerm);
  const utmContent = normalizeUtmValue(
    raw?.utmContent || raw?.utm_content || fromUrl.utmContent,
  );

  const classified = classifyTrafficSource({
    utmSource,
    utmMedium,
    referrerUrl,
  });

  return {
    trafficSource: classified.trafficSource,
    sourceType: classified.sourceType,
    referrerUrl,
    referrerHost: classified.referrerHost,
    searchEngine: classified.searchEngine,
    utmSource,
    utmMedium,
    utmCampaign,
    utmTerm,
    utmContent,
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
