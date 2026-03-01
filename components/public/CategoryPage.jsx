import Link from "next/link";
import { fetchFromApi } from "@/utils/serverApi";

const PAGE_SIZE = 12;

const SORT_OPTIONS = [
  { value: "newest", label: "Newest First" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
];

function getParamValue(searchParams, key) {
  const value = searchParams?.[key];
  if (Array.isArray(value)) {
    return typeof value[0] === "string" ? value[0].trim() : "";
  }
  return typeof value === "string" ? value.trim() : "";
}

function getPositivePage(value) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return 1;
  }
  return parsed;
}

function formatCurrency(value) {
  const amount = Number(value) || 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function buildListUrl(basePath, filters) {
  const params = new URLSearchParams();

  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && `${value}`.trim() !== "") {
      params.set(key, `${value}`.trim());
    }
  });

  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}

function normalizeFacetOptions(items, selectedValue) {
  const options = Array.isArray(items) ? items : [];
  const result = options
    .map((item) => ({
      value: typeof item?.value === "string" ? item.value.trim() : "",
      label: typeof item?.label === "string" ? item.label.trim() : "",
      count: Number(item?.count) || 0,
    }))
    .filter((item) => item.value && item.label);

  if (
    selectedValue &&
    !result.some((item) => item.value.toLowerCase() === selectedValue.toLowerCase())
  ) {
    result.unshift({
      value: selectedValue,
      label: selectedValue,
      count: 0,
    });
  }

  return result;
}

function getCategoryHeroTitle({ category, titleOverride }) {
  if (titleOverride) {
    return titleOverride;
  }
  if (category?.name) {
    return category.name;
  }
  return "Laptop Store";
}

function getCategoryHeroDescription({ category, descriptionOverride }) {
  if (descriptionOverride) {
    return descriptionOverride;
  }
  if (category?.description) {
    return category.description;
  }
  return "Explore premium refurbished laptops with warranty, genuine parts, and India-wide support.";
}

function getActiveFilterChips(filters) {
  const chips = [];

  if (filters.search) {
    chips.push({ key: "search", label: `Search: ${filters.search}` });
  }
  if (filters.brand) {
    chips.push({ key: "brand", label: `Brand: ${filters.brand}` });
  }
  if (filters.processor) {
    chips.push({ key: "processor", label: `Processor: ${filters.processor}` });
  }
  if (filters.ram) {
    chips.push({ key: "ram", label: `RAM: ${filters.ram}` });
  }
  if (filters.storage) {
    chips.push({ key: "storage", label: `Storage: ${filters.storage}` });
  }
  if (filters.priceMin || filters.priceMax) {
    const minValue = filters.priceMin || "0";
    const maxValue = filters.priceMax || "Any";
    chips.push({ key: "price", label: `Price: ${minValue} - ${maxValue}` });
  }

  return chips;
}

