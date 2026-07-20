import { fetchFromApi } from "@/utils/serverApi";

const RECOMMENDATION_LIMIT = 6;

const BRAND_ALIASES = [
  { value: "dell", label: "Dell", terms: ["dell"] },
  { value: "hp", label: "HP", terms: ["hp", "hewlett", "packard"] },
  { value: "lenovo", label: "Lenovo", terms: ["lenovo"] },
  { value: "apple", label: "Apple", terms: ["apple", "macbook"] },
  { value: "asus", label: "Asus", terms: ["asus"] },
  { value: "acer", label: "Acer", terms: ["acer"] },
  { value: "microsoft", label: "Microsoft", terms: ["microsoft", "surface"] },
  { value: "msi", label: "MSI", terms: ["msi"] },
  { value: "samsung", label: "Samsung", terms: ["samsung"] },
  { value: "fujitsu", label: "Fujitsu", terms: ["fujitsu", "lifebook"] },
  { value: "toshiba", label: "Toshiba", terms: ["toshiba"] },
];

const SERIES_ALIASES = [
  "latitude",
  "inspiron",
  "precision",
  "vostro",
  "xps",
  "optiplex",
  "elitebook",
  "probook",
  "zbook",
  "pavilion",
  "thinkpad",
  "thinkbook",
  "ideapad",
  "yoga",
  "macbook",
  "surface",
  "chromebook",
  "lifebook",
  "travelmate",
  "aspire",
  "expertbook",
  "vivobook",
  "notebook",
];

const STOP_WORDS = new Set([
  "a",
  "and",
  "best",
  "buy",
  "commercial",
  "for",
  "from",
  "hand",
  "in",
  "india",
  "laptop",
  "laptops",
  "old",
  "online",
  "price",
  "refurb",
  "refurbished",
  "sale",
  "second",
  "used",
  "with",
  "warranty",
]);

function decodeSafely(value) {
  let result = String(value || "");
  for (let index = 0; index < 2; index += 1) {
    try {
      const decoded = decodeURIComponent(result);
      if (decoded === result) {
        break;
      }
      result = decoded;
    } catch {
      break;
    }
  }
  return result;
}

function toTitleCase(value) {
  return String(value || "")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => {
      if (part.length <= 2) {
        return part.toUpperCase();
      }
      return `${part.charAt(0).toUpperCase()}${part.slice(1).toLowerCase()}`;
    })
    .join(" ");
}

export function normalizeGonePath(value) {
  const decoded = decodeSafely(value || "");
  try {
    const parsed = new URL(decoded, "https://www.laptopex.com");
    return parsed.pathname || "";
  } catch {
    return decoded.split("?")[0].split("#")[0];
  }
}

function tokenizeGonePath(pathname) {
  const lastSegment = normalizeGonePath(pathname)
    .split("/")
    .filter(Boolean)
    .pop();

  return String(lastSegment || pathname || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(/\s+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function detectBrand(tokens) {
  return BRAND_ALIASES.find((brand) => brand.terms.some((term) => tokens.includes(term))) || null;
}

function looksLikeModelToken(token) {
  return /^[a-z]*\d+[a-z0-9]*$/i.test(token) || /^\d+[a-z0-9]*$/i.test(token);
}

function detectSeries(tokens, brand) {
  const seriesToken = SERIES_ALIASES.find((item) => tokens.includes(item));
  if (seriesToken) {
    return {
      value: seriesToken,
      label: toTitleCase(seriesToken),
    };
  }

  if (!brand) {
    return null;
  }

  const brandIndex = tokens.findIndex((token) => brand.terms.includes(token));
  if (brandIndex === -1) {
    return null;
  }

  const nextTokens = tokens
    .slice(brandIndex + 1)
    .filter((token) => !STOP_WORDS.has(token) && !brand.terms.includes(token) && !looksLikeModelToken(token))
    .slice(0, 2);

  if (nextTokens.length === 0) {
    return null;
  }

  return {
    value: nextTokens.join(" "),
    label: toTitleCase(nextTokens.join(" ")),
  };
}

export function detectGoneProductContext(gonePath) {
  const tokens = tokenizeGonePath(gonePath);
  const brand = detectBrand(tokens);
  const series = detectSeries(tokens, brand);

  return {
    gonePath: normalizeGonePath(gonePath),
    brand,
    series,
    tokens,
  };
}

function buildProductsEndpoint(params) {
  const searchParams = new URLSearchParams();
  searchParams.set("limit", String(RECOMMENDATION_LIMIT));
  searchParams.set("fields", "card");

  Object.entries(params).forEach(([key, value]) => {
    const text = String(value || "").trim();
    if (text) {
      searchParams.set(key, text);
    }
  });

  return `/api/products?${searchParams.toString()}`;
}

async function fetchProductCards(params) {
  const response = await fetchFromApi(buildProductsEndpoint(params), {
    cache: "no-store",
  });
  return Array.isArray(response?.products) ? response.products : [];
}

function mergeProducts(target, incoming) {
  const seen = new Set(target.map((item) => String(item?._id || "")));
  for (const product of incoming) {
    const id = String(product?._id || "");
    if (!id || seen.has(id)) {
      continue;
    }
    seen.add(id);
    target.push(product);
    if (target.length >= RECOMMENDATION_LIMIT) {
      break;
    }
  }
  return target;
}

export async function getGoneProductRecommendations(gonePath) {
  const context = detectGoneProductContext(gonePath);
  const products = [];
  let matchType = "trending";

  if (context.brand && context.series) {
    const seriesProducts = await fetchProductCards({
      brand: context.brand.value,
      search: context.series.value,
      sort: "newest",
    });
    mergeProducts(products, seriesProducts);
    if (products.length > 0) {
      matchType = "series";
    }
  }

  if (context.brand && products.length < RECOMMENDATION_LIMIT) {
    const brandBestSellers = await fetchProductCards({
      brand: context.brand.value,
      bestSeller: "true",
      sort: "newest",
    });
    mergeProducts(products, brandBestSellers);

    if (products.length < RECOMMENDATION_LIMIT) {
      const brandNewest = await fetchProductCards({
        brand: context.brand.value,
        sort: "newest",
      });
      mergeProducts(products, brandNewest);
    }

    if (products.length > 0 && matchType !== "series") {
      matchType = "brand";
    }
  }

  if (products.length < RECOMMENDATION_LIMIT) {
    const bestSellers = await fetchProductCards({
      bestSeller: "true",
      sort: "newest",
    });
    mergeProducts(products, bestSellers);
  }

  if (products.length < RECOMMENDATION_LIMIT) {
    const newest = await fetchProductCards({
      sort: "newest",
    });
    mergeProducts(products, newest);
  }

  return {
    context,
    matchType,
    products: products.slice(0, RECOMMENDATION_LIMIT),
  };
}
