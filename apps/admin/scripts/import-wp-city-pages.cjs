/* eslint-disable no-console */
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { MongoClient } = require("mongodb");

const GURGAON_STYLE_SLUGS = new Set([
  "second-hand-laptop-in-noida",
  "second-hand-laptop-in-gurgaon",
  "second-hand-laptop-in-bangalore",
]);

const CITY_TEMPLATE_KEYS = {
  city_1: "city-sales-v1",
  city_2: "city-sales-v2",
};

const FALLBACK_INFO_CARDS = [
  {
    title: "3 Year Warranty",
    description:
      "Each laptop is guaranteed to be reliable and meet your needs thanks to strict quality checks and repair processes.",
    image:
      "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/warranty.webp",
  },
  {
    title: "Imported Business Laptop",
    description: "LaptopEx offers high-quality imported business laptops with the best deals in India.",
    image:
      "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/imported.webp",
  },
  {
    title: "20 Days Return / Replacement",
    description:
      "LaptopEx offers a 20-day return and replacement policy to ensure peace of mind with your purchase.",
    image:
      "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/20-days-Retrun-Replacement.webp",
  },
];

const FALLBACK_CITY1_HERO_IMAGE =
  "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/second-hand-laptop-mobile.webp";
const FALLBACK_CITY2_HERO_IMAGE =
  "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2024/03/laptopex-banner.webp";
const FALLBACK_QUOTE_IMAGE =
  "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/premium-quality-refurbished-laptop.webp";
const FALLBACK_PARTNER_BG =
  "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/corporate-banner-11-copy1-copy.webp";
const S3_UPLOADS_BASE =
  "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/";

function readIfExists(filePath) {
  if (!fs.existsSync(filePath)) {
    return "";
  }

  return fs.readFileSync(filePath, "utf8");
}

function parseEnvText(text) {
  const result = {};
  const lines = text.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    result[key] = value;
  }

  return result;
}

function loadMongoConfig(projectRoot) {
  const env = {
    ...parseEnvText(readIfExists(path.join(projectRoot, ".env"))),
    ...parseEnvText(readIfExists(path.join(projectRoot, ".env.local"))),
  };

  return {
    uri: env.MONGODB_URI || "",
    dbName: env.MONGODB_DB || "laptopex",
  };
}

function parseWpConfig(wpConfigText) {
  const getDefine = (name) => {
    const regex = new RegExp(`define\\(\\s*['"]${name}['"]\\s*,\\s*['"]([^'"]*)['"]\\s*\\)`);
    const match = wpConfigText.match(regex);
    return match ? match[1] : "";
  };

  const prefixMatch = wpConfigText.match(/\$table_prefix\s*=\s*['"]([^'"]+)['"]\s*;/);
  const dbHostRaw = getDefine("DB_HOST") || "localhost";
  const [host, portRaw] = dbHostRaw.split(":");
  const port = Number(portRaw || "3306");

  return {
    dbName: getDefine("DB_NAME"),
    dbUser: getDefine("DB_USER"),
    dbPassword: getDefine("DB_PASSWORD"),
    dbHost: host || "localhost",
    dbPort: Number.isFinite(port) ? port : 3306,
    tablePrefix: prefixMatch ? prefixMatch[1] : "wp_",
  };
}

function runMysqlQuery(mysqlConfig, query) {
  const mysqlBin = process.env.MYSQL_BIN || "C:\\xampp\\mysql\\bin\\mysql.exe";
  const args = [
    "-h",
    mysqlConfig.dbHost,
    "-P",
    String(mysqlConfig.dbPort),
    "-u",
    mysqlConfig.dbUser,
  ];

  if (mysqlConfig.dbPassword) {
    args.push(`-p${mysqlConfig.dbPassword}`);
  }

  args.push("-D", mysqlConfig.dbName, "-N", "-B", "-e", query);
  return execFileSync(mysqlBin, args, { encoding: "utf8", maxBuffer: 1024 * 1024 * 128 }).trim();
}

