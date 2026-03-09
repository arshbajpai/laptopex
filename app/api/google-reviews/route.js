import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { toPublicSharedModulesSettings } from "@/utils/sharedModulesPayload";
import { DEFAULT_SHARED_MODULE_SETTINGS } from "@/config/shared-modules-defaults";

const DEFAULT_LIMIT = 8;
const MAX_LIMIT = 12;
const GOOGLE_CACHE_FILE = path.resolve(process.cwd(), "content", "google-reviews-cache.json");

const FALLBACK_PAGE_DETAILS = {
  name: "Laptopex- Certified Refurbished Laptop Provider",
  ratingScore: "4.7",
  ratingNumber: "171",
  writeReviewUrl:
    "https://www.google.com/maps/place//data=!4m3!3m2!1s0x390d1962f4fe40c1:0x7043d83b9ba3b948!12e1",
  avatarUrl:
    "https://lh5.googleusercontent.com/p/AF1QipPkysqOBQigW_4cIdOY-s0Ax4HP4WGlPTZAB110=w900-h900-k-no-p",
};

const FALLBACK_REVIEWS = [
  {
    id: "fallback-ajay",
    name: "ajay studies",
    imageUrl: "",
    timestamp: 1704240000,
    rating: 5,
    text: "Excellent services and happy to see that my issue of getting the Bluetooth got resolved in a matter of 5 minutes.",
  },
  {
    id: "fallback-harshit",
    name: "Harshit Singh",
    imageUrl: "",
    timestamp: 1703548800,
    rating: 5,
    text: "I purchased laptop, it's a good product and excellent service. Laptop performance and battery life are very good.",
  },
  {
    id: "fallback-dharamveer",
    name: "Dharamveer Singh",
    imageUrl: "",
    timestamp: 1703462400,
    rating: 5,
    text: "Good quality of service provided by them.",
  },
  {
    id: "fallback-lalita",
    name: "Lalita Kashyap",
    imageUrl: "",
    timestamp: 1703376000,
    rating: 5,
    text: "I bought my first laptop. I am happy to say that I had a very good experience.",
  },
];

function getSafeLimit(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_LIMIT;
  }
  return Math.min(Math.floor(parsed), MAX_LIMIT);
}

function buildRelativeTime(unixTimestamp) {
  if (!Number.isFinite(unixTimestamp) || unixTimestamp <= 0) {
    return "recently";
  }

  const now = Date.now();
  const diffMs = Math.max(now - unixTimestamp * 1000, 0);
  const day = 24 * 60 * 60 * 1000;
  const year = 365 * day;
  const month = 30 * day;
  const week = 7 * day;

  const years = Math.floor(diffMs / year);
  if (years >= 1) {
    return `${years} year${years > 1 ? "s" : ""} ago`;
  }

  const months = Math.floor(diffMs / month);
  if (months >= 1) {
    return `${months} month${months > 1 ? "s" : ""} ago`;
  }

  const weeks = Math.floor(diffMs / week);
  if (weeks >= 1) {
    return `${weeks} week${weeks > 1 ? "s" : ""} ago`;
  }

  const days = Math.floor(diffMs / day);
  if (days >= 1) {
    return `${days} day${days > 1 ? "s" : ""} ago`;
  }

  return "today";
}

function normalizeCachedReview(item, index) {
  return {
    id: String(item?.id || `cached-${index}`),
    name: String(item?.name || "LaptopEx Customer"),
    imageUrl: String(item?.imageUrl || ""),
    timestamp: Number(item?.timestamp) || 0,
    rating: Number(item?.rating) || 5,
    text: String(item?.text || "").trim(),
  };
}

async function readCachedGoogleReviews() {
  try {
    const raw = await fs.readFile(GOOGLE_CACHE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    const reviews = Array.isArray(parsed?.reviews)
      ? parsed.reviews.map(normalizeCachedReview).filter((item) => item.text)
      : [];
    const pageDetails = parsed?.pageDetails && typeof parsed.pageDetails === "object"
      ? {
          ...FALLBACK_PAGE_DETAILS,
          ...parsed.pageDetails,
        }
      : FALLBACK_PAGE_DETAILS;

    if (reviews.length === 0) {
      return {
        source: "fallback",
        pageDetails,
        reviews: FALLBACK_REVIEWS,
      };
    }

    return {
      source: parsed?.source || "local-cache",
      pageDetails,
      reviews,
    };
  } catch {
    return {
      source: "fallback",
      pageDetails: FALLBACK_PAGE_DETAILS,
      reviews: FALLBACK_REVIEWS,
    };
  }
}

async function getSharedModuleSettings() {
  try {
    await connectToDatabase();
    const settingsDoc = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();
    return toPublicSharedModulesSettings(settingsDoc);
  } catch {
    return DEFAULT_SHARED_MODULE_SETTINGS;
  }
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = getSafeLimit(searchParams.get("limit"));
    const sharedSettings = await getSharedModuleSettings();
    const cached = await readCachedGoogleReviews();

    const pageDetails = {
      ...cached.pageDetails,
      ...(sharedSettings?.googleReviewsWriteReviewUrl
        ? { writeReviewUrl: sharedSettings.googleReviewsWriteReviewUrl }
        : {}),
    };

    const payloadReviews = cached.reviews.slice(0, limit).map((review) => ({
      ...review,
      relativeTime: buildRelativeTime(Number(review.timestamp)),
    }));

    return NextResponse.json({
      success: true,
      source: cached.source,
      pageDetails,
      reviewLogoUrl:
        sharedSettings?.googleReviewsLogoUrl || DEFAULT_SHARED_MODULE_SETTINGS.googleReviewsLogoUrl,
      reviewSubtitle:
        sharedSettings?.googleReviewsSubtitle || DEFAULT_SHARED_MODULE_SETTINGS.googleReviewsSubtitle,
      writeReviewUrlOverride: sharedSettings?.googleReviewsWriteReviewUrl || "",
      reviews: payloadReviews,
      totalCount: cached.reviews.length,
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        message: "Unable to load Google reviews.",
        pageDetails: FALLBACK_PAGE_DETAILS,
        reviews: FALLBACK_REVIEWS.map((review) => ({
          ...review,
          relativeTime: buildRelativeTime(Number(review.timestamp)),
        })),
      },
      { status: 500 },
    );
  }
}

