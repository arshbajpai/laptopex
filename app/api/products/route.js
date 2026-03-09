import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Category from "@/models/Category";
import Product from "@/models/Product";
import Attribute from "@/models/Attribute";

const DEFAULT_LIMIT = 12;
const MAX_LIMIT = 50;

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parsePositiveInt(value, fallback, fieldName) {
  if (value === null) {
    return { value: fallback };
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return { error: `${fieldName} must be a positive integer.` };
  }

  return { value: parsed };
}

function parseBooleanParam(value, fieldName) {
  if (value === null) {
    return { value: undefined };
  }

  const normalized = value.toLowerCase();
  if (normalized === "true") {
    return { value: true };
  }
  if (normalized === "false") {
    return { value: false };
  }

  return { error: `${fieldName} must be true or false.` };
}

function parseNonNegativeNumber(value, fieldName) {
  if (value === null) {
    return { value: undefined };
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return { error: `${fieldName} must be a non-negative number.` };
  }

  return { value: parsed };
}

function parseSort(sort) {
  if (!sort || sort === "newest") {
    return { value: { createdAt: -1 } };
  }
  if (sort === "price_asc") {
    return { value: { basePrice: 1 } };
  }
  if (sort === "price_desc") {
    return { value: { basePrice: -1 } };
  }

  return { error: "sort must be one of price_asc, price_desc, newest." };
}

function buildCaseInsensitiveExactRegex(value) {
  return new RegExp(`^${escapeRegex(value)}$`, "i");
}

