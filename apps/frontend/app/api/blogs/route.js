import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Blog from "@/models/Blog";
import BlogCategory from "@/models/BlogCategory";
import { formatTagLabelFromSlug, toTagSlug } from "@/utils/tagUtils";
import {
  replaceLegacyImageUrlsInText,
  replaceLocalhostUrlsInText,
  resolveImageAssetUrl,
} from "@/utils/assetUrl";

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

function buildCategoryListFromCounts(categoryRows = [], countRows = []) {
  const countMap = new Map(
    (Array.isArray(countRows) ? countRows : []).map((row) => [
      String(row?._id || "").trim(),
      Number(row?.count || 0),
    ]),
  );

  const categories = (Array.isArray(categoryRows) ? categoryRows : []).map((category) => {
    const slug = String(category?.slug || "").trim();
    return {
      slug,
      name: category?.name || slug,
      count: countMap.get(slug) || 0,
    };
  });

  const knownSlugs = new Set(categories.map((category) => category.slug));
  const fallback = (Array.isArray(countRows) ? countRows : [])
    .map((row) => {
      const slug = String(row?._id || "").trim();
      if (!slug || knownSlugs.has(slug)) {
        return null;
      }
      return {
        slug,
        name: row?.category || slug,
        count: Number(row?.count || 0),
      };
    })
    .filter(Boolean);

  return [...categories, ...fallback]
    .filter((item) => item.count > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
}

function normalizeSeo(seo) {
  if (!seo || typeof seo !== "object") {
    return seo;
  }

  const canonical =
    typeof seo.canonical === "string" ? replaceLocalhostUrlsInText(seo.canonical) : seo.canonical;
  return {
    ...seo,
    canonical,
  };
}

function normalizePublicBlog(blog) {
  if (!blog || typeof blog !== "object") {
    return blog;
  }

  return {
    ...blog,
    featuredImage: resolveImageAssetUrl(blog.featuredImage),
    excerpt:
      typeof blog.excerpt === "string" ? replaceLocalhostUrlsInText(blog.excerpt) : blog.excerpt,
    content:
      typeof blog.content === "string" ? replaceLegacyImageUrlsInText(blog.content) : blog.content,
    seo: normalizeSeo(blog.seo),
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
    const andFilters = [];

    const categorySlug = searchParams.get("category")?.trim() || searchParams.get("categorySlug")?.trim();
    if (categorySlug) {
      andFilters.push({
        $or: [{ categorySlug }, { categorySlugs: categorySlug }],
      });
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
      andFilters.push({
        $or: [{ title: regex }, { excerpt: regex }, { content: regex }, { author: regex }],
      });
    }

    if (andFilters.length > 0) {
      filter.$and = andFilters;
    }

    await connectToDatabase();

    const [blogs, totalCount, categoryRows, categoryCountRows, tagRows] = await Promise.all([
      Blog.find(filter)
        .sort({ publishedAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Blog.countDocuments(filter),
      BlogCategory.find({ isDeleted: false, isActive: true }).sort({ name: 1 }).lean(),
      Blog.aggregate([
        { $match: baseFilter },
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
            category: { $first: { $arrayElemAt: ["$categoryPairs", 1] } },
          },
        },
        { $match: { _id: { $type: "string", $ne: "" } } },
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
      blogs: blogs.map((blog) => normalizePublicBlog(blog)),
      totalCount,
      totalPages,
      currentPage: page,
      categories: buildCategoryListFromCounts(categoryRows, categoryCountRows),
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