function queryTabRows(mysqlConfig, query) {
  const output = runMysqlQuery(mysqlConfig, query);
  if (!output) {
    return [];
  }

  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.split("\t"));
}

function decodeHexValue(value) {
  if (!value || value === "NULL") {
    return "";
  }

  try {
    return Buffer.from(value, "hex").toString("utf8");
  } catch {
    return "";
  }
}

function parseDate(value) {
  if (!value) {
    return new Date();
  }

  const normalized = String(value).trim().replace(" ", "T");
  if (!normalized || normalized.startsWith("0000-00-00")) {
    return new Date();
  }

  const date = new Date(normalized.endsWith("Z") ? normalized : `${normalized}Z`);
  if (Number.isNaN(date.getTime())) {
    return new Date();
  }

  return date;
}

function parseSeoIndex(robotsValue) {
  if (!robotsValue) {
    return true;
  }

  const raw = String(robotsValue).toLowerCase();
  return !raw.includes("noindex");
}

function stripTags(value = "") {
  return String(value)
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/p>/gi, " ")
    .replace(/<[^>]+>/g, " ");
}

function decodeHtmlEntities(value = "") {
  return String(value)
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#039;|&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code) => {
      const parsed = Number(code);
      return Number.isFinite(parsed) ? String.fromCharCode(parsed) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => {
      const parsed = Number.parseInt(code, 16);
      return Number.isFinite(parsed) ? String.fromCharCode(parsed) : "";
    });
}

function repairMojibake(value = "") {
  const raw = String(value || "");
  if (!raw) {
    return "";
  }

  let result = raw;
  try {
    const repaired = Buffer.from(raw, "latin1").toString("utf8");
    const score = (text) => (text.match(/[ÂÃâ�]/g) || []).length;
    if (score(repaired) < score(raw)) {
      result = repaired;
    }
  } catch {
    result = raw;
  }

  return result
    .replace(/â€™/g, "'")
    .replace(/â€˜/g, "'")
    .replace(/â€œ|â€\x9d|â€/g, '"')
    .replace(/â€“|â€”/g, "-")
    .replace(/â€¦/g, "...")
    .replace(/â‚¹/g, "₹")
    .replace(/Â/g, "");
}

function cleanText(value = "") {
  const stripped = stripTags(value);
  const decoded = decodeHtmlEntities(stripped);
  const repaired = repairMojibake(decoded);
  return repaired.replace(/\s+/g, " ").trim();
}

function normalizeHref(value = "") {
  const raw = String(value || "").trim();
  if (!raw) {
    return "";
  }

  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    try {
      const parsed = new URL(raw);
      const normalized = parsed.pathname || "/";
      return normalized.endsWith("/") ? normalized.slice(0, -1) || "/" : normalized;
    } catch {
      return raw;
    }
  }

  const ensured = raw.startsWith("/") ? raw : `/${raw}`;
  return ensured.endsWith("/") ? ensured.slice(0, -1) || "/" : ensured;
}

function normalizeWpAssetUrl(value = "") {
  const raw = String(value || "").trim();
  if (!raw) {
    return "";
  }

  if (raw.startsWith("http://localhost/laptopex/wp-content/uploads/")) {
    return `${S3_UPLOADS_BASE}${raw.split("/wp-content/uploads/")[1] || ""}`.replace(/([^:]\/)\/+/g, "$1");
  }

  if (raw.startsWith("https://localhost/laptopex/wp-content/uploads/")) {
    return `${S3_UPLOADS_BASE}${raw.split("/wp-content/uploads/")[1] || ""}`.replace(/([^:]\/)\/+/g, "$1");
  }

  if (raw.startsWith("/wp-content/uploads/")) {
    return `${S3_UPLOADS_BASE}${raw.replace(/^\/wp-content\/uploads\//, "")}`.replace(
      /([^:]\/)\/+/g,
      "$1",
    );
  }

  if (raw.startsWith("wp-content/uploads/")) {
    return `${S3_UPLOADS_BASE}${raw.replace(/^wp-content\/uploads\//, "")}`.replace(
      /([^:]\/)\/+/g,
      "$1",
    );
  }

  return raw;
}

