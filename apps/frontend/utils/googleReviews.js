import crypto from "crypto";
import { promises as fs } from "fs";
import path from "path";
import GoogleReview from "@/models/GoogleReview";
import Settings from "@/models/Settings";
import { DEFAULT_SHARED_MODULE_SETTINGS } from "@/config/shared-modules-defaults";
import { toPublicSharedModulesSettings } from "@/utils/sharedModulesPayload";

const GOOGLE_CACHE_FILE = path.resolve(process.cwd(), "content", "google-reviews-cache.json");
const DEFAULT_LIMIT = 8;
const MAX_LIMIT = 50;
const DEFAULT_SYNC_INTERVAL_HOURS = 12;
const GOOGLE_PLACE_FIELD_MASK = [
  "id",
  "displayName",
  "googleMapsUri",
  "rating",
  "userRatingCount",
  "reviews",
].join(",");

/**
 * Fallback shown when no Google Reviews data is available.
 *
 * `ratingScore` and `ratingNumber` used to be hardcoded here as "4.7" / "171".
 * That figure matched none of the three real listings (Noida 4.6, Bangalore 4.9,
 * Gurgaon 4.8) and no real review count, so it was a fabricated rating sitting
 * in an object components already consume — one line of UI away from being
 * published. Nothing rendered it, but the risk was structural, so both fields
 * are gone. A rating must come from a real listing or not exist.
 *
 * Do not reintroduce a default rating here. If a rating needs displaying, read
 * it from config/gbp-listings.js, which carries verified per-listing figures
 * with a lastVerified date and a build-time staleness warning.
 *
 * `name` is a plain brand fallback — it previously read "Laptopex- Certified
 * Refurbished Laptop Provider", a fourth business name matching no listing.
 */
export const FALLBACK_PAGE_DETAILS = {
  name: "LaptopEx",
  writeReviewUrl:
    "https://www.google.com/maps/place//data=!4m3!3m2!1s0x390d1962f4fe40c1:0x7043d83b9ba3b948!12e1",
  avatarUrl:
    "https://lh5.googleusercontent.com/p/AF1QipPkysqOBQigW_4cIdOY-s0Ax4HP4WGlPTZAB110=w900-h900-k-no-p",
};

export const FALLBACK_REVIEWS = [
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

let autoSyncPromise = null;

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeUrl(value) {
  const text = normalizeText(value);
  if (!text) {
    return "";
  }
  if (/^https?:\/\//i.test(text)) {
    return text;
  }
  return "";
}

function normalizeBoolean(value, fallback = false) {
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

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clampNumber(value, fallback, min, max) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, parsed));
}

function clampRating(value) {
  return clampNumber(Math.round(toNumber(value, 5)), 5, 1, 5);
}

function getUnixTimestamp(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return 0;
  }
  return Math.max(0, Math.floor(date.getTime() / 1000));
}

function getSafeLimit(value) {
  return clampNumber(value, DEFAULT_LIMIT, 1, MAX_LIMIT);
}

function normalizePlacement(value) {
  const normalized = normalizeText(value).toLowerCase();
  if (normalized === "home") {
    return "home";
  }
  if (normalized === "reviews-page" || normalized === "reviews_page" || normalized === "reviews") {
    return "reviews-page";
  }
  if (normalized === "corporates" || normalized === "corporate") {
    return "corporates";
  }
  return "home";
}

export function buildRelativeTime(unixTimestamp) {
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
    id: normalizeText(item?.id) || `cached-${index}`,
    name: normalizeText(item?.name) || "LaptopEx Customer",
    imageUrl: normalizeUrl(item?.imageUrl),
    timestamp: Math.max(0, Math.floor(toNumber(item?.timestamp, 0))),
    rating: clampRating(item?.rating),
    text: normalizeText(item?.text),
  };
}

