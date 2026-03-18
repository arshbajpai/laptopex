import Link from "next/link";
import BlogCard from "@/components/public/blog/BlogCard";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import { resolveCanonicalUrl } from "@/utils/seo";
import { generateBlogListingSchema } from "@/utils/secondaryPageStructuredData";
import { fetchFromApi } from "@/utils/serverApi";
import { formatTagLabelFromSlug, toTagSlug } from "@/utils/tagUtils";
import connectToDatabase from "@/lib/mongodb";
import BlogCategory from "@/models/BlogCategory";
import Blog from "@/models/Blog";

function normalizeText(value) {
  return String(value || "").trim();
}

function toArchiveHref({ archiveType = "all", slug = "", page = 1 }) {
  const safeSlug = normalizeText(slug).replace(/^\/+|\/+$/g, "");

  if (archiveType === "tag") {
    if (!safeSlug) {
      return page > 1 ? `/blogs?page=${page}` : "/blogs";
    }
    return page > 1
      ? `/tag/${encodeURIComponent(safeSlug)}?page=${page}`
      : `/tag/${encodeURIComponent(safeSlug)}`;
  }

  if (archiveType === "category") {
    if (!safeSlug) {
      return page > 1 ? `/blogs?page=${page}` : "/blogs";
    }
    return page > 1 ? `/${encodeURIComponent(safeSlug)}?page=${page}` : `/${encodeURIComponent(safeSlug)}`;
  }

  return page > 1 ? `/blogs?page=${page}` : "/blogs";
}

function parsePage(value) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return 1;
  }
  return parsed;
}

