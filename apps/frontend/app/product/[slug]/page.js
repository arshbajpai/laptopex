import { notFound } from "next/navigation";
import { cache } from "react";
import ProductPage from "@/components/public/ProductPage";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import { fetchFromApi } from "@/utils/serverApi";
import { buildAbsoluteUrl, getSiteUrl, resolveCanonicalUrl } from "@/utils/seo";
import { buildMetadataWithGlobalSeo, getGlobalSeoDefaults } from "@/utils/globalSeo";
import connectToDatabase from "@/lib/mongodb";
import Product from "@/models/Product";
import Settings from "@/models/Settings";
import Review from "@/models/Review";
import { getProductDetailCacheTag } from "@/utils/cacheTags";

export const dynamic = "force-static";

const REFURBISHED_CONDITION_URL = "https://schema.org/RefurbishedCondition";
const MEMORY_VARY_BY_URL = "https://schema.org/memory";
const STORAGE_VARY_BY_URL = "https://schema.org/storageCapacity";
const CURRENCY_CODE = "INR";
const MAX_REVIEW_SCHEMA_ITEMS = 5;

const FALLBACK_ORGANIZATION = {
  name: "LaptopEx",
  logo: "/logo/laptopex-logo.webp",
  phone: "",
  email: "",
  sameAs: [],
};

const getProductBySlug = cache(async (slug) => {
  const response = await fetchFromApi(`/api/products/${encodeURIComponent(slug)}`, {
    next: { tags: [getProductDetailCacheTag(slug)] },
  });

  if (!response?.success || !response?.product) {
    return null;
  }

  return {
    product: response.product,
    relatedProducts: Array.isArray(response.relatedProducts) ? response.relatedProducts : [],
  };
});

export async function generateStaticParams() {
  try {
    await connectToDatabase();

    const products = await Product.find({
      isDeleted: false,
      isActive: true,
    })
      .select("slug")
      .lean();

    return (Array.isArray(products) ? products : [])
      .map((item) => ({ slug: normalizeText(item?.slug) }))
      .filter((item) => item.slug);
  } catch {
    return [];
  }
}

