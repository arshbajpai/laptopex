/* eslint-disable no-console */
const fs = require("fs");
const path = require("path");

const CONTENT_DIR = path.resolve(process.cwd(), "content");
const GOOGLE_CACHE_PATH = path.join(CONTENT_DIR, "google-reviews-cache.json");
const INSTAGRAM_CACHE_PATH = path.join(CONTENT_DIR, "instagram-feed-cache.json");

const FALLBACK_GOOGLE_PAGE_DETAILS = {
  name: "Laptopex- Certified Refurbished Laptop Provider",
  ratingScore: "4.7",
  ratingNumber: "171",
  writeReviewUrl:
    "https://www.google.com/maps/place//data=!4m3!3m2!1s0x390d1962f4fe40c1:0x7043d83b9ba3b948!12e1",
  avatarUrl:
    "https://lh5.googleusercontent.com/p/AF1QipPkysqOBQigW_4cIdOY-s0Ax4HP4WGlPTZAB110=w900-h900-k-no-p",
};

const FALLBACK_GOOGLE_REVIEWS = [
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

function ensureContentDir() {
  fs.mkdirSync(CONTENT_DIR, { recursive: true });
}

function readJsonIfExists(filePath) {
  try {
    if (!fs.existsSync(filePath)) {
      return null;
    }
    const raw = fs.readFileSync(filePath, "utf8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function normalizeGoogleReviews(input) {
  const pageDetails = {
    ...FALLBACK_GOOGLE_PAGE_DETAILS,
    ...(input?.pageDetails && typeof input.pageDetails === "object" ? input.pageDetails : {}),
  };

  const reviews = Array.isArray(input?.reviews)
    ? input.reviews
        .map((item, index) => ({
          id: String(item?.id || `review-${index}`),
          name: String(item?.name || "LaptopEx Customer").trim(),
          imageUrl: String(item?.imageUrl || "").trim(),
          timestamp: Number(item?.timestamp) || 0,
          rating: Number(item?.rating) || 5,
          text: String(item?.text || "").trim(),
        }))
        .filter((item) => item.text)
    : [];

  return {
    generatedAt: new Date().toISOString(),
    source: String(input?.source || "local-cache"),
    pageDetails,
    reviews: reviews.length > 0 ? reviews : FALLBACK_GOOGLE_REVIEWS,
  };
}

function normalizeInstagramFeed(input) {
  const items = Array.isArray(input?.items)
    ? input.items
        .map((item, index) => ({
          id: String(item?.id || `ig-${index}`),
          mediaType: String(item?.mediaType || "IMAGE"),
          imageUrl: String(item?.imageUrl || "").trim(),
          permalink: String(item?.permalink || "").trim(),
          caption: String(item?.caption || "").trim(),
          timestamp: String(item?.timestamp || "").trim(),
        }))
        .filter((item) => item.imageUrl)
    : [];

  return {
    generatedAt: new Date().toISOString(),
    source: String(input?.source || "local-cache"),
    totalCount: items.length,
    items,
  };
}

function syncGoogleReviewsCache() {
  const manualSourcePath = process.env.GOOGLE_REVIEWS_STATIC_FILE
    ? path.resolve(process.cwd(), process.env.GOOGLE_REVIEWS_STATIC_FILE)
    : null;

  const existing = readJsonIfExists(GOOGLE_CACHE_PATH);
  const manualSource = manualSourcePath ? readJsonIfExists(manualSourcePath) : null;
  const selected = manualSource || existing || {};
  const payload = normalizeGoogleReviews(selected);

  fs.writeFileSync(GOOGLE_CACHE_PATH, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  return { reviewsCount: payload.reviews.length, source: payload.source };
}

function syncInstagramFeedCache() {
  const manualSourcePath = process.env.INSTAGRAM_FEED_STATIC_FILE
    ? path.resolve(process.cwd(), process.env.INSTAGRAM_FEED_STATIC_FILE)
    : null;

  const existing = readJsonIfExists(INSTAGRAM_CACHE_PATH);
  const manualSource = manualSourcePath ? readJsonIfExists(manualSourcePath) : null;
  const selected = manualSource || existing || {};
  const payload = normalizeInstagramFeed(selected);

  fs.writeFileSync(INSTAGRAM_CACHE_PATH, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  return { totalCount: payload.totalCount, source: payload.source };
}

async function run() {
  ensureContentDir();
  const google = syncGoogleReviewsCache();
  const instagram = syncInstagramFeedCache();

  console.log(
    JSON.stringify(
      {
        googleReviewsCache: google,
        instagramFeedCache: instagram,
        files: {
          google: GOOGLE_CACHE_PATH,
          instagram: INSTAGRAM_CACHE_PATH,
        },
      },
      null,
      2,
    ),
  );
}

run().catch((error) => {
  console.error("Social cache sync failed:", error.message);
  process.exit(1);
});
