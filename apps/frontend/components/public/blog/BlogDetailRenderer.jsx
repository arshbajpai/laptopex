import Image from "next/image";
import Link from "next/link";
import { cache } from "react";
import sanitizeHtml from "@/utils/sanitizeHtml";
import { resolveCanonicalUrl } from "@/utils/seo";
import { buildMetadataWithGlobalSeo, getGlobalSeoDefaults } from "@/utils/globalSeo";
import { fetchFromApi } from "@/utils/serverApi";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { generateBlogSchema } from "@/utils/blogStructuredData";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import BlogCommentForm from "@/components/public/blog/BlogCommentForm";
import BlogReadTracker from "@/components/public/blog/BlogReadTracker";
import BlogHighlightsSection from "@/components/public/blog/BlogHighlightsSection";
import { toTagSlug } from "@/utils/tagUtils";
import slugify from "@/utils/slugify";

function toDateText(value) {
  if (!value) {
    return "";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function parseCommentPage(value) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return 1;
  }
  return parsed;
}

function getQueryValue(searchParams, key) {
  const value = searchParams?.[key];
  if (Array.isArray(value)) {
    return typeof value[0] === "string" ? value[0] : "";
  }
  return typeof value === "string" ? value : "";
}

function buildCommentPageHref(slug, page) {
  if (page <= 1) {
    return `/${slug}#comments`;
  }
  return `/${slug}?commentPage=${page}#comments`;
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

function normalizeText(value) {
  return String(value || "").trim();
}

const getBlogSchemaSettings = cache(async () => {
  try {
    await connectToDatabase();
    const settings = await Settings.findOne({})
      .sort({ updatedAt: -1 })
      .select("siteName logo socialLinks")
      .lean();
    return settings || null;
  } catch {
    return null;
  }
});

export const getBlogBySlug = cache(async (slug) => {
  const response = await fetchFromApi(`/api/blogs/${encodeURIComponent(slug)}`, {
    cache: "no-store",
  });
  if (!response?.success || !response?.blog) {
    return null;
  }

  return {
    blog: response.blog,
    relatedBlogs: Array.isArray(response.relatedBlogs) ? response.relatedBlogs : [],
  };
});

const getBlogListingSeed = cache(async () =>
  fetchFromApi("/api/blogs?limit=1&page=1", { cache: "no-store" }),
);
const getSharedModulesPayload = cache(async () => fetchFromApi("/api/settings/shared-modules"));

async function getApprovedCommentsBySlug(slug, page = 1) {
  const safePage = parseCommentPage(page);
  const response = await fetchFromApi(
    `/api/blogs/${encodeURIComponent(slug)}/comments?page=${safePage}&limit=20`,
    { cache: "no-store" },
  );

  return {
    comments: Array.isArray(response?.comments) ? response.comments : [],
    totalCount: Number.isFinite(response?.totalCount) ? response.totalCount : 0,
    totalPages: Number.isFinite(response?.totalPages) ? response.totalPages : 0,
    currentPage: Number.isFinite(response?.currentPage) ? response.currentPage : safePage,
  };
}

export async function generateBlogDetailMetadata(slug) {
  const resolved = await getBlogBySlug(slug);
  const globalDefaults = await getGlobalSeoDefaults();

  if (!resolved) {
    return {
      title: "Blog Not Found | LaptopEx",
    };
  }

  const seo = resolved.blog?.seo || {};
  return buildMetadataWithGlobalSeo({
    seo,
    pathname: `/${resolved.blog.slug}`,
    fallbackTitle: resolved.blog.title || "LaptopEx",
    fallbackDescription: resolved.blog.excerpt || "",
    fallbackOgImage: resolved.blog.featuredImage || "",
    globalDefaults,
  });
}

export default async function BlogDetailRenderer({ slug, searchParams }) {
  const resolved = await getBlogBySlug(slug);
  if (!resolved) {
    return null;
  }

  const commentPage = parseCommentPage(getQueryValue(searchParams, "commentPage"));
  const [categoryResponse, commentsPayload, sharedModulesResponse, schemaSettings] = await Promise.all([
    getBlogListingSeed(),
    getApprovedCommentsBySlug(resolved.blog.slug, commentPage),
    getSharedModulesPayload(),
    getBlogSchemaSettings(),
  ]);
  const categories = Array.isArray(categoryResponse?.categories) ? categoryResponse.categories : [];
  const sharedModulesSettings =
    sharedModulesResponse?.success && sharedModulesResponse?.settings
      ? sharedModulesResponse.settings
      : {};
  const safeContent = sanitizeHtml(resolved.blog.content || "");
  const canonicalUrl = resolveCanonicalUrl({
    canonical: resolved.blog?.seo?.canonical,
    pathname: `/${resolved.blog.slug}`,
  });

  const blogSchema = generateBlogSchema({
    slug: resolved.blog.slug,
    url: canonicalUrl,
    urlPath: `/${resolved.blog.slug}`,
    title: resolved.blog.title,
    description: resolved.blog?.seo?.metaDescription || resolved.blog.excerpt || stripHtml(resolved.blog.content),
    content: resolved.blog.content,
    image: resolved.blog.featuredImage,
    publishDate: resolved.blog.publishedAt,
    modifiedDate: resolved.blog.updatedAt || resolved.blog.publishedAt,
    categories:
      Array.isArray(resolved.blog.categories) && resolved.blog.categories.length > 0
        ? resolved.blog.categories
        : resolved.blog.category
          ? [resolved.blog.category]
          : [],
    keywords: Array.isArray(resolved.blog.tags) ? resolved.blog.tags : [],
    authorName: resolved.blog.author,
    authorSlug: resolved.blog.authorSlug,
    comments: commentsPayload.comments.map((item) => ({
      author: item?.name,
      comment: item?.comment,
      date: item?.createdAt,
    })),
    organizationName: schemaSettings?.siteName || "LaptopEx",
    organizationLogo: schemaSettings?.logo || "/logo/laptopex-logo.webp",
    socialLinks: schemaSettings?.socialLinks || {},
    inLanguage: "en-IN",
    blogListPath: "/blogs",
  });

  return (
    <>
      {blogSchema ? (
        <script
          id={`laptopex-blog-schema-${resolved.blog.slug}`}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(blogSchema) }}
        />
      ) : null}
      <WebsiteHeader />

      <main className="bg-slate-50 px-4 pb-12 pt-[calc(64px+2rem)] font-['Lato',sans-serif]">
        <BlogReadTracker slug={resolved.blog.slug} title={resolved.blog.title} />
        <div className="mx-auto max-w-[1200px]">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
            <article className="blog-container rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
              {(() => {
                const categoryNames =
                  Array.isArray(resolved.blog.categories) && resolved.blog.categories.length > 0
                    ? resolved.blog.categories
                    : resolved.blog.category
                      ? [resolved.blog.category]
                      : [];
                const categorySlugs =
                  Array.isArray(resolved.blog.categorySlugs) && resolved.blog.categorySlugs.length > 0
                    ? resolved.blog.categorySlugs
                    : resolved.blog.categorySlug
                      ? [resolved.blog.categorySlug]
                      : [];
                const categoryPairs = categoryNames
                  .map((name, index) => ({
                    name,
                    slug: categorySlugs[index] || slugify(name),
                  }))
                  .filter((item) => item.name && item.slug);

                if (categoryPairs.length === 0) {
                  return null;
                }

                return (
                  <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-[0.12em] text-slate-500">
                    {categoryPairs.map((item) => (
                      <Link
                        key={`blog-category-${item.slug}`}
                        href={`/${item.slug}`}
                        className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-600 hover:bg-slate-200"
                      >
                        {item.name}
                      </Link>
                    ))}
                  </div>
                );
              })()}
              <h1 className="blog-title mt-2 text-3xl font-bold leading-tight text-slate-900">
                {resolved.blog.title}
              </h1>
              <div className="blog-meta mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-slate-600">
                {resolved.blog.publishedAt ? (
                  <p className="text-sm text-slate-500">Published on {toDateText(resolved.blog.publishedAt)}</p>
                ) : null}
                <p className="text-sm text-slate-600">
                  By{" "}
                  <Link
                    href={`/author/${resolved.blog.authorSlug || "laptopex"}`}
                    className="font-medium text-slate-800 hover:text-slate-900"
                  >
                    {resolved.blog.author || "Laptopex"}
                  </Link>
                </p>
              </div>

              {Array.isArray(resolved.blog.tags) && resolved.blog.tags.length > 0 ? (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {resolved.blog.tags.map((tag) => {
                    const slug = toTagSlug(tag);
                    if (!slug) {
                      return null;
                    }
                    return (
                      <Link
                        key={`tag-${slug}`}
                        href={`/tag/${slug}`}
                        className="rounded-full border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                      >
                        #{tag}
                      </Link>
                    );
                  })}
                </div>
              ) : null}

              {resolved.blog.featuredImage ? (
                <Image
                  src={resolved.blog.featuredImage}
                  alt={resolved.blog.title}
                  width={1200}
                  height={675}
                  unoptimized
                  className="mt-5 h-auto w-full rounded-xl object-cover"
                />
              ) : null}

              {safeContent ? (
                <div
                  className="blog-content mt-6"
                  dangerouslySetInnerHTML={{ __html: safeContent }}
                />
              ) : resolved.blog.excerpt ? (
                <div className="blog-content mt-6">
                  <p>{resolved.blog.excerpt}</p>
                </div>
              ) : null}

              <BlogHighlightsSection
                enabled={sharedModulesSettings.blogHighlightsEnabled !== false}
                title={sharedModulesSettings.blogHighlightsTitle || "Product Highlights"}
                items={sharedModulesSettings.blogHighlightsItems}
              />

              <section id="comments" className="mt-10 border-t border-slate-200 pt-8">
                <h2 className="text-2xl font-semibold text-slate-900">
                  Comments ({commentsPayload.totalCount})
                </h2>

                {commentsPayload.comments.length === 0 ? (
                  <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                    No approved comments yet. Be the first to comment.
                  </p>
                ) : (
                  <div className="mt-5 space-y-4">
                    {commentsPayload.comments.map((comment) => (
                      <article
                        key={comment.id}
                        className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-900">{comment.name}</p>
                          <time className="text-xs text-slate-500" dateTime={comment.createdAt || ""}>
                            {toDateText(comment.createdAt)}
                          </time>
                        </div>
                        <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-700">
                          {comment.comment}
                        </p>
                        {comment.website ? (
                          <a
                            href={comment.website}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-2 inline-block text-xs font-medium text-slate-600 hover:text-slate-900"
                          >
                            {comment.website}
                          </a>
                        ) : null}
                      </article>
                    ))}
                  </div>
                )}

                {commentsPayload.totalPages > 1 ? (
                  <div className="mt-4 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                    <p className="text-xs text-slate-600">
                      Page {commentsPayload.currentPage} of {commentsPayload.totalPages}
                    </p>
                    <div className="flex items-center gap-2">
                      {commentsPayload.currentPage > 1 ? (
                        <Link
                          href={buildCommentPageHref(
                            resolved.blog.slug,
                            commentsPayload.currentPage - 1,
                          )}
                          className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-white"
                        >
                          Previous
                        </Link>
                      ) : (
                        <span className="rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-400">
                          Previous
                        </span>
                      )}

                      {commentsPayload.currentPage < commentsPayload.totalPages ? (
                        <Link
                          href={buildCommentPageHref(
                            resolved.blog.slug,
                            commentsPayload.currentPage + 1,
                          )}
                          className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-white"
                        >
                          Next
                        </Link>
                      ) : (
                        <span className="rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-400">
                          Next
                        </span>
                      )}
                    </div>
                  </div>
                ) : null}

                <BlogCommentForm slug={resolved.blog.slug} />
              </section>
            </article>

            <aside className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <h2 className="text-lg font-semibold text-slate-900">Categories</h2>
                <div className="mt-3 space-y-2 text-sm">
                  <Link
                    href="/blogs"
                    className="block rounded-lg px-3 py-2 text-slate-700 transition hover:bg-slate-100"
                  >
                    All
                  </Link>
                  {categories.map((item) => (
                    <Link
                      key={item.slug}
                      href={`/${encodeURIComponent(item.slug)}`}
                      className={`block rounded-lg px-3 py-2 transition ${
                        item.slug === resolved.blog.categorySlug
                          ? "bg-slate-900 text-white"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {item.name}
                    </Link>
                  ))}
                </div>
              </div>

              {resolved.relatedBlogs.length > 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                  <h2 className="text-lg font-semibold text-slate-900">Related Blogs</h2>
                  <div className="mt-3 space-y-3">
                    {resolved.relatedBlogs.map((item) => (
                      <Link
                        key={item._id}
                        href={`/${item.slug}`}
                        className="block rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 transition hover:bg-slate-50"
                      >
                        <p className="font-medium text-slate-900">{item.title}</p>
                        {item.publishedAt ? (
                          <p className="mt-1 text-xs text-slate-500">{toDateText(item.publishedAt)}</p>
                        ) : null}
                      </Link>
                    ))}
                  </div>
                </div>
              ) : null}
            </aside>
          </div>
        </div>
      </main>

      <WebsiteFooter />
    </>
  );
}
