import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { DEFAULT_SHARED_MODULE_SETTINGS } from "@/config/shared-modules-defaults";
import { toPublicSharedModulesSettings } from "@/utils/sharedModulesPayload";
import {
  FALLBACK_PAGE_DETAILS,
  ensureGoogleReviewsAutoSync,
  ensureGoogleReviewsSeeded,
  getGoogleReviewsForPlacement,
  readCachedGoogleReviews,
  buildRelativeTime,
} from "@/utils/googleReviews";

const DEFAULT_LIMIT = 8;
const MAX_LIMIT = 50;

function getSafeLimit(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_LIMIT;
  }
  return Math.min(Math.floor(parsed), MAX_LIMIT);
}

function normalizePlacement(value) {
  const normalized = String(value || "").trim().toLowerCase();
  if (normalized === "corporates" || normalized === "corporate") {
    return "corporates";
  }
  if (normalized === "reviews-page" || normalized === "reviews_page" || normalized === "reviews") {
    return "reviews-page";
  }
  return "home";
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const limit = getSafeLimit(searchParams.get("limit"));
  const placement = normalizePlacement(searchParams.get("placement"));

  try {
    await connectToDatabase();
    await ensureGoogleReviewsSeeded();
    const settingsDoc = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();
    await ensureGoogleReviewsAutoSync(settingsDoc).catch(() => {});

    const sharedSettings = toPublicSharedModulesSettings(settingsDoc);
    const payload = await getGoogleReviewsForPlacement({
      placement,
      limit,
      settingsDoc,
    });

    return NextResponse.json({
      success: true,
      source: payload?.source || "database",
      pageDetails: {
        ...(payload?.pageDetails || FALLBACK_PAGE_DETAILS),
        ...(sharedSettings?.googleReviewsWriteReviewUrl
          ? { writeReviewUrl: sharedSettings.googleReviewsWriteReviewUrl }
          : {}),
      },
      reviewLogoUrl:
        sharedSettings?.googleReviewsLogoUrl || DEFAULT_SHARED_MODULE_SETTINGS.googleReviewsLogoUrl,
      reviewSubtitle:
        sharedSettings?.googleReviewsSubtitle || DEFAULT_SHARED_MODULE_SETTINGS.googleReviewsSubtitle,
      writeReviewUrlOverride: sharedSettings?.googleReviewsWriteReviewUrl || "",
      reviews: Array.isArray(payload?.reviews) ? payload.reviews : [],
      totalCount: Number(payload?.totalCount) || 0,
    });
  } catch {
    const cached = await readCachedGoogleReviews().catch(() => ({
      source: "fallback",
      pageDetails: FALLBACK_PAGE_DETAILS,
      reviews: [],
    }));
    const fallbackLimit = placement === "corporates" ? Math.min(3, limit) : limit;
    const fallbackReviews = (Array.isArray(cached?.reviews) ? cached.reviews : [])
      .slice(0, fallbackLimit)
      .map((review) => ({
        ...review,
        relativeTime: buildRelativeTime(Number(review?.timestamp) || 0),
      }));

    return NextResponse.json({
      success: true,
      source: cached?.source || "fallback",
      pageDetails: cached?.pageDetails || FALLBACK_PAGE_DETAILS,
      reviewLogoUrl: DEFAULT_SHARED_MODULE_SETTINGS.googleReviewsLogoUrl,
      reviewSubtitle: DEFAULT_SHARED_MODULE_SETTINGS.googleReviewsSubtitle,
      writeReviewUrlOverride: "",
      reviews: fallbackReviews,
      totalCount: Array.isArray(cached?.reviews) ? cached.reviews.length : 0,
    });
  }
}
