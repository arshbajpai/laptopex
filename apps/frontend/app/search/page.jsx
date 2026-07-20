import Image from "next/image";
import Link from "next/link";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import SearchInputPanel from "@/components/public/search/SearchInputPanel";
import { fetchFromApi } from "@/utils/serverApi";
import { getSiteUrl } from "@/utils/seo";
import { buildMetadataWithGlobalSeo, getGlobalSeoDefaults } from "@/utils/globalSeo";
import { DEFAULT_POPULAR_SEARCHES, DEFAULT_TRENDING_SEARCHES } from "@/config/search-defaults";
import {
  generateSchemaScript,
  generateSearchPageSchema,
  generateSearchResultsSchema,
} from "@/utils/listingStructuredData";

export const dynamic = "force-dynamic";

function normalizeText(value) {
  return String(value || "").trim();
}

function getQueryValue(searchParams, key) {
  const value = searchParams?.[key];
  if (Array.isArray(value)) {
    return normalizeText(value[0]);
  }
  return normalizeText(value);
}

function formatPrice(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return "0";
  }
  return amount.toLocaleString("en-IN", {
    maximumFractionDigits: 0,
  });
}

function normalizeCode(value) {
  return normalizeText(value)
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

function getFilterValue(product, code) {
  const wanted = normalizeCode(code);
  const rows = Array.isArray(product?.filterAttributeIndex) ? product.filterAttributeIndex : [];
  const match = rows.find((item) => normalizeCode(item?.code) === wanted);
  if (match && Array.isArray(match.values) && match.values.length > 0) {
    return normalizeText(match.values[0]);
  }

  if (wanted === "processor") {
    return normalizeText(product?.attributes?.processor);
  }
  if (wanted === "ram") {
    return normalizeText(product?.attributes?.ram);
  }
  if (wanted === "ssd" || wanted === "storage") {
    return normalizeText(product?.attributes?.storage);
  }
  return "";
}

function buildSearchHref(query, extra = {}) {
  const params = new URLSearchParams();
  const normalized = normalizeText(query);
  if (normalized) {
    params.set("q", normalized);
  }

  Object.entries(extra).forEach(([key, value]) => {
    const safe = normalizeText(value);
    if (safe) {
      params.set(key, safe);
    }
  });

  const queryString = params.toString();
  return queryString ? `/search/?${queryString}` : "/search/";
}

function toOptions(list) {
  return Array.isArray(list) ? list : [];
}

export async function generateMetadata({ searchParams }) {
  const q = getQueryValue(searchParams, "q");
  const siteUrl = getSiteUrl();
  const canonical = q
    ? `${siteUrl}/search/?q=${encodeURIComponent(q)}`
    : `${siteUrl}/search/`;
  const globalDefaults = await getGlobalSeoDefaults();

  return buildMetadataWithGlobalSeo({
    pathname: "/search",
    seo: {
      canonical,
      index: q.length >= 3,
    },
    fallbackTitle: q ? `Search: ${q} | LaptopEx` : "Search | LaptopEx",
    fallbackDescription: q
      ? `Search results for ${q} on LaptopEx products, blogs and guides.`
      : "Search LaptopEx products, blogs, FAQs and buying guides.",
    globalDefaults,
  });
}

export default async function SearchPage({ searchParams }) {
  const query = getQueryValue(searchParams, "q");
  const brand = getQueryValue(searchParams, "brand");
  const processor = getQueryValue(searchParams, "processor");
  const ram = getQueryValue(searchParams, "ram");
  const ssd = getQueryValue(searchParams, "ssd");
  const condition = getQueryValue(searchParams, "condition");
  const priceMin = getQueryValue(searchParams, "priceMin");
  const priceMax = getQueryValue(searchParams, "priceMax");
  const page = getQueryValue(searchParams, "page") || "1";

  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (brand) params.set("brand", brand);
  if (processor) params.set("processor", processor);
  if (ram) params.set("ram", ram);
  if (ssd) params.set("ssd", ssd);
  if (condition) params.set("condition", condition);
  if (priceMin) params.set("priceMin", priceMin);
  if (priceMax) params.set("priceMax", priceMax);
  if (page) params.set("page", page);
  params.set("limit", "24");

  const response = await fetchFromApi(`/api/search?${params.toString()}`, {
    cache: "no-store",
  });
  const products = Array.isArray(response?.products) ? response.products : [];
  const blogs = Array.isArray(response?.blogs) ? response.blogs : [];
  const guides = Array.isArray(response?.guides) ? response.guides : [];
  const facets = response?.facets || {};
  const counts = response?.counts || {
    products: 0,
    blogs: 0,
    guides: 0,
  };
  const pagination = response?.pagination?.products || { page: 1, totalPages: 0 };
  const popularSearches = Array.isArray(response?.popularSearches)
    ? response.popularSearches
    : DEFAULT_POPULAR_SEARCHES;
  const trendingSearches = Array.isArray(response?.trendingSearches)
    ? response.trendingSearches
    : DEFAULT_TRENDING_SEARCHES;
  const hasAnyResult = counts.products > 0 || counts.blogs > 0 || counts.guides > 0;
  const baseUrl = getSiteUrl().replace(/\/+$/, "");
  const currentQueryString = params.toString();
  const currentSearchUrl = currentQueryString
    ? `${baseUrl}/search/?${currentQueryString}`
    : `${baseUrl}/search/`;
  const visibleResultUrls = [
    ...products.map((item) => (item?.slug ? `/product/${item.slug}` : "")).filter(Boolean),
    ...blogs.map((item) => (item?.slug ? `/${item.slug}` : "")).filter(Boolean),
    ...guides.map((item) => item?.href || item?.url || "").filter(Boolean),
  ];
  const pageSchema = query
    ? generateSearchResultsSchema({
        query,
        url: currentSearchUrl,
        results: visibleResultUrls,
      })
    : generateSearchPageSchema({
        url: `${baseUrl}/search/`,
      });

  const previousPage =
    pagination.page > 1
      ? buildSearchHref(query, {
          brand,
          processor,
          ram,
          ssd,
          condition,
          priceMin,
          priceMax,
          page: String(pagination.page - 1),
        })
      : null;
  const nextPage =
    pagination.totalPages > 0 && pagination.page < pagination.totalPages
      ? buildSearchHref(query, {
          brand,
          processor,
          ram,
          ssd,
          condition,
          priceMin,
          priceMax,
          page: String(pagination.page + 1),
        })
      : null;

  return (
    <>
      {generateSchemaScript(pageSchema, query ? "laptopex-search-results-schema" : "laptopex-search-page-schema")}
      <WebsiteHeader />

      <main className="bg-slate-50 px-4 pb-12 pt-[calc(64px+1.5rem)] font-['Lato',sans-serif] md:pt-[calc(64px+2rem)]">
        <div className="mx-auto max-w-[1200px]">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
            <h1 className="text-2xl font-bold text-slate-900 md:text-3xl">
              Search LaptopEx
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Find products, blogs and guides in one place.
            </p>
            <div className="mt-4">
              <SearchInputPanel
                initialQuery={query}
                autoFocus
                mode="page"
                trendingSearches={trendingSearches}
              />
            </div>
          </section>

          <section className="mt-6 grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
            <aside className="hidden h-fit rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:block">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-700">
                Filters
              </h2>
              <form method="GET" action="/search" className="mt-3 space-y-3">
                <input type="hidden" name="q" value={query} />

                <select
                  name="brand"
                  defaultValue={brand}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                >
                  <option value="">All Brands</option>
                  {toOptions(facets.brands).map((item) => (
                    <option key={`brand-${item.value}`} value={item.value}>
                      {item.label} ({item.count})
                    </option>
                  ))}
                </select>

                <select
                  name="processor"
                  defaultValue={processor}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                >
                  <option value="">All Processors</option>
                  {toOptions(facets.processors).map((item) => (
                    <option key={`processor-${item.value}`} value={item.value}>
                      {item.label} ({item.count})
                    </option>
                  ))}
                </select>

                <select
                  name="ram"
                  defaultValue={ram}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                >
                  <option value="">All RAM</option>
                  {toOptions(facets.rams).map((item) => (
                    <option key={`ram-${item.value}`} value={item.value}>
                      {item.label} ({item.count})
                    </option>
                  ))}
                </select>

                <select
                  name="ssd"
                  defaultValue={ssd}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                >
                  <option value="">All SSD/Storage</option>
                  {toOptions(facets.ssds).map((item) => (
                    <option key={`ssd-${item.value}`} value={item.value}>
                      {item.label} ({item.count})
                    </option>
                  ))}
                </select>

                <select
                  name="condition"
                  defaultValue={condition}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                >
                  <option value="">All Conditions</option>
                  {toOptions(facets.conditions).map((item) => (
                    <option key={`condition-${item.value}`} value={item.value}>
                      {item.label} ({item.count})
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min="0"
                    name="priceMin"
                    defaultValue={priceMin}
                    placeholder={`${facets?.priceRange?.min || 0}`}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                  />
                  <input
                    type="number"
                    min="0"
                    name="priceMax"
                    defaultValue={priceMax}
                    placeholder={`${facets?.priceRange?.max || 0}`}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
                  >
                    Apply
                  </button>
                  <Link
                    href={buildSearchHref(query)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-center text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    Reset
                  </Link>
                </div>
              </form>
            </aside>

            <section className="min-w-0 space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 shadow-sm">
                {query ? (
                  <>
                    Search Results for: <span className="font-semibold text-slate-900">&quot;{query}&quot;</span>
                  </>
                ) : (
                  "Start typing to search products, blogs and guides."
                )}
              </div>

              <form method="GET" action="/search" className="flex gap-2 overflow-x-auto pb-1 lg:hidden">
                <input type="hidden" name="q" value={query} />
                <select
                  name="brand"
                  defaultValue={brand}
                  className="min-w-[150px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Brand</option>
                  {toOptions(facets.brands).map((item) => (
                    <option key={`m-brand-${item.value}`} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
                <select
                  name="processor"
                  defaultValue={processor}
                  className="min-w-[150px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Processor</option>
                  {toOptions(facets.processors).map((item) => (
                    <option key={`m-processor-${item.value}`} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
                <select
                  name="ram"
                  defaultValue={ram}
                  className="min-w-[120px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">RAM</option>
                  {toOptions(facets.rams).map((item) => (
                    <option key={`m-ram-${item.value}`} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
                <select
                  name="ssd"
                  defaultValue={ssd}
                  className="min-w-[130px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">SSD</option>
                  {toOptions(facets.ssds).map((item) => (
                    <option key={`m-ssd-${item.value}`} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="shrink-0 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
                >
                  Apply
                </button>
              </form>

              {!hasAnyResult && query ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
                  <h2 className="text-xl font-bold text-slate-900">
                    No results found for &quot;{query}&quot;
                  </h2>
                  <p className="mt-2 text-sm text-slate-600">Try searching for:</p>
                  <div className="mt-4 grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-center">
                    {DEFAULT_POPULAR_SEARCHES.slice(0, 4).map((item) => (
                      <Link
                        key={item}
                        href={buildSearchHref(item)}
                        className="block w-full rounded-full border border-slate-300 px-3 py-1.5 text-center text-xs font-semibold text-slate-700 hover:bg-slate-100 sm:w-auto"
                      >
                        {item}
                      </Link>
                    ))}
                  </div>
                </div>
              ) : null}

              {counts.products > 0 ? (
                <section className="space-y-3">
                  <h2 className="text-xl font-bold text-slate-900">Products ({counts.products})</h2>
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {products.map((product) => {
                      const image = Array.isArray(product?.images) ? product.images[0] : "";
                      const processorLabel = getFilterValue(product, "processor");
                      const ramLabel = getFilterValue(product, "ram");
                      const ssdLabel = getFilterValue(product, "ssd") || getFilterValue(product, "storage");
                      const quickSpecs = [processorLabel, ramLabel, ssdLabel].filter(Boolean).join(" | ");

                      return (
                        <article
                          key={product._id}
                          className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
                        >
                          <Link href={`/product/${product.slug}`} className="block">
                            {image ? (
                              <div className="relative mx-auto h-[160px] w-full max-w-[220px]">
                                <Image
                                  src={image}
                                  alt={product.title}
                                  fill
                                  sizes="(max-width: 768px) 50vw, 220px"
                                  unoptimized
                                  className="object-contain"
                                />
                              </div>
                            ) : (
                              <div className="mx-auto h-[160px] w-full max-w-[220px] rounded bg-slate-100" />
                            )}
                          </Link>
                          <Link
                            href={`/product/${product.slug}`}
                            className="mt-2 block break-words text-sm font-semibold leading-5 text-slate-900 hover:text-[#0B3C5D]"
                          >
                            {product.title}
                          </Link>
                          <p className="mt-1 min-h-8 break-words text-xs leading-4 text-slate-600">
                            {quickSpecs || "Refurbished Laptop"}
                          </p>
                          <p className="mt-2 text-lg font-bold text-slate-900">
                            {"\u20B9"}{formatPrice(product.basePrice)}
                          </p>
                          <Link
                            href={`/product/${product.slug}`}
                            className="mt-2 inline-flex rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                          >
                            View Details
                          </Link>
                        </article>
                      );
                    })}
                  </div>

                  {pagination.totalPages > 1 ? (
                    <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm">
                      <span className="text-slate-600">
                        Page {pagination.page} of {pagination.totalPages}
                      </span>
                      <div className="flex items-center gap-2">
                        {previousPage ? (
                          <Link
                            href={previousPage}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Previous
                          </Link>
                        ) : (
                          <span className="rounded-lg border border-slate-200 px-3 py-1.5 text-slate-400">
                            Previous
                          </span>
                        )}
                        {nextPage ? (
                          <Link
                            href={nextPage}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Next
                          </Link>
                        ) : (
                          <span className="rounded-lg border border-slate-200 px-3 py-1.5 text-slate-400">
                            Next
                          </span>
                        )}
                      </div>
                    </div>
                  ) : null}
                </section>
              ) : null}

              {counts.blogs > 0 ? (
                <section className="space-y-3">
                  <h2 className="text-xl font-bold text-slate-900">Blogs ({counts.blogs})</h2>
                  <div className="grid gap-3 md:grid-cols-2">
                    {blogs.map((blog) => (
                      <Link
                        key={blog._id}
                        href={`/${blog.slug}`}
                        className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                      >
                        <p className="break-words text-sm font-semibold text-slate-900 [overflow-wrap:anywhere]">
                          {blog.title}
                        </p>
                        <p className="mt-1 break-words text-xs leading-5 text-slate-600 [overflow-wrap:anywhere]">
                          {blog.excerpt || "Read more..."}
                        </p>
                      </Link>
                    ))}
                  </div>
                </section>
              ) : null}

              {counts.guides > 0 ? (
                <section className="space-y-3">
                  <h2 className="text-xl font-bold text-slate-900">Guides ({counts.guides})</h2>
                  <div className="grid gap-3 md:grid-cols-2">
                    {guides.map((guide) => (
                      <Link
                        key={`${guide.type}-${guide.href}`}
                        href={guide.href}
                        className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                      >
                        <p className="text-xs font-semibold uppercase tracking-wide text-[#0B3C5D]">
                          {guide.type}
                        </p>
                        <p className="mt-1 break-words text-sm font-semibold text-slate-900 [overflow-wrap:anywhere]">
                          {guide.title}
                        </p>
                        <p className="mt-1 break-words text-xs leading-5 text-slate-600 [overflow-wrap:anywhere]">
                          {guide.excerpt || "Read details..."}
                        </p>
                      </Link>
                    ))}
                  </div>
                </section>
              ) : null}

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">Popular Searches</h2>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
                  {popularSearches.slice(0, 10).map((item) => (
                    <Link
                      key={item}
                      href={buildSearchHref(item)}
                      className="block w-full max-w-full rounded-full border border-slate-300 px-3 py-1.5 text-center text-xs font-semibold text-slate-700 transition hover:bg-slate-100 sm:inline-flex sm:w-auto sm:items-center sm:whitespace-nowrap"
                    >
                      {item}
                    </Link>
                  ))}
                </div>
              </section>
            </section>
          </section>
        </div>
      </main>

      <WebsiteFooter />
    </>
  );
}
