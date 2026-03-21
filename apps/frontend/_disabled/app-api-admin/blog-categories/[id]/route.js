import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Blog from "@/models/Blog";
import BlogCategory from "@/models/BlogCategory";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildBlogCategoryPayload, isValidObjectId } from "@/utils/blogCategoryPayload";

function getCategoryId(params) {
  return typeof params?.id === "string" ? params.id.trim() : "";
}

async function getCategoryBlogCount(slug = "") {
  if (!slug) {
    return 0;
  }

  return Blog.countDocuments({
    isDeleted: false,
    $or: [{ categorySlug: slug }, { categorySlugs: slug }],
  });
}

function normalizeCategoryPairs(blog) {
  const rawSlugs = Array.isArray(blog?.categorySlugs) && blog.categorySlugs.length > 0
    ? blog.categorySlugs
    : blog?.categorySlug
      ? [blog.categorySlug]
      : [];
  const rawNames = Array.isArray(blog?.categories) && blog.categories.length > 0
    ? blog.categories
    : blog?.category
      ? [blog.category]
      : [];

  const slugs = rawSlugs.map((item) => String(item || "").trim()).filter(Boolean);
  if (slugs.length === 0) {
    return { slugs: [], names: [] };
  }

  let names = rawNames.map((item) => String(item || "").trim());
  if (names.length < slugs.length) {
    const fallback = names[0] || "";
    names = slugs.map((slug, index) => names[index] || fallback || slug);
  }
  if (names.length > slugs.length) {
    names = names.slice(0, slugs.length);
  }

  return { slugs, names };
}

async function updateBlogsForCategoryChange({ previousSlug, nextSlug, nextName }) {
  const blogs = await Blog.find({
    $or: [{ categorySlug: previousSlug }, { categorySlugs: previousSlug }],
  });

  if (blogs.length === 0) {
    return;
  }

  for (const blog of blogs) {
    const { slugs, names } = normalizeCategoryPairs(blog);
    if (slugs.length === 0) {
      continue;
    }

    const updatedSlugs = [];
    const updatedNames = [];
    const seen = new Set();

    slugs.forEach((slug, index) => {
      const nextSlugValue = slug === previousSlug ? nextSlug : slug;
      const nextNameValue = slug === previousSlug ? nextName : names[index] || slug;
      if (!nextSlugValue || seen.has(nextSlugValue)) {
        return;
      }
      seen.add(nextSlugValue);
      updatedSlugs.push(nextSlugValue);
      updatedNames.push(nextNameValue);
    });

    const primarySlug = updatedSlugs[0] || "";
    const primaryName = updatedNames[0] || "";

    blog.categorySlugs = updatedSlugs;
    blog.categories = updatedNames;
    blog.categorySlug = primarySlug;
    blog.category = primaryName;
    await blog.save();
  }
}

export async function GET(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getCategoryId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid blog category id." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const category = await BlogCategory.findById(id).lean();
    if (!category) {
      return NextResponse.json(
        { success: false, message: "Blog category not found." },
        { status: 404 },
      );
    }

    const blogCount = await getCategoryBlogCount(category.slug);

    return NextResponse.json({
      success: true,
      category: {
        ...category,
        blogCount,
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch blog category." },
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
    const id = getCategoryId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid blog category id." },
        { status: 400 },
      );
    }

    const body = await request.json();
    const payloadResult = buildBlogCategoryPayload(body, { partial: true });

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

    const category = await BlogCategory.findById(id);
    if (!category) {
      return NextResponse.json(
        { success: false, message: "Blog category not found." },
        { status: 404 },
      );
    }

    const previousSlug = category.slug;
    const previousName = category.name;
    Object.assign(category, payloadResult.value);
    await category.save();

    if (previousSlug && previousSlug !== category.slug) {
      await updateBlogsForCategoryChange({
        previousSlug,
        nextSlug: category.slug,
        nextName: category.name,
      });
    } else if (payloadResult.value.name && previousName !== category.name) {
      await updateBlogsForCategoryChange({
        previousSlug: category.slug,
        nextSlug: category.slug,
        nextName: category.name,
      });
    }

    const blogCount = await getCategoryBlogCount(category.slug);

    return NextResponse.json({
      success: true,
      message: "Blog category updated successfully.",
      category: {
        ...category.toObject(),
        blogCount,
      },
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
      { success: false, message: "Failed to update blog category." },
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
    const id = getCategoryId(params);
    const permanent = request.nextUrl.searchParams.get("permanent") === "true";

    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid blog category id." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const category = await BlogCategory.findById(id);
    if (!category) {
      return NextResponse.json(
        { success: false, message: "Blog category not found." },
        { status: 404 },
      );
    }

    const blogCount = await getCategoryBlogCount(category.slug);

    if (permanent) {
      if (blogCount > 0) {
        return NextResponse.json(
          {
            success: false,
            message: "Cannot permanently delete a category with blogs.",
          },
          { status: 409 },
        );
      }

      await BlogCategory.deleteOne({ _id: id });
      return NextResponse.json({
        success: true,
        message: "Blog category permanently deleted successfully.",
      });
    }

    if (category.isDeleted) {
      return NextResponse.json({
        success: true,
        message: "Blog category is already deleted.",
      });
    }

    category.isDeleted = true;
    await category.save();

    return NextResponse.json({
      success: true,
      message: "Blog category soft-deleted successfully.",
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to delete blog category." },
      { status: 500 },
    );
  }
}