const getSchemaContextData = cache(async (productId) => {
  if (!productId) {
    return {
      organization: FALLBACK_ORGANIZATION,
      reviews: [],
    };
  }

  try {
    await connectToDatabase();

    const [settingsDoc, reviewRows] = await Promise.all([
      Settings.findOne({}).sort({ updatedAt: -1 }).lean(),
      Review.find({
        productId,
        status: "approved",
      })
        .sort({ createdAt: -1 })
        .limit(MAX_REVIEW_SCHEMA_ITEMS)
        .select("name comment averageRating createdAt")
        .lean(),
    ]);

    const socialLinks =
      settingsDoc?.socialLinks && typeof settingsDoc.socialLinks === "object"
        ? Object.values(settingsDoc.socialLinks)
            .map((item) => normalizeText(item))
            .filter((item) => /^https?:\/\//i.test(item))
        : [];

    return {
      organization: {
        name: normalizeText(settingsDoc?.siteName) || FALLBACK_ORGANIZATION.name,
        logo: normalizeText(settingsDoc?.logo) || FALLBACK_ORGANIZATION.logo,
        phone:
          normalizeText(settingsDoc?.footerSupportPhone) ||
          normalizeText(settingsDoc?.phone) ||
          FALLBACK_ORGANIZATION.phone,
        email:
          normalizeText(settingsDoc?.footerSupportEmail) ||
          normalizeText(settingsDoc?.email) ||
          FALLBACK_ORGANIZATION.email,
        sameAs: socialLinks,
      },
      reviews: Array.isArray(reviewRows) ? reviewRows : [],
    };
  } catch {
    return {
      organization: FALLBACK_ORGANIZATION,
      reviews: [],
    };
  }
});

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

function toAbsoluteUrlFromSite(input) {
  const value = normalizeText(input);
  if (!value) {
    return "";
  }
  if (/^https?:\/\//i.test(value)) {
    return value;
  }
  return buildAbsoluteUrl(value.startsWith("/") ? value : `/${value.replace(/^\/+/, "")}`);
}

function normalizeAttributeCode(value) {
  return normalizeText(value)
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

function normalizeSchemaAttributeItems(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  const normalized = [];
  const seen = new Set();

  items.forEach((item) => {
    const code = normalizeAttributeCode(item?.code || item?.name);
    const name = normalizeText(item?.name) || code.replaceAll("_", " ");
    const value = normalizeText(item?.value);
    if (!code || !value || seen.has(code)) {
      return;
    }
    seen.add(code);
    normalized.push({ code, name, value });
  });

  return normalized;
}

function normalizeCategoryType(value) {
  return normalizeText(value).toLowerCase().replace(/\s+/g, "_");
}

function buildBrandName(product) {
  const breadcrumbBrand = Array.isArray(product?.breadcrumbCategories)
    ? product.breadcrumbCategories.find((item) => normalizeCategoryType(item?.type) === "brand")
    : null;

  return (
    normalizeText(breadcrumbBrand?.name) ||
    normalizeText(product?.brand) ||
    "LaptopEx"
  );
}

function buildImageUrls(product) {
  const fromAssets = Array.isArray(product?.imageAssets)
    ? product.imageAssets
        .map((item) => normalizeText(item?.url))
        .filter(Boolean)
    : [];

  if (fromAssets.length > 0) {
    return fromAssets.slice(0, 12);
  }

  return Array.isArray(product?.images)
    ? product.images.map((item) => normalizeText(item)).filter(Boolean).slice(0, 12)
    : [];
}

function getVariationValue(variation, targetCodes = []) {
  const normalizedTargets = new Set(targetCodes.map((item) => normalizeAttributeCode(item)));

  const options = Array.isArray(variation?.options) ? variation.options : [];
  const optionMatch = options.find((item) => normalizedTargets.has(normalizeAttributeCode(item?.code)));
  if (optionMatch) {
    return normalizeText(optionMatch.value);
  }

  if (normalizedTargets.has("ram")) {
    return normalizeText(variation?.ram);
  }
  if (normalizedTargets.has("ssd") || normalizedTargets.has("storage")) {
    return normalizeText(variation?.storage);
  }

  return "";
}

function buildVariantUrl(productUrl, variation) {
  const params = new URLSearchParams();
  const ram = getVariationValue(variation, ["ram"]);
  const storage = getVariationValue(variation, ["ssd", "storage"]);

  if (ram) {
    params.set("ram", ram);
  }
  if (storage) {
    params.set("storage", storage);
  }

  return params.toString() ? `${productUrl}?${params.toString()}` : productUrl;
}

function buildVariantLabel(productTitle, variation, index) {
  const optionValues = (Array.isArray(variation?.options) ? variation.options : [])
    .map((item) => normalizeText(item?.value))
    .filter(Boolean);

  if (optionValues.length > 0) {
    return `${productTitle} - ${optionValues.join(" / ")}`;
  }

  const fallback = [normalizeText(variation?.ram), normalizeText(variation?.storage)].filter(Boolean);
  if (fallback.length > 0) {
    return `${productTitle} - ${fallback.join(" / ")}`;
  }

  return `${productTitle} - Variant ${index + 1}`;
}

function buildVariantSchemas(product, productUrl, brandName, imageUrls) {
  const sourceVariations = Array.isArray(product?.variations) ? product.variations : [];

  if (sourceVariations.length === 0) {
    return [];
  }

  return sourceVariations.map((variation, index) => {
    const variantSku =
      normalizeText(variation?.sku) || `${normalizeText(product?.sku) || normalizeText(product?.slug)}-VAR-${index + 1}`;
    const ram = getVariationValue(variation, ["ram"]);
    const storage = getVariationValue(variation, ["ssd", "storage"]);
    const variantUrl = buildVariantUrl(productUrl, variation);
    const variantName = buildVariantLabel(normalizeText(product?.title), variation, index);

    return {
      "@type": "Product",
      "@id": `${productUrl}#variant-${encodeURIComponent(variantSku)}`,
      name: variantName,
      url: variantUrl,
      sku: variantSku,
      mpn: variantSku,
      image: imageUrls,
      brand: {
        "@type": "Brand",
        name: brandName,
      },
      itemCondition: REFURBISHED_CONDITION_URL,
      additionalProperty: [
        ...(ram
          ? [
              {
                "@type": "PropertyValue",
                name: "RAM",
                value: ram,
              },
            ]
          : []),
        ...(storage
          ? [
              {
                "@type": "PropertyValue",
                name: "Storage",
                value: storage,
              },
            ]
          : []),
      ],
      offers: {
        "@type": "Offer",
        priceCurrency: CURRENCY_CODE,
        price: Number(variation?.price) || 0,
        availability:
          normalizeText(variation?.stockStatus) === "in_stock"
            ? "https://schema.org/InStock"
            : "https://schema.org/OutOfStock",
        url: variantUrl,
      },
    };
  });
}

function buildProductReviewSchemas(reviews, productGroupId, productUrl) {
  if (!Array.isArray(reviews) || reviews.length === 0) {
    return [];
  }

  return reviews
    .map((review, index) => {
      const authorName = normalizeText(review?.name) || "Customer";
      const ratingValue = Number(review?.averageRating) || 0;
      if (ratingValue <= 0) {
        return null;
      }

      return {
        "@type": "Review",
        "@id": `${productUrl}#review-${index + 1}`,
        itemReviewed: { "@id": productGroupId },
        author: {
          "@type": "Person",
          name: authorName,
        },
        reviewRating: {
          "@type": "Rating",
          ratingValue: ratingValue.toFixed(1),
          bestRating: "5",
          worstRating: "1",
        },
        datePublished: review?.createdAt || undefined,
        reviewBody: normalizeText(review?.comment) || undefined,
      };
    })
    .filter(Boolean);
}

function buildBreadcrumbSchema(product, productUrl) {
  const categories = Array.isArray(product?.breadcrumbCategories)
    ? product.breadcrumbCategories
    : [];

  const orderedTypes = ["base_category", "brand", "processor", "generation"];
  const items = [
    {
      name: "Home",
      item: buildAbsoluteUrl("/"),
    },
  ];

  orderedTypes.forEach((type) => {
    const row = categories.find((item) => normalizeCategoryType(item?.type) === type);
    if (!row) {
      return;
    }

    const name = normalizeText(row?.name);
    const slug = normalizeText(row?.slug);
    if (!name) {
      return;
    }

    if (type === "base_category") {
      items.push({
        name,
        item: buildAbsoluteUrl("/store"),
      });
      return;
    }

    if (!slug) {
      return;
    }

    items.push({
      name,
      item: buildAbsoluteUrl(`/${slug.replace(/^\/+/, "")}`),
    });
  });

  items.push({
    name: normalizeText(product?.title) || "Product",
    item: productUrl,
  });

  return {
    "@type": "BreadcrumbList",
    "@id": `${productUrl}#breadcrumb`,
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.item,
    })),
  };
}

