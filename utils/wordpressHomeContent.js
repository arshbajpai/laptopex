import { HOME_FAQ_ITEMS } from "@/config/website-static-content";

const CACHE_TTL_MS = 5 * 60 * 1000;

const FALLBACK_CONTENT = {
  mission: {
    title: "Our Mission",
    imageUrl: "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/corporate-banner.webp",
    introParagraphs: [
      "We focus on quality and service to build client trust. We value and respect customer relationships on LaptopEx. We develop strong customer relationships and understand their needs to provide exceptional products and services. We maintain an interaction with customers after the transaction to support them throughout their journey.",
      "Our objective is to meet customers' expectations and help them succeed.",
    ],
    relation: {
      title: "What is the Exact Relation between Refurbished Laptop and Second Hand Laptop?",
      paragraphs: [
        "The best low-cost Refurbished Laptops are the best alternative for fresh laptops. There are various reasons when an original laptop product is called a refurbished one. With these scenarios, it will be clearer to define the exact meaning of a Refurbished Laptop that you are looking for, or have.",
        "At times, the Old Laptops are intended to be sold in bulk order to big MNCs or corporates. So for some reason, the MNC or their targeted business house may cancel the deal. Then the laptops are returned to the manufacturers, and further are labeled as certified Refurbished Laptops as they get sold to another party as a Second Hand Laptop.",
        "Similarly, due to government policies or any other minor functional issues, the 2nd Hand Laptops are stuck at the warehouse and must be reused. These Old Laptops are auctioned with numerous features like fast processing, quality screens, speakers, graphic cards, etc.",
      ],
    },
    highPerformance: {
      title: "What Do You Usually Get With A High-Performance Used Laptop From LaptopEx?",
      paragraphs: [
        "Do you need a reliable second-hand laptop but a model that is within the desired set of your range? Then the best low-cost laptop in the market today would be no less than a certified refurbished laptop.",
        "The laptop offers the best laptop for business and personal use. All our laptops are thoroughly tested devices that come with original OS, and excellent functionality.",
        "LaptopEx is your destination for the best jaw-dropping deals on used laptops and old laptops. The collection of our brand used laptops starts from just ₹11,000 in India with really high specifications that can withstand the most complex and multiple workloads at the same time.",
      ],
      list: [
        "03 Yr Warranty",
        "Easy payment options like pay after delivery",
        "Low price and high performance",
        "Guarantee on devices and much more",
        "Get laptops service anywhere in India",
        "20 Days Return Policy",
      ],
    },
  },
  faqItems: HOME_FAQ_ITEMS,
};

function normalizeUrl(url) {
  return String(url || "").trim().replace(/\/+$/, "");
}

function toAbsoluteUrl(url, baseUrl) {
  const safeUrl = String(url || "").trim();
  if (!safeUrl) {
    return "";
  }
  if (/^https?:\/\//i.test(safeUrl)) {
    return safeUrl;
  }
  if (safeUrl.startsWith("/")) {
    return `${normalizeUrl(baseUrl)}${safeUrl}`;
  }
  return `${normalizeUrl(baseUrl)}/${safeUrl.replace(/^\/+/, "")}`;
}

function decodeHtmlEntities(value) {
  if (!value) {
    return "";
  }

  return String(value)
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#039;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/�/g, "'")
    .trim();
}

