import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Blog from "@/models/Blog";
import { formatTagLabelFromSlug, toTagSlug } from "@/utils/tagUtils";

const DEFAULT_LIMIT = 9;
const MAX_LIMIT = 50;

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

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildPublicFilter() {
  const now = new Date();
  return {
    isDeleted: false,
    isActive: true,
    $or: [{ publishedAt: null }, { publishedAt: { $lte: now } }],
  };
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

    const page = pageResult.value;
    const limit = Math.min(limitResult.value, MAX_LIMIT);
    const skip = (page - 1) * limit;

    const baseFilter = buildPublicFilter();
    const filter = { ...baseFilter };

    const categorySlug = searchParams.get("category")?.trim() || searchParams.get("categorySlug")?.trim();
    if (categorySlug) {
      filter.categorySlug = categorySlug;
    }

    const tagSlug = toTagSlug(searchParams.get("tag")?.trim() || searchParams.get("tagSlug")?.trim());
    if (tagSlug) {
      filter.tagSlugs = tagSlug;
    }

    const authorSlug = searchParams.get("author")?.trim() || searchParams.get("authorSlug")?.trim();
    if (authorSlug) {
      filter.authorSlug = authorSlug;
    }

    const search = searchParams.get("search")?.trim();
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$and = [
        {
          $or: [{ title: regex }, { excerpt: regex }, { content: regex }, { author: regex }],
        },
      ];
    }

    await connectToDatabase();

    const [blogs, totalCount, categoryRows, tagRows] = await Promise.all([
      Blog.find(filter)
        .sort({ publishedAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Blog.countDocuments(filter),
      Blog.aggregate([
        { $match: { ...baseFilter, categorySlug: { $ne: "" } } },
        {
          $group: {
            _id: "$categorySlug",
            count: { $sum: 1 },
            category: { $first: "$category" },
          },
        },
        { $sort: { category: 1 } },
      ]),
      Blog.aggregate([
        { $match: baseFilter },
        {
          $project: {
            tagPairs: {
              $zip: {
                inputs: [{ $ifNull: ["$tagSlugs", []] }, { $ifNull: ["$tags", []] }],
                useLongestLength: false,
              },
            },
          },
        },
        { $unwind: "$tagPairs" },
        {
          $group: {
            _id: { $arrayElemAt: ["$tagPairs", 0] },
            count: { $sum: 1 },
            name: { $first: { $arrayElemAt: ["$tagPairs", 1] } },
          },
        },
        { $match: { _id: { $type: "string", $ne: "" } } },
        { $sort: { count: -1, name: 1 } },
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
      tags: tagRows.map((row) => ({
        slug: row._id,
        name: row.name || formatTagLabelFromSlug(row._id),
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
