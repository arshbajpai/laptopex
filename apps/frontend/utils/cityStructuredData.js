import { cache } from "react";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { CITY_TEMPLATE_KEYS } from "@/config/city-pages-static";
import { resolveCityTemplateRuntimeData } from "@/components/public/city/templateRuntime";
import { buildAbsoluteUrl, getSiteUrl, resolveCanonicalUrl } from "@/utils/seo";
import { resolveProductCardPricing } from "@/utils/productCardPricing";
import { getProductWarrantyLabel } from "@/utils/productWarranty";
import { getGbpListingForPage } from "@/config/gbp-listings";
import { resolveRenderedGridProducts } from "@/utils/curatedGridProducts";

// Templates that render a trending grid and a 3-year grid, and nothing else. The
// 1-year dataset is never on the page for these, so emitting it as schema would
// describe products the crawler cannot see.
const LP_STYLE_TEMPLATE_KEYS = new Set([
  CITY_TEMPLATE_KEYS.BANGALORE_LP,
  CITY_TEMPLATE_KEYS.NOIDA_LP,
  CITY_TEMPLATE_KEYS.GURGAON_LP,
]);

const DEFAULT_PAGE_TITLE_PREFIX = "Second Hand Laptop in";
const DEFAULT_SERVICE_TYPE = "Refurbished Laptop Sales";
// NOTE: no aggregateRating is emitted anywhere in this file, and none should be.
// The Bangalore GBP does exist (it sits under a separate Google account, which is
// why an earlier audit concluded otherwise) — but its reviews live on Google.
// Marking up ratings collected on another platform is against Google's
// structured-data guidelines; they already surface the rating themselves.
// Verified store facts live in config/gbp-listings.js.

const CITY_STATE_MAP = {
  delhi: "Delhi",
  noida: "Uttar Pradesh",
  gurgaon: "Haryana",
  gurugram: "Haryana",
  hyderabad: "Telangana",
  bangalore: "Karnataka",
  bengaluru: "Karnataka",
};

function normalizeText(value) {
  return String(value || "").trim();
}

function stripHtml(value) {
  return normalizeText(value)
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function clampLimit(value, fallback = 8) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }

  return Math.min(Math.max(Math.round(parsed), 1), 20);
}

function toAbsoluteUrl(input) {
  const value = normalizeText(input);
  if (!value) {
    return "";
  }

  if (/^https?:\/\//i.test(value)) {
    return value;
  }

  const normalizedPath = value.startsWith("/") ? value : `/${value.replace(/^\/+/, "")}`;
  return buildAbsoluteUrl(normalizedPath);
}

function normalizeStockStatus(item) {
  const status = normalizeText(item?.stockStatus).toLowerCase();
  if (status === "in_stock" || status === "out_of_stock") {
    return status;
  }
  return Number(item?.stock) > 0 ? "in_stock" : "out_of_stock";
}

function getProductAvailability(product) {
  const variations = Array.isArray(product?.variations) ? product.variations : [];
  const hasInStockVariation = variations.some((variation) => normalizeStockStatus(variation) === "in_stock");
  const baseStatus = normalizeStockStatus(product);
  return hasInStockVariation || baseStatus === "in_stock"
    ? "https://schema.org/InStock"
    : "https://schema.org/OutOfStock";
}

function getPrimaryPhone(settings) {
  return normalizeText(settings?.footerSupportPhone) || normalizeText(settings?.phone);
}

