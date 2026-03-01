import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Category from "@/models/Category";
import Product from "@/models/Product";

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

      filter.categoryId = category._id;
    }

    if (brand) {
      filter.brand = buildCaseInsensitiveExactRegex(brand);
    }

    if (processor) {
      filter["attributes.processor"] = buildCaseInsensitiveExactRegex(processor);
    }

    if (ram) {
      filter["attributes.ram"] = buildCaseInsensitiveExactRegex(ram);
    }

    if (storage) {
      filter["attributes.storage"] = buildCaseInsensitiveExactRegex(storage);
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
      filter.$or = [{ title: regex }, { brand: regex }];
    }

    const [products, totalCount] = await Promise.all([
      Product.find(filter).sort(sortResult.value).skip(skip).limit(limit).lean(),
      Product.countDocuments(filter),
    ]);

    const facetFilter = {
      ...filter,
    };
    delete facetFilter.brand;
    delete facetFilter["attributes.processor"];
    delete facetFilter["attributes.ram"];
    delete facetFilter["attributes.storage"];
    delete facetFilter.basePrice;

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
          processors: [
            { $match: { "attributes.processor": { $type: "string", $ne: "" } } },
            {
              $group: {
                _id: { $toLower: "$attributes.processor" },
                label: { $first: "$attributes.processor" },
                count: { $sum: 1 },
              },
            },
            { $sort: { count: -1, label: 1 } },
            { $limit: 30 },
          ],
          rams: [
            { $match: { "attributes.ram": { $type: "string", $ne: "" } } },
            {
              $group: {
                _id: { $toLower: "$attributes.ram" },
                label: { $first: "$attributes.ram" },
                count: { $sum: 1 },
              },
            },
            { $sort: { count: -1, label: 1 } },
            { $limit: 30 },
          ],
          storages: [
            { $match: { "attributes.storage": { $type: "string", $ne: "" } } },
            {
              $group: {
                _id: { $toLower: "$attributes.storage" },
                label: { $first: "$attributes.storage" },
                count: { $sum: 1 },
              },
            },
            { $sort: { count: -1, label: 1 } },
            { $limit: 30 },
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
    const facets = {
      brands: normalizeFacetItems(facetPayload.brands),
      processors: normalizeFacetItems(facetPayload.processors),
      rams: normalizeFacetItems(facetPayload.rams),
      storages: normalizeFacetItems(facetPayload.storages),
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
