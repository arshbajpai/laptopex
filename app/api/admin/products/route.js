import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Category from "@/models/Category";
import Product from "@/models/Product";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildProductPayload, isValidObjectId } from "@/utils/productPayload";

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 500;

function parseBooleanParam(value) {
  if (value === null) {
    return undefined;
  }

  const normalized = value.toLowerCase();
  if (normalized === "true") {
    return true;
  }
  if (normalized === "false") {
    return false;
  }

  return null;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }
  return parsed;
}

function parseStockStatus(value) {
  if (value === null) {
    return undefined;
  }

  const normalized = value.trim().toLowerCase();
  if (normalized === "in_stock" || normalized === "out_of_stock") {
    return normalized;
  }

  return null;
}

export async function POST(request) {
  const auth = authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json();
    const payloadResult = buildProductPayload(body);

    if (payloadResult.error) {
      return NextResponse.json(
        { success: false, message: payloadResult.error },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const categoryExists = await Category.exists({ _id: payloadResult.value.categoryId });
    if (!categoryExists) {
      return NextResponse.json(
        { success: false, message: "Category not found." },
        { status: 404 },
      );
    }

    const created = await Product.create(payloadResult.value);
    const product = await Product.findById(created._id).lean();

    return NextResponse.json(
      { success: true, message: "Product created successfully.", product },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    if (error?.code === 11000) {
      const duplicateField = Object.keys(error?.keyPattern || {})[0];
      const message =
        duplicateField === "slug"
          ? "Product slug already exists."
          : "Duplicate key conflict. Please retry.";

      return NextResponse.json({ success: false, message }, { status: 409 });
    }

    if (error?.name === "ValidationError") {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to create product." },
      { status: 500 },
    );
  }
}

export async function GET(request) {
  const auth = authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const searchParams = request.nextUrl.searchParams;

    const page = parsePositiveInt(searchParams.get("page"), 1);
    const requestedLimit = parsePositiveInt(searchParams.get("limit"), DEFAULT_LIMIT);
    const limit = Math.min(requestedLimit, MAX_LIMIT);
    const skip = (page - 1) * limit;

    const filter = { isDeleted: false };

    const search = searchParams.get("search")?.trim();
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ title: regex }, { slug: regex }, { brand: regex }];
    }

    const categoryId = searchParams.get("categoryId")?.trim();
    if (categoryId) {
      if (!isValidObjectId(categoryId)) {
        return NextResponse.json(
          { success: false, message: "Invalid categoryId." },
          { status: 400 },
        );
      }
      filter.categoryId = categoryId;
    }

    const brand = searchParams.get("brand")?.trim();
    if (brand) {
      filter.brand = brand;
    }

    const featured = parseBooleanParam(searchParams.get("featured"));
    if (featured === null) {
      return NextResponse.json(
        { success: false, message: "featured must be true or false." },
        { status: 400 },
      );
    }
    if (featured !== undefined) {
      filter.featured = featured;
    }

    const isActive = parseBooleanParam(searchParams.get("isActive"));
    if (isActive === null) {
      return NextResponse.json(
        { success: false, message: "isActive must be true or false." },
        { status: 400 },
      );
    }
    if (isActive !== undefined) {
      filter.isActive = isActive;
    }

    const stockStatus = parseStockStatus(searchParams.get("stockStatus"));
    if (stockStatus === null) {
      return NextResponse.json(
        { success: false, message: "stockStatus must be in_stock or out_of_stock." },
        { status: 400 },
      );
    }
    if (stockStatus !== undefined) {
      filter.stockStatus = stockStatus;
    }

    await connectToDatabase();

    const [products, totalCount] = await Promise.all([
      Product.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Product.countDocuments(filter),
    ]);

    const totalPages = totalCount === 0 ? 0 : Math.ceil(totalCount / limit);

    return NextResponse.json({
      success: true,
      products,
      totalCount,
      totalPages,
      currentPage: page,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch products." },
      { status: 500 },
    );
  }
}
