/* eslint-disable @typescript-eslint/no-explicit-any */
import { unstable_cache } from "next/cache";
import StaticHomeContent from "@/components/public/home/StaticHomeContent";
import PublicAdminEditLink from "@/components/public/admin/PublicAdminEditLink";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import { buildAbsoluteUrl, getSiteUrl, resolveCanonicalUrl } from "@/utils/seo";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { resolveHomePageDataFromSettings } from "@/config/home-page-defaults";
import { DEFAULT_FOOTER_SETTINGS } from "@/config/footer-settings-defaults";
import ProductDataSet from "@/models/ProductDataSet";
import Product from "@/models/Product";
import { buildMetadataWithGlobalSeo, getGlobalSeoDefaults } from "@/utils/globalSeo";
import { toPublicFooterSettings } from "@/utils/footerSettingsPayload";
import { HOME_PAGE_STATIC_TAG } from "@/utils/cacheTags";
import { fetchFromApi } from "@/utils/serverApi";

export const dynamic = "force-static";

const FALLBACK_HOME_TITLE = "Second Hand Laptop, Buy Refurbished Laptops, 3 Year Warranty";
const FALLBACK_HOME_DESCRIPTION =
  "Second Hand Laptop, Refurbished Laptops, Used Laptops, Old Laptops starting from 15000 with 3 Year Warranty.";
const ENABLE_PUBLIC_INLINE_EDIT = process.env.NEXT_PUBLIC_ENABLE_PUBLIC_INLINE_EDIT !== "false";

const HOME_ITEMLIST_CONFIGS = [
  {
    key: "trending",
    defaultTitle: "High Performance Refurbished Laptops",
    defaultSlug: "recent-added",
    defaultLimit: 8,
  },
  {
    key: "premiumThreeYear",
    defaultTitle: "Premium A++ Quality Laptops 3-Year Warranty",
    defaultSlug: "3-year-warranty",
    defaultLimit: 8,
  },
  {
    key: "premiumOneYear",
    defaultTitle: "Premium A++ Quality Laptops 1-Year Warranty",
    defaultSlug: "1-year-warranty",
    defaultLimit: 8,
  },
];

const LOCAL_BUSINESS_ENTRIES = [
  {
    key: "noida",
    name: "LaptopEx Noida",
    urlPath: "/second-hand-laptop-in-noida",
    gmbUrl: "https://share.google/xxfuMRtyBjA4PqgJT",
    streetAddress: "Ground Floor, Office No. 1, D-29, Sector 3",
    addressLocality: "Noida",
    addressRegion: "Uttar Pradesh",
    postalCode: "201301",
  },
  {
    key: "gurgaon",
    name: "LaptopEx Gurgaon",
    urlPath: "/second-hand-laptop-in-gurgaon",
    gmbUrl: "https://share.google/clZfsiWzKzwowfgXF",
    streetAddress: "1X29 First Floor, ILD Trade Center, Gurgaon Sector 47",
    addressLocality: "Gurgaon",
    addressRegion: "Haryana",
    postalCode: "122018",
  },
  {
    key: "bangalore",
    name: "LaptopEx Bangalore",
    urlPath: "/second-hand-laptop-in-bangalore",
    gmbUrl: "https://share.google/G9dr9ibcU6SlZzMRw",
    streetAddress: "Basement, First Office, 78, 14th Main Rd, sector 6, HSR layout",
    addressLocality: "Bangalore",
    addressRegion: "Karnataka",
    postalCode: "560102",
  },
];

function normalizeText(value: unknown) {
  return String(value || "").trim();
}

function stripHtml(value: unknown) {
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

function clampLimit(value: unknown, fallback = 8) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }

  return Math.min(Math.max(Math.round(parsed), 1), 20);
}

