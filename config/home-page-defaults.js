import { HOME_FAQ_ITEMS, WHY_LAPTOPEX_FEATURES } from "@/config/website-static-content";

const DEFAULT_SEO = {
  metaTitle: "Second Hand Laptop, Buy Refurbished Laptops, 3 Year Warranty",
  metaDescription:
    "Second Hand Laptop, Refurbished Laptops, Used Laptops, Old Laptops starting from 15000 with 3 Year Warranty.",
  ogTitle: "Certified Refurbished Laptop Provider in India | 3 Year Warranty – LaptopEx",
  ogDescription:
    "Certified refurbished Dell, HP and Lenovo laptops with 3 year warranty \u2714 20 Days Return/Replacement \u2714 Pay after satisfaction \u2714",
  ogImage:
    "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/second-hand-laptop-mobile.webp",
  canonical: "",
  index: true,
};

const DEFAULT_MISSION = {
  title: "Our Mission",
  imageUrl: "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/corporate-banner.webp",
  introParagraphs: [
    "We focus on quality and service to build client trust. We value and respect customer relationships on LaptopEx. We develop strong customer relationships and understand their needs to provide exceptional products and services. We maintain an interaction with customers after the transaction to support them throughout their journey.",
    "Our objective is to meet customers' expectations and help them succeed.",
  ],
  relation: {
    title: "What is the Exact Relation between Refurbished Laptop and Second Hand Laptop?",
    paragraphs: [
      "The best low-cost refurbished laptops are the best alternative for fresh laptops. There are various reasons when an original laptop product is called a refurbished one.",
      "At times, old laptops are intended to be sold in bulk to corporates, but the deal can be canceled and laptops are returned to manufacturers.",
      "These devices are checked and relisted with reliable performance features for long-term usage.",
    ],
  },
  highPerformance: {
    title: "What Do You Usually Get With A High-Performance Used Laptop From LaptopEx?",
    paragraphs: [
      "If you need a reliable second-hand laptop in your budget, a certified refurbished laptop is one of the best low-cost options.",
      "All our laptops are thoroughly tested devices that come with original OS and strong functionality for business and personal use.",
      "LaptopEx offers used laptops with strong specifications and dependable performance for complex workloads.",
    ],
    list: [
      "03 Yr Warranty",
      "Easy payment options",
      "Low price and high performance",
      "Device guarantee",
      "Service support across India",
      "20 Days Return Policy",
    ],
  },
};

export const DEFAULT_HOME_PAGE_DATA = {
  content: {
    hero: {
      titlePrefix: "BUY REFURBISHED LAPTOPS WITH",
      highlightText: "3 YEAR WARRANTY",
      subtitle: "Get Free Trial Before Buying, No Need To Pay If You are Not Satisfied.",
      imageUrl:
        "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/second-hand-laptop-mobile.webp",
      imageAlt: "second hand laptop",
    },
    whyLaptopex: {
      headingLine1: "Why LAPTOPEX? Read This Before You Buy a",
      headingLine2: "Second Hand Laptop",
      description:
        "We value your confidence and quality assurance when it comes to choosing to purchase a used laptop.",
      features: WHY_LAPTOPEX_FEATURES.map((item) => ({
        key: item.key,
        title: item.title,
        description: item.description,
      })),
    },
    sections: {
      trending: {
        title: "High Performance Refurbished Laptops",
        description: "",
        limit: 8,
      },
      premiumThreeYear: {
        title: "Premium A++ Quality Laptops 3-Year Warranty",
        description: "",
        limit: 8,
      },
      premiumOneYear: {
        title: "Premium A++ Quality Laptops 1-Year Warranty",
        description: "",
        limit: 8,
      },
    },
    mission: DEFAULT_MISSION,
    faqItems: HOME_FAQ_ITEMS,
  },
  datasets: {
    trending: "recent-added",
    premiumThreeYear: "3-year-warranty",
    premiumOneYear: "1-year-warranty",
  },
  seo: DEFAULT_SEO,
};

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

function toStringValue(value, fallback = "") {
  return typeof value === "string" ? value.trim() : fallback;
}

function toBooleanValue(value, fallback = true) {
  return typeof value === "boolean" ? value : fallback;
}

function toLimitValue(value, fallback = 8) {
  const numberValue = Number(value);
  if (!Number.isFinite(numberValue)) {
    return fallback;
  }

  return Math.min(Math.max(Math.round(numberValue), 1), 20);
}

function normalizeStringArray(value, defaults = []) {
  const source = Array.isArray(value) && value.length > 0 ? value : defaults;
  return source.map((item, index) => toStringValue(item, toStringValue(defaults[index], "")));
}

function normalizeFaqItems(value, defaults = []) {
  const source = Array.isArray(value) && value.length > 0 ? value : defaults;
  return source
    .map((item, index) => ({
      question: toStringValue(item?.question, toStringValue(defaults[index]?.question, "")),
      answer: toStringValue(item?.answer, toStringValue(defaults[index]?.answer, "")),
    }))
    .filter((item) => item.question || item.answer);
}

function normalizeWhyFeatures(value, defaults) {
  const source = Array.isArray(value) && value.length > 0 ? value : defaults;

  return source.map((item, index) => {
    const fallback = defaults[index] || defaults[0] || {};
    return {
      key: toStringValue(item?.key, toStringValue(fallback.key, `feature-${index + 1}`)),
      title: toStringValue(item?.title, toStringValue(fallback.title, "")),
      description: toStringValue(item?.description, toStringValue(fallback.description, "")),
    };
  });
}

