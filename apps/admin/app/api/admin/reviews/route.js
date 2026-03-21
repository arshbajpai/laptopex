import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import Review from "@/models/Review";
import { authorizeAdminRequest } from "@/utils/adminAuth";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

function parsePositiveInt(value, fallback, max = Number.MAX_SAFE_INTEGER) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }
  return Math.min(parsed, max);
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

function normalizeReviewMedia(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  return items
    .map((item) => ({
      url: normalizeText(item?.url),
      key: normalizeText(item?.key),
      fileName: normalizeText(item?.fileName),
      contentType: normalizeText(item?.contentType),
      sizeBytes: Number(item?.sizeBytes) || 0,
      width: Number(item?.width) || 0,
      height: Number(item?.height) || 0,
    }))
    .filter((item) => item.url);
}

function mapReviewForAdmin(review) {
  return {
    id: String(review?._id || ""),
    productId: String(review?.productId?._id || review?.productId || ""),
    productTitle: normalizeText(review?.productId?.title || ""),
    productSlug: normalizeText(review?.productId?.slug || ""),
    name: normalizeText(review?.name),
    email: normalizeText(review?.email),
    verifiedPurchase: Boolean(review?.verifiedPurchase),
    status: normalizeText(review?.status),
    consent: Boolean(review?.consent),
    ratings: {
      productQuality: Number(review?.ratingProductQuality) || 0,
      service: Number(review?.ratingService) || 0,
      delivery: Number(review?.ratingDelivery) || 0,
      support: Number(review?.ratingSupport) || 0,
    },
    customFeedback: {
      condition: Number(review?.ratingCondition) || 0,
      performance: Number(review?.ratingPerformance) || 0,
      battery: Number(review?.ratingBattery) || 0,
      experience: normalizeMultilineText(review?.experienceText),
      valueForMoney: normalizeMultilineText(review?.valueForMoneyText),
    },
    averageRating: Number(review?.averageRating) || 0,
    comment: normalizeMultilineText(review?.comment),
    images: normalizeReviewMedia(review?.images),
    videos: normalizeReviewMedia(review?.videos),
    createdAt: review?.createdAt || null,
    source: {
      platform: normalizeText(review?.source?.platform),
      wpCommentId: Number(review?.source?.wpCommentId) || 0,
    },
  };
}

function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const status = normalizeText(request.nextUrl.searchParams.get("status")).toLowerCase();
    const search = normalizeText(request.nextUrl.searchParams.get("search"));
    const productId = normalizeText(request.nextUrl.searchParams.get("productId"));
    const page = parsePositiveInt(request.nextUrl.searchParams.get("page"), 1);
    const limit = parsePositiveInt(request.nextUrl.searchParams.get("limit"), DEFAULT_LIMIT, MAX_LIMIT);

    const filter = {};
    if (["pending", "approved", "rejected"].includes(status)) {
      filter.status = status;
    }

    if (productId) {
      if (!mongoose.Types.ObjectId.isValid(productId)) {
        return NextResponse.json(
          { success: false, message: "Invalid productId." },
          { status: 400 },
        );
      }
      filter.productId = new mongoose.Types.ObjectId(productId);
    }

    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ name: regex }, { email: regex }, { comment: regex }];
    }

    await connectToDatabase();

    const skip = (page - 1) * limit;
    const [rows, totalCount] = await Promise.all([
      Review.find(filter)
        .populate({ path: "productId", select: "title slug" })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Review.countDocuments(filter),
    ]);

    const pendingCountPromise = Review.countDocuments({ status: "pending" });
    const approvedCountPromise = Review.countDocuments({ status: "approved" });
    const rejectedCountPromise = Review.countDocuments({ status: "rejected" });
    const [pendingCount, approvedCount, rejectedCount] = await Promise.all([
      pendingCountPromise,
      approvedCountPromise,
      rejectedCountPromise,
    ]);

    return NextResponse.json({
      success: true,
      reviews: rows.map(mapReviewForAdmin),
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: totalCount > 0 ? Math.ceil(totalCount / limit) : 0,
        hasMore: skip + rows.length < totalCount,
      },
      counts: {
        pending: pendingCount,
        approved: approvedCount,
        rejected: rejectedCount,
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch reviews." },
      { status: 500 },
    );
  }
}

