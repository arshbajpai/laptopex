import { cache } from "react";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import ProductDataSet from "@/models/ProductDataSet";
import Product from "@/models/Product";
import { CITY_TEMPLATE_KEYS } from "@/config/city-pages-static";
import { resolveCityTemplateRuntimeData } from "@/components/public/city/templateRuntime";
import { buildAbsoluteUrl, getSiteUrl, resolveCanonicalUrl } from "@/utils/seo";
import { resolveProductCardPricing } from "@/utils/productCardPricing";
import { getProductWarrantyLabel } from "@/utils/productWarranty";

const DEFAULT_PAGE_TITLE_PREFIX = "Second Hand Laptop in";
const DEFAULT_SERVICE_TYPE = "Refurbished Laptop Sales";
const BANGALORE_GMB_URL =
  "https://www.google.com/maps/place/LaptopEx-+Bangalore+Head+Office/@12.9141027,77.6296504,17z/data=!3m1!4b1!4m6!3m5!1s0x3bae15a2593dedf5:0xcb6c94838b460ca8!8m2!3d12.9141027!4d77.6296504!16s%2Fg%2F11xs8_66lw";
const BANGALORE_BUSINESS_NAME = "LaptopEx- Bangalore Head Office";
const BANGALORE_REVIEW_RATING_VALUE = "4.9";
const BANGALORE_REVIEW_COUNT = "133";
const datasetProductsCache = new Map();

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

function getSettingsReviewCount(settings) {
  const count = Number.parseInt(normalizeText(settings?.googleReviewsPageRatingCount), 10);
  if (!Number.isFinite(count) || count <= 0) {
    return null;
  }
  return String(count);
}

function getSettingsRatingValue(settings) {
  const rating = Number(normalizeText(settings?.googleReviewsPageRatingScore));
  if (!Number.isFinite(rating) || rating <= 0) {
    return "4.9";
  }
  return String(rating);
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

  return (
    candidates.find((url) =>
      /(share\.google\/|google\.com\/maps\/place|g\.page\/)/i.test(url),
    ) || ""
  );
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

function getUniqueObjectIdStrings(values) {
  return Array.from(
    new Set(
      (Array.isArray(values) ? values : [])
        .map((item) => normalizeText(item))
        .filter(Boolean),
    ),
  );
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

    if (templateKey !== CITY_TEMPLATE_KEYS.BANGALORE_LP) {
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

async function resolveProductsForDataset({ slug, limit }) {
  const safeSlug = normalizeText(slug);
  const safeLimit = clampLimit(limit, 8);
  if (!safeSlug) {
    return [];
  }

  const cacheKey = `${safeSlug}:${safeLimit}`;
  if (datasetProductsCache.has(cacheKey)) {
    return datasetProductsCache.get(cacheKey);
  }

  const pending = (async () => {
    const dataSet = await ProductDataSet.findOne({
      slug: safeSlug,
      isDeleted: false,
      isActive: { $ne: false },
    })
      .select("products")
      .lean();

    const entries = Array.isArray(dataSet?.products) ? [...dataSet.products] : [];
    const orderedEntries = entries
      .sort((a, b) => Number(a?.priority || 0) - Number(b?.priority || 0))
      .slice(0, safeLimit);

    const selectedProductIds = getUniqueObjectIdStrings(
      orderedEntries.map((entry) => entry?.productId),
    );

    const selectedProducts = await Product.find({
      _id: { $in: selectedProductIds },
      isDeleted: false,
      isActive: true,
    })
      .select(
        "title slug basePrice comparePrice stock stockStatus images variations.price variations.comparePrice variations.stock variations.stockStatus warranty attributes.warranty productAttributes filterAttributeIndex",
      )
      .lean();

    const productById = new Map(
      (Array.isArray(selectedProducts) ? selectedProducts : []).map((item) => [
        normalizeText(item?._id),
        item,
      ]),
    );

    const orderedProducts = orderedEntries
      .map((entry) => productById.get(normalizeText(entry?.productId)))
      .filter(Boolean);

    if (orderedProducts.length >= safeLimit) {
      return orderedProducts.slice(0, safeLimit);
    }

    const excludedIds = getUniqueObjectIdStrings(orderedProducts.map((item) => item?._id));
    const fallbackProducts = await Product.find({
      isDeleted: false,
      isActive: true,
      ...(excludedIds.length > 0 ? { _id: { $nin: excludedIds } } : {}),
    })
      .sort({ createdAt: -1 })
      .limit(Math.min(safeLimit * 3, 50))
      .select(
        "title slug basePrice comparePrice stock stockStatus images variations.price variations.comparePrice variations.stock variations.stockStatus warranty attributes.warranty productAttributes filterAttributeIndex",
      )
      .lean();

    for (const fallbackProduct of fallbackProducts) {
      const productSlug = normalizeText(fallbackProduct?.slug);
      if (!productSlug) {
        continue;
      }
      orderedProducts.push(fallbackProduct);
      if (orderedProducts.length >= safeLimit) {
        break;
      }
    }

    return orderedProducts.slice(0, safeLimit);
  })()
    .catch((error) => {
      datasetProductsCache.delete(cacheKey);
      throw error;
    });

  datasetProductsCache.set(cacheKey, pending);
  return pending;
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

  const schemas = [];
  for (const section of sections) {
    const products = await resolveProductsForDataset(section);
    const itemListElement = products
      .map((product, index) => {
        const slug = normalizeText(product?.slug);
        if (!slug) {
          return null;
        }
        return {
          "@type": "ListItem",
          position: index + 1,
          url: buildAbsoluteUrl(`/product/${slug}`),
          name: normalizeText(product?.title) || `Product ${index + 1}`,
        };
      })
      .filter(Boolean);

    if (itemListElement.length === 0) {
      continue;
    }

    schemas.push({
      "@type": "ItemList",
      "@id": `${pageUrl}#itemlist-${section.key}`,
      name: section.title,
      itemListElement,
    });

    products.forEach((product, productIndex) => {
      const schema = buildProductSchema(product, pageUrl);
      if (schema) {
        schemas.push({
          ...schema,
          "@id": `${pageUrl}#product-${section.key}-${productIndex + 1}`,
        });
      }
    });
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

  const isBangalorePage =
    pageSlug === "second-hand-laptop-in-bangalore" || normalizeText(cityName).toLowerCase() === "bangalore";
  const settingsReviewCount = getSettingsReviewCount(settings);
  const localBusinessSchema = isBangalorePage
    ? {
        "@type": "LocalBusiness",
        "@id": `${pageUrl}#localbusiness`,
        name: BANGALORE_BUSINESS_NAME,
        url: pageUrl,
        telephone: "+91-7303134098",
        image: logoUrl,
        address: {
          "@type": "PostalAddress",
          streetAddress: "1st Floor, L63, 15th Cross, HSR Layout 6th Sector",
          addressLocality: "Bengaluru",
          addressRegion: "Karnataka",
          postalCode: "560102",
          addressCountry: "IN",
        },
        openingHours: "Mo-Sa 10:00-19:00",
        priceRange: "₹₹",
        aggregateRating: {
          "@type": "AggregateRating",
          ratingValue: BANGALORE_REVIEW_RATING_VALUE,
          reviewCount: BANGALORE_REVIEW_COUNT,
        },
        areaServed: {
          "@type": "City",
          name: "Bengaluru",
        },
        sameAs: [BANGALORE_GMB_URL],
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
      localBusinessSchema,
      breadcrumbSchema,
      ...productListingSchemas,
      ...(faqSchema ? [faqSchema] : []),
    ],
  };
}
