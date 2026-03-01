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

  return (
    <>
      <WebsiteHeader />
      <ProductPage product={resolved.product} relatedProducts={resolved.relatedProducts} />
      <WebsiteFooter />
    </>
  );
}
