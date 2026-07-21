import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import CustomerFeed from "@/models/CustomerFeed";
import Settings from "@/models/Settings";
import { DEFAULT_SHARED_MODULE_SETTINGS } from "@/config/shared-modules-defaults";
import { normalizeCustomerCity, normalizeText } from "@/utils/customerFeeds";

const DEFAULT_LIMIT = 8;
const MAX_LIMIT = 20;
const MAX_OFFSET = 1000;

function getSafeLimit(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_LIMIT;
  }
  return Math.min(Math.floor(parsed), MAX_LIMIT);
}

function getSafeOffset(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return 0;
  }
  return Math.min(Math.floor(parsed), MAX_OFFSET);
}

function normalizePriorityCity(value) {
  return normalizeText(value, { maxLength: 120 });
}

function serializeFeedItem(item) {
  const fallbackAlt = normalizeText(item?.caption, { maxLength: 280 }) || "Happy customer with LaptopEx";
  const thumbWidth = Number(item?.thumbnailWidth) || 560;
  const thumbHeight = Number(item?.thumbnailHeight) || 560;

  return {
    id: item?._id?.toString?.() || "",
    mediaType: "IMAGE",
    imageUrl: normalizeText(item?.thumbnailPath, { maxLength: 1200 }) || normalizeText(item?.imagePath, { maxLength: 1200 }),
    imageWidth: thumbWidth,
    imageHeight: thumbHeight,
    fullImageUrl: normalizeText(item?.imagePath, { maxLength: 1200 }) || normalizeText(item?.thumbnailPath, { maxLength: 1200 }),
    permalink: normalizeText(item?.instagramUrl, { maxLength: 600 }),
    caption: normalizeText(item?.caption, { maxLength: 500 }),
    altText: normalizeText(item?.altText, { maxLength: 280 }) || fallbackAlt,
    city: normalizeCustomerCity(item?.city, { maxLength: 120 }),
    timestamp: item?.createdAt ? new Date(item.createdAt).toISOString() : "",
  };
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = getSafeLimit(searchParams.get("limit"));
    const offset = getSafeOffset(searchParams.get("offset"));
    const priorityCity = normalizePriorityCity(searchParams.get("priorityCity"));

    await connectToDatabase();

    const itemsPromise = priorityCity
      ? CustomerFeed.aggregate([
          { $match: { status: "active" } },
          {
            $addFields: {
              priorityCityRank: {
                $cond: [
                  {
                    $eq: [
                      { $toLower: { $ifNull: ["$city", ""] } },
                      priorityCity.toLowerCase(),
                    ],
                  },
                  0,
                  1,
                ],
              },
            },
          },
          { $sort: { priorityCityRank: 1, displayOrder: 1, createdAt: -1 } },
          { $skip: offset },
          { $limit: limit },
        ])
      : CustomerFeed.find({ status: "active" })
          .sort({ displayOrder: 1, createdAt: -1 })
          .skip(offset)
          .limit(limit)
          .lean();

    const [items, totalCount, settingsDoc] = await Promise.all([
      itemsPromise,
      CustomerFeed.countDocuments({ status: "active" }),
      Settings.findOne({}).sort({ updatedAt: -1 }).lean(),
    ]);

    const profileUrl =
      normalizeText(settingsDoc?.sharedHappyCustomersProfileUrl, { maxLength: 600 }) ||
      DEFAULT_SHARED_MODULE_SETTINGS.happyCustomersProfileUrl;

    const normalizedItems = items.map(serializeFeedItem).filter((item) => item.imageUrl);
    const hasMore = offset + normalizedItems.length < totalCount;

    return NextResponse.json({
      success: normalizedItems.length > 0,
      message: normalizedItems.length > 0 ? "" : "No customer feed images available.",
      items: normalizedItems,
      hasMore,
      nextOffset: offset + normalizedItems.length,
      totalCount,
      profileUrl,
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch happy customer feed.",
        items: [],
      },
      { status: 500 },
    );
  }
}
