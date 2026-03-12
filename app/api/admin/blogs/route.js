import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Blog from "@/models/Blog";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildBlogPayload } from "@/utils/blogPayload";
import { getBlogStaticPaths } from "@/utils/publicStaticPaths";
import { revalidateAndWarmStaticPaths } from "@/utils/staticRevalidation";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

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
  if (value === null || value === "") {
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

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isPublicBlog(blog) {
  if (!blog || blog.isDeleted || blog.isActive === false) {
    return false;
  }

  if (!blog.publishedAt) {
    return true;
  }

  return new Date(blog.publishedAt).getTime() <= Date.now();
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json();
    const payloadResult = buildBlogPayload(body);

    if (payloadResult.error) {
      return NextResponse.json(
        { success: false, message: payloadResult.error },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const payload = {
      ...payloadResult.value,
      publishedAt: payloadResult.value.publishedAt || new Date(),
    };

    const created = await Blog.create(payload);
    const blog = await Blog.findById(created._id).lean();
    if (isPublicBlog(blog)) {
      await revalidateAndWarmStaticPaths(request, {
        paths: getBlogStaticPaths(blog),
        warm: false,
      });
    }

    return NextResponse.json(
      { success: true, message: "Blog created successfully.", blog },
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
        { success: false, message: "Blog slug already exists." },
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
      { success: false, message: "Failed to create blog." },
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

    const includeDeletedResult = parseBooleanParam(
      searchParams.get("includeDeleted"),
      "includeDeleted",
    );
    if (includeDeletedResult.error) {
      return NextResponse.json(
        { success: false, message: includeDeletedResult.error },
        { status: 400 },
      );
    }

    const isActiveResult = parseBooleanParam(searchParams.get("isActive"), "isActive");
    if (isActiveResult.error) {
      return NextResponse.json(
        { success: false, message: isActiveResult.error },
        { status: 400 },
      );
    }

    const page = pageResult.value;
    const limit = Math.min(limitResult.value, MAX_LIMIT);
    const skip = (page - 1) * limit;

    const filter = {};
    if (!includeDeletedResult.value) {
      filter.isDeleted = false;
    }

    if (isActiveResult.value !== undefined) {
      filter.isActive = isActiveResult.value;
    }

    const categorySlug = searchParams.get("categorySlug")?.trim();
    if (categorySlug) {
      filter.categorySlug = categorySlug;
    }

    const search = searchParams.get("search")?.trim();
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [
        { title: regex },
        { slug: regex },
        { excerpt: regex },
        { author: regex },
        { category: regex },
      ];
    }

    await connectToDatabase();

    const [blogs, totalCount, categoryRows] = await Promise.all([
      Blog.find(filter).sort({ publishedAt: -1, createdAt: -1 }).skip(skip).limit(limit).lean(),
      Blog.countDocuments(filter),
      Blog.aggregate([
        { $match: { isDeleted: false, categorySlug: { $ne: "" } } },
        {
          $group: {
            _id: "$categorySlug",
            count: { $sum: 1 },
            category: { $first: "$category" },
          },
        },
        { $sort: { category: 1 } },
      ]),
    ]);

    const totalPages = totalCount === 0 ? 0 : Math.ceil(totalCount / limit);

    return NextResponse.json({
      success: true,
      blogs,
      totalCount,
      totalPages,
      currentPage: page,
      categories: categoryRows.map((row) => ({
        slug: row._id,
        name: row.category || row._id,
        count: row.count,
      })),
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch blogs." },
      { status: 500 },
    );
  }
}