function buildMetadataFromProduct(product) {
  const seo = product?.seo || {};
  const primaryImage = Array.isArray(product?.images) ? product.images[0] : "";
  return { seo, primaryImage };
}

function buildProductStructuredDataGraph(product, context = {}) {
  if (!product) {
    return null;
  }

  const seo = product?.seo || {};
  const productUrl = resolveCanonicalUrl({
    canonical: seo.canonical,
    pathname: `/product/${product?.slug || ""}`,
  });
  const productGroupId = `${productUrl}#productgroup`;
  const description = stripHtml(product?.shortDescription || "");
  const imageUrls = buildImageUrls(product);
  const brandName = buildBrandName(product);
  const categoryBase = Array.isArray(product?.breadcrumbCategories)
    ? product.breadcrumbCategories.find((item) => normalizeCategoryType(item?.type) === "base_category")
    : null;

  const reviewSummary =
    product?.reviewSummary && typeof product.reviewSummary === "object"
      ? product.reviewSummary
      : null;
  const averageRating = Number(reviewSummary?.averageRating) || 0;
  const reviewCount = Number(reviewSummary?.totalReviews) || 0;
  const variantSchemas = buildVariantSchemas(product, productUrl, brandName, imageUrls);
  const normalizedSchemaIndex = normalizeSchemaAttributeItems(product?.schemaAttributeIndex);
  const schemaAttributes =
    normalizedSchemaIndex.length > 0
      ? normalizedSchemaIndex
      : normalizeSchemaAttributeItems(product?.productAttributes);
  const reviewSchemas = buildProductReviewSchemas(context.reviews, productGroupId, productUrl);

  const productGroupSchema = {
    "@type": "ProductGroup",
    "@id": productGroupId,
    name: normalizeText(product?.title) || "Laptop",
    description,
    url: productUrl,
    brand: {
      "@type": "Brand",
      name: brandName,
    },
    image: imageUrls,
    sku: normalizeText(product?.sku) || undefined,
    category: normalizeText(categoryBase?.name) || undefined,
    itemCondition: REFURBISHED_CONDITION_URL,
    variesBy: [MEMORY_VARY_BY_URL, STORAGE_VARY_BY_URL],
    hasVariant: variantSchemas,
    additionalProperty: schemaAttributes.map((item) => ({
      "@type": "PropertyValue",
      name: item.name,
      value: item.value,
    })),
  };

  if (reviewCount > 0 && averageRating > 0) {
    productGroupSchema.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: averageRating.toFixed(1),
      reviewCount: String(reviewCount),
      bestRating: "5",
      worstRating: "1",
    };
  }

  if (reviewSchemas.length > 0) {
    productGroupSchema.review = reviewSchemas.map((item) => ({ "@id": item["@id"] }));
  }

  const websiteUrl = getSiteUrl();
  const organizationLogoUrl = toAbsoluteUrlFromSite(
    normalizeText(context?.organization?.logo) || FALLBACK_ORGANIZATION.logo,
  );

  const organizationSchema = {
    "@type": "Organization",
    "@id": `${websiteUrl}#organization`,
    name: normalizeText(context?.organization?.name) || FALLBACK_ORGANIZATION.name,
    url: websiteUrl,
    logo: organizationLogoUrl,
    sameAs: Array.isArray(context?.organization?.sameAs)
      ? context.organization.sameAs
      : [],
    contactPoint: [
      {
        "@type": "ContactPoint",
        contactType: "customer support",
        areaServed: "IN",
        availableLanguage: ["en", "hi"],
        telephone: normalizeText(context?.organization?.phone) || undefined,
        email: normalizeText(context?.organization?.email) || undefined,
      },
    ],
  };

  const webPageSchema = {
    "@type": "WebPage",
    "@id": `${productUrl}#webpage`,
    name: normalizeText(product?.title),
    url: productUrl,
    description: normalizeText(seo.metaDescription) || description,
    inLanguage: "en-IN",
    isPartOf: { "@id": `${websiteUrl}#organization` },
  };

  const breadcrumbSchema = buildBreadcrumbSchema(product, productUrl);

  return {
    productUrl,
    graph: {
      "@context": "https://schema.org",
      "@graph": [
        productGroupSchema,
        breadcrumbSchema,
        webPageSchema,
        organizationSchema,
        ...reviewSchemas,
      ],
    },
    activeVariantSeed: {
      productUrl,
      productTitle: normalizeText(product?.title),
      brandName,
      fallbackSku: normalizeText(product?.sku) || "",
      imageUrls,
      currency: CURRENCY_CODE,
      conditionUrl: REFURBISHED_CONDITION_URL,
    },
  };
}