export async function readCachedGoogleReviews() {
  try {
    const raw = await fs.readFile(GOOGLE_CACHE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    const reviews = Array.isArray(parsed?.reviews)
      ? parsed.reviews.map(normalizeCachedReview).filter((item) => item.text)
      : [];

    return {
      source: normalizeText(parsed?.source) || "local-cache",
      pageDetails:
        parsed?.pageDetails && typeof parsed.pageDetails === "object"
          ? { ...FALLBACK_PAGE_DETAILS, ...parsed.pageDetails }
          : FALLBACK_PAGE_DETAILS,
      reviews: reviews.length > 0 ? reviews : FALLBACK_REVIEWS,
    };
  } catch {
    return {
      source: "fallback",
      pageDetails: FALLBACK_PAGE_DETAILS,
      reviews: FALLBACK_REVIEWS,
    };
  }
}

function buildReviewSourceId({
  placeId = "",
  reviewerName = "",
  text = "",
  publishedAt = "",
  fallbackId = "",
}) {
  const explicitId = normalizeText(fallbackId);
  if (explicitId) {
    return explicitId;
  }

  const hash = crypto
    .createHash("sha1")
    .update([placeId, reviewerName, text, publishedAt].join("|"), "utf8")
    .digest("hex");

  return `google:${normalizeText(placeId) || "place"}:${hash}`;
}

function normalizePublishedDate(value) {
  const text = normalizeText(value);
  if (!text) {
    return null;
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed;
}

function normalizeDisplayName(value) {
  if (value && typeof value === "object") {
    return normalizeText(value?.text);
  }
  return normalizeText(value);
}

function normalizeGoogleApiReview(review, placeId, defaultMapsUri, index = 0) {
  const reviewerName = normalizeText(review?.authorAttribution?.displayName) || "LaptopEx Customer";
  const text =
    normalizeDisplayName(review?.originalText) ||
    normalizeDisplayName(review?.text) ||
    normalizeText(review?.text);
  const publishedAt = normalizePublishedDate(review?.publishTime);
  const publishedAtIso = publishedAt ? publishedAt.toISOString() : "";
  const sourceId = buildReviewSourceId({
    placeId,
    reviewerName,
    text,
    publishedAt: publishedAtIso,
    fallbackId: normalizeText(review?.name) || `google-${placeId}-${index}`,
  });

  return {
    sourceId,
    sourceType: "google_places_api",
    reviewerName,
    reviewerPhotoUrl: normalizeUrl(review?.authorAttribution?.photoUri),
    reviewerProfileUrl: normalizeUrl(review?.authorAttribution?.uri),
    rating: clampRating(review?.rating),
    text,
    publishedAt,
    sortTimestamp: publishedAt ? getUnixTimestamp(publishedAt) : 0,
    relativeTimeDescription:
      normalizeText(review?.relativePublishTimeDescription) ||
      buildRelativeTime(publishedAt ? getUnixTimestamp(publishedAt) : 0),
    googleMapsUri: normalizeUrl(review?.googleMapsUri) || normalizeUrl(defaultMapsUri),
    rawPayload: review && typeof review === "object" ? review : {},
  };
}

export function normalizeGoogleReviewDoc(doc) {
  const timestamp =
    Math.max(0, Number(doc?.sortTimestamp) || 0) ||
    getUnixTimestamp(doc?.publishedAt) ||
    getUnixTimestamp(doc?.createdAt);

  return {
    id: doc?._id?.toString?.() || normalizeText(doc?.sourceId),
    sourceId: normalizeText(doc?.sourceId),
    name: normalizeText(doc?.reviewerName) || "LaptopEx Customer",
    imageUrl: normalizeUrl(doc?.reviewerPhotoUrl),
    profileUrl: normalizeUrl(doc?.reviewerProfileUrl),
    timestamp,
    rating: clampRating(doc?.rating),
    text: normalizeText(doc?.text),
    relativeTime:
      normalizeText(doc?.relativeTimeDescription) || buildRelativeTime(timestamp),
    isApproved: normalizeBoolean(doc?.isApproved, true),
    showOnHome: normalizeBoolean(doc?.showOnHome, false),
    showOnReviewsPage: normalizeBoolean(doc?.showOnReviewsPage, true),
    showOnCorporates: normalizeBoolean(doc?.showOnCorporates, false),
    displayOrder: clampNumber(doc?.displayOrder, 9999, 0, 99999),
    googleMapsUri: normalizeUrl(doc?.googleMapsUri),
    publishedAt: doc?.publishedAt ? new Date(doc.publishedAt).toISOString() : "",
    lastSyncedAt: doc?.lastSyncedAt ? new Date(doc.lastSyncedAt).toISOString() : "",
    sourceType: normalizeText(doc?.sourceType || doc?.syncSource),
  };
}

function buildSeedReviewPayload(review, index = 0) {
  const timestamp = Math.max(0, Math.floor(toNumber(review?.timestamp, 0)));
  const publishedAt = timestamp > 0 ? new Date(timestamp * 1000) : null;
  return {
    sourceId: `cache:${normalizeText(review?.id) || `review-${index}`}`,
    sourceType: "local_cache",
    reviewerName: normalizeText(review?.name) || "LaptopEx Customer",
    reviewerPhotoUrl: normalizeUrl(review?.imageUrl),
    reviewerProfileUrl: "",
    rating: clampRating(review?.rating),
    text: normalizeText(review?.text),
    publishedAt,
    sortTimestamp: timestamp,
    relativeTimeDescription: buildRelativeTime(timestamp),
    googleMapsUri: normalizeUrl(FALLBACK_PAGE_DETAILS.writeReviewUrl),
    isApproved: true,
    showOnHome: index < 4,
    showOnReviewsPage: true,
    showOnCorporates: index < 3,
    displayOrder: index + 1,
    syncSource: "local_cache",
    lastSyncedAt: new Date(),
    rawPayload: review && typeof review === "object" ? review : {},
  };
}

export async function ensureGoogleReviewsSeeded() {
  const count = await GoogleReview.countDocuments({});
  if (count > 0) {
    return { seeded: false, count };
  }

  const cached = await readCachedGoogleReviews();
  const docs = (Array.isArray(cached?.reviews) ? cached.reviews : [])
    .map((review, index) => buildSeedReviewPayload(review, index))
    .filter((item) => item.text);

  if (docs.length === 0) {
    return { seeded: false, count: 0 };
  }

  try {
    await GoogleReview.insertMany(docs, { ordered: false });
    return { seeded: true, count: docs.length };
  } catch {
    const latestCount = await GoogleReview.countDocuments({});
    return { seeded: latestCount > 0, count: latestCount };
  }
}

export function toAdminGoogleReviewsSettings(settingsDoc) {
  const shared = toPublicSharedModulesSettings(settingsDoc);
  return {
    googleReviewsLogoUrl:
      shared?.googleReviewsLogoUrl || DEFAULT_SHARED_MODULE_SETTINGS.googleReviewsLogoUrl,
    googleReviewsSubtitle:
      shared?.googleReviewsSubtitle || DEFAULT_SHARED_MODULE_SETTINGS.googleReviewsSubtitle,
    googleReviewsWriteReviewUrl: shared?.googleReviewsWriteReviewUrl || "",
    googleReviewsPlaceId: normalizeText(settingsDoc?.googleReviewsPlaceId),
    googleReviewsApiKey: normalizeText(settingsDoc?.googleReviewsApiKey),
    googleReviewsAutoSyncEnabled: settingsDoc?.googleReviewsAutoSyncEnabled !== false,
    googleReviewsSyncIntervalHours: clampNumber(
      settingsDoc?.googleReviewsSyncIntervalHours,
      DEFAULT_SYNC_INTERVAL_HOURS,
      1,
      168,
    ),
    googleReviewsLastSyncedAt: settingsDoc?.googleReviewsLastSyncedAt
      ? new Date(settingsDoc.googleReviewsLastSyncedAt).toISOString()
      : "",
    googleReviewsLastSyncStatus: normalizeText(settingsDoc?.googleReviewsLastSyncStatus),
    googleReviewsLastSyncMessage: normalizeText(settingsDoc?.googleReviewsLastSyncMessage),
    googleReviewsPageName:
      normalizeText(settingsDoc?.googleReviewsPageName) || FALLBACK_PAGE_DETAILS.name,
    googleReviewsPageMapsUrl:
      normalizeUrl(settingsDoc?.googleReviewsPageMapsUrl) || FALLBACK_PAGE_DETAILS.writeReviewUrl,
    googleReviewsPageRatingScore:
      // No fallback rating — an unset admin field stays empty rather than
      // inheriting an invented figure.
      normalizeText(settingsDoc?.googleReviewsPageRatingScore),
    googleReviewsPageRatingCount:
      normalizeText(settingsDoc?.googleReviewsPageRatingCount),
  };
}

export function buildGoogleReviewsSettingsPayload(body = {}) {
  const googleReviewsLogoUrl = normalizeUrl(body?.googleReviewsLogoUrl);
  const googleReviewsSubtitle = normalizeText(body?.googleReviewsSubtitle);
  const googleReviewsWriteReviewUrl = normalizeUrl(body?.googleReviewsWriteReviewUrl);
  const googleReviewsPlaceId = normalizeText(body?.googleReviewsPlaceId);
  const googleReviewsApiKey = normalizeText(body?.googleReviewsApiKey);
  const googleReviewsAutoSyncEnabled = normalizeBoolean(body?.googleReviewsAutoSyncEnabled, true);
  const googleReviewsSyncIntervalHours = clampNumber(
    body?.googleReviewsSyncIntervalHours,
    DEFAULT_SYNC_INTERVAL_HOURS,
    1,
    168,
  );

  if (!googleReviewsLogoUrl) {
    return { error: "Google reviews logo URL is required." };
  }
  if (!googleReviewsSubtitle) {
    return { error: "Google reviews subtitle is required." };
  }
  if ((googleReviewsPlaceId && !googleReviewsApiKey) || (!googleReviewsPlaceId && googleReviewsApiKey)) {
    return { error: "Google Place ID and Google API key must be entered together." };
  }

  return {
    value: {
      sharedGoogleReviewsLogoUrl: googleReviewsLogoUrl,
      sharedGoogleReviewsSubtitle: googleReviewsSubtitle,
      sharedGoogleReviewsWriteReviewUrl: googleReviewsWriteReviewUrl,
      googleReviewsPlaceId,
      googleReviewsApiKey,
      googleReviewsAutoSyncEnabled,
      googleReviewsSyncIntervalHours,
    },
  };
}

async function fetchGooglePlaceReviews({ placeId, apiKey }) {
  const endpoint = `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=en&regionCode=IN`;
  const response = await fetch(endpoint, {
    method: "GET",
    headers: {
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": GOOGLE_PLACE_FIELD_MASK,
    },
    cache: "no-store",
  });
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      normalizeText(payload?.error?.message) || "Failed to fetch Google reviews from Places API.",
    );
  }

  return payload;
}

