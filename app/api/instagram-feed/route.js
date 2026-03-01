import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { toAdminSharedModulesSettings } from "@/utils/sharedModulesPayload";
import { DEFAULT_SHARED_MODULE_SETTINGS } from "@/config/shared-modules-defaults";

const GRAPH_VERSION = "v23.0";
const DEFAULT_LIMIT = 8;
const MAX_LIMIT = 20;
const MAX_OFFSET = 500;

function getSafeLimit(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_LIMIT;
  }

  return Math.min(parsed, MAX_LIMIT);
}

function getSafeOffset(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return 0;
  }

  return Math.min(Math.floor(parsed), MAX_OFFSET);
}

function normalizeMediaItem(item) {
  if (!item) {
    return null;
  }

  const mediaType = item.media_type || "";
  if (mediaType === "VIDEO" && !item.thumbnail_url && !item.media_url) {
    return null;
  }

  const imageUrl =
    mediaType === "VIDEO"
      ? item.thumbnail_url || item.media_url || ""
      : item.media_url || item.thumbnail_url || "";

  if (!imageUrl) {
    return null;
  }

  return {
    id: item.id,
    mediaType,
    imageUrl,
    permalink: item.permalink || "",
    caption: item.caption || "",
    timestamp: item.timestamp || "",
  };
}

async function fetchWithToken({ token, limit, offset, userId }) {
  const fields = "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp";
  const fetchLimit = Math.min(offset + limit + 1, 100);

  const endpoints = [];
  if (userId) {
    endpoints.push(
      `https://graph.facebook.com/${GRAPH_VERSION}/${userId}/media?fields=${fields}&limit=${fetchLimit}&access_token=${encodeURIComponent(token)}`,
    );
  }
  endpoints.push(
    `https://graph.instagram.com/me/media?fields=${fields}&limit=${fetchLimit}&access_token=${encodeURIComponent(token)}`,
  );

  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, {
        cache: "no-store",
      });

      if (!response.ok) {
        continue;
      }

      const payload = await response.json();
      const items = Array.isArray(payload?.data) ? payload.data : [];
      if (items.length === 0) {
        continue;
      }

      const normalized = items.map(normalizeMediaItem).filter(Boolean);
      const pagedItems = normalized.slice(offset, offset + limit);
      const hasMore = normalized.length > offset + limit;

      return {
        items: pagedItems,
        hasMore,
      };
    } catch {
      // Try next endpoint.
    }
  }

  return {
    items: [],
    hasMore: false,
  };
}

async function fetchFromWordPressCache(limit, offset) {
  const wordpressBaseUrl = (process.env.WORDPRESS_SITE_URL || "http://localhost/laptopex").replace(
    /\/+$/,
    "",
  );
  const uploadsPath =
    process.env.WORDPRESS_INSTAGRAM_UPLOADS_PATH ||
    path.resolve(process.cwd(), "..", "wp-content", "uploads", "sb-instagram-feed-images");

  try {
    const entries = await fs.readdir(uploadsPath, { withFileTypes: true });
    const files = entries
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .filter((name) => /full\.(webp|jpg|jpeg|png)$/i.test(name));

    if (files.length === 0) {
      return [];
    }

    const filesWithMeta = await Promise.all(
      files.map(async (name) => {
        const fullPath = path.join(uploadsPath, name);
        const stats = await fs.stat(fullPath);
        return { name, updatedAt: stats.mtimeMs };
      }),
    );

    const sortedFiles = filesWithMeta.sort((a, b) => b.updatedAt - a.updatedAt);
    const totalCount = sortedFiles.length;
    const slicedFiles = sortedFiles.slice(offset, offset + limit);

    const items = slicedFiles.map((item) => {
        const imageUrl = `${wordpressBaseUrl}/wp-content/uploads/sb-instagram-feed-images/${item.name}`;
        return {
          id: item.name,
          mediaType: "IMAGE",
          imageUrl,
          permalink: "",
          caption: "",
          timestamp: "",
        };
      });

    return {
      items,
      totalCount,
    };
  } catch {
    return {
      items: [],
      totalCount: 0,
    };
  }
}

async function getSharedModuleSettings() {
  try {
    await connectToDatabase();
    const settingsDoc = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();
    return toAdminSharedModulesSettings(settingsDoc);
  } catch {
    return {
      ...DEFAULT_SHARED_MODULE_SETTINGS,
      instagramAccessToken: "",
    };
  }
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = getSafeLimit(searchParams.get("limit"));
    const offset = getSafeOffset(searchParams.get("offset"));
    const sharedSettings = await getSharedModuleSettings();
    const token = sharedSettings?.instagramAccessToken || process.env.INSTAGRAM_ACCESS_TOKEN || "";
    const userId = sharedSettings?.instagramUserId || process.env.INSTAGRAM_USER_ID || "";
    const username =
      sharedSettings?.instagramUsername || process.env.INSTAGRAM_USERNAME || "laptopexprime";
    const profileUrl =
      sharedSettings?.instagramProfileUrl || `https://www.instagram.com/${username}/`;

    if (!token) {
      const { items: cachedItems, totalCount } = await fetchFromWordPressCache(limit, offset);
      const hasMore = offset + cachedItems.length < totalCount;
      return NextResponse.json({
        success: cachedItems.length > 0,
        message:
          cachedItems.length > 0
            ? "Serving WordPress cached Instagram images."
            : "Instagram token is not configured.",
        items: cachedItems,
        hasMore,
        nextOffset: offset + cachedItems.length,
        totalCount,
        profileUrl,
      });
    }

    let { items, hasMore } = await fetchWithToken({ token, limit, offset, userId });
    let message = "";
    if (items.length === 0) {
      const cacheResult = await fetchFromWordPressCache(limit, offset);
      items = cacheResult.items;
      hasMore = offset + items.length < cacheResult.totalCount;
      if (cacheResult.items.length > 0) {
        message = "Instagram token failed. Serving WordPress cached images.";
      }
    }

    return NextResponse.json({
      success: items.length > 0,
      message,
      items,
      hasMore,
      nextOffset: offset + items.length,
      profileUrl,
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch Instagram feed.",
        items: [],
      },
      { status: 500 },
    );
  }
}
