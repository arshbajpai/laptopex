import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Blog from "@/models/Blog";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildBlogPayload, isValidObjectId } from "@/utils/blogPayload";
import { getBlogStaticPaths } from "@/utils/publicStaticPaths";
import { revalidateAndWarmStaticPaths } from "@/utils/staticRevalidation";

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