export async function syncGoogleReviewsFromGoogle({ settingsDoc, force = false } = {}) {
  const settings = settingsDoc || (await Settings.findOne({}).sort({ updatedAt: -1 }).lean());
  const config = toAdminGoogleReviewsSettings(settings);
  if (!config.googleReviewsPlaceId || !config.googleReviewsApiKey) {
    return {
      success: false,
      synced: false,
      message: "Google Place ID and API key are required to sync reviews.",
      totalSynced: 0,
    };
  }

  const lastSyncedAt = config.googleReviewsLastSyncedAt
    ? new Date(config.googleReviewsLastSyncedAt)
    : null;
  const intervalMs = clampNumber(
    config.googleReviewsSyncIntervalHours,
    DEFAULT_SYNC_INTERVAL_HOURS,
    1,
    168,
  ) * 60 * 60 * 1000;

  if (
    !force &&
    lastSyncedAt instanceof Date &&
    !Number.isNaN(lastSyncedAt.getTime()) &&
    Date.now() - lastSyncedAt.getTime() < intervalMs
  ) {
    return {
      success: true,
      synced: false,
      message: "Google reviews are already up to date.",
      totalSynced: await GoogleReview.countDocuments({}),
    };
  }

  const apiPayload = await fetchGooglePlaceReviews({
    placeId: config.googleReviewsPlaceId,
    apiKey: config.googleReviewsApiKey,
  });
  const mapsUri = normalizeUrl(apiPayload?.googleMapsUri) || config.googleReviewsPageMapsUrl;
  const reviews = Array.isArray(apiPayload?.reviews) ? apiPayload.reviews : [];
  const existingDocs = await GoogleReview.find({}).lean();
  const existingBySourceId = new Map(
    existingDocs.map((doc) => [normalizeText(doc?.sourceId), doc]),
  );
  const isInitialImport = existingDocs.length === 0;

  const normalizedReviews = reviews
    .map((review, index) =>
      normalizeGoogleApiReview(review, config.googleReviewsPlaceId, mapsUri, index),
    )
    .filter((item) => item.text);

  for (const [index, review] of normalizedReviews.entries()) {
    const existing = existingBySourceId.get(review.sourceId);
    const defaultDisplayOrder = isInitialImport ? index + 1 : 500 + index;

    await GoogleReview.findOneAndUpdate(
      { sourceId: review.sourceId },
      {
        $set: {
          sourceType: review.sourceType,
          reviewerName: review.reviewerName,
          reviewerPhotoUrl: review.reviewerPhotoUrl,
          reviewerProfileUrl: review.reviewerProfileUrl,
          rating: review.rating,
          text: review.text,
          publishedAt: review.publishedAt,
          sortTimestamp: review.sortTimestamp,
          relativeTimeDescription: review.relativeTimeDescription,
          googleMapsUri: review.googleMapsUri,
          syncSource: "google_places_api",
          lastSyncedAt: new Date(),
          rawPayload: review.rawPayload,
          isApproved: existing ? existing.isApproved !== false : true,
          showOnHome: existing ? Boolean(existing.showOnHome) : index < 4,
          showOnReviewsPage: existing ? existing.showOnReviewsPage !== false : true,
          showOnCorporates: existing ? Boolean(existing.showOnCorporates) : index < 3,
          displayOrder: clampNumber(existing?.displayOrder, defaultDisplayOrder, 0, 99999),
        },
      },
      { upsert: true, setDefaultsOnInsert: true },
    );
  }

  const pageName = normalizeDisplayName(apiPayload?.displayName) || config.googleReviewsPageName;
  const pageRatingScore = String(toNumber(apiPayload?.rating, toNumber(config.googleReviewsPageRatingScore, 0)) || "");
  const pageRatingCount = String(
    Math.max(0, Math.floor(toNumber(apiPayload?.userRatingCount, toNumber(config.googleReviewsPageRatingCount, 0)))),
  );
  const syncTime = new Date();
  const message = normalizedReviews.length > 0
    ? `Synced ${normalizedReviews.length} Google review${normalizedReviews.length > 1 ? "s" : ""}.`
    : "Sync completed but Google did not return review items.";

  await Settings.findOneAndUpdate(
    {},
    {
      $set: {
        googleReviewsLastSyncedAt: syncTime,
        googleReviewsLastSyncStatus: normalizedReviews.length > 0 ? "success" : "empty",
        googleReviewsLastSyncMessage: message,
        googleReviewsPageName: pageName,
        googleReviewsPageMapsUrl: mapsUri,
        googleReviewsPageRatingScore: pageRatingScore,
        googleReviewsPageRatingCount: pageRatingCount,
      },
    },
    { upsert: true, setDefaultsOnInsert: true },
  );

  return {
    success: true,
    synced: true,
    message,
    totalSynced: normalizedReviews.length,
    pageDetails: {
      name: pageName,
      ratingScore: pageRatingScore,
      ratingNumber: pageRatingCount,
      writeReviewUrl: mapsUri,
      avatarUrl: FALLBACK_PAGE_DETAILS.avatarUrl,
    },
  };
}

