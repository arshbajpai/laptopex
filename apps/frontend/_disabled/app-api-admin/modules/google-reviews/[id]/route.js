import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import GoogleReview from "@/models/GoogleReview";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { normalizeGoogleReviewDoc } from "@/utils/googleReviews";
import { revalidateGoogleReviewConsumerPages } from "@/utils/googleReviewsRevalidation";

function normalizeText(value) {
  return String(value || "").trim();
}

function clampNumber(value, fallback, min, max) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, parsed));
}

function toBoolean(value, fallback = false) {
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true") {
      return true;
    }
    if (normalized === "false") {
      return false;
    }
  }
  return fallback;
}

function handleDatabaseError(error, fallbackMessage) {
  const isMongoSelectionError =
    error?.name === "MongooseServerSelectionError" ||
    /Could not connect to any servers/i.test(String(error?.message || ""));

  if (isMongoSelectionError) {
    return NextResponse.json(
      {
        success: false,
        message:
          "Database connection failed. Please whitelist your current IP in MongoDB Atlas Network Access and try again.",
      },
      { status: 503 },
    );
  }

  return NextResponse.json({ success: false, message: fallbackMessage }, { status: 500 });
}

export async function PUT(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const reviewId = normalizeText(params?.id);
    if (!reviewId) {
      return NextResponse.json(
        { success: false, message: "Review id is required." },
        { status: 400 },
      );
    }

    const body = await request.json();
    await connectToDatabase();

    const updated = await GoogleReview.findByIdAndUpdate(
      reviewId,
      {
        $set: {
          isApproved: toBoolean(body?.isApproved, true),
          showOnHome: toBoolean(body?.showOnHome, false),
          showOnReviewsPage: toBoolean(body?.showOnReviewsPage, true),
          showOnCorporates: toBoolean(body?.showOnCorporates, false),
          displayOrder: clampNumber(body?.displayOrder, 9999, 0, 99999),
        },
      },
      { returnDocument: "after", runValidators: true },
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { success: false, message: "Review not found." },
        { status: 404 },
      );
    }

    await revalidateGoogleReviewConsumerPages(request);

    return NextResponse.json({
      success: true,
      message: "Review visibility updated successfully.",
      review: normalizeGoogleReviewDoc(updated),
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }
    return handleDatabaseError(error, "Failed to update Google review.");
  }
}
