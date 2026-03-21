import Link from "next/link";
import { notFound } from "next/navigation";
import BlogCard from "@/components/public/blog/BlogCard";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import { resolveCanonicalUrl } from "@/utils/seo";
import { buildMetadataWithGlobalSeo, getGlobalSeoDefaults } from "@/utils/globalSeo";
import { generateAuthorSchema } from "@/utils/secondaryPageStructuredData";
import { fetchFromApi } from "@/utils/serverApi";

export const dynamic = "force-dynamic";

function getQueryValue(searchParams, key) {
  const value = searchParams?.[key];
  if (Array.isArray(value)) {
    return typeof value[0] === "string" ? value[0].trim() : "";
  }
  return typeof value === "string" ? value.trim() : "";
}

function parsePage(value) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return 1;
  }
  return parsed;
}

function toAuthorLabel(slug, blogs) {
  const firstAuthor = Array.isArray(blogs)
    ? blogs.find((item) => typeof item?.author === "string" && item.author.trim())
    : null;
  if (firstAuthor?.author) {
    return firstAuthor.author;
  }

  return slug
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function buildAuthorHref(slug, page) {
  if (page <= 1) {
    return `/author/${slug}`;
  }
  return `/author/${slug}?page=${page}`;
}

async function getAuthorBlogs(slug, page) {
  const params = new URLSearchParams();
  params.set("author", slug);
  params.set("page", String(page));
  params.set("limit", "9");

  const response = await fetchFromApi(`/api/blogs?${params.toString()}`);
  if (!response?.success) {
    return null;
  }

  return {
    blogs: Array.isArray(response.blogs) ? response.blogs : [],
    totalPages: Number.isFinite(response.totalPages) ? response.totalPages : 0,
    currentPage: Number.isFinite(response.currentPage) ? response.currentPage : page,
    totalCount: Number.isFinite(response.totalCount) ? response.totalCount : 0,
  };
}

export async function generateMetadata({ params }) {
  const slug = typeof params?.slug === "string" ? params.slug.trim() : "";
  const globalDefaults = await getGlobalSeoDefaults();
  if (!slug) {
    return {
      title: "Author Not Found | LaptopEx",
    };
  }

  const payload = await getAuthorBlogs(slug, 1);
  if (!payload || payload.totalCount === 0) {
    return {
      title: "Author Not Found | LaptopEx",
    };
  }

  const authorName = toAuthorLabel(slug, payload.blogs);

  return buildMetadataWithGlobalSeo({
    pathname: `/author/${slug}`,
    fallbackTitle: `${authorName} | LaptopEx Author`,
    fallbackDescription: `Read all blogs written by ${authorName} on LaptopEx.`,
    globalDefaults,
  });
}

export default async function AuthorPage({ params, searchParams }) {
  const slug = typeof params?.slug === "string" ? params.slug.trim() : "";
  if (!slug) {
    notFound();
  }

  const page = parsePage(getQueryValue(searchParams, "page"));
  const payload = await getAuthorBlogs(slug, page);
  if (!payload || payload.totalCount === 0) {
    notFound();
  }

  const authorName = toAuthorLabel(slug, payload.blogs);
  const previousPage = payload.currentPage > 1 ? payload.currentPage - 1 : null;
  const nextPage = payload.currentPage < payload.totalPages ? payload.currentPage + 1 : null;
  const authorSchema = generateAuthorSchema({
    slug,
    authorName,
    pageUrl: resolveCanonicalUrl({ pathname: `/author/${slug}` }),
    blogUrls: payload.blogs.map((blog) => `/${blog?.slug || ""}`).filter((url) => url !== "/"),
  });

  return (
    <>
      <script
        id={`laptopex-author-schema-${slug}`}
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(authorSchema) }}
      />
      <WebsiteHeader />

      <main className="bg-slate-50 px-4 pb-12 pt-[calc(64px+2rem)] font-['Lato',sans-serif]">
        <div className="mx-auto max-w-[1200px]">
          <div className="rounded-2xl bg-white p-6 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Author</p>
            <h1 className="mt-2 text-3xl font-bold text-slate-900">{authorName}</h1>
            <p className="mt-2 text-sm text-slate-600">{payload.totalCount} published blogs</p>
          </div>

          <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {payload.blogs.map((blog) => (
              <BlogCard key={blog._id} blog={blog} />
            ))}
          </div>

          <div className="mt-6 flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <p className="text-sm text-slate-600">
              Page {payload.totalPages === 0 ? 0 : payload.currentPage} of {payload.totalPages}
            </p>
            <div className="flex items-center gap-2">
              {previousPage ? (
                <Link
                  href={buildAuthorHref(slug, previousPage)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Previous
                </Link>
              ) : (
                <span className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-400">
                  Previous
                </span>
              )}

              {nextPage ? (
                <Link
                  href={buildAuthorHref(slug, nextPage)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Next
                </Link>
              ) : (
                <span className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-400">
                  Next
                </span>
              )}
            </div>
          </div>
        </div>
      </main>

      <WebsiteFooter />
    </>
  );
}
