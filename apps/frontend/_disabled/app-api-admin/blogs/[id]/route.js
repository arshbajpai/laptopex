import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Blog from "@/models/Blog";
import BlogCategory from "@/models/BlogCategory";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildBlogPayload, isValidObjectId } from "@/utils/blogPayload";
import { getBlogStaticPaths } from "@/utils/publicStaticPaths";
import { revalidateAndWarmStaticPaths } from "@/utils/staticRevalidation";
import slugify from "@/utils/slugify";
import { replaceLocalhostUrlsInText } from "@/utils/assetUrl";

function getBlogId(params) {
  return typeof params?.id === "string" ? params.id.trim() : "";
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

export async function GET(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getBlogId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid blog id." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const blog = await Blog.findById(id).lean();
    if (!blog) {
      return NextResponse.json(
        { success: false, message: "Blog not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true, blog });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch blog." },
      { status: 500 },
    );
  }
}

export async function PUT(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getBlogId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid blog id." },
        { status: 400 },
      );
    }

    const body = await request.json();
    const payloadResult = buildBlogPayload(body, { partial: true });
    if (payloadResult.error) {
      return NextResponse.json(
        { success: false, message: payloadResult.error },
        { status: 400 },
      );
    }

    if (Object.keys(payloadResult.value).length === 0) {
      return NextResponse.json(
        { success: false, message: "No valid fields provided for update." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const blog = await Blog.findById(id);
    if (!blog) {
      return NextResponse.json(
        { success: false, message: "Blog not found." },
        { status: 404 },
      );
    }

    const categoryError = await resolveManagedCategories(payloadResult.value);
    if (categoryError) {
      return categoryError;
    }
    normalizeBlogContentPayload(payloadResult.value);

    const previousStaticPaths = getBlogStaticPaths(blog.toObject());
    Object.assign(blog, payloadResult.value);
    await blog.save();
    await revalidateAndWarmStaticPaths(request, {
      paths: isPublicBlog(blog)
        ? [...previousStaticPaths, ...getBlogStaticPaths(blog.toObject())]
        : previousStaticPaths,
      warm: false,
    });

    return NextResponse.json({
      success: true,
      message: "Blog updated successfully.",
      blog: blog.toObject(),
    });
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
      { success: false, message: "Failed to update blog." },
      { status: 500 },
    );
  }
}

export async function DELETE(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getBlogId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid blog id." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const blog = await Blog.findById(id);
    if (!blog) {
      return NextResponse.json(
        { success: false, message: "Blog not found." },
        { status: 404 },
      );
    }

    const previousStaticPaths = getBlogStaticPaths(blog.toObject());
    if (!blog.isDeleted) {
      blog.isDeleted = true;
      await blog.save();
    }
    await revalidateAndWarmStaticPaths(request, {
      paths: previousStaticPaths,
      warm: false,
    });

    return NextResponse.json({
      success: true,
      message: "Blog deleted successfully.",
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to delete blog." },
      { status: 500 },
    );
  }
}