function extractSocialProfileUrl(settings, hostnameMatcher, keyMatcher) {
  const socialLinks =
    settings?.socialLinks && typeof settings.socialLinks === "object" ? settings.socialLinks : {};

  const entries = Object.entries(socialLinks)
    .map(([key, value]) => ({
      key: normalizeText(key).toLowerCase(),
      value: normalizeText(value),
    }))
    .filter((item) => /^https?:\/\//i.test(item.value));

  const byKey = entries.find((item) => keyMatcher.test(item.key));
  if (byKey) {
    return byKey.value;
  }

  const byHost = entries.find((item) => hostnameMatcher.test(item.value));
  return byHost ? byHost.value : "";
}

function buildOrganizationSocialProfiles(settings) {
  const instagram =
    extractSocialProfileUrl(settings, /instagram\.com/i, /instagram/i) ||
    normalizeText(settings?.sharedHappyCustomersProfileUrl);
  const facebook = extractSocialProfileUrl(settings, /facebook\.com/i, /facebook|fb/i);
  const youtube = extractSocialProfileUrl(settings, /youtube\.com|youtu\.be/i, /youtube|yt/i);
  return [instagram, facebook, youtube].filter(Boolean);
}

function deriveCityNameFromSlug(slug) {
  const normalizedSlug = normalizeText(slug);
  const prefix = "second-hand-laptop-in-";
  if (!normalizedSlug.startsWith(prefix)) {
    return "";
  }

  return normalizedSlug
    .slice(prefix.length)
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function resolveCityName(cityPage, fallbackSlug = "") {
  return (
    normalizeText(cityPage?.cityName) ||
    deriveCityNameFromSlug(cityPage?.slug || fallbackSlug) ||
    "City"
  );
}

function resolveStateByCity(cityName, address = "") {
  const normalizedCity = normalizeText(cityName).toLowerCase();
  if (CITY_STATE_MAP[normalizedCity]) {
    return CITY_STATE_MAP[normalizedCity];
  }

  const normalizedAddress = normalizeText(address).toLowerCase();
  const matchedState = Object.values(CITY_STATE_MAP).find((state) =>
    normalizedAddress.includes(state.toLowerCase()),
  );
  return matchedState || "";
}

/**
 * Shapes a Google Business Profile URL can legitimately take.
 *
 * The `maps?cid=` form was missing, which mattered: a city page given a CID URL
 * failed this check silently and fell through to the bare, address-less
 * LocalBusiness node — the exact node that is structured-data spam and carries
 * manual-action risk. The three GBP-listed cities never hit this path (the
 * verified-listing branch runs first), so the bug was invisible on them and
 * would only have surfaced on one of the other ~112 city pages.
 *
 * Covers regional hosts (google.co.in) and the maps.google.com/?cid= variant.
 * Deliberately NOT a bare /cid=\d+/ — that would match any URL carrying a cid
 * query param, Google-owned or not.
 */
const GBP_URL_PATTERN =
  /(share\.google\/|google\.[a-z.]+\/maps\/place|google\.[a-z.]+\/maps\?cid=\d+|maps\.google\.[a-z.]+\/\?cid=\d+|g\.page\/)/i;

function extractGmbUrl(cityPage) {
  const candidates = [
    cityPage?.gmbUrl,
    cityPage?.content?.gmbUrl,
    cityPage?.content?.office?.gmbUrl,
    cityPage?.content?.office?.googleBusinessUrl,
    cityPage?.content?.office?.googleMapUrl,
    cityPage?.content?.office?.mapUrl,
    cityPage?.content?.office?.mapEmbedUrl,
  ]
    .map((item) => normalizeText(item))
    .filter((item) => /^https?:\/\//i.test(item));

  return candidates.find((url) => GBP_URL_PATTERN.test(url)) || "";
}

function buildFaqSchema(cityPage, pageUrl) {
  const faqItems = Array.isArray(cityPage?.faq) ? cityPage.faq : [];
  const mainEntity = faqItems
    .map((item) => ({
      question: stripHtml(item?.question),
      answer: stripHtml(item?.answer),
    }))
    .filter((item) => item.question && item.answer)
    .map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    }));

  if (mainEntity.length === 0) {
    return null;
  }

  return {
    "@type": "FAQPage",
    "@id": `${pageUrl}#faq`,
    mainEntity,
  };
}

function buildBreadcrumbSchema(pageUrl, pageTitle) {
  return {
    "@type": "BreadcrumbList",
    "@id": `${pageUrl}#breadcrumb`,
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: buildAbsoluteUrl("/"),
      },
      {
        "@type": "ListItem",
        position: 2,
        name: pageTitle,
        item: pageUrl,
      },
    ],
  };
}

function getDatasetSectionsForSchema(cityPage, runtimeData) {
  const cityName = resolveCityName(cityPage);
  const content = cityPage?.content && typeof cityPage.content === "object" ? cityPage.content : {};
  const templateKey = normalizeText(cityPage?.templateKey);
  const sections = [];

  const trendingSlug = normalizeText(runtimeData?.trendingSlug || cityPage?.datasets?.trending || "recent-added");
  if (trendingSlug) {
    sections.push({
      key: "trending",
      slug: trendingSlug,
      limit: clampLimit(content?.trendingLimit, 8),
      title:
        normalizeText(content?.trendingHeading) ||
        `Top Trending Second Hand Laptops In ${cityName}`,
    });
  }

  const includePremiumDataSets = templateKey !== CITY_TEMPLATE_KEYS.SALES_V2;
  if (includePremiumDataSets) {
    const premiumThreeYearSlug = normalizeText(
      runtimeData?.premiumThreeYearSlug || cityPage?.datasets?.premiumThreeYear || "3-year-warranty",
    );
    if (premiumThreeYearSlug) {
      sections.push({
        key: "premium-three-year",
        slug: premiumThreeYearSlug,
        limit: clampLimit(content?.premiumThreeYearLimit, 8),
        title:
          normalizeText(content?.premiumThreeYearHeading) ||
          "Premium A++ Quality Laptops 3-Year Warranty",
      });
    }

    if (!LP_STYLE_TEMPLATE_KEYS.has(templateKey)) {
      const premiumOneYearSlug = normalizeText(
        runtimeData?.premiumOneYearSlug || cityPage?.datasets?.premiumOneYear || "1-year-warranty",
      );
      if (premiumOneYearSlug) {
        sections.push({
          key: "premium-one-year",
          slug: premiumOneYearSlug,
          limit: clampLimit(content?.premiumOneYearLimit, 8),
          title:
            normalizeText(content?.premiumOneYearHeading) ||
            "Premium A++ Quality Laptops 1-Year Warranty",
        });
      }
    }
  }

  return sections;
}