function normalizeAttributeCode(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

function parseDynamicAttributeFilters(searchParams) {
  const reservedKeys = new Set([
    "page",
    "limit",
    "categorySlug",
    "brand",
    "processor",
    "ram",
    "storage",
    "search",
    "featured",
    "bestSeller",
    "priceMin",
    "priceMax",
    "sort",
  ]);

  const filters = [];
  for (const [key, value] of searchParams.entries()) {
    if (!key || reservedKeys.has(key) || !value?.trim()) {
      continue;
    }
    if (!key.startsWith("attr_")) {
      continue;
    }
    const code = normalizeAttributeCode(key.replace(/^attr_/, ""));
    if (!code) {
      continue;
    }
    filters.push({
      code,
      value: value.trim(),
    });
  }
  return filters;
}

function buildErrorResponse(error, fallbackMessage) {
  const isMongoSelectionError =
    error?.name === "MongooseServerSelectionError" ||
    /Could not connect to any servers/i.test(String(error?.message || ""));

  if (isMongoSelectionError) {
    return NextResponse.json(
      {
        success: false,
        message:
          "Database connection failed. Please whitelist your current IP in MongoDB Atlas Network Access and try again.",
      },
      { status: 503 },
    );
  }

  return NextResponse.json({ success: false, message: fallbackMessage }, { status: 500 });
}

function normalizeFacetItems(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  return items
    .map((item) => ({
      value: typeof item?._id === "string" ? item._id.trim() : "",
      label: typeof item?.label === "string" ? item.label.trim() : "",
      count: Number(item?.count) || 0,
    }))
    .filter((item) => item.value && item.label);
}

export async function GET(request) {
  try {
    const searchParams = request.nextUrl.searchParams;

    const pageResult = parsePositiveInt(searchParams.get("page"), 1, "page");
    if (pageResult.error) {
      return NextResponse.json(
        { success: false, message: pageResult.error },
        { status: 400 },
      );
    }

    const limitResult = parsePositiveInt(searchParams.get("limit"), DEFAULT_LIMIT, "limit");
    if (limitResult.error) {
      return NextResponse.json(
        { success: false, message: limitResult.error },
        { status: 400 },
      );
    }

    const limit = Math.min(limitResult.value, MAX_LIMIT);
    const page = pageResult.value;
    const skip = (page - 1) * limit;

    const featuredResult = parseBooleanParam(searchParams.get("featured"), "featured");
    if (featuredResult.error) {
      return NextResponse.json(
        { success: false, message: featuredResult.error },
        { status: 400 },
      );
    }

    const bestSellerResult = parseBooleanParam(searchParams.get("bestSeller"), "bestSeller");
    if (bestSellerResult.error) {
      return NextResponse.json(
        { success: false, message: bestSellerResult.error },
        { status: 400 },
      );
    }

    const priceMinResult = parseNonNegativeNumber(searchParams.get("priceMin"), "priceMin");
    if (priceMinResult.error) {
      return NextResponse.json(
        { success: false, message: priceMinResult.error },
        { status: 400 },
      );
    }

    const priceMaxResult = parseNonNegativeNumber(searchParams.get("priceMax"), "priceMax");
    if (priceMaxResult.error) {
      return NextResponse.json(
        { success: false, message: priceMaxResult.error },
        { status: 400 },
      );
    }

    if (
      priceMinResult.value !== undefined &&
      priceMaxResult.value !== undefined &&
      priceMinResult.value > priceMaxResult.value
    ) {
      return NextResponse.json(
        { success: false, message: "priceMin cannot be greater than priceMax." },
        { status: 400 },
      );
    }

    const sortResult = parseSort(searchParams.get("sort"));
    if (sortResult.error) {
      return NextResponse.json(
        { success: false, message: sortResult.error },
        { status: 400 },
      );
    }

    const filter = {
      isDeleted: false,
      isActive: true,
    };

    const categorySlug = searchParams.get("categorySlug")?.trim();
    const brand = searchParams.get("brand")?.trim();
    const processor = searchParams.get("processor")?.trim();
    const ram = searchParams.get("ram")?.trim();
    const storage = searchParams.get("storage")?.trim();
    const search = searchParams.get("search")?.trim();
    const dynamicAttributeFilters = parseDynamicAttributeFilters(searchParams);
    if (processor) {
      dynamicAttributeFilters.push({ code: "processor", value: processor });
    }
    if (ram) {
      dynamicAttributeFilters.push({ code: "ram", value: ram });
    }
    if (storage) {
      dynamicAttributeFilters.push({ code: "storage", value: storage });
    }

    await connectToDatabase();

    if (categorySlug) {
      const category = await Category.findOne({ slug: categorySlug, isDeleted: false })
        .select("_id")
        .lean();

      if (!category) {
        return NextResponse.json({
          success: true,
          products: [],
          totalCount: 0,
          totalPages: 0,
          currentPage: page,
        });
      }

      if (!Array.isArray(filter.$and)) {
        filter.$and = [];
      }
      filter.$and.push({
        $or: [{ categoryId: category._id }, { categoryIds: category._id }],
      });
    }

    if (brand) {
      filter.brand = buildCaseInsensitiveExactRegex(brand);
    }

    if (dynamicAttributeFilters.length > 0) {
      const attributeConditions = dynamicAttributeFilters.map((item) => {
        const valueRegex = buildCaseInsensitiveExactRegex(item.value);
        if (item.code === "processor") {
          return {
            $or: [
              {
                filterAttributeIndex: {
                  $elemMatch: {
                    code: item.code,
                    values: valueRegex,
                  },
                },
              },
              { "attributes.processor": valueRegex },
            ],
          };
        }
        if (item.code === "ram") {
          return {
            $or: [
              {
                filterAttributeIndex: {
                  $elemMatch: {
                    code: item.code,
                    values: valueRegex,
                  },
                },
              },
              { "attributes.ram": valueRegex },
            ],
          };
        }
        if (item.code === "storage" || item.code === "ssd") {
          return {
            $or: [
              {
                filterAttributeIndex: {
                  $elemMatch: {
                    code: item.code,
                    values: valueRegex,
                  },
                },
              },
              { "attributes.storage": valueRegex },
            ],
          };
        }

        return {
          filterAttributeIndex: {
            $elemMatch: {
              code: item.code,
              values: valueRegex,
            },
          },
        };
      });

      if (!filter.$and) {
        filter.$and = [];
      }
      filter.$and.push(...attributeConditions);
    }

    if (featuredResult.value !== undefined) {
      filter.featured = featuredResult.value;
    }

    if (bestSellerResult.value !== undefined) {
      filter.bestSeller = bestSellerResult.value;
    }

    if (priceMinResult.value !== undefined || priceMaxResult.value !== undefined) {
      filter.basePrice = {};
      if (priceMinResult.value !== undefined) {
        filter.basePrice.$gte = priceMinResult.value;
      }
      if (priceMaxResult.value !== undefined) {
        filter.basePrice.$lte = priceMaxResult.value;
      }
    }

    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      if (filter.$and) {
        filter.$and.push({ $or: [{ title: regex }, { brand: regex }] });
      } else {
        filter.$or = [{ title: regex }, { brand: regex }];
      }
    }

    const [products, totalCount] = await Promise.all([
      Product.find(filter).sort(sortResult.value).skip(skip).limit(limit).lean(),
      Product.countDocuments(filter),
    ]);

    const facetFilter = {
      ...filter,
    };
    delete facetFilter.brand;
    delete facetFilter.basePrice;
    if (Array.isArray(facetFilter.$and) && facetFilter.$and.length > 0) {
      facetFilter.$and = facetFilter.$and.filter((condition) => {
        if (!condition || typeof condition !== "object") {
          return false;
        }
        const conditionText = JSON.stringify(condition);
        return !conditionText.includes("filterAttributeIndex") &&
          !conditionText.includes("attributes.processor") &&
          !conditionText.includes("attributes.ram") &&
          !conditionText.includes("attributes.storage");
      });
      if (facetFilter.$and.length === 0) {
        delete facetFilter.$and;
      }
    }

    const activeFilterAttributes = await Attribute.find({
      isDeleted: false,
      status: "active",
      useInFilter: true,
    })
      .select("code name")
      .sort({ sortOrder: 1, name: 1 })
      .lean();

    const facetRows = await Product.aggregate([
      { $match: facetFilter },
      {
        $facet: {
          brands: [
            { $match: { brand: { $type: "string", $ne: "" } } },
            {
              $group: {
                _id: { $toLower: "$brand" },
                label: { $first: "$brand" },
                count: { $sum: 1 },
              },
            },
            { $sort: { count: -1, label: 1 } },
            { $limit: 30 },
          ],
          dynamicAttributes: [
            { $unwind: "$filterAttributeIndex" },
            { $unwind: "$filterAttributeIndex.values" },
            {
              $group: {
                _id: {
                  code: "$filterAttributeIndex.code",
                  name: "$filterAttributeIndex.name",
                  value: { $toLower: "$filterAttributeIndex.values" },
                },
                label: { $first: "$filterAttributeIndex.values" },
                count: { $sum: 1 },
              },
            },
            { $sort: { "_id.code": 1, count: -1, label: 1 } },
            {
              $group: {
                _id: {
                  code: "$_id.code",
                  name: "$_id.name",
                },
                options: {
                  $push: {
                    value: "$_id.value",
                    label: "$label",
                    count: "$count",
                  },
                },
              },
            },
          ],
          priceRange: [
            {
              $group: {
                _id: null,
                min: { $min: "$basePrice" },
                max: { $max: "$basePrice" },
              },
            },
          ],
        },
      },
    ]);

    const facetPayload = facetRows?.[0] || {};
    const range = Array.isArray(facetPayload.priceRange) ? facetPayload.priceRange[0] : null;
    const dynamicFacetMap = new Map(
      (Array.isArray(facetPayload.dynamicAttributes) ? facetPayload.dynamicAttributes : []).map((item) => [
        normalizeAttributeCode(item?._id?.code),
        {
          code: normalizeAttributeCode(item?._id?.code),
          name: String(item?._id?.name || "").trim(),
          options: normalizeFacetItems(item?.options),
        },
      ]),
    );
    const attributeFilters = activeFilterAttributes
      .map((attribute) => {
        const code = normalizeAttributeCode(attribute?.code);
        const dynamic = dynamicFacetMap.get(code);
        return {
          code,
          name: String(attribute?.name || "").trim() || code,
          options: Array.isArray(dynamic?.options) ? dynamic.options : [],
        };
      })
      .filter((item) => item.code);

    const processorFacet =
      attributeFilters.find((item) => item.code === "processor")?.options || [];
    const ramFacet = attributeFilters.find((item) => item.code === "ram")?.options || [];
    const storageFacet =
      attributeFilters.find((item) => item.code === "storage" || item.code === "ssd")?.options || [];

    const facets = {
      brands: normalizeFacetItems(facetPayload.brands),
      processors: processorFacet,
      rams: ramFacet,
      storages: storageFacet,
      attributeFilters,
      priceRange: {
        min: Number.isFinite(range?.min) ? range.min : 0,
        max: Number.isFinite(range?.max) ? range.max : 0,
      },
    };

    const totalPages = totalCount === 0 ? 0 : Math.ceil(totalCount / limit);

    return NextResponse.json({
      success: true,
      products,
      facets,
      totalCount,
      totalPages,
      currentPage: page,
    });
  } catch (error) {
    return buildErrorResponse(error, "Failed to fetch products.");
  }
}