export default async function CategoryPage({
  category = null,
  slug = "",
  basePath: basePathProp = "",
  searchParams,
  titleOverride = "",
  descriptionOverride = "",
}) {
  const basePath = basePathProp || (slug ? `/${slug}` : "/store");
  const filters = {
    search: getParamValue(searchParams, "search"),
    sort: getParamValue(searchParams, "sort") || "newest",
    brand: getParamValue(searchParams, "brand"),
    processor: getParamValue(searchParams, "processor"),
    ram: getParamValue(searchParams, "ram"),
    storage: getParamValue(searchParams, "storage"),
    priceMin: getParamValue(searchParams, "priceMin"),
    priceMax: getParamValue(searchParams, "priceMax"),
  };

  const currentPage = getPositivePage(getParamValue(searchParams, "page"));
  const apiParams = new URLSearchParams();
  apiParams.set("limit", String(PAGE_SIZE));
  apiParams.set("page", String(currentPage));
  apiParams.set("sort", filters.sort || "newest");

  if (slug) {
    apiParams.set("categorySlug", slug);
  }

  Object.entries(filters).forEach(([key, value]) => {
    if (value && key !== "sort") {
      apiParams.set(key, value);
    }
  });

  const response = await fetchFromApi(`/api/products?${apiParams.toString()}`);
  const products = Array.isArray(response?.products) ? response.products : [];
  const totalPages =
    Number.isFinite(response?.totalPages) && response.totalPages > 0 ? response.totalPages : 1;
  const facets = response?.facets || {};
  const facetBrands = normalizeFacetOptions(facets.brands, filters.brand);
  const facetProcessors = normalizeFacetOptions(facets.processors, filters.processor);
  const facetRams = normalizeFacetOptions(facets.rams, filters.ram);
  const facetStorages = normalizeFacetOptions(facets.storages, filters.storage);
  const priceRange = facets?.priceRange || { min: 0, max: 0 };

  const previousPageUrl =
    currentPage > 1 ? buildListUrl(basePath, { ...filters, page: currentPage - 1 }) : null;
  const nextPageUrl =
    currentPage < totalPages ? buildListUrl(basePath, { ...filters, page: currentPage + 1 }) : null;
  const activeFilterChips = getActiveFilterChips(filters);
  const heroTitle = getCategoryHeroTitle({ category, titleOverride });
  const heroDescription = getCategoryHeroDescription({ category, descriptionOverride });

  return (
    <main className="mx-auto max-w-[1200px] space-y-7 px-4 pb-12 pt-24 md:pt-28">
      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="grid items-stretch gap-0 md:grid-cols-[300px_1fr]">
          <div className="relative flex items-center justify-center border-b border-slate-200 bg-slate-50 p-6 md:border-b-0 md:border-r">
            {category?.image ? (
              <img
                src={category.image}
                alt={heroTitle}
                className="h-48 w-48 object-contain md:h-52 md:w-52"
                loading="lazy"
              />
            ) : (
              <div className="h-40 w-40 rounded-2xl bg-gradient-to-br from-[#0B3C5D] to-[#0f5a8a]" />
            )}
          </div>

          <div className="p-6 md:p-8">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              {category ? "Category Collection" : "Store Collection"}
            </p>
            <h1 className="mt-2 text-3xl font-extrabold leading-tight text-slate-900 md:text-4xl">
              {heroTitle}
            </h1>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-600 md:text-base">
              {heroDescription}
            </p>

            <div className="mt-6 flex flex-wrap gap-2">
              {activeFilterChips.length > 0 ? (
                activeFilterChips.map((chip) => (
                  <span
                    key={chip.key}
                    className="rounded-full border border-[#0B3C5D]/20 bg-[#0B3C5D]/5 px-3 py-1 text-xs font-semibold text-[#0B3C5D]"
                  >
                    {chip.label}
                  </span>
                ))
              ) : (
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                  No filters applied
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-[300px_1fr]">
        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:sticky lg:top-24">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-700">Filters</h2>
          <form method="GET" action={basePath} className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Search</label>
              <input
                type="text"
                name="search"
                defaultValue={filters.search}
                placeholder="Search laptop model"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0B3C5D] focus:outline-none focus:ring-2 focus:ring-[#0B3C5D]/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Sort By</label>
              <select
                name="sort"
                defaultValue={filters.sort}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0B3C5D] focus:outline-none focus:ring-2 focus:ring-[#0B3C5D]/20"
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Brand</label>
              <select
                name="brand"
                defaultValue={filters.brand}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0B3C5D] focus:outline-none focus:ring-2 focus:ring-[#0B3C5D]/20"
              >
                <option value="">All Brands</option>
                {facetBrands.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label} ({option.count})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Processor</label>
              <select
                name="processor"
                defaultValue={filters.processor}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0B3C5D] focus:outline-none focus:ring-2 focus:ring-[#0B3C5D]/20"
              >
                <option value="">All Processors</option>
                {facetProcessors.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label} ({option.count})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">RAM</label>
              <select
                name="ram"
                defaultValue={filters.ram}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0B3C5D] focus:outline-none focus:ring-2 focus:ring-[#0B3C5D]/20"
              >
                <option value="">All RAM</option>
                {facetRams.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label} ({option.count})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Storage</label>
              <select
                name="storage"
                defaultValue={filters.storage}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0B3C5D] focus:outline-none focus:ring-2 focus:ring-[#0B3C5D]/20"
              >
                <option value="">All Storage</option>
                {facetStorages.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label} ({option.count})
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs font-medium text-slate-600">Price Range</p>
              <p className="mt-1 text-xs text-slate-500">
                Available: {formatCurrency(priceRange.min || 0)} - {formatCurrency(priceRange.max || 0)}
              </p>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <input
                  type="number"
                  min="0"
                  name="priceMin"
                  defaultValue={filters.priceMin}
                  placeholder={`${priceRange.min || 0}`}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0B3C5D] focus:outline-none focus:ring-2 focus:ring-[#0B3C5D]/20"
                />
                <input
                  type="number"
                  min="0"
                  name="priceMax"
                  defaultValue={filters.priceMax}
                  placeholder={`${priceRange.max || 0}`}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0B3C5D] focus:outline-none focus:ring-2 focus:ring-[#0B3C5D]/20"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="submit"
                className="rounded-lg bg-[#0B3C5D] px-3 py-2 text-sm font-semibold text-white transition hover:bg-[#072a41]"
              >
                Apply
              </button>
              <Link
                href={basePath}
                className="rounded-lg border border-slate-300 px-3 py-2 text-center text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Reset
              </Link>
            </div>
          </form>
        </aside>

        <div className="space-y-4">
          {products.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {products.map((product) => (
                <Link
                  key={product._id}
                  href={`/product/${product.slug}`}
                  className="group rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="overflow-hidden rounded-xl border border-slate-100 bg-slate-50">
                    {product.images?.[0] ? (
                      <img
                        src={product.images[0]}
                        alt={product.title}
                        className="h-44 w-full object-contain p-3 transition duration-300 group-hover:scale-[1.03]"
                        loading="lazy"
                      />
                    ) : (
                      <div className="h-44 bg-slate-100" />
                    )}
                  </div>
                  <div className="mt-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      {product.brand || "LaptopEx"}
                    </p>
                    <h3 className="mt-1 line-clamp-2 text-[15px] font-semibold leading-6 text-slate-900">
                      {product.title}
                    </h3>
                    <div className="mt-2 flex items-center gap-2">
                      <p className="text-lg font-bold text-[#0B3C5D]">{formatCurrency(product.basePrice)}</p>
                      {Number(product.comparePrice) > Number(product.basePrice) ? (
                        <p className="text-sm text-slate-400 line-through">
                          {formatCurrency(product.comparePrice)}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
              <p className="text-base font-semibold text-slate-800">No products found</p>
              <p className="mt-2 text-sm text-slate-600">
                Try changing filters or clear all filters to see more products.
              </p>
              <Link
                href={basePath}
                className="mt-4 inline-flex rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Clear Filters
              </Link>
            </div>
          )}

          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3">
            <span className="text-sm text-slate-600">
              Page {Math.min(currentPage, totalPages)} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              {previousPageUrl ? (
                <Link
                  href={previousPageUrl}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Previous
                </Link>
              ) : (
                <span className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-400">
                  Previous
                </span>
              )}

              {nextPageUrl ? (
                <Link
                  href={nextPageUrl}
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
      </section>
    </main>
  );
}
