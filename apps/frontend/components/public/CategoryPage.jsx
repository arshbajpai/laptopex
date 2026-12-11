import Image from "next/image";
import Link from "next/link";
import { fetchFromApi } from "@/utils/serverApi";
import { getProductWarrantyLabel } from "@/utils/productWarranty";
import { formatTagLabelFromSlug, toTagSlug } from "@/utils/tagUtils";
import {
  generateCategorySchema,
  generateSchemaScript,
  generateStoreSchema,
} from "@/utils/listingStructuredData";
import MobileFilterDrawer from "@/components/public/category/MobileFilterDrawer";
import FaIcon from "@/components/shared/FaIcon";

import BrandCollection from "./category/BrandCollection";
import { listingBrand } from "./category/brandListing";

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

function normalizeAttributeCode(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

function getDynamicAttributeFilters(searchParams) {
  const filters = [];
  if (!searchParams || typeof searchParams !== "object") {
    return filters;
  }

  Object.entries(searchParams).forEach(([rawKey, rawValue]) => {
    if (!rawKey.startsWith("attr_")) {
      return;
    }
    const value = Array.isArray(rawValue) ? rawValue[0] : rawValue;
    const text = typeof value === "string" ? value.trim() : "";
    if (!text) {
      return;
    }
    filters.push({
      code: normalizeAttributeCode(rawKey.replace(/^attr_/, "")),
      value: text,
    });
  });

  return filters;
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

function buildQueryStringFromSearchParams(searchParams) {
  const params = new URLSearchParams();
  if (!searchParams || typeof searchParams !== "object") {
    return "";
  }

  Object.entries(searchParams).forEach(([key, rawValue]) => {
    if (!key) {
      return;
    }

    if (Array.isArray(rawValue)) {
      rawValue.forEach((item) => {
        const value = typeof item === "string" ? item.trim() : "";
        if (value) {
          params.append(key, value);
        }
      });
      return;
    }

    const value = typeof rawValue === "string" ? rawValue.trim() : "";
    if (value) {
      params.set(key, value);
    }
  });

  return params.toString();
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

  if (filters.tagLabel) {
    chips.push({ key: "tag", label: `Tag: ${filters.tagLabel}` });
  }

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
  (Array.isArray(filters.dynamicAttributes) ? filters.dynamicAttributes : []).forEach((item) => {
    chips.push({
      key: `dynamic-${item.code}`,
      label: `${item.label || item.code}: ${item.value}`,
    });
  });
  if (filters.priceMin || filters.priceMax) {
    const minValue = filters.priceMin || "0";
    const maxValue = filters.priceMax || "Any";
    chips.push({ key: "price", label: `Price: ${minValue} - ${maxValue}` });
  }

  return chips;
}

function buildWhatsappProductLink(productTitle = "") {
  const message = `Hi LaptopEx, I want to buy this laptop: ${productTitle}`;
  return `https://wa.me/918826297962?text=${encodeURIComponent(message)}`;
}

export default async function CategoryPage({
  category = null,
  slug = "",
  tagSlug = "",
  basePath: basePathProp = "",
  searchParams,
  titleOverride = "",
  descriptionOverride = "",
  hero,
  brandIntro,
  brandAction,
  listingId,
  children,
}) {
  const normalizedTagSlug = toTagSlug(tagSlug);
  const tagLabel = normalizedTagSlug ? formatTagLabelFromSlug(normalizedTagSlug) : "";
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
  const dynamicAttributeFilters = getDynamicAttributeFilters(searchParams);

  const currentPage = getPositivePage(getParamValue(searchParams, "page"));
  const apiParams = new URLSearchParams();
  apiParams.set("limit", String(PAGE_SIZE));
  apiParams.set("page", String(currentPage));
  apiParams.set("sort", filters.sort || "newest");

  if (slug) {
    apiParams.set("categorySlug", slug);
  }

  if (normalizedTagSlug) {
    apiParams.set("tag", normalizedTagSlug);
  }

  Object.entries(filters).forEach(([key, value]) => {
    if (value && key !== "sort") {
      apiParams.set(key, value);
    }
  });
  dynamicAttributeFilters.forEach((item) => {
    if (item.code && item.value) {
      apiParams.set(`attr_${item.code}`, item.value);
    }
  });

  const response = await fetchFromApi(`/api/products?${apiParams.toString()}`);
  const products = Array.isArray(response?.products) ? response.products : [];
  const totalPages =
    Number.isFinite(response?.totalPages) && response.totalPages > 0 ? response.totalPages : 1;
  const facets = response?.facets || {};
  const fixedBrand =
    facets?.fixedBrand &&
    typeof facets.fixedBrand === "object" &&
    typeof facets.fixedBrand.value === "string" &&
    typeof facets.fixedBrand.label === "string"
      ? {
          value: facets.fixedBrand.value.trim(),
          label: facets.fixedBrand.label.trim(),
        }
      : null;
  const facetBrands = normalizeFacetOptions(facets.brands, filters.brand);
  const facetAttributeFilters = Array.isArray(facets.attributeFilters)
    ? facets.attributeFilters.map((item) => ({
        code: normalizeAttributeCode(item?.code),
        name: typeof item?.name === "string" ? item.name.trim() : "",
        selectedValue:
          dynamicAttributeFilters.find(
            (entry) => entry.code === normalizeAttributeCode(item?.code),
          )?.value || "",
        options: normalizeFacetOptions(
          item?.options,
          dynamicAttributeFilters.find((entry) => entry.code === normalizeAttributeCode(item?.code))
            ?.value || "",
        ),
      }))
      .filter((item) => item.code && item.name && (item.options.length > 0 || item.selectedValue))
      .map((item) => ({
        code: item.code,
        name: item.name,
        options: item.options,
      }))
    : [];

  const hasLegacyAttributeCode = (code) =>
    facetAttributeFilters.some((item) => item.code === code);
  const hasStorageLikeAttributeCode =
    hasLegacyAttributeCode("storage") || hasLegacyAttributeCode("ssd");
  if (
    !hasLegacyAttributeCode("processor") &&
    Array.isArray(facets.processors) &&
    facets.processors.length > 0
  ) {
    facetAttributeFilters.unshift({
      code: "processor",
      name: "Processor",
      options: normalizeFacetOptions(facets.processors, filters.processor),
    });
  }
  if (!hasLegacyAttributeCode("ram") && Array.isArray(facets.rams) && facets.rams.length > 0) {
    facetAttributeFilters.push({
      code: "ram",
      name: "RAM",
      options: normalizeFacetOptions(facets.rams, filters.ram),
    });
  }
  if (!hasStorageLikeAttributeCode && Array.isArray(facets.storages) && facets.storages.length > 0) {
    facetAttributeFilters.push({
      code: "storage",
      name: "Storage",
      options: normalizeFacetOptions(facets.storages, filters.storage),
    });
  }
  const priceRange = facets?.priceRange || { min: 0, max: 0 };

  const dynamicFilterMap = new Map(dynamicAttributeFilters.map((item) => [item.code, item.value]));
  const dynamicSelections = Object.fromEntries(dynamicFilterMap.entries());
  const chipFilters = {
    ...filters,
    tagLabel,
    dynamicAttributes: dynamicAttributeFilters.map((item) => {
      const definition = facetAttributeFilters.find((entry) => entry.code === item.code);
      return {
        code: item.code,
        value: item.value,
        label: definition?.name || item.code,
      };
    }),
  };

  const previousPageUrl =
    currentPage > 1
      ? buildListUrl(basePath, {
          ...filters,
          ...Object.fromEntries(dynamicAttributeFilters.map((item) => [`attr_${item.code}`, item.value])),
          page: currentPage - 1,
        })
      : null;
  const nextPageUrl =
    currentPage < totalPages
      ? buildListUrl(basePath, {
          ...filters,
          ...Object.fromEntries(dynamicAttributeFilters.map((item) => [`attr_${item.code}`, item.value])),
          page: currentPage + 1,
        })
      : null;
  const activeFilterChips = getActiveFilterChips(chipFilters);
  const heroTitle =
    titleOverride ||
    (normalizedTagSlug
      ? `${tagLabel || "Tagged"} Laptops`
      : getCategoryHeroTitle({ category, titleOverride }));
  const heroDescription =
    descriptionOverride ||
    (normalizedTagSlug
      ? `Browse refurbished laptops tagged with ${tagLabel || "selected tag"} from LaptopEx.`
      : getCategoryHeroDescription({ category, descriptionOverride }));
  const brandPage = listingBrand(slug);
  if (brandPage && category) {
    return (
      <BrandCollection
        category={category}
        slug={slug}
        brand={brandPage}
        title={heroTitle}
        intro={brandIntro || heroDescription}
        action={brandAction}
        listingId={listingId || brandPage.key + "-stock"}
        searchParams={searchParams}
        products={products}
        totalCount={response?.totalCount || 0}
        pageSize={PAGE_SIZE}
        page={currentPage}
        pages={totalPages}
        filterProps={{
          filters, sortOptions: SORT_OPTIONS, facets: facetAttributeFilters,
          fixedBrand, dynamicSelections, priceRange, activeFilterChips,
        }}
      >
        {children}
      </BrandCollection>
    );
  }
  const visibleProductUrls = products
    .map((item) => (item?.slug ? `/product/${item.slug}` : ""))
    .filter(Boolean);
  const currentQueryString = buildQueryStringFromSearchParams(searchParams);
  const currentPageUrl = currentQueryString ? `${basePath}?${currentQueryString}` : basePath;
  const isStorePage = !category && basePath === "/store";
  const pageSchema = isStorePage
    ? generateStoreSchema({
        url: currentPageUrl,
        path: basePath,
        products: visibleProductUrls,
      })
    : generateCategorySchema({
        url: currentPageUrl,
        path: slug ? `/${slug}` : basePath,
        slug,
        title: heroTitle,
        description: heroDescription,
        products: visibleProductUrls,
      });

  return (
    <main className="mx-auto max-w-[1200px] space-y-7 px-4 pb-12 pt-24 md:pt-28">
      {generateSchemaScript(pageSchema, isStorePage ? "laptopex-store-schema" : `laptopex-category-schema-${slug || "store"}`)}
      {hero || <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="grid items-stretch gap-0 md:grid-cols-[300px_1fr]">
          <div className="relative flex items-center justify-center border-b border-slate-200 bg-slate-50 p-6 md:border-b-0 md:border-r">
            {category?.image ? (
              <Image
                src={category.image}
                alt={heroTitle}
                width={208}
                height={208}
                unoptimized
                className="h-48 w-48 object-contain md:h-52 md:w-52"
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
            <div className="lp-section-underline mt-3" />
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
      </section>}
      {hero && activeFilterChips.length > 0 && (
        <ul aria-label="Active filters" className="flex flex-wrap gap-2">
          {activeFilterChips.map((chip) => (
            <li key={chip.key} className="rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold">{chip.label}</li>
          ))}
        </ul>
      )}

      <section id={listingId} className="grid gap-6 lg:grid-cols-[300px_1fr]" style={listingId ? {scrollMarginTop: "7rem"} : undefined}>
        <MobileFilterDrawer
          basePath={basePath}
          filters={filters}
          sortOptions={SORT_OPTIONS}
          facetBrands={facetBrands}
          fixedBrand={fixedBrand}
          facetAttributeFilters={facetAttributeFilters}
          dynamicSelections={dynamicSelections}
          priceRange={priceRange}
          activeFilterCount={activeFilterChips.length}
        />

        <aside className="hidden h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:sticky lg:top-24 lg:block">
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
                defaultValue={fixedBrand?.value || filters.brand}
                disabled={Boolean(fixedBrand)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0B3C5D] focus:outline-none focus:ring-2 focus:ring-[#0B3C5D]/20"
              >
                {fixedBrand ? (
                  <option value={fixedBrand.value}>{fixedBrand.label}</option>
                ) : (
                  <>
                    <option value="">All Brands</option>
                    {facetBrands.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label} ({option.count})
                      </option>
                    ))}
                  </>
                )}
              </select>
            </div>

            {facetAttributeFilters.map((facet) => (
              <div key={`facet-${facet.code}`}>
                <label className="mb-1 block text-xs font-medium text-slate-600">{facet.name}</label>
                <select
                  name={`attr_${facet.code}`}
                  defaultValue={dynamicFilterMap.get(facet.code) || ""}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0B3C5D] focus:outline-none focus:ring-2 focus:ring-[#0B3C5D]/20"
                >
                  <option value="">All {facet.name}</option>
                  {facet.options.map((option) => (
                    <option key={`${facet.code}-${option.value}`} value={option.value}>
                      {option.label} ({option.count})
                    </option>
                  ))}
                </select>
              </div>
            ))}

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
                className="rounded-lg bg-[#ead585] px-3 py-2 text-sm font-semibold text-slate-900 transition hover:bg-[#dbc56f]"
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
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {products.map((product) => {
                const comparePrice = Number(product.comparePrice);
                const basePrice = Number(product.basePrice);
                const showCompare = Number.isFinite(comparePrice) && comparePrice > basePrice;
                const primaryImage = product.images?.[0] || "";
                const secondaryImage = product.images?.[1] || primaryImage;
                const hasHoverImage = Boolean(secondaryImage && secondaryImage !== primaryImage);
                const productHref = `/product/${product.slug}`;
                const resolvedWarrantyLabel = getProductWarrantyLabel(product, "3 Year Warranty");

                return (
                  <article
                    key={product._id}
                    className="group rounded-[10px] border border-[#e3e6eb] bg-white p-5 text-center transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_10px_24px_rgba(0,0,0,0.10)]"
                  >
                    <Link href={productHref} className="block">
                      {primaryImage ? (
                        <div className="relative mx-auto h-[244px] w-full max-w-[292px] overflow-hidden rounded-[6px] bg-white sm:h-[196px] sm:max-w-[252px]">
                          <Image
                            src={primaryImage}
                            alt={product.title}
                            fill
                            sizes="(max-width: 640px) 292px, 252px"
                            unoptimized
                            className={`absolute inset-0 h-full w-full object-contain object-bottom transition-all duration-300 scale-[1.18] translate-y-2 sm:translate-y-2 sm:scale-[1.08] lg:translate-y-3 lg:scale-[1.12] ${
                              hasHoverImage ? "group-hover:opacity-0" : ""
                            }`}
                          />
                          {hasHoverImage ? (
                            <Image
                              src={secondaryImage}
                              alt={`${product.title} alternate image`}
                              fill
                              sizes="(max-width: 640px) 292px, 252px"
                              unoptimized
                              className="absolute inset-0 h-full w-full object-contain object-bottom opacity-0 transition-all duration-300 group-hover:opacity-100 scale-[1.18] translate-y-2 sm:translate-y-2 sm:scale-[1.08] lg:translate-y-3 lg:scale-[1.12]"
                            />
                          ) : null}
                        </div>
                      ) : (
                        <div className="mx-auto h-[244px] w-full max-w-[292px] rounded bg-slate-100 sm:h-[196px] sm:max-w-[252px]" />
                      )}
                    </Link>

                    <div className="mt-2.5 inline-flex items-center justify-center rounded-md border border-[#ff8b2b] px-3 py-1 text-[14px] font-semibold text-[#ff7f00] md:mt-3 md:text-[15px]">
                      <span className="mr-2 text-[13px] text-[#4aa3ff]">&#128737;</span>
                      {resolvedWarrantyLabel}
                    </div>

                    <Link
                      href={productHref}
                      className="mt-3 block min-h-[48px] px-[5px] text-[16px] font-semibold leading-[1.4] text-[#222222]"
                    >
                      {product.title}
                    </Link>

                    <div className="mt-2 flex items-center justify-center gap-2 text-[18px] font-semibold leading-[1.3] text-[#222222]">
                      {showCompare ? (
                        <span className="text-[16px] font-normal text-[#989898] line-through">{`\u20B9${Number(comparePrice).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</span>
                      ) : null}
                      <span>{`\u20B9${Number(basePrice).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <Link
                        href={productHref}
                        className="h-10 rounded-md bg-black px-2 py-2 text-center text-[14px] font-semibold text-white transition hover:bg-[#111111]"
                      >
                        Buy Now
                      </Link>
                      <a
                        href={buildWhatsappProductLink(product.title)}
                        data-laptopex-whatsapp-link="1"
                        target="_blank"
                        rel="noreferrer"
                        className="h-10 rounded-md bg-[#0a7c3a] px-2 py-2 text-center text-[14px] font-semibold text-white transition hover:bg-[#096a32]"
                      >
                        <FaIcon iconClassName="fa-brands fa-whatsapp" className="mr-1.5" aria-hidden="true" />
                        WhatsApp
                      </a>
                    </div>
                  </article>
                );
              })}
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
      {children}
    </main>
  );
}