function formatCategoryLabel(slug) {
  return normalizeText(slug)
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function resolveArchiveType({ categorySlug, tagSlug }) {
  if (tagSlug) {
    return "tag";
  }
  if (categorySlug) {
    return "category";
  }
  return "all";
}

function buildPublicBlogFilter() {
  const now = new Date();
  return {
    isDeleted: false,
    isActive: true,
    $or: [{ publishedAt: null }, { publishedAt: { $lte: now } }],
  };
}

export function parseBlogListingQuery(searchParams) {
  const value = searchParams?.page;
  const pageValue = Array.isArray(value) ? value[0] : value;
  return parsePage(pageValue);
}

export async function resolveBlogCategory(slug) {
  const normalizedSlug = normalizeText(slug).toLowerCase();
  if (!normalizedSlug) {
    return null;
  }

  // Prefer local DB resolution to avoid stale/remote API responses during build.
  try {
    await connectToDatabase();
    const category = await BlogCategory.findOne({
      slug: normalizedSlug,
      isDeleted: false,
      isActive: true,
    })
      .select("name slug")
      .lean();
    if (category) {
      const hasPublishedBlogs = await Blog.exists({
        ...buildPublicBlogFilter(),
        $or: [{ categorySlug: normalizedSlug }, { categorySlugs: normalizedSlug }],
      });

      if (hasPublishedBlogs) {
        return {
          slug: normalizeText(category.slug) || normalizedSlug,
          name: normalizeText(category.name) || formatCategoryLabel(normalizedSlug),
        };
      }
    }
  } catch {
    // Continue with API-based fallback when DB path is unavailable.
  }

  const response = await fetchFromApi(
    `/api/blogs?category=${encodeURIComponent(normalizedSlug)}&page=1&limit=1`,
    { cache: "no-store" },
  );
  if (!response?.success) {
    return null;
  }

  const categories = Array.isArray(response?.categories) ? response.categories : [];
  const matched = categories.find(
    (item) => normalizeText(item?.slug).toLowerCase() === normalizedSlug,
  );
  if (!matched) {
    return null;
  }

  return {
    slug: normalizeText(matched.slug) || normalizedSlug,
    name: normalizeText(matched.name) || formatCategoryLabel(normalizedSlug),
  };
}

export async function resolveBlogTag(slug) {
  const normalizedSlug = toTagSlug(slug);
  if (!normalizedSlug) {
    return null;
  }

  const response = await fetchFromApi(
    `/api/blogs?tag=${encodeURIComponent(normalizedSlug)}&page=1&limit=1`,
    { cache: "no-store" },
  );
  if (response?.success) {
    const tags = Array.isArray(response?.tags) ? response.tags : [];
    const matched = tags.find((item) => normalizeText(item?.slug).toLowerCase() === normalizedSlug);
    if (matched) {
      return {
        slug: normalizeText(matched.slug) || normalizedSlug,
        name: normalizeText(matched.name) || formatTagLabelFromSlug(normalizedSlug),
      };
    }
  }

  // Local DB fallback when API is unavailable or tag list is missing.
  try {
    await connectToDatabase();
    const blog = await Blog.findOne({
      ...buildPublicBlogFilter(),
      tagSlugs: normalizedSlug,
    })
      .select("tags tagSlugs")
      .lean();
    if (!blog) {
      return null;
    }

    return {
      slug: normalizedSlug,
      name: formatTagLabelFromSlug(normalizedSlug),
    };
  } catch {
    return null;
  }
}

export async function renderBlogListingPage({ categorySlug = "", tagSlug = "", page = 1 }) {
  const activeCategorySlug = normalizeText(categorySlug).toLowerCase();
  const activeTagSlug = toTagSlug(tagSlug);
  const archiveType = resolveArchiveType({ categorySlug: activeCategorySlug, tagSlug: activeTagSlug });
  const safePage = parsePage(page);

  const params = new URLSearchParams();
  params.set("page", String(safePage));
  params.set("limit", "9");
  if (archiveType === "category" && activeCategorySlug) {
    params.set("category", activeCategorySlug);
  }
  if (archiveType === "tag" && activeTagSlug) {
    params.set("tag", activeTagSlug);
  }

  const response = await fetchFromApi(`/api/blogs?${params.toString()}`, { cache: "no-store" });
  const blogs = Array.isArray(response?.blogs) ? response.blogs : [];
  const categories = Array.isArray(response?.categories) ? response.categories : [];
  const tags = Array.isArray(response?.tags) ? response.tags : [];
  const totalPages = Number.isFinite(response?.totalPages) ? response.totalPages : 0;
  const currentPage = Number.isFinite(response?.currentPage) ? response.currentPage : safePage;

  const activeCategory = activeCategorySlug
    ? categories.find((item) => normalizeText(item?.slug).toLowerCase() === activeCategorySlug)
    : null;
  const activeCategoryName =
    normalizeText(activeCategory?.name) || formatCategoryLabel(activeCategorySlug);
  const activeTag =
    activeTagSlug ? tags.find((item) => normalizeText(item?.slug).toLowerCase() === activeTagSlug) : null;
  const activeTagName = normalizeText(activeTag?.name) || formatTagLabelFromSlug(activeTagSlug);

  const previousPage = currentPage > 1 ? currentPage - 1 : null;
  const nextPage = currentPage < totalPages ? currentPage + 1 : null;
  const activeArchiveSlug = archiveType === "tag" ? activeTagSlug : activeCategorySlug;
  const canonicalPath =
    archiveType === "tag" && activeTagSlug
      ? `/tag/${activeTagSlug}`
      : activeCategorySlug
        ? `/${activeCategorySlug}`
        : "/blogs";
  const archiveTitle =
    archiveType === "tag"
      ? `${activeTagName || "Tag"} Blogs`
      : activeCategorySlug
        ? `${activeCategoryName} Blogs`
        : "LaptopEx Blog";
  const archiveDescription =
    archiveType === "tag"
      ? `Articles tagged with ${activeTagName || "selected tag"} on LaptopEx.`
      : activeCategorySlug
        ? `Read ${activeCategoryName} related guides and insights from LaptopEx.`
        : "Read guides and insights about refurbished laptops, buying tips and technology updates.";
  const sidebarItems = archiveType === "tag" ? tags : categories;
  const sidebarTitle = archiveType === "tag" ? "Blog Tags" : "Blog Categories";
  const sidebarItemArchiveType = archiveType === "tag" ? "tag" : "category";
  const schemaPageUrl = resolveCanonicalUrl({
    pathname: currentPage > 1 ? toArchiveHref({ archiveType, slug: activeArchiveSlug, page: currentPage }) : canonicalPath,
  });

  const blogListingSchema = generateBlogListingSchema({
    pageUrl: schemaPageUrl,
    name: archiveTitle,
    headline: archiveTitle,
    description: archiveDescription,
    blogUrls: blogs.map((blog) => `/${blog?.slug || ""}`).filter((url) => url !== "/"),
  });

  return (
    <>
      <script
        id={`laptopex-blogs-schema-${archiveType}-${activeArchiveSlug || "all"}-${currentPage}`}
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(blogListingSchema) }}
      />
      <WebsiteHeader />

      <main className="bg-slate-50 px-4 pb-12 pt-[calc(64px+2rem)] font-['Lato',sans-serif]">
        <div className="mx-auto max-w-[1200px]">
          <div className="rounded-2xl bg-white p-6 shadow-sm">
            <h1 className="text-3xl font-bold text-slate-900">
              {archiveTitle}
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              {archiveType === "tag"
                ? `Guides and insights tagged with ${activeTagName || "selected tag"}.`
                : activeCategorySlug
                  ? `Guides and insights from the ${activeCategoryName} category.`
                  : "Guides, tips, and updates on refurbished laptops."}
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
                      href={toArchiveHref({ archiveType, slug: activeArchiveSlug, page: previousPage })}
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
                      href={toArchiveHref({ archiveType, slug: activeArchiveSlug, page: nextPage })}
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
              <h2 className="text-lg font-semibold text-slate-900">{sidebarTitle}</h2>
              <div className="mt-3 space-y-2 text-sm">
                <Link
                  href="/blogs"
                  className={`flex items-center justify-between rounded-lg px-3 py-2 transition ${
                    archiveType === "all"
                      ? "bg-slate-900 text-white"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <span>All</span>
                </Link>

                {sidebarItems.map((item) => {
                  const itemSlug = normalizeText(item?.slug).toLowerCase();
                  const active =
                    sidebarItemArchiveType === "tag"
                      ? activeTagSlug === itemSlug
                      : activeCategorySlug === itemSlug;
                  return (
                    <Link
                      key={item.slug}
                      href={toArchiveHref({ archiveType: sidebarItemArchiveType, slug: itemSlug, page: 1 })}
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
