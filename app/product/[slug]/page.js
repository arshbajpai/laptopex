import { notFound } from "next/navigation";
import ProductPage from "@/components/public/ProductPage";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import { fetchFromApi } from "@/utils/serverApi";
import { resolveCanonicalUrl } from "@/utils/seo";

export const dynamic = "force-dynamic";

async function getProductBySlug(slug) {
  const response = await fetchFromApi(`/api/products/${encodeURIComponent(slug)}`);

  if (!response?.success || !response?.product) {
    return null;
  }

  return {
    product: response.product,
    relatedProducts: Array.isArray(response.relatedProducts) ? response.relatedProducts : [],
  };
}

function normalizeText(value) {
  return String(value || "").trim();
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

function buildMetadataFromProduct(product) {
  const seo = product?.seo || {};

  return {
    title: seo.metaTitle || product?.title || "LaptopEx",
    description: seo.metaDescription || product?.shortDescription || "",
    alternates: {
      canonical: resolveCanonicalUrl({
        canonical: seo.canonical,
        pathname: `/product/${product?.slug || ""}`,
      }),
    },
    robots:
      seo.index === false
        ? { index: false, follow: false }
        : { index: true, follow: true },
  };
}

function buildProductStructuredData(product) {
  if (!product) {
    return null;
  }

  const reviewSummary =
    product?.reviewSummary && typeof product.reviewSummary === "object"
      ? product.reviewSummary
      : null;

  const averageRating = Number(reviewSummary?.averageRating) || 0;
  const reviewCount = Number(reviewSummary?.totalReviews) || 0;

  const imageUrls = Array.isArray(product?.imageAssets) && product.imageAssets.length > 0
    ? product.imageAssets
        .map((item) => normalizeText(item?.url))
        .filter(Boolean)
        .slice(0, 8)
    : Array.isArray(product?.images)
      ? product.images.filter((item) => typeof item === "string" && item.trim()).slice(0, 8)
      : [];

  const payload = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product?.title || "",
    image: imageUrls,
    description: product?.shortDescription || product?.description || "",
    sku: product?.sku || undefined,
    brand: product?.brand
      ? {
          "@type": "Brand",
          name: product.brand,
        }
      : undefined,
    offers: {
      "@type": "Offer",
      priceCurrency: "INR",
      price: Number(product?.basePrice) || 0,
      availability:
        product?.stockStatus === "in_stock"
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      url: resolveCanonicalUrl({ pathname: `/product/${product?.slug || ""}` }),
    },
  };

  const normalizedSchemaIndex = normalizeSchemaAttributeItems(product?.schemaAttributeIndex);
  const schemaAttributes =
    normalizedSchemaIndex.length > 0
      ? normalizedSchemaIndex
      : normalizeSchemaAttributeItems(product?.productAttributes);

  if (schemaAttributes.length > 0) {
    payload.additionalProperty = schemaAttributes.map((item) => ({
      "@type": "PropertyValue",
      name: item.name,
      value: item.value,
    }));
  }

  if (reviewCount > 0 && averageRating > 0) {
    payload.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: averageRating.toFixed(1),
      reviewCount: String(reviewCount),
    };
  }

  return payload;
}

export async function generateMetadata({ params }) {
  const resolved = await getProductBySlug(params.slug);

  if (!resolved) {
    return {
      title: "Product Not Found | LaptopEx",
    };
  }

  return buildMetadataFromProduct(resolved.product);
}

export default async function ProductDetailPage({ params }) {
  const resolved = await getProductBySlug(params.slug);

  if (!resolved) {
    notFound();
  }

  const structuredData = buildProductStructuredData(resolved.product);

  return (
    <>
      <WebsiteHeader />
      {structuredData ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
      ) : null}
      <ProductPage product={resolved.product} relatedProducts={resolved.relatedProducts} />
      <WebsiteFooter />
    </>
  );
}
