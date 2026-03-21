import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import Product from "@/models/Product";
import Review from "@/models/Review";
import { uploadBufferToS3 } from "@/utils/s3Storage";
import { getReviewSummaryForProduct } from "@/utils/reviewSummary";
import { notifyAdminsForNewReview } from "@/utils/reviewNotification";
import { verifyRecaptchaToken } from "@/lib/recaptchaServer";
import { getFormConfigurationByKey } from "@/utils/formConfigurationServer";

const MAX_NAME_LENGTH = 120;
const MAX_COMMENT_LENGTH = 3000;
const MAX_IMAGE_COUNT = 5;
const MAX_VIDEO_COUNT = 1;
const MAX_IMAGE_SIZE = 8 * 1024 * 1024;
const MAX_VIDEO_SIZE = 20 * 1024 * 1024;
const DEFAULT_LIMIT = 6;
const MAX_LIMIT = 20;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 5;

const IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);
const VIDEO_MIME_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);

const SORT_MAP = {
  recent: { createdAt: -1 },
  highest: { averageRating: -1, createdAt: -1 },
  lowest: { averageRating: 1, createdAt: -1 },
};

const globalState = globalThis;
if (!globalState.__reviewRateLimitStore) {
  globalState.__reviewRateLimitStore = new Map();
}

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

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || ""));
}

function parseRating(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  const rounded = Math.round(parsed);
  if (rounded < 1 || rounded > 5) {
    return null;
  }
  return rounded;
}

function parseOptionalRating(value) {
  const parsed = parseRating(value);
  return parsed || null;
}

function toObjectId(value) {
  if (!mongoose.Types.ObjectId.isValid(String(value || ""))) {
    return null;
  }
  return new mongoose.Types.ObjectId(String(value));
}

function getClientIp(request) {
  const xForwardedFor = request.headers.get("x-forwarded-for");
  if (xForwardedFor) {
    return xForwardedFor.split(",")[0].trim();
  }

  const xRealIp = request.headers.get("x-real-ip");
  if (xRealIp) {
    return xRealIp.trim();
  }

  return "unknown";
}

function checkAndApplyRateLimit({ ip, productId, email }) {
  const key = `${ip}|${productId}|${email}`;
  const now = Date.now();
  const bucket = globalState.__reviewRateLimitStore;
  const existing = bucket.get(key) || [];
  const recent = existing.filter((timestamp) => now - timestamp <= RATE_LIMIT_WINDOW_MS);

  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    return false;
  }

  recent.push(now);
  bucket.set(key, recent);

  if (bucket.size > 5000) {
    for (const [bucketKey, timestamps] of bucket.entries()) {
      const fresh = timestamps.filter((timestamp) => now - timestamp <= RATE_LIMIT_WINDOW_MS);
      if (fresh.length === 0) {
        bucket.delete(bucketKey);
      } else {
        bucket.set(bucketKey, fresh);
      }
    }
  }

  return true;
}

