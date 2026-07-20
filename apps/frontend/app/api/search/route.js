import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Product from "@/models/Product";
import Blog from "@/models/Blog";
import Page from "@/models/Page";
import CityPage from "@/models/CityPage";
import Category from "@/models/Category";
import {
  DEFAULT_POPULAR_SEARCHES,
  DEFAULT_TRENDING_SEARCHES,
} from "@/config/search-defaults";
import { replaceLocalhostUrlsInText, resolveImageAssetUrl } from "@/utils/assetUrl";
import { resolveProductCardPricing } from "@/utils/productCardPricing";

export const dynamic = "force-dynamic";

const DEFAULT_PRODUCT_LIMIT = 24;
const MAX_PRODUCT_LIMIT = 48;
const DEFAULT_PRODUCT_PAGE = 1;
const SECONDARY_LIMIT = 6;
const TOKEN_STOP_WORDS = new Set([
  "under",
  "below",
  "over",
  "above",
  "less",
  "more",
  "than",
  "for",
  "the",
  "and",
  "with",
  "from",
]);

function normalizeText(value) {
  return String(value || "").trim();
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }
  return parsed;
}

function parseNonNegativeNumber(value) {
  if (value === null || value === undefined || value === "") {
    return undefined;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return undefined;
  }
  return parsed;
}

function normalizeAttributeCode(value) {
  return normalizeText(value)
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

function parsePriceNumber(value) {
  const digits = String(value || "").replace(/[^\d]/g, "");
  if (!digits) {
    return undefined;
  }
  const parsed = Number(digits);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return undefined;
  }
  return parsed;
}

function deriveQueryIntent(query) {
  const text = normalizeText(query).toLowerCase();
  const ignoredTokens = new Set();

  let priceMin;
  let priceMax;

  const underMatch = text.match(/\b(?:under|below|less than)\s*(?:\u20B9|rs\.?|inr)?\s*([0-9][0-9,]*)\b/i);
  if (underMatch?.[1]) {
    priceMax = parsePriceNumber(underMatch[1]);
    ignoredTokens.add(underMatch[1]);
    ignoredTokens.add("under");
    ignoredTokens.add("below");
    ignoredTokens.add("less");
    ignoredTokens.add("than");
  }

  const overMatch = text.match(/\b(?:over|above|more than)\s*(?:\u20B9|rs\.?|inr)?\s*([0-9][0-9,]*)\b/i);
  if (overMatch?.[1]) {
    priceMin = parsePriceNumber(overMatch[1]);
    ignoredTokens.add(overMatch[1]);
    ignoredTokens.add("over");
    ignoredTokens.add("above");
    ignoredTokens.add("more");
    ignoredTokens.add("than");
  }

  return {
    priceMin,
    priceMax,
    ignoredTokens,
  };
}

function tokenizeQuery(query, ignoredTokens = new Set()) {
  return Array.from(
    new Set(
      normalizeText(query)
        .toLowerCase()
        .split(/[\s,|/\\-]+/)
        .map((token) => token.trim())
        .filter((token) => token.length >= 2)
        .filter((token) => !TOKEN_STOP_WORDS.has(token))
        .filter((token) => !ignoredTokens.has(token))
        .slice(0, 8),
    ),
  );
}

function buildExactRegex(value) {
  return new RegExp(`^${escapeRegex(normalizeText(value))}$`, "i");
}

function toSort(sortKey) {
  const value = normalizeText(sortKey).toLowerCase();
  if (value === "price_asc") {
    return { basePrice: 1, createdAt: -1 };
  }
  if (value === "price_desc") {
    return { basePrice: -1, createdAt: -1 };
  }
  return { createdAt: -1 };
}

function extractTextFromMixed(value, bucket = []) {
  if (bucket.length >= 120) {
    return bucket;
  }

  if (typeof value === "string") {
    const normalized = value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    if (normalized) {
      bucket.push(normalized);
    }
    return bucket;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      extractTextFromMixed(item, bucket);
      if (bucket.length >= 120) {
        break;
      }
    }
    return bucket;
  }

  if (value && typeof value === "object") {
    for (const item of Object.values(value)) {
      extractTextFromMixed(item, bucket);
      if (bucket.length >= 120) {
        break;
      }
    }
  }

  return bucket;
}

