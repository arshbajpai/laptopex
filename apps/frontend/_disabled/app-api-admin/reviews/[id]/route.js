import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import Review from "@/models/Review";
import { authorizeAdminRequest } from "@/utils/adminAuth";

function getReviewId(params) {
  return typeof params?.id === "string" ? params.id.trim() : "";
}

function normalizeText(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim();
}

export async function PUT(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getReviewId(params);
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid review id." },
        { status: 400 },
      );
    }

    const body = await request.json();
    const status = normalizeText(body?.status).toLowerCase();
    const verifiedPurchase = body?.verifiedPurchase;

    const updates = {};

    if (status) {
      if (!["pending", "approved", "rejected"].includes(status)) {
        return NextResponse.json(
          { success: false, message: "status must be pending, approved or rejected." },
          { status: 400 },
        );
      }
      updates.status = status;
    }

    if (typeof verifiedPurchase === "boolean") {
      updates.verifiedPurchase = verifiedPurchase;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { success: false, message: "No valid update fields provided." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const review = await Review.findByIdAndUpdate(
      id,
      { $set: updates },
      { returnDocument: "after" },
    )
      .populate({ path: "productId", select: "title slug" })
      .lean();

    if (!review) {
      return NextResponse.json(
        { success: false, message: "Review not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      message: "Review updated successfully.",
      review: {
        id: String(review._id),
        status: review.status,
        verifiedPurchase: Boolean(review.verifiedPurchase),
        productTitle: review?.productId?.title || "",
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
      { success: false, message: "Failed to update review." },
      { status: 500 },
    );
  }
}

