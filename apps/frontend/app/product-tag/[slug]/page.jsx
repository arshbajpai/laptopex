import { notFound } from "next/navigation";
import CategoryPage from "@/components/public/CategoryPage";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import { buildMetadataWithGlobalSeo, getGlobalSeoDefaults } from "@/utils/globalSeo";
import { fetchFromApi } from "@/utils/serverApi";
import { formatTagLabelFromSlug, toTagSlug } from "@/utils/tagUtils";

export const dynamic = "force-dynamic";

async function resolveProductTag(slug) {
  const normalizedSlug = toTagSlug(slug);
  if (!normalizedSlug) {
    return null;
  }

  const response = await fetchFromApi(
    `/api/products?tag=${encodeURIComponent(normalizedSlug)}&page=1&limit=1`,
  );
  if (!response?.success || !Array.isArray(response?.products)) {
    return null;
  }

  const totalCount = Number(response?.totalCount) || 0;
  if (totalCount < 1) {
    return null;
  }

  const firstProduct = response.products[0] || {};
  const matchedTag = (Array.isArray(firstProduct.tags) ? firstProduct.tags : []).find(
    (item) => toTagSlug(item) === normalizedSlug,
  );

  return {
    slug: normalizedSlug,
    name: matchedTag || formatTagLabelFromSlug(normalizedSlug),
  };
}

export async function generateMetadata({ params }) {
  const globalDefaults = await getGlobalSeoDefaults();
  const resolvedTag = await resolveProductTag(params?.slug);
  if (!resolvedTag) {
    return {
      title: "Products | LaptopEx",
      robots: { index: false, follow: false },
    };
  }

  return buildMetadataWithGlobalSeo({
    pathname: `/product-tag/${resolvedTag.slug}`,
    fallbackTitle: `${resolvedTag.name} Laptops | LaptopEx`,
    fallbackDescription: `Browse refurbished laptops tagged with ${resolvedTag.name} on LaptopEx.`,
    globalDefaults,
  });
}

export default async function ProductTagPage({ params, searchParams }) {
  const resolvedTag = await resolveProductTag(params?.slug);
  if (!resolvedTag) {
    notFound();
  }

  return (
    <>
      <WebsiteHeader />
      <CategoryPage
        category={null}
        slug=""
        tagSlug={resolvedTag.slug}
        basePath={`/product-tag/${resolvedTag.slug}`}
        searchParams={searchParams}
        titleOverride={`${resolvedTag.name} Laptops`}
        descriptionOverride={`Explore refurbished laptops tagged with ${resolvedTag.name} including business-ready Dell, HP, and Lenovo models.`}
      />
      <WebsiteFooter />
    </>
  );
}
