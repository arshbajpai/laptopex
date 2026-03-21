import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Blog from "@/models/Blog";
import BlogCategory from "@/models/BlogCategory";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildBlogCategoryPayload } from "@/utils/blogCategoryPayload";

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

async function getBlogCountMap(slugs = []) {
  const normalizedSlugs = Array.from(
    new Set(
      (Array.isArray(slugs) ? slugs : [])
        .map((item) => String(item || "").trim())
        .filter(Boolean),
    ),
  );

  if (normalizedSlugs.length === 0) {
    return new Map();
  }

  const rows = await Blog.aggregate([
    {
      $match: {
        isDeleted: false,
      },
    },
    {
      $project: {
        categoryPairs: {
          $cond: [
            { $gt: [{ $size: { $ifNull: ["$categorySlugs", []] } }, 0] },
            {
              $zip: {
                inputs: [{ $ifNull: ["$categorySlugs", []] }, { $ifNull: ["$categories", []] }],
                useLongestLength: false,
              },
            },
            {
              $cond: [
                { $ne: ["$categorySlug", ""] },
                [["$categorySlug", "$category"]],
                [],
              ],
            },
          ],
        },
      },
    },
    { $unwind: "$categoryPairs" },
    {
      $group: {
        _id: { $arrayElemAt: ["$categoryPairs", 0] },
        count: { $sum: 1 },
      },
    },
    { $match: { _id: { $in: normalizedSlugs } } },
  ]);

  return new Map(
    rows.map((row) => [String(row?._id || "").trim(), Number(row?.count || 0)]),
  );
}

function withCategoryCounts(categories = [], countMap = new Map()) {
  return (Array.isArray(categories) ? categories : []).map((category) => {
    const slug = String(category?.slug || "").trim();
    return {
      ...category,
      blogCount: countMap.get(slug) || 0,
    };
  });
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json();
    const payloadResult = buildBlogCategoryPayload(body);

    if (payloadResult.error) {
      return NextResponse.json(
        { success: false, message: payloadResult.error },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const created = await BlogCategory.create(payloadResult.value);
    const category = await BlogCategory.findById(created._id).lean();
    const categories = withCategoryCounts([category], new Map());

    return NextResponse.json(
      {
        success: true,
        message: "Blog category created successfully.",
        category: categories[0] || null,
      },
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
      { success: false, message: "Failed to create blog category." },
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
      filter.$or = [{ name: regex }, { slug: regex }, { description: regex }];
    }

    await connectToDatabase();

    const categories = await BlogCategory.find(filter).sort({ name: 1, createdAt: -1 }).lean();
    const countMap = await getBlogCountMap(categories.map((category) => category.slug));

    return NextResponse.json({
      success: true,
      categories: withCategoryCounts(categories, countMap),
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch blog categories." },
      { status: 500 },
    );
  }
}