const getStructuredDataSettings = cache(async () => {
  await connectToDatabase();
  return Settings.findOne({}).sort({ updatedAt: -1 }).lean();
});

function buildProductSchema(product, pageUrl) {
  const slug = normalizeText(product?.slug);
  if (!slug) {
    return null;
  }

  const pricing = resolveProductCardPricing(product);
  const price = Number(pricing.basePrice);
  const productUrl = buildAbsoluteUrl(`/product/${slug}`);
  const imageUrl = toAbsoluteUrl(Array.isArray(product?.images) ? product.images[0] : "");
  const warrantyLabel = getProductWarrantyLabel(product, "3 Year Warranty");

  return {
    "@type": "Product",
    "@id": `${productUrl}#product`,
    name: normalizeText(product?.title) || "Refurbished Laptop",
    url: productUrl,
    ...(imageUrl ? { image: imageUrl } : {}),
    additionalProperty: [
      {
        "@type": "PropertyValue",
        name: "Warranty",
        value: warrantyLabel,
      },
    ],
    offers: {
      "@type": "Offer",
      url: productUrl,
      priceCurrency: "INR",
      ...(Number.isFinite(price) && price > 0 ? { price: String(price) } : {}),
      availability: getProductAvailability(product),
      itemCondition: "https://schema.org/RefurbishedCondition",
      seller: {
        "@id": `${getSiteUrl()}#organization`,
      },
    },
    isRelatedTo: {
      "@id": `${pageUrl}#webpage`,
    },
  };
}

async function buildProductListingSchemas(cityPage, pageUrl) {
  const includePremiumDataSets = normalizeText(cityPage?.templateKey) !== CITY_TEMPLATE_KEYS.SALES_V2;
  const runtimeData = await resolveCityTemplateRuntimeData({
    datasets: cityPage?.datasets || {},
    includePremiumDataSets,
  });
  const sections = getDatasetSectionsForSchema(cityPage, runtimeData);
  if (sections.length === 0) {
    return [];
  }

  // ONE ItemList per page, describing exactly the products the grids render.
  //
  // Dedup is by product SLUG, first-seen wins, so the trending grid keeps
  // position 1. A product appearing in both grids gets one ListItem and one
  // Product node — that overlap was the actual source of "Multiple ListItem
  // elements defined on page". The 1-year and 3-year listings of one laptop are
  // DIFFERENT products with different slugs and prices; both are legitimate and
  // both stay. Resolution runs through utils/curatedGridProducts.js, the same
  // module the price bands use, so schema mirrors the grid structurally rather
  // than by convention.
  const products = await resolveRenderedGridProducts(sections);
  if (products.length === 0) {
    return [];
  }

  const cityName = resolveCityName(cityPage);
  const schemas = [
    {
      "@type": "ItemList",
      "@id": `${pageUrl}#itemlist`,
      name: `Refurbished laptops available in ${cityName}`,
      numberOfItems: products.length,
      itemListElement: products.map((product, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: buildAbsoluteUrl(`/product/${normalizeText(product?.slug)}`),
        name: normalizeText(product?.title) || normalizeText(product?.slug),
      })),
    },
  ];

  // buildProductSchema keys each node to its own product URL, so the slug-level
  // dedup above makes every @id unique by construction. No override needed.
  for (const product of products) {
    const schema = buildProductSchema(product, pageUrl);
    if (schema) {
      schemas.push(schema);
    }
  }

  return schemas;
}

