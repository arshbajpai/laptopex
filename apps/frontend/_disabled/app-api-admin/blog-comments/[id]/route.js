import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import BlogComment from "@/models/BlogComment";
import { authorizeAdminRequest } from "@/utils/adminAuth";

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function getCommentId(params) {
  return normalizeText(params?.id);
}

function isValidStatus(status) {
  return ["pending", "approved", "rejected"].includes(status);
}

export async function PATCH(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getCommentId(params);
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid comment id." },
        { status: 400 },
      );
    }

    const body = await request.json();
    const status = normalizeText(body?.status).toLowerCase();
    if (!isValidStatus(status)) {
      return NextResponse.json(
        { success: false, message: "Status must be pending, approved or rejected." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const comment = await BlogComment.findByIdAndUpdate(
      id,
      { $set: { status } },
      { returnDocument: "after" },
    )
      .populate("blogId", "title slug")
      .lean();

    if (!comment) {
      return NextResponse.json(
        { success: false, message: "Comment not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      message: "Comment updated successfully.",
      comment: {
        _id: comment?._id?.toString() || "",
        status: normalizeText(comment?.status) || "pending",
      },
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to update comment." },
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
    const id = getCommentId(params);
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid comment id." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const deleted = await BlogComment.findByIdAndDelete(id).lean();

    if (!deleted) {
      return NextResponse.json(
        { success: false, message: "Comment not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      message: "Comment deleted successfully.",
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to delete comment." },
      { status: 500 },
    );
  }
}
