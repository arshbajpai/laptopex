import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Blog from "@/models/Blog";
import BlogCategory from "@/models/BlogCategory";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildBlogPayload } from "@/utils/blogPayload";
import { getBlogStaticPaths } from "@/utils/publicStaticPaths";
import { revalidateAndWarmStaticPaths } from "@/utils/staticRevalidation";
import slugify from "@/utils/slugify";
import { replaceLocalhostUrlsInText } from "@/utils/assetUrl";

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

function normalizeCategorySlugs(values = []) {
  const seen = new Set();
  return (Array.isArray(values) ? values : [])
    .map((item) => slugify(String(item || "")))
    .filter((value) => value && !seen.has(value) && seen.add(value));
}

function normalizeBlogContentPayload(payload = {}) {
  if (payload.content !== undefined) {
    payload.content = replaceLocalhostUrlsInText(payload.content);
  }
  if (payload.excerpt !== undefined) {
    payload.excerpt = replaceLocalhostUrlsInText(payload.excerpt);
  }
  if (payload.featuredImage !== undefined) {
    payload.featuredImage = replaceLocalhostUrlsInText(payload.featuredImage);
  }
  if (payload.seo) {
    payload.seo = {
      ...payload.seo,
      canonical: payload.seo.canonical
        ? replaceLocalhostUrlsInText(payload.seo.canonical)
        : payload.seo.canonical,
      ogImage: payload.seo.ogImage
        ? replaceLocalhostUrlsInText(payload.seo.ogImage)
        : payload.seo.ogImage,
    };
  }
}

async function buildAdminBlogCategoryList() {
  const categories = await BlogCategory.find({ isDeleted: false })
    .sort({ name: 1, createdAt: -1 })
    .lean();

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
        category: { $first: { $arrayElemAt: ["$categoryPairs", 1] } },
      },
    },
    { $match: { _id: { $type: "string", $ne: "" } } },
  ]);

  const countMap = new Map(
    rows.map((row) => [String(row?._id || "").trim(), Number(row?.count || 0)]),
  );

  const managed = categories.map((category) => {
    const slug = String(category?.slug || "").trim();
    return {
      slug,
      name: category?.name || slug,
      count: countMap.get(slug) || 0,
      isActive: category?.isActive !== false,
    };
  });

  const knownSlugs = new Set(managed.map((item) => item.slug));
  const fallback = rows
    .map((row) => {
      const slug = String(row?._id || "").trim();
      if (!slug || knownSlugs.has(slug)) {
        return null;
      }
      return {
        slug,
        name: row?.category || slug,
        count: Number(row?.count || 0),
        isActive: true,
      };
    })
    .filter(Boolean);

  return [...managed, ...fallback].sort((left, right) => left.name.localeCompare(right.name));
}

async function resolveManagedCategories(payload = {}) {
  const hasCategoryInput =
    Object.prototype.hasOwnProperty.call(payload, "category") ||
    Object.prototype.hasOwnProperty.call(payload, "categorySlug") ||
    Object.prototype.hasOwnProperty.call(payload, "categories") ||
    Object.prototype.hasOwnProperty.call(payload, "categorySlugs");

  if (!hasCategoryInput) {
    return null;
  }

  const requestedSlugs = normalizeCategorySlugs(
    Array.isArray(payload.categorySlugs)
      ? payload.categorySlugs
      : Array.isArray(payload.categories)
        ? payload.categories
        : [payload.categorySlug || payload.category || ""],
  );

  if (requestedSlugs.length === 0) {
    payload.category = "";
    payload.categorySlug = "";
    payload.categories = [];
    payload.categorySlugs = [];
    return null;
  }

  const categoryRows = await BlogCategory.find({
    slug: { $in: requestedSlugs },
    isDeleted: false,
  })
    .select("name slug isActive")
    .lean();

  const categoryMap = new Map(
    (Array.isArray(categoryRows) ? categoryRows : []).map((item) => [item.slug, item]),
  );
  const missing = requestedSlugs.filter((slug) => !categoryMap.has(slug));

  if (missing.length > 0) {
    return NextResponse.json(
      {
        success: false,
        message: `Blog category not found: ${missing.join(", ")}. Please create it first.`,
      },
      { status: 404 },
    );
  }

  const normalizedNames = requestedSlugs.map((slug) => categoryMap.get(slug)?.name || slug);
  payload.categories = normalizedNames;
  payload.categorySlugs = requestedSlugs;
  payload.category = normalizedNames[0] || "";
  payload.categorySlug = requestedSlugs[0] || "";
  return null;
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

    const categoryError = await resolveManagedCategories(payload);
    if (categoryError) {
      return categoryError;
    }
    normalizeBlogContentPayload(payload);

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
    const andFilters = [];
    if (!includeDeletedResult.value) {
      filter.isDeleted = false;
    }

    if (isActiveResult.value !== undefined) {
      filter.isActive = isActiveResult.value;
    }

    const categorySlug = searchParams.get("categorySlug")?.trim();
    if (categorySlug) {
      andFilters.push({
        $or: [{ categorySlug }, { categorySlugs: categorySlug }],
      });
    }

    const search = searchParams.get("search")?.trim();
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      andFilters.push({
        $or: [
          { title: regex },
          { slug: regex },
          { excerpt: regex },
          { author: regex },
          { category: regex },
          { categories: regex },
        ],
      });
    }

    if (andFilters.length > 0) {
      filter.$and = andFilters;
    }

    await connectToDatabase();

    const [blogs, totalCount, categories] = await Promise.all([
      Blog.find(filter).sort({ publishedAt: -1, createdAt: -1 }).skip(skip).limit(limit).lean(),
      Blog.countDocuments(filter),
      buildAdminBlogCategoryList(),
    ]);

    const totalPages = totalCount === 0 ? 0 : Math.ceil(totalCount / limit);

    return NextResponse.json({
      success: true,
      blogs,
      totalCount,
      totalPages,
      currentPage: page,
      categories,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch blogs." },
      { status: 500 },
    );
  }
}
