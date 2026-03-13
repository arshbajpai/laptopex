import { fetchFromApi } from "@/utils/serverApi";

let runtimeCatalogPromise = null;

function normalizeDataSet(item) {
  return {
    slug: String(item?.slug || "").trim(),
    name: String(item?.name || "").trim(),
    productsCount: Number(item?.productsCount) || 0,
  };
}

function findBySlug(dataSets, slug) {
  if (!slug) return null;
  return dataSets.find((item) => item.slug === slug) || null;
}

function findByKeywords(dataSets, keywords = []) {
  if (!Array.isArray(keywords) || keywords.length === 0) {
    return null;
  }

  return (
    dataSets.find((item) => {
      const haystack = `${item.name} ${item.slug}`.toLowerCase();
      return keywords.some((keyword) => haystack.includes(keyword));
    }) || null
  );
}

function normalizeCityModuleLink(item) {
  const cityName = String(item?.cityName || "").trim();
  const href = String(item?.href || "").trim();

  if (!cityName || !href) {
    return null;
  }

  return {
    label: cityName,
    href,
  };
}

export async function resolveCityTemplateRuntimeData({
  datasets = {},
  includePremiumDataSets = true,
} = {}) {
  const defaultTrendingSlug = datasets.trending || "recent-added";
  const defaultPremiumThreeYearSlug = datasets.premiumThreeYear || "3-year-warranty";
  const defaultPremiumOneYearSlug = datasets.premiumOneYear || "1-year-warranty";

  if (!runtimeCatalogPromise) {
    runtimeCatalogPromise = Promise.all([
      fetchFromApi("/api/product-datasets"),
      fetchFromApi("/api/modules/cities"),
    ]).catch((error) => {
      runtimeCatalogPromise = null;
      throw error;
    });
  }

  const [dataSetsPayload, cityModulePayload] = await runtimeCatalogPromise;

  const allDataSets = Array.isArray(dataSetsPayload?.dataSets)
    ? dataSetsPayload.dataSets.map(normalizeDataSet)
    : [];
  const dataSetsWithProducts = allDataSets.filter((item) => item.productsCount > 0);
  const usableDataSets = dataSetsWithProducts.length > 0 ? dataSetsWithProducts : allDataSets;
  const fallbackFirstSlug = usableDataSets[0]?.slug || defaultTrendingSlug;
  const hasDataSetCatalog = usableDataSets.length > 0;

  const trendingSlug = hasDataSetCatalog
    ? findBySlug(usableDataSets, defaultTrendingSlug)?.slug ||
      findByKeywords(usableDataSets, ["recent", "trending", "new"])?.slug ||
      fallbackFirstSlug
    : defaultTrendingSlug;

  let premiumThreeYearSlug = defaultPremiumThreeYearSlug;
  let premiumOneYearSlug = defaultPremiumOneYearSlug;

  if (includePremiumDataSets) {
    premiumThreeYearSlug = hasDataSetCatalog
      ? findBySlug(usableDataSets, defaultPremiumThreeYearSlug)?.slug ||
        findByKeywords(usableDataSets, ["3-year", "3 year", "three year", "a++", "3yr"])?.slug ||
        fallbackFirstSlug
      : defaultPremiumThreeYearSlug;

    premiumOneYearSlug = hasDataSetCatalog
      ? findBySlug(usableDataSets, defaultPremiumOneYearSlug)?.slug ||
        findByKeywords(usableDataSets, ["1-year", "1 year", "one year", "a+", "1yr"])?.slug ||
        fallbackFirstSlug
      : defaultPremiumOneYearSlug;
  }

  const moduleCityLinks = Array.isArray(cityModulePayload?.cities)
    ? cityModulePayload.cities.map(normalizeCityModuleLink).filter(Boolean)
    : [];

  return {
    trendingSlug,
    premiumThreeYearSlug,
    premiumOneYearSlug,
    cityLinks: moduleCityLinks,
  };
}