async function uploadMedia(files, options) {
  const uploaded = [];

  for (const file of files) {
    if (!file || typeof file.arrayBuffer !== "function") {
      continue;
    }

    const mimeType = String(file.type || "").toLowerCase();
    if (!options.allowedTypes.has(mimeType)) {
      throw new Error(options.invalidTypeMessage);
    }

    const size = Number(file.size) || 0;
    if (size < 1 || size > options.maxSize) {
      throw new Error(options.sizeMessage);
    }

    const arrayBuffer = await file.arrayBuffer();
    const result = await uploadBufferToS3({
      buffer: Buffer.from(arrayBuffer),
      contentType: mimeType,
      fileName: file.name || options.fallbackName,
      folder: options.folder,
    });

    uploaded.push({
      url: result.url,
      key: result.key,
      fileName: String(file.name || options.fallbackName),
      contentType: mimeType,
      sizeBytes: size,
      width: 0,
      height: 0,
    });
  }

  return uploaded;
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

function mapReviewForPublic(review) {
  return {
    id: String(review?._id || ""),
    name: normalizeText(review?.name) || "Customer",
    createdAt: review?.createdAt || null,
    verifiedPurchase: Boolean(review?.verifiedPurchase),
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
  };
}

function buildRatingRange(starValue) {
  const star = Number.parseInt(String(starValue || ""), 10);
  if (!Number.isFinite(star) || star < 1 || star > 5) {
    return null;
  }

  if (star === 5) {
    return { $gte: 4.5, $lte: 5 };
  }

  const lower = Math.max(1, star - 0.5);
  const upper = Math.min(5, star + 0.49);
  return { $gte: lower, $lte: upper };
}

export async function GET(request) {
  try {
    const productId = normalizeText(request.nextUrl.searchParams.get("productId"));
    const objectId = toObjectId(productId);

    if (!objectId) {
      return NextResponse.json(
        { success: false, message: "Valid productId is required." },
        { status: 400 },
      );
    }

    const page = parsePositiveInt(request.nextUrl.searchParams.get("page"), 1);
    const limit = parsePositiveInt(request.nextUrl.searchParams.get("limit"), DEFAULT_LIMIT, MAX_LIMIT);
    const sortKey = normalizeText(request.nextUrl.searchParams.get("sort")).toLowerCase() || "recent";
    const withPhotos = normalizeText(request.nextUrl.searchParams.get("withPhotos")).toLowerCase() === "true";
    const withVideos = normalizeText(request.nextUrl.searchParams.get("withVideos")).toLowerCase() === "true";
    const ratingFilter = buildRatingRange(request.nextUrl.searchParams.get("rating"));

    await connectToDatabase();

    const baseFilter = {
      productId: objectId,
      status: "approved",
    };

    const listFilter = { ...baseFilter };
    if (withPhotos) {
      listFilter["images.0"] = { $exists: true };
    }
    if (withVideos) {
      listFilter["videos.0"] = { $exists: true };
    }
    if (ratingFilter) {
      listFilter.averageRating = ratingFilter;
    }

    const sort = SORT_MAP[sortKey] || SORT_MAP.recent;
    const skip = (page - 1) * limit;

    const [summary, totalCount, rows, mediaRows] = await Promise.all([
      getReviewSummaryForProduct(objectId),
      Review.countDocuments(listFilter),
      Review.find(listFilter).sort(sort).skip(skip).limit(limit).lean(),
      Review.find({
        ...baseFilter,
        $or: [{ "images.0": { $exists: true } }, { "videos.0": { $exists: true } }],
      })
        .sort({ createdAt: -1 })
        .limit(24)
        .select("images videos")
        .lean(),
    ]);

    const gallery = [];
    for (const row of mediaRows) {
      const images = normalizeReviewMedia(row?.images).map((item) => ({ ...item, type: "image" }));
      const videos = normalizeReviewMedia(row?.videos).map((item) => ({ ...item, type: "video" }));
      for (const item of [...images, ...videos]) {
        gallery.push(item);
        if (gallery.length >= 8) {
          break;
        }
      }
      if (gallery.length >= 8) {
        break;
      }
    }

    return NextResponse.json({
      success: true,
      summary,
      reviews: rows.map(mapReviewForPublic),
      gallery,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: totalCount > 0 ? Math.ceil(totalCount / limit) : 0,
        hasMore: skip + rows.length < totalCount,
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to load reviews." },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  try {
    const contentType = request.headers.get("content-type") || "";
    if (!contentType.toLowerCase().includes("multipart/form-data")) {
      return NextResponse.json(
        { success: false, message: "Use multipart form data for review submission." },
        { status: 400 },
      );
    }

    const formData = await request.formData();

    const productId = normalizeText(formData.get("productId"));
    const name = normalizeText(formData.get("name"));
    const email = normalizeText(formData.get("email")).toLowerCase();
    const comment = normalizeMultilineText(formData.get("comment")).slice(0, MAX_COMMENT_LENGTH);
    const experienceText = normalizeMultilineText(formData.get("experienceText")).slice(0, 1000);
    const valueForMoneyText = normalizeMultilineText(formData.get("valueForMoneyText")).slice(0, 1000);
    const consentRaw = normalizeText(formData.get("consent")).toLowerCase();
    const consent = ["true", "1", "yes", "on"].includes(consentRaw);
    const recaptchaToken = normalizeText(formData.get("recaptchaToken") || formData.get("captchaToken"));

    const ratingProductQuality = parseRating(formData.get("ratingProductQuality"));
    const ratingService = parseRating(formData.get("ratingService"));
    const ratingDelivery = parseRating(formData.get("ratingDelivery"));
    const ratingSupport = parseRating(formData.get("ratingSupport"));
    const ratingCondition = parseOptionalRating(formData.get("ratingCondition"));
    const ratingPerformance = parseOptionalRating(formData.get("ratingPerformance"));
    const ratingBattery = parseOptionalRating(formData.get("ratingBattery"));

    const objectId = toObjectId(productId);
    if (!objectId) {
      return NextResponse.json(
        { success: false, message: "Valid productId is required." },
        { status: 400 },
      );
    }

    if (!name || name.length > MAX_NAME_LENGTH) {
      return NextResponse.json(
        { success: false, message: `Name is required (max ${MAX_NAME_LENGTH} characters).` },
        { status: 400 },
      );
    }

    if (!email || !isValidEmail(email)) {
      return NextResponse.json(
        { success: false, message: "Valid email is required." },
        { status: 400 },
      );
    }

    if (!ratingProductQuality || !ratingService || !ratingDelivery || !ratingSupport) {
      return NextResponse.json(
        { success: false, message: "All rating categories are required (1-5 stars)." },
        { status: 400 },
      );
    }

    if (!consent) {
      return NextResponse.json(
        { success: false, message: "Please confirm that the review is based on your purchase." },
        { status: 400 },
      );
    }

    const imageFiles = formData
      .getAll("images")
      .filter((item) => item && typeof item === "object" && typeof item.arrayBuffer === "function");
    const videoFiles = formData
      .getAll("videos")
      .filter((item) => item && typeof item === "object" && typeof item.arrayBuffer === "function");

    if (imageFiles.length > MAX_IMAGE_COUNT) {
      return NextResponse.json(
        { success: false, message: `Maximum ${MAX_IMAGE_COUNT} images are allowed.` },
        { status: 400 },
      );
    }

    if (videoFiles.length > MAX_VIDEO_COUNT) {
      return NextResponse.json(
        { success: false, message: `Maximum ${MAX_VIDEO_COUNT} video is allowed.` },
        { status: 400 },
      );
    }

    const clientIp = getClientIp(request);
    const isAllowed = checkAndApplyRateLimit({ ip: clientIp, productId, email });
    if (!isAllowed) {
      return NextResponse.json(
        { success: false, message: "Too many submissions. Please try again later." },
        { status: 429 },
      );
    }

    const captchaError = await verifyRecaptchaToken({
      request,
      token: recaptchaToken,
      action: "review_submit",
    });
    if (captchaError) {
      return captchaError;
    }

    await connectToDatabase();

    const product = await Product.findOne({ _id: objectId, isDeleted: false }).select("_id title slug").lean();
    if (!product) {
      return NextResponse.json(
        { success: false, message: "Product not found." },
        { status: 404 },
      );
    }

    const duplicate = await Review.exists({ productId: objectId, email });
    if (duplicate) {
      return NextResponse.json(
        {
          success: false,
          message: "A review from this email already exists for this product.",
        },
        { status: 409 },
      );
    }

    const [images, videos] = await Promise.all([
      uploadMedia(imageFiles, {
        allowedTypes: IMAGE_MIME_TYPES,
        maxSize: MAX_IMAGE_SIZE,
        invalidTypeMessage: "Only JPG, PNG or WEBP images are allowed.",
        sizeMessage: "Each image must be 8MB or less.",
        fallbackName: "review-image.jpg",
        folder: "reviews/images",
      }),
      uploadMedia(videoFiles, {
        allowedTypes: VIDEO_MIME_TYPES,
        maxSize: MAX_VIDEO_SIZE,
        invalidTypeMessage: "Only MP4, WEBM or MOV videos are allowed.",
        sizeMessage: "Video must be 20MB or less.",
        fallbackName: "review-video.mp4",
        folder: "reviews/videos",
      }),
    ]);

    const created = await Review.create({
      productId: objectId,
      name,
      email,
      ratingProductQuality,
      ratingService,
      ratingDelivery,
      ratingSupport,
      ratingCondition: ratingCondition || ratingProductQuality,
      ratingPerformance: ratingPerformance || ratingService,
      ratingBattery: ratingBattery || ratingDelivery,
      experienceText,
      valueForMoneyText,
      comment,
      images,
      videos,
      status: "pending",
      consent,
      verifiedPurchase: false,
      source: {
        platform: "manual",
      },
    });

    notifyAdminsForNewReview({ product, review: created }).catch(() => {
      // Review creation should not fail when notification fails.
    });

    const reviewFormConfig = await getFormConfigurationByKey("product-review-form");

    return NextResponse.json({
      success: true,
      message:
        normalizeText(reviewFormConfig?.successMessage) ||
        "Thank you! Your review will be published after admin approval.",
    });
  } catch (error) {
    if (error?.code === 11000) {
      return NextResponse.json(
        {
          success: false,
          message: "A review from this email already exists for this product.",
        },
        { status: 409 },
      );
    }

    return NextResponse.json(
      { success: false, message: error?.message || "Failed to submit review." },
      { status: 500 },
    );
  }
}

