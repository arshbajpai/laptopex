import { buildMetadataWithGlobalSeo, getGlobalSeoDefaults } from "@/utils/globalSeo";
import {
  parseBlogListingQuery,
  renderBlogListingPage,
  resolveBlogCategory,
} from "@/components/public/blog/BlogListingPage";

function getQueryValue(searchParams, key) {
  const value = searchParams?.[key];
  if (Array.isArray(value)) {
    return typeof value[0] === "string" ? value[0].trim() : "";
  }
  return typeof value === "string" ? value.trim() : "";
}

export async function generateMetadata({ searchParams }) {
  const globalDefaults = await getGlobalSeoDefaults();
  const categorySlug = getQueryValue(searchParams, "category").toLowerCase();
  if (!categorySlug) {
    return buildMetadataWithGlobalSeo({
      pathname: "/blogs",
      fallbackTitle: "Blogs | LaptopEx",
      fallbackDescription: "Read laptop buying guides, tips, and updates from LaptopEx.",
      globalDefaults,
    });
  }

  const resolvedCategory = await resolveBlogCategory(categorySlug);
  const categoryName = resolvedCategory?.name || "Blog";

  return buildMetadataWithGlobalSeo({
    pathname: `/${categorySlug}`,
    fallbackTitle: `${categoryName} Blogs | LaptopEx`,
    fallbackDescription: `Read ${categoryName} guides and insights from LaptopEx.`,
    globalDefaults,
  });
}

export default async function BlogsPage({ searchParams }) {
  const categorySlug = getQueryValue(searchParams, "category").toLowerCase();
  const page = parseBlogListingQuery(searchParams);
  return renderBlogListingPage({ categorySlug, page });
}
