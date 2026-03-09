import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import sanitizeHtml from "@/utils/sanitizeHtml";
import { resolveCanonicalUrl } from "@/utils/seo";
import { fetchFromApi } from "@/utils/serverApi";

export const dynamic = "force-dynamic";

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

async function getBlogBySlug(slug) {
  const response = await fetchFromApi(`/api/blogs/${encodeURIComponent(slug)}`);
  if (!response?.success || !response?.blog) {
    return null;
  }

  return {
    blog: response.blog,
    relatedBlogs: Array.isArray(response.relatedBlogs) ? response.relatedBlogs : [],
  };
}

export async function generateMetadata({ params }) {
  const resolved = await getBlogBySlug(params.slug);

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
        pathname: `/blogs/${resolved.blog.slug}`,
      }),
    },
    robots:
      seo.index === false
        ? { index: false, follow: false }
        : { index: true, follow: true },
  };
}

export default async function BlogDetailPage({ params }) {
  const resolved = await getBlogBySlug(params.slug);
  if (!resolved) {
    notFound();
  }

  const categoryResponse = await fetchFromApi("/api/blogs?limit=1&page=1");
  const categories = Array.isArray(categoryResponse?.categories) ? categoryResponse.categories : [];
  const safeContent = sanitizeHtml(resolved.blog.content || "");

  return (
    <>
      <WebsiteHeader />

      <main className="bg-slate-50 px-4 pb-12 pt-[calc(64px+2rem)] font-['Lato',sans-serif]">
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
                        href={`/blogs/${item.slug}`}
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