export async function generateMetadata({ params }) {
  const resolved = await getProductBySlug(params.slug);
  const globalDefaults = await getGlobalSeoDefaults();

  if (!resolved) {
    return {
      title: "Product Not Found | LaptopEx",
    };
  }

  const { seo, primaryImage } = buildMetadataFromProduct(resolved.product);
  return buildMetadataWithGlobalSeo({
    seo,
    pathname: `/product/${resolved.product?.slug || params.slug}`,
    fallbackTitle: resolved.product?.title || "LaptopEx",
    fallbackDescription: resolved.product?.shortDescription || "",
    fallbackOgImage: primaryImage || "",
    globalDefaults,
  });
}

export default async function ProductDetailPage({ params }) {
  const resolved = await getProductBySlug(params.slug);

  if (!resolved) {
    notFound();
  }

  const context = await getSchemaContextData(String(resolved.product?._id || ""));
  const structuredData = buildProductStructuredDataGraph(resolved.product, context);

  return (
    <>
      <WebsiteHeader />
      {structuredData ? (
        <script
          id="laptopex-product-schema"
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData.graph) }}
        />
      ) : null}
      <ProductPage
        product={resolved.product}
        relatedProducts={resolved.relatedProducts}
        structuredDataSeed={structuredData?.activeVariantSeed || null}
        canEditProduct={Boolean(resolved.product?._id)}
      />
      <WebsiteFooter />
    </>
  );
}
