import Image from "next/image";
import Link from "next/link";
import sanitizeHtml from "@/utils/sanitizeHtml";
import { resolveCanonicalUrl } from "@/utils/seo";
import { fetchFromApi } from "@/utils/serverApi";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import BlogCommentForm from "@/components/public/blog/BlogCommentForm";
import BlogReadTracker from "@/components/public/blog/BlogReadTracker";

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

export async function getBlogBySlug(slug) {
  const response = await fetchFromApi(`/api/blogs/${encodeURIComponent(slug)}`);
  if (!response?.success || !response?.blog) {
    return null;
  }

  return {
    blog: response.blog,
    relatedBlogs: Array.isArray(response.relatedBlogs) ? response.relatedBlogs : [],
  };
}

async function getApprovedCommentsBySlug(slug, page = 1) {
  const safePage = parseCommentPage(page);
  const response = await fetchFromApi(
    `/api/blogs/${encodeURIComponent(slug)}/comments?page=${safePage}&limit=20`,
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

  if (!resolved) {
    return {
      title: "Blog Not Found | LaptopEx",
    };
  }

  const seo = resolved.blog?.seo || {};
  return {
    title: seo.metaTitle || resolved.blog.title || "LaptopEx",
    description: seo.metaDescription || resolved.blog.excerpt || "",
    alternates: {
      canonical: resolveCanonicalUrl({
        canonical: seo.canonical,
        pathname: `/${resolved.blog.slug}`,
      }),
    },
    robots: seo.index === false ? { index: false, follow: false } : { index: true, follow: true },
  };
}

export default async function BlogDetailRenderer({ slug, searchParams }) {
  const resolved = await getBlogBySlug(slug);
  if (!resolved) {
    return null;
  }

  const commentPage = parseCommentPage(getQueryValue(searchParams, "commentPage"));
  const categoryResponse = await fetchFromApi("/api/blogs?limit=1&page=1");
  const categories = Array.isArray(categoryResponse?.categories) ? categoryResponse.categories : [];
  const commentsPayload = await getApprovedCommentsBySlug(resolved.blog.slug, commentPage);
  const safeContent = sanitizeHtml(resolved.blog.content || "");

  return (
    <>
      <WebsiteHeader />

      <main className="bg-slate-50 px-4 pb-12 pt-[calc(64px+2rem)] font-['Lato',sans-serif]">
        <BlogReadTracker slug={resolved.blog.slug} title={resolved.blog.title} />
        <div className="mx-auto max-w-[1200px]">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
            <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
              {resolved.blog.category ? (
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                  {resolved.blog.category}
                </p>
              ) : null}
              <h1 className="mt-2 text-3xl font-bold leading-tight text-slate-900">
                {resolved.blog.title}
              </h1>
              {resolved.blog.publishedAt ? (
                <p className="mt-2 text-sm text-slate-500">
                  Published on {toDateText(resolved.blog.publishedAt)}
                </p>
              ) : null}
              <p className="mt-1 text-sm text-slate-600">
                By{" "}
                <Link
                  href={`/author/${resolved.blog.authorSlug || "laptopex"}`}
                  className="font-medium text-slate-800 hover:text-slate-900"
                >
                  {resolved.blog.author || "Laptopex"}
                </Link>
              </p>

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
                  className="prose prose-slate mt-6 max-w-none"
                  dangerouslySetInnerHTML={{ __html: safeContent }}
                />
              ) : resolved.blog.excerpt ? (
                <p className="mt-6 text-base leading-7 text-slate-700">{resolved.blog.excerpt}</p>
              ) : null}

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
                      href={`/blogs?category=${encodeURIComponent(item.slug)}`}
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
