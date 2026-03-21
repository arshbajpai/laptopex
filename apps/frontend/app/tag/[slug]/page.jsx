import { notFound } from "next/navigation";
import { buildMetadataWithGlobalSeo, getGlobalSeoDefaults } from "@/utils/globalSeo";
import {
  parseBlogListingQuery,
  renderBlogListingPage,
  resolveBlogTag,
} from "@/components/public/blog/BlogListingPage";
import { formatTagLabelFromSlug, toTagSlug } from "@/utils/tagUtils";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const slug = toTagSlug(params?.slug);
  const globalDefaults = await getGlobalSeoDefaults();
  if (!slug) {
    return {
      title: "Blog Tags | LaptopEx",
      robots: { index: false, follow: false },
    };
  }

  const resolvedTag = await resolveBlogTag(slug);
  const tagName = resolvedTag?.name || formatTagLabelFromSlug(slug);

  return buildMetadataWithGlobalSeo({
    pathname: `/tag/${slug}`,
    fallbackTitle: `${tagName} Blogs | LaptopEx`,
    fallbackDescription: `Read ${tagName} related blog posts and guides from LaptopEx.`,
    globalDefaults,
  });
}

export default async function BlogTagPage({ params, searchParams }) {
  const slug = toTagSlug(params?.slug);
  if (!slug) {
    notFound();
  }

  const resolvedTag = await resolveBlogTag(slug);
  if (!resolvedTag) {
    notFound();
  }

  const page = parseBlogListingQuery(searchParams);
  return renderBlogListingPage({
    tagSlug: resolvedTag.slug || slug,
    page,
  });
}
