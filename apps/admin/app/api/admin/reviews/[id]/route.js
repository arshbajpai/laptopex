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

function normalizeMultilineText(value) {
  return String(value || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
}

function parseRating(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  const rounded = Math.round(parsed);
  return rounded >= 1 && rounded <= 5 ? rounded : null;
}

function parseOptionalRating(value) {
  if (value === "" || value === null || value === undefined) {
    return null;
  }
  return parseRating(value);
}

function parseDate(value) {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function hasOwn(source, key) {
  return Object.prototype.hasOwnProperty.call(source || {}, key);
}

function normalizeReviewMedia(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  return items
    .map((item) => ({
      url: normalizeText(item?.url || item),
      key: normalizeText(item?.key),
      fileName: normalizeText(item?.fileName),
      contentType: normalizeText(item?.contentType),
      sizeBytes: Number(item?.sizeBytes) || 0,
      width: Number(item?.width) || 0,
      height: Number(item?.height) || 0,
    }))
    .filter((item) => item.url);
}

function buildReviewResponse(review) {
  return {
    id: String(review._id),
    status: review.status,
    verifiedPurchase: Boolean(review.verifiedPurchase),
    productTitle: review?.productId?.title || "",
  };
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

    if (hasOwn(body, "name")) {
      const name = normalizeText(body.name);
      if (!name) {
        return NextResponse.json(
          { success: false, message: "Name is required." },
          { status: 400 },
        );
      }
      updates.name = name;
    }

    if (hasOwn(body, "email")) {
      const email = normalizeText(body.email).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json(
          { success: false, message: "Valid email is required." },
          { status: 400 },
        );
      }
      updates.email = email;
    }

    const ratingFields = [
      ["ratingProductQuality", "ratingProductQuality"],
      ["ratingService", "ratingService"],
      ["ratingDelivery", "ratingDelivery"],
      ["ratingSupport", "ratingSupport"],
    ];
    const optionalRatingFields = [
      ["ratingCondition", "ratingCondition"],
      ["ratingPerformance", "ratingPerformance"],
      ["ratingBattery", "ratingBattery"],
    ];

    for (const [bodyKey, updateKey] of ratingFields) {
      if (!hasOwn(body, bodyKey)) {
        continue;
      }
      const rating = parseRating(body[bodyKey]);
      if (!rating) {
        return NextResponse.json(
          { success: false, message: `${bodyKey} must be between 1 and 5.` },
          { status: 400 },
        );
      }
      updates[updateKey] = rating;
    }

    for (const [bodyKey, updateKey] of optionalRatingFields) {
      if (!hasOwn(body, bodyKey)) {
        continue;
      }
      const rating = parseOptionalRating(body[bodyKey]);
      if (body[bodyKey] !== "" && body[bodyKey] !== null && body[bodyKey] !== undefined && !rating) {
        return NextResponse.json(
          { success: false, message: `${bodyKey} must be between 1 and 5.` },
          { status: 400 },
        );
      }
      updates[updateKey] = rating;
    }

    if (hasOwn(body, "comment")) {
      updates.comment = normalizeMultilineText(body.comment);
    }

    if (hasOwn(body, "experienceText")) {
      updates.experienceText = normalizeMultilineText(body.experienceText);
    }

    if (hasOwn(body, "valueForMoneyText")) {
      updates.valueForMoneyText = normalizeMultilineText(body.valueForMoneyText);
    }

    if (hasOwn(body, "images")) {
      updates.images = normalizeReviewMedia(body.images);
    }

    if (hasOwn(body, "videos")) {
      updates.videos = normalizeReviewMedia(body.videos);
    }

    if (hasOwn(body, "createdAt")) {
      const createdAt = parseDate(body.createdAt);
      if (!createdAt) {
        return NextResponse.json(
          { success: false, message: "Valid review date is required." },
          { status: 400 },
        );
      }
      updates.createdAt = createdAt;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { success: false, message: "No valid update fields provided." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const existingReview = await Review.findById(id).lean();
    if (!existingReview) {
      return NextResponse.json(
        { success: false, message: "Review not found." },
        { status: 404 },
      );
    }

    if (ratingFields.some(([, field]) => hasOwn(updates, field))) {
      const nextRatings = ratingFields.map(([, field]) => Number(updates[field] ?? existingReview[field]) || 0);
      updates.averageRating = Number(
        (nextRatings.reduce((sum, value) => sum + value, 0) / nextRatings.length).toFixed(2),
      );
    }

    const review = await Review.findByIdAndUpdate(
      id,
      { $set: updates },
      { returnDocument: "after", runValidators: true },
    )
      .populate({ path: "productId", select: "title slug" })
      .lean();

    return NextResponse.json({
      success: true,
      message: "Review updated successfully.",
      review: buildReviewResponse(review),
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
        { success: false, message: "A review from this email already exists for this product." },
        { status: 409 },
      );
    }

    if (error?.name === "ValidationError") {
      return NextResponse.json(
        { success: false, message: error?.message || "Review validation failed." },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to update review." },
      { status: 500 },
    );
  }
}