async function markGoogleReviewSyncFailure(message) {
  await Settings.findOneAndUpdate(
    {},
    {
      $set: {
        googleReviewsLastSyncStatus: "failed",
        googleReviewsLastSyncMessage: normalizeText(message),
      },
    },
    { upsert: true, setDefaultsOnInsert: true },
  );
}

export async function ensureGoogleReviewsAutoSync(settingsDoc) {
  const settings = settingsDoc || (await Settings.findOne({}).sort({ updatedAt: -1 }).lean());
  const config = toAdminGoogleReviewsSettings(settings);

  if (!config.googleReviewsAutoSyncEnabled || !config.googleReviewsPlaceId || !config.googleReviewsApiKey) {
    return { success: false, synced: false, message: "Auto sync disabled or credentials missing." };
  }

  if (!autoSyncPromise) {
    autoSyncPromise = syncGoogleReviewsFromGoogle({ settingsDoc: settings, force: false })
      .catch(async (error) => {
        await markGoogleReviewSyncFailure(error?.message || "Failed to auto sync Google reviews.");
        return {
          success: false,
          synced: false,
          message: error?.message || "Failed to auto sync Google reviews.",
        };
      })
      .finally(() => {
        autoSyncPromise = null;
      });
  }

  return autoSyncPromise;
}