function cleanText(value) {
  return decodeHtmlEntities(value)
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractParagraphs(block) {
  if (!block) {
    return [];
  }

  const paragraphs = [];
  const regex = /<p[^>]*>([\s\S]*?)<\/p>/gi;
  let match = regex.exec(block);
  while (match) {
    const text = cleanText(match[1]);
    if (text) {
      paragraphs.push(text);
    }
    match = regex.exec(block);
  }

  return paragraphs;
}

function extractListItems(block) {
  if (!block) {
    return [];
  }

  const items = [];
  const regex = /<li[^>]*>([\s\S]*?)<\/li>/gi;
  let match = regex.exec(block);
  while (match) {
    const text = cleanText(match[1]);
    if (text) {
      items.push(text);
    }
    match = regex.exec(block);
  }

  return items;
}

function parseMissionContent(html, sourceBaseUrl) {
  const startIndex = html.indexOf('<div class="laptopex-info-container">');
  if (startIndex === -1) {
    return FALLBACK_CONTENT.mission;
  }

  const endMarkerIndex = html.indexOf(
    '<div class="wp-block-uagb-container uagb-block-be5bdb22',
    startIndex,
  );
  const section =
    endMarkerIndex > startIndex
      ? html.slice(startIndex, endMarkerIndex)
      : html.slice(startIndex, startIndex + 30000);

  const title =
    cleanText(section.match(/<h2 class="laptopex-info-title">([\s\S]*?)<\/h2>/i)?.[1]) ||
    FALLBACK_CONTENT.mission.title;

  const introBlock = section.match(
    /<div class="laptopex-info-text">([\s\S]*?)<\/div><div class="laptopex-info-image">/i,
  )?.[1];
  const introParagraphs = extractParagraphs(introBlock);

  const imageBlock = section.match(/<div class="laptopex-info-image">([\s\S]*?)<\/div>/i)?.[1] || "";
  const imageUrlRaw =
    cleanText(imageBlock.match(/data-src="([^"]+)"/i)?.[1]) ||
    cleanText(imageBlock.match(/src="([^"]+)"/i)?.[1]) ||
    FALLBACK_CONTENT.mission.imageUrl;
  const imageUrl = toAbsoluteUrl(imageUrlRaw, sourceBaseUrl);

  const subtitles = [...section.matchAll(/<h5 class="laptopex-info-subtitle">([\s\S]*?)<\/h5>/gi)];
  const relationSubtitle = subtitles[0];
  const highPerformanceSubtitle = subtitles[1];

  const relationBlock =
    relationSubtitle && highPerformanceSubtitle
      ? section.slice(relationSubtitle.index, highPerformanceSubtitle.index)
      : relationSubtitle
        ? section.slice(relationSubtitle.index)
        : "";

  const highPerformanceBlock = highPerformanceSubtitle
    ? section.slice(highPerformanceSubtitle.index)
    : "";

  const relationTitle =
    cleanText(relationSubtitle?.[1]) ||
    cleanText(relationBlock.match(/<h5 class="laptopex-info-subtitle">([\s\S]*?)<\/h5>/i)?.[1]) ||
    FALLBACK_CONTENT.mission.relation.title;
  const relationParagraphs = extractParagraphs(relationBlock);

  const highPerformanceTitle =
    cleanText(highPerformanceSubtitle?.[1]) ||
    cleanText(highPerformanceBlock.match(/<h5 class="laptopex-info-subtitle">([\s\S]*?)<\/h5>/i)?.[1]) ||
    FALLBACK_CONTENT.mission.highPerformance.title;
  const highPerformanceParagraphs = extractParagraphs(highPerformanceBlock);
  const highPerformanceList = extractListItems(highPerformanceBlock);

  return {
    title,
    imageUrl,
    introParagraphs: introParagraphs.length
      ? introParagraphs
      : FALLBACK_CONTENT.mission.introParagraphs,
    relation: {
      title: relationTitle,
      paragraphs: relationParagraphs.length >= 3
        ? relationParagraphs
        : FALLBACK_CONTENT.mission.relation.paragraphs,
    },
    highPerformance: {
      title: highPerformanceTitle,
      paragraphs: highPerformanceParagraphs.length >= 3
        ? highPerformanceParagraphs
        : FALLBACK_CONTENT.mission.highPerformance.paragraphs,
      list: highPerformanceList.length ? highPerformanceList : FALLBACK_CONTENT.mission.highPerformance.list,
    },
  };
}

function parseFaqItems(html) {
  const faqStartIndex = html.indexOf('<div id="rank-math-faq"');
  if (faqStartIndex === -1) {
    return HOME_FAQ_ITEMS;
  }

  const faqEndIndex = html.indexOf(
    '<div class="wp-block-uagb-container uagb-block-991b8823',
    faqStartIndex,
  );
  const faqSection =
    faqEndIndex > faqStartIndex
      ? html.slice(faqStartIndex, faqEndIndex)
      : html.slice(faqStartIndex, faqStartIndex + 35000);

  const questions = [...faqSection.matchAll(/<h5 class="rank-math-question[^"]*">([\s\S]*?)<\/h5>/gi)]
    .map((match) => cleanText(match[1]))
    .filter(Boolean);

  const answers = [...faqSection.matchAll(/<div class="rank-math-answer[^"]*">([\s\S]*?)<\/div>/gi)]
    .map((match) => {
      const paragraphs = extractParagraphs(match[1]);
      return paragraphs.length ? paragraphs.join(" ") : cleanText(match[1]);
    })
    .filter(Boolean);

  const count = Math.min(questions.length, answers.length);
  if (count === 0) {
    return HOME_FAQ_ITEMS;
  }

  const items = [];
  for (let index = 0; index < count; index += 1) {
    items.push({
      question: questions[index],
      answer: answers[index],
    });
  }

  return items;
}

function getCache() {
  if (!globalThis.__wpHomeContentCache) {
    globalThis.__wpHomeContentCache = {
      timestamp: 0,
      data: FALLBACK_CONTENT,
    };
  }

  return globalThis.__wpHomeContentCache;
}

async function fetchSourceHtml(url) {
  try {
    const response = await fetch(url, {
      cache: "no-store",
      headers: {
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
    });

    if (!response.ok) {
      return null;
    }

    return response.text();
  } catch {
    return null;
  }
}

export async function getWordpressHomeContent() {
  const cache = getCache();
  const isFresh = Date.now() - cache.timestamp < CACHE_TTL_MS;
  if (isFresh) {
    return cache.data;
  }

  const sources = [
    normalizeUrl(process.env.WORDPRESS_SITE_URL),
    "http://localhost/laptopex",
    "https://www.laptopex.com",
  ].filter(Boolean);

  for (const source of [...new Set(sources)]) {
    const html = await fetchSourceHtml(source);
    if (!html || !html.includes("laptopex-info-container")) {
      continue;
    }

    const mission = parseMissionContent(html, source);
    const faqItems = parseFaqItems(html);
    const data = { mission, faqItems };

    cache.timestamp = Date.now();
    cache.data = data;
    return data;
  }

  // Keep fallback uncached so the app retries WP source on next request.
  cache.timestamp = 0;
  cache.data = FALLBACK_CONTENT;
  return FALLBACK_CONTENT;
}