function toExcerpt(value, maxLength = 180) {
  const normalized = normalizeText(value).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  if (normalized.length <= maxLength) {
    return normalized;
  }
  return `${normalized.slice(0, maxLength).trim()}...`;
}

function normalizeFacetOptionMap(map) {
  return Array.from(map.entries())
    .map(([label, count]) => ({
      value: label,
      label,
      count,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, 20);
}

function normalizeGuideItem(item) {
  return {
    type: item.type,
    title: item.title,
    href: item.href,
    excerpt: item.excerpt,
  };
}

function normalizeBlogResult(blog) {
  if (!blog || typeof blog !== "object") {
    return blog;
  }

  return {
    ...blog,
    featuredImage: resolveImageAssetUrl(blog.featuredImage),
    excerpt:
      typeof blog.excerpt === "string" ? replaceLocalhostUrlsInText(blog.excerpt) : blog.excerpt,
  };
}

function normalizeFacetValues(value) {
  if (Array.isArray(value)) {
    return value.map((item) => normalizeText(item)).filter(Boolean);
  }

  const text = normalizeText(value);
  if (!text) {
    return [];
  }

  if (/[|,/]/.test(text)) {
    return text
      .split(/[|,/]/)
      .map((item) => normalizeText(item))
      .filter(Boolean);
  }

  const unitMatches = text.match(/\d+\s?(?:gb|tb|mb|inch(?:es)?|year)/gi);
  if (Array.isArray(unitMatches) && unitMatches.length > 1) {
    return unitMatches.map((item) => normalizeText(item)).filter(Boolean);
  }

  return [text];
}

export async function GET(request) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const query = normalizeText(searchParams.get("q"));
    const intent = deriveQueryIntent(query);
    const tokens = tokenizeQuery(query, intent.ignoredTokens);
    const productPage = parsePositiveInt(searchParams.get("page"), DEFAULT_PRODUCT_PAGE);
    const productLimit = Math.min(
      parsePositiveInt(searchParams.get("limit"), DEFAULT_PRODUCT_LIMIT),
      MAX_PRODUCT_LIMIT,
    );
    const skip = (productPage - 1) * productLimit;

    const brand = normalizeText(searchParams.get("brand"));
    const processor = normalizeText(searchParams.get("processor"));
    const ram = normalizeText(searchParams.get("ram"));
    const ssd = normalizeText(searchParams.get("ssd"));
    const condition = normalizeText(searchParams.get("condition"));
    const explicitPriceMin = parseNonNegativeNumber(searchParams.get("priceMin"));
    const explicitPriceMax = parseNonNegativeNumber(searchParams.get("priceMax"));
    const priceMin = explicitPriceMin ?? intent.priceMin;
    const priceMax = explicitPriceMax ?? intent.priceMax;
    const sort = toSort(searchParams.get("sort"));
    const hasAnyFilter = Boolean(
      brand || processor || ram || ssd || condition || priceMin !== undefined || priceMax !== undefined,
    );

    if (!query && !hasAnyFilter) {
      return NextResponse.json({
        success: true,
        query,
        products: [],
        blogs: [],
        guides: [],
        counts: {
          products: 0,
          blogs: 0,
          guides: 0,
        },
        pagination: {
          products: {
            page: DEFAULT_PRODUCT_PAGE,
            limit: DEFAULT_PRODUCT_LIMIT,
            totalPages: 0,
          },
        },
        facets: {
          brands: [],
          processors: [],
          rams: [],
          ssds: [],
          conditions: [],
          priceRange: { min: 0, max: 0 },
        },
        trendingSearches: DEFAULT_TRENDING_SEARCHES,
        popularSearches: DEFAULT_POPULAR_SEARCHES,
      });
    }

    await connectToDatabase();

    const productFilter = {
      isDeleted: false,
      isActive: true,
    };

    const andConditions = [];

    if (brand) {
      productFilter.brand = buildExactRegex(brand);
    }

    if (priceMin !== undefined || priceMax !== undefined) {
      productFilter.basePrice = {};
      if (priceMin !== undefined) {
        productFilter.basePrice.$gte = priceMin;
      }
      if (priceMax !== undefined) {
        productFilter.basePrice.$lte = priceMax;
      }
    }

    if (processor) {
      const exact = buildExactRegex(processor);
      andConditions.push({
        $or: [
          { filterAttributeIndex: { $elemMatch: { code: "processor", values: exact } } },
          { "attributes.processor": exact },
        ],
      });
    }

    if (ram) {
      const exact = buildExactRegex(ram);
      andConditions.push({
        $or: [
          { filterAttributeIndex: { $elemMatch: { code: "ram", values: exact } } },
          { "attributes.ram": exact },
        ],
      });
    }

    if (ssd) {
      const exact = buildExactRegex(ssd);
      andConditions.push({
        $or: [
          { filterAttributeIndex: { $elemMatch: { code: "ssd", values: exact } } },
          { filterAttributeIndex: { $elemMatch: { code: "storage", values: exact } } },
          { "attributes.storage": exact },
        ],
      });
    }

    if (condition) {
      const exact = buildExactRegex(condition);
      andConditions.push({
        filterAttributeIndex: {
          $elemMatch: {
            code: "condition",
            values: exact,
          },
        },
      });
    }

    let categoryIds = [];
    if (tokens.length > 0) {
      const categoryRegex = new RegExp(tokens.map((token) => escapeRegex(token)).join("|"), "i");
      categoryIds = await Category.find({
        isDeleted: false,
        $or: [{ name: categoryRegex }, { slug: categoryRegex }],
      })
        .select("_id")
        .lean()
        .then((rows) => rows.map((item) => item._id));
    }

    if (tokens.length > 0) {
      const tokenClauses = tokens.map((token) => {
        const regex = new RegExp(escapeRegex(token), "i");
        return {
          $or: [
            { title: regex },
            { brand: regex },
            { shortDescription: regex },
            { description: regex },
            { "attributes.processor": regex },
            { "attributes.ram": regex },
            { "attributes.storage": regex },
            { "attributes.screenSize": regex },
            { "attributes.generation": regex },
            { "productAttributes.name": regex },
            { "productAttributes.value": regex },
            { "filterAttributeIndex.name": regex },
            { "filterAttributeIndex.values": regex },
            ...(categoryIds.length > 0
              ? [
                  { categoryId: { $in: categoryIds } },
                  { categoryIds: { $in: categoryIds } },
                ]
              : []),
          ],
        };
      });
      andConditions.push(...tokenClauses);
    }

    if (andConditions.length > 0) {
      productFilter.$and = andConditions;
    }

    const [products, productCount, facetRows] = await Promise.all([
      Product.find(productFilter)
        .sort(sort)
        .skip(skip)
        .limit(productLimit)
        .select(
          "_id title slug brand basePrice comparePrice variations.price variations.comparePrice variations.stock variations.stockStatus images attributes filterAttributeIndex productAttributes",
        )
        .lean(),
      Product.countDocuments(productFilter),
      Product.find(productFilter)
        .sort({ createdAt: -1 })
        .limit(250)
        .select("brand basePrice filterAttributeIndex")
        .lean(),
    ]);

    let blogs = [];
    let guides = [];
    if (tokens.length > 0) {
      const blogFilter = {
        isDeleted: false,
        isActive: true,
      };
      const tokenClauses = tokens.map((token) => {
        const regex = new RegExp(escapeRegex(token), "i");
        return {
          $or: [
            { title: regex },
            { excerpt: regex },
            { content: regex },
            { tags: regex },
            { category: regex },
          ],
        };
      });
      blogFilter.$and = tokenClauses;

      blogs = await Blog.find(blogFilter)
        .sort({ publishedAt: -1, createdAt: -1 })
        .limit(SECONDARY_LIMIT)
        .select("_id title slug excerpt featuredImage publishedAt tags")
        .lean()
        .then((rows) => rows.map((row) => normalizeBlogResult(row)));

      const [pages, cityPages] = await Promise.all([
        Page.find({ isDeleted: false })
          .sort({ updatedAt: -1 })
          .limit(120)
          .select("_id title slug sections")
          .lean(),
        CityPage.find({ isDeleted: false, status: "public" })
          .sort({ updatedAt: -1 })
          .limit(120)
          .select("_id cityName slug introContent content faq")
          .lean(),
      ]);

      const guideCandidates = [];
      pages.forEach((page) => {
        const rawText = [
          normalizeText(page.title),
          normalizeText(page.slug),
          ...extractTextFromMixed(page.sections || []),
        ].join(" ");
        const normalizedText = rawText.toLowerCase();
        const isMatch = tokens.every((token) => normalizedText.includes(token));
        if (!isMatch) {
          return;
        }
        guideCandidates.push(
          normalizeGuideItem({
            type: "Guide",
            title: page.title,
            href: `/${page.slug}`,
            excerpt: toExcerpt(rawText),
          }),
        );
      });

      cityPages.forEach((page) => {
        const rawText = [
          normalizeText(page.cityName),
          normalizeText(page.slug),
          normalizeText(page.introContent),
          ...extractTextFromMixed(page.content || {}),
          ...extractTextFromMixed(page.faq || {}),
        ]
          .filter(Boolean)
          .join(" ");
        const normalizedText = rawText.toLowerCase();
        const isMatch = tokens.every((token) => normalizedText.includes(token));
        if (!isMatch) {
          return;
        }
        guideCandidates.push(
          normalizeGuideItem({
            type: "City Guide",
            title: page.cityName || page.slug,
            href: `/${page.slug}`,
            excerpt: toExcerpt(rawText),
          }),
        );
      });

      guides = Array.from(
        new Map(guideCandidates.map((item) => [item.href, item])).values(),
      ).slice(0, SECONDARY_LIMIT);
    }

    const brandMap = new Map();
    const processorMap = new Map();
    const ramMap = new Map();
    const ssdMap = new Map();
    const conditionMap = new Map();
    let minPrice = Number.POSITIVE_INFINITY;
    let maxPrice = 0;

    facetRows.forEach((row) => {
      const brandLabel = normalizeText(row?.brand);
      if (brandLabel) {
        brandMap.set(brandLabel, (brandMap.get(brandLabel) || 0) + 1);
      }

      const price = Number(row?.basePrice);
      if (Number.isFinite(price)) {
        minPrice = Math.min(minPrice, price);
        maxPrice = Math.max(maxPrice, price);
      }

      const indexRows = Array.isArray(row?.filterAttributeIndex) ? row.filterAttributeIndex : [];
      indexRows.forEach((entry) => {
        const code = normalizeAttributeCode(entry?.code);
        const values = normalizeFacetValues(entry?.values);
        if (values.length === 0) {
          return;
        }

        let targetMap = null;
        if (code === "processor") {
          targetMap = processorMap;
        } else if (code === "ram") {
          targetMap = ramMap;
        } else if (code === "ssd" || code === "storage") {
          targetMap = ssdMap;
        } else if (code === "condition") {
          targetMap = conditionMap;
        }

        if (!targetMap) {
          return;
        }

        values.forEach((label) => {
          targetMap.set(label, (targetMap.get(label) || 0) + 1);
        });
      });
    });

    const safeMinPrice = Number.isFinite(minPrice) ? minPrice : 0;
    const safeMaxPrice = Number.isFinite(maxPrice) ? maxPrice : 0;

    return NextResponse.json({
      success: true,
      query,
      interpretedQuery: {
        tokens,
        priceMin,
        priceMax,
      },
      products: products.map((product) => ({
        ...product,
        ...resolveProductCardPricing(product),
      })),
      blogs,
      guides,
      counts: {
        products: productCount,
        blogs: blogs.length,
        guides: guides.length,
      },
      pagination: {
        products: {
          page: productPage,
          limit: productLimit,
          totalPages: productCount === 0 ? 0 : Math.ceil(productCount / productLimit),
        },
      },
      facets: {
        brands: normalizeFacetOptionMap(brandMap),
        processors: normalizeFacetOptionMap(processorMap),
        rams: normalizeFacetOptionMap(ramMap),
        ssds: normalizeFacetOptionMap(ssdMap),
        conditions: normalizeFacetOptionMap(conditionMap),
        priceRange: {
          min: safeMinPrice,
          max: safeMaxPrice,
        },
      },
      trendingSearches: DEFAULT_TRENDING_SEARCHES,
      popularSearches: DEFAULT_POPULAR_SEARCHES,
    });
  } catch (error) {
    console.error("GET /api/search failed", error);
    return NextResponse.json(
      { success: false, message: "Failed to fetch search results." },
      { status: 500 },
    );
  }
}
