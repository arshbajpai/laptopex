import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Category from "@/models/Category";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildCategoryPayload } from "@/utils/categoryPayload";
import { getCategoryStaticPaths } from "@/utils/publicStaticPaths";
import { revalidateAndWarmStaticPaths } from "@/utils/staticRevalidation";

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

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json();
    const payloadResult = buildCategoryPayload(body);

    if (payloadResult.error) {
      return NextResponse.json(
        { success: false, message: payloadResult.error },
        { status: 400 },
      );
    }

    await connectToDatabase();

    if (payloadResult.value.parentId) {
      const parent = await Category.findOne({
        _id: payloadResult.value.parentId,
        isDeleted: false,
      })
        .select("_id")
        .lean();

      if (!parent) {
        return NextResponse.json(
          { success: false, message: "Parent category not found." },
          { status: 404 },
        );
      }
    }

    const created = await Category.create(payloadResult.value);
    const category = await Category.findById(created._id).lean();
    await revalidateAndWarmStaticPaths(request, {
      paths: getCategoryStaticPaths(category),
      warm: false,
    });

    return NextResponse.json(
      { success: true, message: "Category created successfully.", category },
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
      return NextResponse.json(
        { success: false, message: "Slug conflict. Please retry." },
        { status: 409 },
      );
    }

    if (error?.name === "ValidationError") {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to create category." },
      { status: 500 },
    );
  }
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const searchParams = request.nextUrl.searchParams;
    const includeDeleted = parseBooleanParam(searchParams.get("includeDeleted"));

    if (includeDeleted === null) {
      return NextResponse.json(
        { success: false, message: "includeDeleted must be true or false." },
        { status: 400 },
      );
    }

    const filter = {};
    if (!includeDeleted) {
      filter.isDeleted = false;
    }

    const search = searchParams.get("search")?.trim();
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ name: regex }, { slug: regex }];
    }

    await connectToDatabase();

    const categories = await Category.find(filter).sort({ createdAt: -1 }).lean();

    return NextResponse.json({ success: true, categories });
  } catch (error) {
    console.error("GET /api/admin/categories failed", error);

    return NextResponse.json(
      { success: false, message: "Failed to fetch categories." },
      { status: 500 },
    );
  }
}
