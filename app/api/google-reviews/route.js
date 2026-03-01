import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { toPublicSharedModulesSettings } from "@/utils/sharedModulesPayload";
import { DEFAULT_SHARED_MODULE_SETTINGS } from "@/config/shared-modules-defaults";

const DEFAULT_LIMIT = 8;
const MAX_LIMIT = 12;

const FALLBACK_PAGE_DETAILS = {
  name: "Laptopex- Certified Refurbished Laptop Provider",
  ratingScore: "4.7",
  ratingNumber: "171",
  writeReviewUrl: "https://www.google.com/maps/place//data=!4m3!3m2!1s0x390d1962f4fe40c1:0x7043d83b9ba3b948!12e1",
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

function normalizeUrl(url) {
  return (url || "").trim().replace(/\/+$/, "");
}

function decodeHtmlEntities(value) {
  if (!value) {
    return "";
  }

  return value
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#039;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function cleanText(value) {
  return decodeHtmlEntities(String(value || ""))
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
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

function parseSerializedPageDetails(serialized) {
  if (!serialized) {
    return null;
  }

  const map = {
    name: /s:\d+:"name";s:\d+:"([\s\S]*?)";/,
    avatarUrl: /s:\d+:"avatar_url";s:\d+:"([\s\S]*?)";/,
    writeReviewUrl: /s:\d+:"write_review_url";s:\d+:"([\s\S]*?)";/,
    ratingNumber: /s:\d+:"rating_number";s:\d+:"([\s\S]*?)";/,
    ratingScore: /s:\d+:"rating_score";s:\d+:"([\s\S]*?)";/,
  };

  const details = {};
  for (const [key, pattern] of Object.entries(map)) {
    const match = serialized.match(pattern);
    if (!match) {
      continue;
    }
    details[key] = cleanText(match[1]).replace(/^"+|"+$/g, "");
  }

  if (!details.name) {
    return null;
  }

  return details;
}

async function readPageDetails() {
  const fileCandidates = [
    path.resolve(process.cwd(), "..", "_ti_page_details.txt"),
    path.resolve(process.cwd(), "_ti_page_details.txt"),
  ];

  for (const filePath of fileCandidates) {
    try {
      const raw = await fs.readFile(filePath, "utf8");
      const parsed = parseSerializedPageDetails(raw);
      if (parsed) {
        return { ...FALLBACK_PAGE_DETAILS, ...parsed };
      }
    } catch {
      // Try next file.
    }
  }

  return FALLBACK_PAGE_DETAILS;
}

function parseReviewsFromHtml(html) {
  if (!html) {
    return [];
  }

  const templateMatch = html.match(
    /<template id="trustindex-google-widget-html">([\s\S]*?)<\/template>/i,
  );
  const scope = templateMatch?.[1] || html;

  const reviewPattern =
    /<div[^>]*class="ti-review-item[^"]*"[^>]*data-time="(\d+)"[^>]*>[\s\S]*?<div class="ti-profile-img">[\s\S]*?data-imgurl="([^"]*)"[\s\S]*?<div class="ti-name">\s*([^<]+?)\s*<\/div>[\s\S]*?<div class="ti-review-text-container ti-review-content">([\s\S]*?)<\/div>/gi;

  const reviews = [];
  let match = reviewPattern.exec(scope);
  while (match) {
    const timestamp = Number(match[1]);
    const imageUrl = cleanText(match[2]);
    const name = cleanText(match[3]);
    const text = cleanText(match[4]);

    if (name && text) {
      const key = `${name.toLowerCase()}-${timestamp}-${text.slice(0, 20).toLowerCase()}`;
      reviews.push({
        id: key,
        name,
        imageUrl,
        timestamp,
        rating: 5,
        text,
      });
    }

    match = reviewPattern.exec(scope);
  }

  if (reviews.length === 0) {
    return [];
  }

  const deduped = [];
  const seen = new Set();

  for (const review of reviews) {
    if (seen.has(review.id)) {
      continue;
    }
    seen.add(review.id);
    deduped.push(review);
  }

  return deduped;
}

async function fetchHtmlFromSource(sourceUrl) {
  try {
    const response = await fetch(sourceUrl, {
      cache: "no-store",
      headers: {
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
    });

    if (!response.ok) {
      return null;
    }

    return response.text();
  } catch {
    return null;
  }
}

function getSources(preferredSourceUrl = "") {
  const preferred = normalizeUrl(preferredSourceUrl);
  const fromEnv = normalizeUrl(process.env.WORDPRESS_SITE_URL);
  const defaults = [preferred, fromEnv, "http://localhost/laptopex", "https://www.laptopex.com"];
  return [...new Set(defaults.filter(Boolean))];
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

    let reviews = [];
    let source = "";
    for (const sourceUrl of getSources(sharedSettings?.googleReviewsSourceUrl)) {
      const html = await fetchHtmlFromSource(sourceUrl);
      const parsed = parseReviewsFromHtml(html);
      if (parsed.length > 0) {
        reviews = parsed;
        source = sourceUrl;
        break;
      }
    }

    if (reviews.length === 0) {
      reviews = FALLBACK_REVIEWS;
      source = "fallback";
    }

    const pageDetails = await readPageDetails();
    if (sharedSettings?.googleReviewsWriteReviewUrl) {
      pageDetails.writeReviewUrl = sharedSettings.googleReviewsWriteReviewUrl;
    }
    const payloadReviews = reviews.slice(0, limit).map((review) => ({
      ...review,
      relativeTime: buildRelativeTime(Number(review.timestamp)),
    }));

    return NextResponse.json({
      success: true,
      source,
      pageDetails,
      reviewLogoUrl:
        sharedSettings?.googleReviewsLogoUrl || DEFAULT_SHARED_MODULE_SETTINGS.googleReviewsLogoUrl,
      reviewSubtitle:
        sharedSettings?.googleReviewsSubtitle || DEFAULT_SHARED_MODULE_SETTINGS.googleReviewsSubtitle,
      writeReviewUrlOverride: sharedSettings?.googleReviewsWriteReviewUrl || "",
      reviews: payloadReviews,
      totalCount: reviews.length,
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