function firstMatchValue(source, regex, groupIndex = 1) {
  if (!source) {
    return "";
  }
  const match = String(source).match(regex);
  if (!match || match[groupIndex] === undefined) {
    return "";
  }
  return String(match[groupIndex] || "").trim();
}

function extractHeadings(html) {
  const results = [];
  const regex = /<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi;
  let match = regex.exec(html);
  while (match) {
    results.push({
      index: match.index,
      level: Number(match[1]),
      text: cleanText(match[2]),
    });
    match = regex.exec(html);
  }
  return results;
}

function extractParagraphAfterIndex(html, startIndex, distanceLimit = 6000) {
  if (!html) return "";
  const from = Math.max(Number(startIndex) || 0, 0);
  const snippet = String(html).slice(from, from + distanceLimit);
  const match = snippet.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
  return match ? cleanText(match[1]) : "";
}

function findHeadingTextAndIndexByContains(html, phrases) {
  const list = Array.isArray(phrases) ? phrases : [phrases];
  const normalized = list.map((item) => String(item || "").toLowerCase()).filter(Boolean);
  if (normalized.length === 0) {
    return null;
  }

  const headings = extractHeadings(html);
  for (const heading of headings) {
    const haystack = heading.text.toLowerCase();
    if (normalized.some((phrase) => haystack.includes(phrase))) {
      return heading;
    }
  }

  return null;
}

function extractBrandRows(html) {
  const rows = [];
  const regex =
    /<a[^>]*href="([^"]+)"[^>]*>\s*<img[^>]*src="([^"]+)"[^>]*class="[^"]*brand-image[^"]*"[\s\S]*?<\/a>[\s\S]*?<h5>[\s\S]*?(?:<a[^>]*>)?([\s\S]*?)(?:<\/a>)?\s*<\/h5>[\s\S]*?<p[^>]*class="[^"]*section-desc[^"]*"[^>]*>([\s\S]*?)<\/p>/gi;
  let match = regex.exec(html);
  while (match) {
    const href = normalizeHref(match[1]);
    const image = normalizeWpAssetUrl(match[2]);
    const title = cleanText(match[3]);
    const description = cleanText(match[4]);
    if (title) {
      rows.push({
        title,
        href: href || "#",
        image,
        description,
      });
    }
    match = regex.exec(html);
  }
  return rows;
}

function iconClassFromBootstrap(iconClasses) {
  const raw = String(iconClasses || "").toLowerCase();
  if (raw.includes("shield")) {
    return "fa-solid fa-shield";
  }
  if (raw.includes("cash")) {
    return "fa-solid fa-money-bill-wave";
  }
  if (raw.includes("arrow-repeat")) {
    return "fa-solid fa-arrows-rotate";
  }
  if (raw.includes("check")) {
    return "fa-solid fa-check";
  }
  return "fa-solid fa-check";
}

function colorClassFromBootstrap(iconClasses) {
  const raw = String(iconClasses || "").toLowerCase();
  if (raw.includes("icon-blue")) {
    return "text-[#0d6efd]";
  }
  if (raw.includes("icon-green")) {
    return "text-[#198754]";
  }
  if (raw.includes("icon-cyan")) {
    return "text-[#0dcaf0]";
  }
  return "text-[#0d6efd]";
}

function parseInfoCardsFromBlock(blockHtml) {
  if (!blockHtml) {
    return [];
  }

  const cards = [];
  const regex =
    /<div[^>]*class="[^"]*card[^"]*"[^>]*>[\s\S]*?<img[^>]*src="([^"]+)"[^>]*>[\s\S]*?<h5[^>]*>([\s\S]*?)<\/h5>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/gi;
  let match = regex.exec(blockHtml);
  while (match) {
    cards.push({
      title: cleanText(match[2]),
      description: cleanText(match[3]),
      image: normalizeWpAssetUrl(match[1]),
    });
    match = regex.exec(blockHtml);
  }

  return cards;
}