function toAbsoluteUrl(input: unknown) {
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

function getPrimaryPhone(settings: any) {
  return (
    normalizeText(settings?.footerSupportPhone) ||
    normalizeText(settings?.phone)
  );
}

function getPrimaryEmail(settings: any) {
  return (
    normalizeText(settings?.footerSupportEmail) ||
    normalizeText(settings?.email)
  );
}

function extractSocialProfileUrl(settings: any, hostnameMatcher: RegExp, keyMatcher: RegExp) {
  const socialLinks =
    settings?.socialLinks && typeof settings.socialLinks === "object" ? settings.socialLinks : {};

  const entries = Object.entries(socialLinks)
    .map(([key, value]: [string, unknown]) => ({
      key: normalizeText(key).toLowerCase(),
      value: normalizeText(value),
    }))
    .filter((item: { key: string; value: string }) => /^https?:\/\//i.test(item.value));

  const byKey = entries.find((item: { key: string; value: string }) => keyMatcher.test(item.key));
  if (byKey) {
    return byKey.value;
  }

  const byHost = entries.find((item: { key: string; value: string }) => hostnameMatcher.test(item.value));
  return byHost ? byHost.value : "";
}

function buildOrganizationSocialProfiles(settings: any) {
  const instagram =
    extractSocialProfileUrl(settings, /instagram\.com/i, /instagram/i) ||
    normalizeText(settings?.sharedHappyCustomersProfileUrl);
  const facebook = extractSocialProfileUrl(settings, /facebook\.com/i, /facebook|fb/i);
  const youtube = extractSocialProfileUrl(settings, /youtube\.com|youtu\.be/i, /youtube|yt/i);

  return [instagram, facebook, youtube].filter(Boolean);
}

async function buildHomeItemListSchemas(homePage: any) {
  const datasets = homePage?.datasets && typeof homePage.datasets === "object" ? homePage.datasets : {};
  const sections =
    homePage?.content?.sections && typeof homePage.content.sections === "object"
      ? homePage.content.sections
      : {};

  const configs = HOME_ITEMLIST_CONFIGS.map((config: any) => {
    const section = sections[config.key] && typeof sections[config.key] === "object" ? sections[config.key] : {};
    const slug = normalizeText(datasets[config.key]) || config.defaultSlug;
    return {
      key: config.key,
      title: normalizeText(section?.title) || config.defaultTitle,
      slug,
      limit: clampLimit(section?.limit, config.defaultLimit),
    };
  }).filter((item) => item.slug);

  if (configs.length === 0) {
    return [];
  }

  await connectToDatabase();

  const slugList = Array.from(new Set(configs.map((item: any) => item.slug)));
  const dataSets = await ProductDataSet.find({
    slug: { $in: slugList },
    isDeleted: false,
    isActive: { $ne: false },
  })
    .select("slug products")
    .lean();

  const dataSetMap = new Map(
    (Array.isArray(dataSets) ? dataSets : []).map((item: any) => [normalizeText(item?.slug), item]),
  );

  const requiredProductIds = new Set();
  configs.forEach((config: any) => {
    const dataSet = dataSetMap.get(config.slug);
    const entries = Array.isArray(dataSet?.products) ? [...dataSet.products] : [];
    entries
      .sort((a: any, b: any) => Number(a?.priority || 0) - Number(b?.priority || 0))
      .slice(0, config.limit)
      .forEach((entry: any) => {
        const id = normalizeText(entry?.productId);
        if (id) {
          requiredProductIds.add(id);
        }
      });
  });

  if (requiredProductIds.size === 0) {
    return [];
  }

  const products = await Product.find({
    _id: { $in: Array.from(requiredProductIds) },
    isDeleted: false,
    isActive: true,
  })
    .select("title slug")
    .lean();

  const productMap = new Map(
    (Array.isArray(products) ? products : []).map((item: any) => [normalizeText(item?._id), item]),
  );

  return configs
    .map((config: any) => {
      const dataSet = dataSetMap.get(config.slug);
      const entries = Array.isArray(dataSet?.products) ? [...dataSet.products] : [];
      const sorted = entries.sort((a: any, b: any) => Number(a?.priority || 0) - Number(b?.priority || 0));

      const itemListElement = sorted
        .slice(0, config.limit)
        .map((entry: any) => productMap.get(normalizeText(entry?.productId)))
        .filter(Boolean)
        .map((product: any, index: number) => {
          const slug = normalizeText(product?.slug);
          const name = normalizeText(product?.title);
          if (!slug || !name) {
            return null;
          }

          return {
            "@type": "ListItem",
            position: index + 1,
            url: buildAbsoluteUrl(`/product/${slug}`),
            name,
          };
        })
        .filter(Boolean);

      if (itemListElement.length === 0) {
        return null;
      }

      return {
        "@type": "ItemList",
        "@id": `${getSiteUrl()}#homepage-itemlist-${config.key}`,
        name: config.title,
        itemListElement,
      };
    })
    .filter(Boolean);
}

async function getHomeReviewSchemas(homeUrl: string, organizationId: string) {
  const payload = await fetchFromApi("/api/google-reviews?limit=4&placement=home");
  const reviews = Array.isArray(payload?.reviews) ? payload.reviews : [];

  return reviews
    .map((review: any, index: number) => {
      const authorName = normalizeText(review?.name) || "LaptopEx Customer";
      const reviewBody = stripHtml(review?.text).slice(0, 280).trim();
      const rating = Number(review?.rating);
      if (!reviewBody || !Number.isFinite(rating) || rating <= 0) {
        return null;
      }

      return {
        "@type": "Review",
        "@id": `${homeUrl}#review-${index + 1}`,
        author: {
          "@type": "Person",
          name: authorName,
        },
        reviewBody,
        reviewRating: {
          "@type": "Rating",
          ratingValue: Math.min(Math.max(rating, 1), 5),
          bestRating: "5",
          worstRating: "1",
        },
        itemReviewed: { "@id": organizationId },
      };
    })
    .filter(Boolean);
}

function buildFaqSchema(homePage: any, homeUrl: string) {
  const faqItems = Array.isArray(homePage?.content?.faqItems) ? homePage.content.faqItems : [];
  const mainEntity = faqItems
    .map((item: any) => ({
      question: stripHtml(item?.question),
      answer: stripHtml(item?.answer),
    }))
    .filter((item: { question: string; answer: string }) => item.question && item.answer)
    .map((item: { question: string; answer: string }) => ({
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
    "@id": `${homeUrl}#faq`,
    mainEntity,
  };
}

async function buildHomeSchemaGraph({ homePage, settings }: { homePage: any; settings: any }) {
  const siteUrl = getSiteUrl();
  const homeUrl = resolveCanonicalUrl({
    canonical: homePage?.seo?.canonical,
    pathname: "/",
  });
  const organizationId = `${siteUrl}#organization`;
  const websiteId = `${siteUrl}#website`;
  const webpageId = `${homeUrl}#webpage`;
  const logoUrl = toAbsoluteUrl(settings?.logo) || buildAbsoluteUrl("/logo/laptopex-logo.webp");
  const supportPhone = getPrimaryPhone(settings);
  const supportEmail = getPrimaryEmail(settings);
  const socialProfiles = buildOrganizationSocialProfiles(settings);

  const pageTitle = normalizeText(homePage?.seo?.metaTitle) || FALLBACK_HOME_TITLE;
  const pageDescription = normalizeText(homePage?.seo?.metaDescription) || FALLBACK_HOME_DESCRIPTION;
  const heroImageUrl = toAbsoluteUrl(homePage?.content?.hero?.imageUrl);

  const organizationSchema = {
    "@type": "Organization",
    "@id": organizationId,
    name: normalizeText(settings?.siteName) || "LaptopEx",
    url: siteUrl,
    logo: logoUrl,
    sameAs: socialProfiles,
    contactPoint: [
      {
        "@type": "ContactPoint",
        contactType: "customer support",
        areaServed: "IN",
        availableLanguage: ["en", "hi"],
        telephone: supportPhone || undefined,
        email: supportEmail || undefined,
      },
    ],
  };

  const websiteSchema = {
    "@type": "WebSite",
    "@id": websiteId,
    name: normalizeText(settings?.siteName) || "LaptopEx",
    url: siteUrl,
    potentialAction: {
      "@type": "SearchAction",
      target: `${siteUrl}/search?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
    publisher: { "@id": organizationId },
  };

  const webPageSchema = {
    "@type": "WebPage",
    "@id": webpageId,
    name: pageTitle,
    url: homeUrl,
    description: pageDescription,
    primaryImageOfPage: heroImageUrl || undefined,
    inLanguage: "en-IN",
    isPartOf: { "@id": websiteId },
    about: { "@id": organizationId },
  };

  const localBusinessSchemas = LOCAL_BUSINESS_ENTRIES.map((location: any) => ({
    "@type": "LocalBusiness",
    "@id": `${siteUrl}#localbusiness-${location.key}`,
    name: location.name,
    image: logoUrl,
    url: buildAbsoluteUrl(location.urlPath),
    telephone: supportPhone || undefined,
    address: {
      "@type": "PostalAddress",
      streetAddress: location.streetAddress,
      addressLocality: location.addressLocality,
      addressRegion: location.addressRegion,
      postalCode: location.postalCode,
      addressCountry: "IN",
    },
    sameAs: [location.gmbUrl],
    parentOrganization: { "@id": organizationId },
  }));

  const faqSchema = buildFaqSchema(homePage, homeUrl);
  const itemListSchemas = await buildHomeItemListSchemas(homePage);
  const reviewSchemas = await getHomeReviewSchemas(homeUrl, organizationId);

  const breadcrumbSchema = {
    "@type": "BreadcrumbList",
    "@id": `${homeUrl}#breadcrumb`,
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: homeUrl,
      },
    ],
  };

  return {
    "@context": "https://schema.org",
    "@graph": [
      organizationSchema,
      websiteSchema,
      webPageSchema,
      ...localBusinessSchemas,
      ...(faqSchema ? [faqSchema] : []),
      ...itemListSchemas,
      ...reviewSchemas,
      breadcrumbSchema,
    ],
  };
}

async function loadHomePageForRender() {
  try {
    await connectToDatabase();
    const settings = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();
    const resolved = resolveHomePageDataFromSettings(settings, { isAdmin: false });

    return {
      ...resolved,
      isAdmin: false,
      settings: settings || {},
      footerSettings: toPublicFooterSettings(settings),
    };
  } catch {
    const resolved = resolveHomePageDataFromSettings(null, { isAdmin: false });
    return {
      ...resolved,
      isAdmin: false,
      settings: {},
      footerSettings: DEFAULT_FOOTER_SETTINGS,
    };
  }
}

const getHomePageForRender = unstable_cache(
  async () => loadHomePageForRender(),
  ["home-page-public-render-v1"],
  { tags: [HOME_PAGE_STATIC_TAG] },
);

export async function generateMetadata() {
  const resolved = await getHomePageForRender();
  const seo = resolved?.page?.seo || {};
  const globalDefaults = await getGlobalSeoDefaults();

  return buildMetadataWithGlobalSeo({
    seo,
    pathname: "/",
    fallbackTitle: FALLBACK_HOME_TITLE,
    fallbackDescription: FALLBACK_HOME_DESCRIPTION,
    fallbackOgImage: resolved?.page?.content?.hero?.imageUrl || "",
    globalDefaults,
  });
}

export default async function HomePage() {
  const resolved = await getHomePageForRender();
  let homeSchemaGraph = null;
  try {
    homeSchemaGraph = await buildHomeSchemaGraph({
      homePage: resolved?.page || {},
      settings: resolved?.settings || {},
    });
  } catch {
    homeSchemaGraph = null;
  }
  const inlineEdit = ENABLE_PUBLIC_INLINE_EDIT
    ? {
        enabled: true,
        resourceType: "home-page",
        resourceId: "home-page",
        scope: "content",
      }
    : null;

  return (
    <>
      {homeSchemaGraph ? (
        <script
          id="laptopex-home-schema"
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(homeSchemaGraph) }}
        />
      ) : null}
      <WebsiteHeader />
      <PublicAdminEditLink href="/admin/pages/home" label="Edit Home Page" />
      <StaticHomeContent homePage={resolved?.page} inlineEdit={inlineEdit} />
      <WebsiteFooter settings={resolved?.footerSettings} />
    </>
  );
}
