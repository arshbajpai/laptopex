import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Blog from "@/models/Blog";

function getPublicVisibilityFilter() {
  const now = new Date();
  return {
    isDeleted: false,
    isActive: true,
    $or: [{ publishedAt: null }, { publishedAt: { $lte: now } }],
  };
}

export async function GET(_request, { params }) {
  try {
    const slug = typeof params?.slug === "string" ? params.slug.trim() : "";

    if (!slug) {
      return NextResponse.json(
        { success: false, message: "Invalid blog slug." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const visibilityFilter = getPublicVisibilityFilter();

    const blog = await Blog.findOne({
      ...visibilityFilter,
      slug,
    }).lean();

    if (!blog) {
      return NextResponse.json(
        { success: false, message: "Blog not found." },
        { status: 404 },
      );
    }

    const relatedFilter = {
      ...visibilityFilter,
      _id: { $ne: blog._id },
    };

    const categorySlugs =
      Array.isArray(blog.categorySlugs) && blog.categorySlugs.length > 0
        ? blog.categorySlugs
        : blog.categorySlug
          ? [blog.categorySlug]
          : [];

    if (categorySlugs.length > 0) {
      relatedFilter.$or = [
        { categorySlug: { $in: categorySlugs } },
        { categorySlugs: { $in: categorySlugs } },
      ];
    }

    const relatedBlogs = await Blog.find(relatedFilter)
      .sort({ publishedAt: -1, createdAt: -1 })
      .limit(4)
      .lean();

    return NextResponse.json({
      success: true,
      blog,
      relatedBlogs,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch blog." },
      { status: 500 },
    );
  }
}