function parseQuoteImageFromBlock(blockHtml) {
  if (!blockHtml) {
    return { imageUrl: "", imageAlt: "" };
  }

  const imgMatch = blockHtml.match(/<img[^>]*src="([^"]+)"[^>]*alt="([^"]*)"[^>]*>/i);
  if (!imgMatch) {
    return { imageUrl: "", imageAlt: "" };
  }

  return {
    imageUrl: normalizeWpAssetUrl(imgMatch[1]),
    imageAlt: cleanText(imgMatch[2]),
  };
}

function parsePartnerCtaFromBlock(blockHtml) {
  if (!blockHtml) {
    return { heading: "", backgroundImage: "" };
  }

  const heading = cleanText(firstMatchValue(blockHtml, /<h2[^>]*>([\s\S]*?)<\/h2>/i));
  const backgroundImage = normalizeWpAssetUrl(
    firstMatchValue(blockHtml, /"backgroundImageDesktop"\s*:\s*\{[\s\S]*?"url":"([^"]+)"/i),
  );

  return { heading, backgroundImage };
}

function extractCityName(postTitle, slug) {
  const title = cleanText(postTitle);
  const fromTitle = firstMatchValue(title, /second hand laptop in\s+(.+)$/i);
  if (fromTitle) {
    return fromTitle;
  }

  const fromSlug = String(slug || "")
    .replace(/^second-hand-laptop-in-/, "")
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");

  return fromSlug || "City";
}

function parseCommonContent(html) {
  const trendingHeadingItem = findHeadingTextAndIndexByContains(html, "top trending second hand laptops");
  const topDealsHeadingItem = findHeadingTextAndIndexByContains(
    html,
    "top deals on refurbished & second hand laptop",
  );
  const refurbishedHeadingItem = findHeadingTextAndIndexByContains(html, "refurbished laptops in");
  const brandsHeadingItem = findHeadingTextAndIndexByContains(html, "best refurbished laptop brands in");
  const channelHeadingItem = findHeadingTextAndIndexByContains(
    html,
    "our refurbished laptops channel partners in india",
  );

  return {
    trendingHeading: trendingHeadingItem?.text || "",
    trendingDescription: trendingHeadingItem
      ? extractParagraphAfterIndex(html, trendingHeadingItem.index)
      : "",
    topDealsHeading: topDealsHeadingItem?.text || "",
    topDealsDescription: topDealsHeadingItem
      ? extractParagraphAfterIndex(html, topDealsHeadingItem.index)
      : "",
    refurbishedHeading: refurbishedHeadingItem?.text || "",
    refurbishedIntro: refurbishedHeadingItem
      ? extractParagraphAfterIndex(html, refurbishedHeadingItem.index)
      : "",
    brandsHeading: brandsHeadingItem?.text || "",
    brandsIntro: brandsHeadingItem ? extractParagraphAfterIndex(html, brandsHeadingItem.index) : "",
    channelPartnersHeading: channelHeadingItem?.text || "",
    channelPartnersDescription: channelHeadingItem
      ? extractParagraphAfterIndex(html, channelHeadingItem.index)
      : "",
    brandRows: extractBrandRows(html),
    premiumThreeYearHeading:
      findHeadingTextAndIndexByContains(html, ["premium a++ quality laptops 3-year warranty"])
        ?.text || "Premium A++ Quality Laptops 3-Year Warranty",
    premiumOneYearHeading:
      findHeadingTextAndIndexByContains(html, ["premium a++ quality laptops 1-year warranty"])
        ?.text || "Premium A++ Quality Laptops 1-Year Warranty",
  };
}

