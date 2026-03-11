import { resolveCanonicalUrl } from "@/utils/seo";
import {
  parseBlogListingQuery,
  renderBlogListingPage,
  resolveBlogCategory,
} from "@/components/public/blog/BlogListingPage";

export const dynamic = "force-dynamic";

function getQueryValue(searchParams, key) {
  const value = searchParams?.[key];
  if (Array.isArray(value)) {
    return typeof value[0] === "string" ? value[0].trim() : "";
  }
  return typeof value === "string" ? value.trim() : "";
}

export async function generateMetadata({ searchParams }) {
  const categorySlug = getQueryValue(searchParams, "category").toLowerCase();
  if (!categorySlug) {
    return {
      title: "Blogs | LaptopEx",
      description: "Read laptop buying guides, tips, and updates from LaptopEx.",
      alternates: {
        canonical: resolveCanonicalUrl({ pathname: "/blogs" }),
      },
      robots: { index: true, follow: true },
    };
  }

  const resolvedCategory = await resolveBlogCategory(categorySlug);
  const categoryName = resolvedCategory?.name || "Blog";

  return {
    title: `${categoryName} Blogs | LaptopEx`,
    description: `Read ${categoryName} guides and insights from LaptopEx.`,
    alternates: {
      canonical: resolveCanonicalUrl({ pathname: `/${categorySlug}` }),
    },
    robots: { index: true, follow: true },
  };
}

export default async function BlogsPage({ searchParams }) {
  const categorySlug = getQueryValue(searchParams, "category").toLowerCase();
  const page = parseBlogListingQuery(searchParams);
  return renderBlogListingPage({ categorySlug, page });
}