export async function buildCityPageStructuredDataGraph(cityPage, { slug = "" } = {}) {
  if (!cityPage) {
    return null;
  }

  await connectToDatabase();
  const settings = await getStructuredDataSettings();
  const siteUrl = getSiteUrl();
  const cityName = resolveCityName(cityPage, slug);
  const pageSlug = normalizeText(cityPage?.slug || slug);
  const pageUrl = resolveCanonicalUrl({
    canonical: cityPage?.seo?.canonical,
    pathname: pageSlug ? `/${pageSlug}` : "/",
  });
  const pageTitle =
    normalizeText(cityPage?.seo?.metaTitle) || `${DEFAULT_PAGE_TITLE_PREFIX} ${cityName}`;
  const pageDescription =
    normalizeText(cityPage?.seo?.metaDescription) ||
    stripHtml(cityPage?.content?.trendingDescription || cityPage?.introContent || "");

  const organizationId = `${siteUrl}#organization`;
  const websiteId = `${siteUrl}#website`;
  const logoUrl = toAbsoluteUrl(settings?.logo) || buildAbsoluteUrl("/logo/laptopex-logo.webp");
  const supportPhone = getPrimaryPhone(settings);
  const socialProfiles = buildOrganizationSocialProfiles(settings);
  const gmbUrl = extractGmbUrl(cityPage);

  const officeAddress = normalizeText(cityPage?.content?.office?.address);
  const stateName = resolveStateByCity(cityName, officeAddress);

  const organizationSchema = {
    "@type": "Organization",
    "@id": organizationId,
    name: normalizeText(settings?.siteName) || "LaptopEx",
    url: siteUrl,
    logo: logoUrl,
    sameAs: socialProfiles,
  };

  const websiteSchema = {
    "@type": "WebSite",
    "@id": websiteId,
    name: normalizeText(settings?.siteName) || "LaptopEx",
    url: siteUrl,
    publisher: { "@id": organizationId },
  };

  const webPageSchema = {
    "@type": "WebPage",
    "@id": `${pageUrl}#webpage`,
    name: pageTitle,
    url: pageUrl,
    description: pageDescription,
    inLanguage: "en-IN",
    isPartOf: { "@id": websiteId },
  };

  const serviceSchema = {
    "@type": "Service",
    "@id": `${pageUrl}#service`,
    name: `Refurbished Laptop in ${cityName}`,
    serviceType: DEFAULT_SERVICE_TYPE,
    provider: { "@id": organizationId },
    areaServed: {
      "@type": "City",
      name: cityName,
    },
    url: pageUrl,
  };

  // A page backed by a confirmed, verified physical listing emits a complete
  // store node (precise subtype, street address, geo, hours, price range and the
  // verified profile as sameAs). Everything else falls back to the degraded
  // LocalBusiness below, which makes no store claim. No aggregateRating in any
  // branch — the reviews live on Google and are theirs to display.
  const verifiedStore = getGbpListingForPage(pageSlug, cityName);
  const localBusinessSchema = verifiedStore
    ? {
        "@type": verifiedStore.schemaType,
        "@id": `${pageUrl}#localbusiness`,
        name: verifiedStore.name,
        url: pageUrl,
        telephone: verifiedStore.telephone,
        image: logoUrl,
        address: {
          "@type": "PostalAddress",
          streetAddress: verifiedStore.streetAddress,
          addressLocality: verifiedStore.addressLocality,
          addressRegion: verifiedStore.addressRegion,
          postalCode: verifiedStore.postalCode,
          addressCountry: "IN",
        },
        geo: {
          "@type": "GeoCoordinates",
          latitude: verifiedStore.latitude,
          longitude: verifiedStore.longitude,
        },
        openingHours: verifiedStore.openingHours,
        priceRange: verifiedStore.priceRange,
        areaServed: verifiedStore.areaServed.map((name) => ({ "@type": "City", name })),
        sameAs: [verifiedStore.profileUrl],
        parentOrganization: { "@id": organizationId },
      }
    : gmbUrl
      ? {
        "@type": "LocalBusiness",
        "@id": `${pageUrl}#localbusiness`,
        name: `LaptopEx ${cityName}`,
        url: pageUrl,
        telephone: supportPhone || undefined,
        image: logoUrl,
        address: {
          "@type": "PostalAddress",
          addressLocality: cityName,
          addressRegion: stateName || undefined,
          addressCountry: "IN",
        },
        areaServed: {
          "@type": "City",
          name: cityName,
        },
        sameAs: [gmbUrl],
        parentOrganization: { "@id": organizationId },
      }
    : {
        "@type": "LocalBusiness",
        "@id": `${pageUrl}#localbusiness`,
        name: `LaptopEx ${cityName}`,
        areaServed: {
          "@type": "City",
          name: cityName,
        },
        telephone: supportPhone || undefined,
        parentOrganization: { "@id": organizationId },
      };

  const faqSchema = buildFaqSchema(cityPage, pageUrl);
  const breadcrumbSchema = buildBreadcrumbSchema(pageUrl, pageTitle);
  const productListingSchemas = await buildProductListingSchemas(cityPage, pageUrl);

  return {
    "@context": "https://schema.org",
    "@graph": [
      organizationSchema,
      websiteSchema,
      webPageSchema,
      serviceSchema,
      // Hyderabad is served by channel partners. The Service node above describes
      // coverage without claiming a LaptopEx storefront or local branch.
      ...(pageSlug === "second-hand-laptop-in-hyderabad" ? [] : [localBusinessSchema]),
      breadcrumbSchema,
      ...productListingSchemas,
      ...(faqSchema ? [faqSchema] : []),
    ],
  };
}
