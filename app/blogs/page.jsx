import Link from "next/link";
import BlogCard from "@/components/public/blog/BlogCard";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import { resolveCanonicalUrl } from "@/utils/seo";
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

function buildBlogsHref({ category, page }) {
  const params = new URLSearchParams();
  if (category) {
    params.set("category", category);
  }
  if (page > 1) {
    params.set("page", String(page));
  }

  const query = params.toString();
  return query ? `/blogs?${query}` : "/blogs";
}

export function generateMetadata() {
  return {
    title: "Blogs | LaptopEx",
    description: "Read laptop buying guides, tips, and updates from LaptopEx.",
    alternates: {
      canonical: resolveCanonicalUrl({ pathname: "/blogs" }),
    },
    robots: { index: true, follow: true },
  };
}

export default async function BlogsPage({ searchParams }) {
  const category = getQueryValue(searchParams, "category");
  const page = parsePage(getQueryValue(searchParams, "page"));

  const params = new URLSearchParams();
  params.set("page", String(page));
  params.set("limit", "9");
  if (category) {
    params.set("category", category);
  }

  const response = await fetchFromApi(`/api/blogs?${params.toString()}`);
  const blogs = Array.isArray(response?.blogs) ? response.blogs : [];
  const categories = Array.isArray(response?.categories) ? response.categories : [];
  const totalPages = Number.isFinite(response?.totalPages) ? response.totalPages : 0;
  const currentPage = Number.isFinite(response?.currentPage) ? response.currentPage : page;

  const previousPage = currentPage > 1 ? currentPage - 1 : null;
  const nextPage = currentPage < totalPages ? currentPage + 1 : null;

  return (
    <>
      <WebsiteHeader />

      <main className="bg-slate-50 px-4 pb-12 pt-[calc(64px+2rem)] font-['Lato',sans-serif]">
        <div className="mx-auto max-w-[1200px]">
          <div className="rounded-2xl bg-white p-6 shadow-sm">
            <h1 className="text-3xl font-bold text-slate-900">LaptopEx Blogs</h1>
            <p className="mt-2 text-sm text-slate-600">
              Guides, tips, and updates on refurbished laptops.
            </p>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
            <section className="space-y-6">
              {blogs.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600 shadow-sm">
                  No blogs found for this category.
                </div>
              ) : (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {blogs.map((blog) => (
                    <BlogCard key={blog._id} blog={blog} />
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
                <p className="text-sm text-slate-600">
                  Page {totalPages === 0 ? 0 : currentPage} of {totalPages}
                </p>
                <div className="flex items-center gap-2">
                  {previousPage ? (
                    <Link
                      href={buildBlogsHref({ category, page: previousPage })}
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
                      href={buildBlogsHref({ category, page: nextPage })}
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
            </section>

            <aside className="h-fit rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="text-lg font-semibold text-slate-900">Blog Categories</h2>
              <div className="mt-3 space-y-2 text-sm">
                <Link
                  href="/blogs"
                  className={`flex items-center justify-between rounded-lg px-3 py-2 transition ${
                    !category ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <span>All</span>
                </Link>

                {categories.map((item) => {
                  const active = category === item.slug;
                  return (
                    <Link
                      key={item.slug}
                      href={buildBlogsHref({ category: item.slug, page: 1 })}
                      className={`flex items-center justify-between rounded-lg px-3 py-2 transition ${
                        active ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <span>{item.name}</span>
                      <span className="text-xs opacity-80">{item.count}</span>
                    </Link>
                  );
                })}
              </div>
            </aside>
          </div>
        </div>
      </main>

      <WebsiteFooter />
    </>
  );
}