function normalizeMission(value, defaults) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return {
    title: toStringValue(source?.title, defaults.title),
    imageUrl: toStringValue(source?.imageUrl, defaults.imageUrl),
    introParagraphs: normalizeStringArray(source?.introParagraphs, defaults.introParagraphs),
    relation: {
      title: toStringValue(source?.relation?.title, defaults.relation.title),
      paragraphs: normalizeStringArray(source?.relation?.paragraphs, defaults.relation.paragraphs),
    },
    highPerformance: {
      title: toStringValue(source?.highPerformance?.title, defaults.highPerformance.title),
      paragraphs: normalizeStringArray(
        source?.highPerformance?.paragraphs,
        defaults.highPerformance.paragraphs,
      ),
      list: normalizeStringArray(source?.highPerformance?.list, defaults.highPerformance.list),
    },
  };
}

function isNonEmptyObject(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length > 0);
}

export function createDefaultHomePageData() {
  return deepClone(DEFAULT_HOME_PAGE_DATA);
}

export function normalizeHomePageData(value) {
  const defaults = createDefaultHomePageData();
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};

  return {
    content: {
      hero: {
        titlePrefix: toStringValue(source?.content?.hero?.titlePrefix, defaults.content.hero.titlePrefix),
        highlightText: toStringValue(source?.content?.hero?.highlightText, defaults.content.hero.highlightText),
        subtitle: toStringValue(source?.content?.hero?.subtitle, defaults.content.hero.subtitle),
        imageUrl: toStringValue(source?.content?.hero?.imageUrl, defaults.content.hero.imageUrl),
        imageAlt: toStringValue(source?.content?.hero?.imageAlt, defaults.content.hero.imageAlt),
      },
      whyLaptopex: {
        headingLine1: toStringValue(
          source?.content?.whyLaptopex?.headingLine1,
          defaults.content.whyLaptopex.headingLine1,
        ),
        headingLine2: toStringValue(
          source?.content?.whyLaptopex?.headingLine2,
          defaults.content.whyLaptopex.headingLine2,
        ),
        description: toStringValue(
          source?.content?.whyLaptopex?.description,
          defaults.content.whyLaptopex.description,
        ),
        features: normalizeWhyFeatures(
          source?.content?.whyLaptopex?.features,
          defaults.content.whyLaptopex.features,
        ),
      },
      sections: {
        trending: {
          title: toStringValue(
            source?.content?.sections?.trending?.title,
            defaults.content.sections.trending.title,
          ),
          description: toStringValue(
            source?.content?.sections?.trending?.description,
            defaults.content.sections.trending.description,
          ),
          limit: toLimitValue(
            source?.content?.sections?.trending?.limit,
            defaults.content.sections.trending.limit,
          ),
        },
        premiumThreeYear: {
          title: toStringValue(
            source?.content?.sections?.premiumThreeYear?.title,
            defaults.content.sections.premiumThreeYear.title,
          ),
          description: toStringValue(
            source?.content?.sections?.premiumThreeYear?.description,
            defaults.content.sections.premiumThreeYear.description,
          ),
          limit: toLimitValue(
            source?.content?.sections?.premiumThreeYear?.limit,
            defaults.content.sections.premiumThreeYear.limit,
          ),
        },
        premiumOneYear: {
          title: toStringValue(
            source?.content?.sections?.premiumOneYear?.title,
            defaults.content.sections.premiumOneYear.title,
          ),
          description: toStringValue(
            source?.content?.sections?.premiumOneYear?.description,
            defaults.content.sections.premiumOneYear.description,
          ),
          limit: toLimitValue(
            source?.content?.sections?.premiumOneYear?.limit,
            defaults.content.sections.premiumOneYear.limit,
          ),
        },
      },
      mission: normalizeMission(source?.content?.mission, defaults.content.mission),
      faqItems: normalizeFaqItems(source?.content?.faqItems, defaults.content.faqItems),
    },
    datasets: {
      trending: toStringValue(source?.datasets?.trending, defaults.datasets.trending),
      premiumThreeYear: toStringValue(source?.datasets?.premiumThreeYear, defaults.datasets.premiumThreeYear),
      premiumOneYear: toStringValue(source?.datasets?.premiumOneYear, defaults.datasets.premiumOneYear),
    },
    seo: {
      metaTitle: toStringValue(source?.seo?.metaTitle, defaults.seo.metaTitle),
      metaDescription: toStringValue(source?.seo?.metaDescription, defaults.seo.metaDescription),
      ogTitle: toStringValue(source?.seo?.ogTitle, defaults.seo.ogTitle),
      ogDescription: toStringValue(source?.seo?.ogDescription, defaults.seo.ogDescription),
      ogImage: toStringValue(source?.seo?.ogImage, defaults.seo.ogImage),
      canonical: toStringValue(source?.seo?.canonical, defaults.seo.canonical),
      index: toBooleanValue(source?.seo?.index, defaults.seo.index),
    },
  };
}

export function resolveHomePageDataFromSettings(settings, { isAdmin = false } = {}) {
  const publishedExists = isNonEmptyObject(settings?.homePagePublished);
  const draftExists = isNonEmptyObject(settings?.homePageDraft);

  const published = normalizeHomePageData(
    publishedExists ? settings.homePagePublished : DEFAULT_HOME_PAGE_DATA,
  );
  const draft = normalizeHomePageData(
    draftExists ? settings.homePageDraft : published,
  );

  if (isAdmin && draftExists) {
    return {
      source: "draft",
      page: draft,
      hasPublished: publishedExists,
      published,
      draft,
    };
  }

  return {
    source: publishedExists ? "published" : "default",
    page: published,
    hasPublished: publishedExists,
    published,
    draft,
  };
}