function parseCity1Specific(html, cityName) {
  const heroSection = firstMatchValue(
    html,
    /<section[^>]*class="[^"]*banner-section[^"]*"[^>]*>([\s\S]*?)<\/section>/i,
  );

  const h1Inner = firstMatchValue(heroSection, /<h1[^>]*class="[^"]*custom-heading[^"]*"[^>]*>([\s\S]*?)<\/h1>/i);
  const prefixRaw = firstMatchValue(h1Inner, /^([\s\S]*?)<span/i);
  const spanText = cleanText(firstMatchValue(h1Inner, /<span[^>]*>([\s\S]*?)<\/span>/i));
  const suffixRaw = cleanText(firstMatchValue(h1Inner, /<\/span>([\s\S]*)$/i));
  const titlePrefix = cleanText(prefixRaw || "BUY REFURBISHED LAPTOPS WITH");
  const highlightText = cleanText(`${spanText} ${suffixRaw}`.trim()) || `3 YEAR WARRANTY IN ${cityName.toUpperCase()}`;

  const subtitle = cleanText(firstMatchValue(heroSection, /<p[^>]*class="[^"]*lead[^"]*"[^>]*>([\s\S]*?)<\/p>/i));
  const heroImageUrl = normalizeWpAssetUrl(firstMatchValue(heroSection, /<img[^>]*class="[^"]*banner-img[^"]*"[^>]*src="([^"]+)"/i));
  const heroImageAlt = cleanText(firstMatchValue(heroSection, /<img[^>]*class="[^"]*banner-img[^"]*"[^>]*alt="([^"]*)"/i));

  const officeHeadingItem = findHeadingTextAndIndexByContains(html, "visit our");
  const officeHeading = officeHeadingItem?.text || "";
  const officeAddress = officeHeadingItem ? extractParagraphAfterIndex(html, officeHeadingItem.index) : "";
  const officeMapUrl = firstMatchValue(
    String(html).slice(officeHeadingItem?.index || 0, (officeHeadingItem?.index || 0) + 8000),
    /<iframe[^>]*src="([^"]+)"/i,
  );

  return {
    heroHome: {
      titlePrefix: titlePrefix || "BUY REFURBISHED LAPTOPS WITH",
      highlightText,
      subtitle:
        subtitle || "Get Free Trial Before Buying, No Need To Pay If You are Not Satisfied.",
      imageUrl: heroImageUrl || FALLBACK_CITY1_HERO_IMAGE,
      imageAlt: heroImageAlt || "second hand laptop",
    },
    office: {
      heading: officeHeading || `Visit Our ${cityName} Office`,
      address: officeAddress,
      mapEmbedUrl: officeMapUrl,
    },
  };
}