function buildPageDetailsFromSettings(settingsDoc, fallbackPageDetails) {
  const config = toAdminGoogleReviewsSettings(settingsDoc);
  return {
    ...fallbackPageDetails,
    name: config.googleReviewsPageName || fallbackPageDetails.name,
    // Rating fields are OMITTED unless a real value exists — from the admin
    // settings, or from the live Places sync upstream. Absent means absent;
    // there is deliberately no default to fall back on.
    ...(config.googleReviewsPageRatingScore
      ? { ratingScore: config.googleReviewsPageRatingScore }
      : {}),
    ...(config.googleReviewsPageRatingCount
      ? { ratingNumber: config.googleReviewsPageRatingCount }
      : {}),
    writeReviewUrl: config.googleReviewsPageMapsUrl || fallbackPageDetails.writeReviewUrl,
  };
}

function placementFilter(placement) {
  if (placement === "home") {
    return { showOnHome: true };
  }
  if (placement === "corporates") {
    return { showOnCorporates: true };
  }
  return { showOnReviewsPage: true };
}

export async function getGoogleReviewsForPlacement({
  placement = "home",
  limit = DEFAULT_LIMIT,
  settingsDoc = null,
} = {}) {
  const normalizedPlacement = normalizePlacement(placement);
  const safeLimit = getSafeLimit(limit);
  const cached = await readCachedGoogleReviews();
  const pageDetails = buildPageDetailsFromSettings(settingsDoc, cached.pageDetails);

  const query = {
    isApproved: true,
    ...placementFilter(normalizedPlacement),
  };

  const docs = await GoogleReview.find(query)
    .sort({ displayOrder: 1, publishedAt: -1, createdAt: -1 })
    .limit(safeLimit)
    .lean();
  const overallCount = await GoogleReview.countDocuments({});

  if (docs.length > 0) {
    const totalCount = await GoogleReview.countDocuments(query);
    return {
      source: "database",
      pageDetails,
      reviews: docs.map((doc) => normalizeGoogleReviewDoc(doc)),
      totalCount,
    };
  }

  if (overallCount > 0) {
    return {
      source: "database",
      pageDetails,
      reviews: [],
      totalCount: 0,
    };
  }

  const fallbackDocs = cached.reviews
    .slice(
      0,
      normalizedPlacement === "corporates" ? Math.min(3, safeLimit) : safeLimit,
    )
    .map((review) => ({
      ...review,
      relativeTime: buildRelativeTime(Number(review.timestamp)),
    }));

  return {
    source: cached.source || "fallback",
    pageDetails,
    reviews: fallbackDocs,
    totalCount: cached.reviews.length,
  };
}

export async function listAdminGoogleReviews() {
  const docs = await GoogleReview.find({})
    .sort({ displayOrder: 1, publishedAt: -1, createdAt: -1 })
    .lean();

  return docs.map((doc) => normalizeGoogleReviewDoc(doc));
}

export function buildGoogleReviewsStats(reviews = []) {
  const rows = Array.isArray(reviews) ? reviews : [];
  return {
    total: rows.length,
    approved: rows.filter((item) => item.isApproved).length,
    homeVisible: rows.filter((item) => item.isApproved && item.showOnHome).length,
    reviewsPageVisible: rows.filter((item) => item.isApproved && item.showOnReviewsPage).length,
    corporatesVisible: rows.filter((item) => item.isApproved && item.showOnCorporates).length,
  };
}