function parseCity2Specific(html, cityName) {
  const heroSection = firstMatchValue(
    html,
    /<div[^>]*class="[^"]*secondhand-laptop-banner[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<!--\s*\/wp:html\s*-->/i,
  );

  const title = cleanText(firstMatchValue(heroSection, /<h1[^>]*class="[^"]*banner-heading[^"]*"[^>]*>([\s\S]*?)<\/h1>/i));
  const heroImageUrl = normalizeWpAssetUrl(firstMatchValue(heroSection, /<img[^>]*class="[^"]*inner-boy[^"]*"[^>]*src="([^"]+)"/i));
  const heroImageAlt = cleanText(firstMatchValue(heroSection, /<img[^>]*class="[^"]*inner-boy[^"]*"[^>]*alt="([^"]*)"/i));

  const features = [];
  const liRegex = /<li>\s*<i[^>]*class="([^"]+)"[^>]*><\/i>\s*([\s\S]*?)<\/li>/gi;
  let liMatch = liRegex.exec(heroSection);
  while (liMatch) {
    features.push({
      text: cleanText(liMatch[2]),
      iconClassName: iconClassFromBootstrap(liMatch[1]),
      colorClassName: colorClassFromBootstrap(liMatch[1]),
    });
    liMatch = liRegex.exec(heroSection);
  }

  const callbackAnchor = firstMatchValue(
    heroSection,
    /<a[^>]*class="[^"]*open-popup[^"]*"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/i,
    0,
  );
  const callbackHref = firstMatchValue(callbackAnchor, /href="([^"]*)"/i);
  const callbackLabel = cleanText(firstMatchValue(callbackAnchor, />([\s\S]*?)<\/a>/i));

  const chatAnchor = firstMatchValue(
    heroSection,
    /<a[^>]*class="[^"]*btn-success[^"]*"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/i,
    0,
  );
  const chatHrefRaw = firstMatchValue(chatAnchor, /href="([^"]*)"/i);
  const chatLabel = cleanText(firstMatchValue(chatAnchor, />([\s\S]*?)<\/a>/i));

  return {
    hero: {
      title: title || `SECOND HAND LAPTOP IN ${cityName.toUpperCase()}`,
      features:
        features.length > 0
          ? features
          : [
              {
                text: "3 Year Warranty",
                iconClassName: "fa-solid fa-shield",
                colorClassName: "text-[#0d6efd]",
              },
              {
                text: "Pay After Delivery",
                iconClassName: "fa-solid fa-money-bill-wave",
                colorClassName: "text-[#198754]",
              },
              {
                text: "20 Days Replacement",
                iconClassName: "fa-solid fa-arrows-rotate",
                colorClassName: "text-[#0dcaf0]",
              },
            ],
      callbackHref: callbackHref || "#callback",
      callbackLabel: callbackLabel || "Get a Call Back",
      chatHref:
        chatHrefRaw && chatHrefRaw !== "[whatsapp_link]"
          ? chatHrefRaw
          : "https://wa.me/917983990134?text=Hi%20LaptopEx",
      chatLabel: chatLabel || "Let's Chat",
      imageUrl: heroImageUrl || FALLBACK_CITY2_HERO_IMAGE,
      imageAlt: heroImageAlt || "Laptop Offer",
    },
  };
}

function buildContentByTemplate({
  templateId,
  html,
  cityName,
  reusableInfoCards,
  reusableQuote,
  reusablePartnerCta,
}) {
  const common = parseCommonContent(html);
  const infoCards = reusableInfoCards.length > 0 ? reusableInfoCards : FALLBACK_INFO_CARDS;

  if (templateId === "city_1") {
    const city1 = parseCity1Specific(html, cityName);
    return {
      heroHome: city1.heroHome,
      trendingHeading: common.trendingHeading || `Top Trending Second Hand Laptops In ${cityName}`,
      trendingLimit: 8,
      premiumThreeYearHeading: common.premiumThreeYearHeading,
      premiumThreeYearLimit: 8,
      premiumOneYearHeading: common.premiumOneYearHeading,
      premiumOneYearLimit: 8,
      refurbishedHeading: common.refurbishedHeading || `Refurbished Laptops In ${cityName}`,
      trendingDescription: common.trendingDescription,
      topDealsHeading: common.topDealsHeading || `Top Deals On Refurbished & Second Hand Laptop in ${cityName}`,
      topDealsDescription: common.topDealsDescription,
      infoCards,
      refurbishedIntro: common.refurbishedIntro,
      brandsHeading: common.brandsHeading || `Best Refurbished Laptop Brands In ${cityName}`,
      brandsIntro: common.brandsIntro,
      brandRows: common.brandRows,
      channelPartnersHeading:
        common.channelPartnersHeading || "Our Refurbished Laptops Channel Partners In India",
      channelPartnersDescription: common.channelPartnersDescription,
      office: city1.office,
    };
  }

  const city2 = parseCity2Specific(html, cityName);
  return {
    hero: city2.hero,
    quote: {
      imageUrl: reusableQuote.imageUrl || FALLBACK_QUOTE_IMAGE,
      imageAlt: reusableQuote.imageAlt || "Premium Quality Refurbished Laptop",
    },
    trendingHeading: common.trendingHeading || `Top Trending Second Hand Laptops In ${cityName}`,
    trendingLimit: 8,
    refurbishedHeading: common.refurbishedHeading || `Refurbished Laptops In ${cityName}`,
    trendingDescription: common.trendingDescription,
    topDealsHeading: common.topDealsHeading || `Top Deals On Refurbished & Second Hand Laptop in ${cityName}`,
    topDealsDescription: common.topDealsDescription,
    infoCards,
    refurbishedIntro: common.refurbishedIntro,
    brandsHeading: common.brandsHeading || `Best Refurbished Laptop Brands In ${cityName}`,
    brandsIntro: common.brandsIntro,
    brandRows: common.brandRows,
    channelPartnersHeading:
      common.channelPartnersHeading || "Our Refurbished Laptops Channel Partners In India",
    channelPartnersDescription: common.channelPartnersDescription,
    partnerCta: {
      heading: reusablePartnerCta.heading || "We are Looking Channel Partners",
      backgroundImage: reusablePartnerCta.backgroundImage || FALLBACK_PARTNER_BG,
    },
  };
}

async function run() {
  const projectRoot = process.cwd();
  const wpConfigPath = path.resolve(projectRoot, "..", "wp-config.php");
  if (!fs.existsSync(wpConfigPath)) {
    throw new Error(`wp-config.php not found at ${wpConfigPath}`);
  }

  const wpConfigText = fs.readFileSync(wpConfigPath, "utf8");
  const mysqlConfig = parseWpConfig(wpConfigText);
  const mongoConfig = loadMongoConfig(projectRoot);

  if (!mongoConfig.uri) {
    throw new Error("MONGODB_URI not found in .env/.env.local");
  }

  const prefix = mysqlConfig.tablePrefix;
  const pageRowsRaw = queryTabRows(
    mysqlConfig,
    `
SELECT
  p.ID,
  HEX(p.post_title),
  HEX(p.post_name),
  HEX(p.post_content),
  p.post_status,
  p.post_date_gmt,
  p.post_modified_gmt,
  HEX(MAX(CASE WHEN pm.meta_key='rank_math_title' THEN pm.meta_value END)),
  HEX(MAX(CASE WHEN pm.meta_key='rank_math_description' THEN pm.meta_value END)),
  HEX(MAX(CASE WHEN pm.meta_key='rank_math_canonical_url' THEN pm.meta_value END)),
  HEX(MAX(CASE WHEN pm.meta_key='rank_math_robots' THEN pm.meta_value END))
FROM \`${prefix}posts\` p
LEFT JOIN \`${prefix}postmeta\` pm ON pm.post_id = p.ID
WHERE p.post_type='page'
  AND p.post_status='publish'
  AND p.post_name LIKE 'second-hand-laptop-in-%'
GROUP BY p.ID, p.post_title, p.post_name, p.post_content, p.post_status, p.post_date_gmt, p.post_modified_gmt
ORDER BY p.post_name;
`,
  );

  if (pageRowsRaw.length === 0) {
    console.log("No published city pages found in WordPress.");
    return;
  }

  const reusableBlocksRows = queryTabRows(
    mysqlConfig,
    `
SELECT
  ID,
  HEX(post_content)
FROM \`${prefix}posts\`
WHERE post_type='wp_block'
  AND post_status='publish';
`,
  );
  const reusableBlocksById = new Map();
  for (const row of reusableBlocksRows) {
    const id = Number(row[0] || 0);
    if (!id) {
      continue;
    }
    reusableBlocksById.set(id, decodeHexValue(row[1]));
  }

  const reusableInfoCards = parseInfoCardsFromBlock(reusableBlocksById.get(47755) || "");
  const reusableQuote = parseQuoteImageFromBlock(reusableBlocksById.get(47669) || "");
  const reusablePartnerCta = parsePartnerCtaFromBlock(reusableBlocksById.get(47756) || "");

  const client = new MongoClient(mongoConfig.uri, {
    serverSelectionTimeoutMS: 30000,
  });
  await client.connect();

  const db = client.db(mongoConfig.dbName);
  const cityPagesCollection = db.collection("citypages");
  const cityModuleCollection = db.collection("citymodules");

  let created = 0;
  let updated = 0;
  let cityLinksCreated = 0;
  let cityLinksUpdated = 0;

  for (const row of pageRowsRaw) {
    const postId = Number(row[0] || 0);
    const postTitle = decodeHexValue(row[1]);
    const slug = cleanText(decodeHexValue(row[2])).toLowerCase();
    const postContent = decodeHexValue(row[3]);
    const postStatus = String(row[4] || "").trim();
    const createdAt = parseDate(row[5]);
    const updatedAt = parseDate(row[6]);
    const seoTitle = cleanText(decodeHexValue(row[7]));
    const seoDescription = cleanText(decodeHexValue(row[8]));
    const seoCanonical = cleanText(decodeHexValue(row[9]));
    const seoRobots = decodeHexValue(row[10]);

    if (!slug || postStatus !== "publish") {
      continue;
    }

    const cityName = extractCityName(postTitle, slug);
    const templateId = GURGAON_STYLE_SLUGS.has(slug) ? "city_1" : "city_2";
    const content = buildContentByTemplate({
      templateId,
      html: postContent,
      cityName,
      reusableInfoCards,
      reusableQuote,
      reusablePartnerCta,
    });

    const payload = {
      cityName,
      slug,
      templateId,
      templateKey: CITY_TEMPLATE_KEYS[templateId],
      status: "public",
      datasets:
        templateId === "city_1"
          ? {
              trending: "recent-added",
              premiumThreeYear: "3-year-warranty",
              premiumOneYear: "1-year-warranty",
            }
          : {
              trending: "recent-added",
            },
      content,
      seo: {
        metaTitle: seoTitle || postTitle || cityName,
        metaDescription: seoDescription || "",
        canonical: seoCanonical || `https://www.laptopex.com/${slug}/`,
        index: parseSeoIndex(seoRobots),
      },
      isDeleted: false,
      publishedAt: createdAt,
      updatedAt,
      source: {
        platform: "wordpress",
        wpPostId: postId,
      },
    };

    const result = await cityPagesCollection.updateOne(
      { slug },
      {
        $set: payload,
        $setOnInsert: { createdAt },
      },
      { upsert: true },
    );

    if (result.upsertedCount > 0) {
      created += 1;
    } else if (result.matchedCount > 0) {
      updated += 1;
    }

    const href = `/${slug}`;
    const cityModuleResult = await cityModuleCollection.updateOne(
      { href },
      {
        $set: {
          cityName,
          href,
          isActive: true,
          isDeleted: false,
          updatedAt,
        },
        $setOnInsert: {
          createdAt,
        },
      },
      { upsert: true },
    );

    if (cityModuleResult.upsertedCount > 0) {
      cityLinksCreated += 1;
    } else if (cityModuleResult.matchedCount > 0) {
      cityLinksUpdated += 1;
    }
  }

  const totalPublicCityPages = await cityPagesCollection.countDocuments({
    isDeleted: false,
    status: "public",
  });

  await client.close();

  console.log(
    JSON.stringify(
      {
        wordpressCityPagesFound: pageRowsRaw.length,
        cityPagesCreated: created,
        cityPagesUpdated: updated,
        cityModuleLinksCreated: cityLinksCreated,
        cityModuleLinksUpdated: cityLinksUpdated,
        totalPublicCityPages,
      },
      null,
      2,
    ),
  );
}

run().catch((error) => {
  console.error("City page import failed:", error.message);
  process.exit(1);
});

