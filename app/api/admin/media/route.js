import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import MediaAsset from "@/models/MediaAsset";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { deleteFromS3 } from "@/utils/s3Storage";

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 60;
const MAX_LIMIT = 200;
const SORT_MAP = {
  latest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  largest: { sizeBytes: -1, createdAt: -1 },
  smallest: { sizeBytes: 1, createdAt: -1 },
};

function parsePositiveInt(value, fallback, max = Number.MAX_SAFE_INTEGER) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }
  return Math.min(parsed, max);
}

function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeExtension(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/^\./, "");
}

export async function GET(request) {
  const auth = authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    await connectToDatabase();

    const searchParams = request.nextUrl.searchParams;
    const page = parsePositiveInt(searchParams.get("page"), DEFAULT_PAGE);
    const limit = parsePositiveInt(searchParams.get("limit"), DEFAULT_LIMIT, MAX_LIMIT);
    const sortKey = String(searchParams.get("sort") || "latest").toLowerCase();
    const extension = normalizeExtension(searchParams.get("ext"));
    const search = String(searchParams.get("search") || "").trim();

    const filter = {};
    if (extension) {
      filter.fileExtension = extension;
    }

    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ fileName: regex }, { key: regex }, { url: regex }, { folder: regex }];
    }

    const sort = SORT_MAP[sortKey] || SORT_MAP.latest;
    const skip = (page - 1) * limit;

    const [items, totalCount] = await Promise.all([
      MediaAsset.find(filter).sort(sort).skip(skip).limit(limit).lean(),
      MediaAsset.countDocuments(filter),
    ]);

    return NextResponse.json({
      success: true,
      items,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: totalCount > 0 ? Math.ceil(totalCount / limit) : 0,
        hasMore: skip + items.length < totalCount,
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch media assets." },
      { status: 500 },
    );
  }
}

export async function DELETE(request) {
  const auth = authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json();
    const keys = Array.isArray(body?.keys)
      ? Array.from(
          new Set(
            body.keys
              .map((item) => String(item || "").trim())
              .filter(Boolean),
          ),
        )
      : [];

    if (keys.length === 0) {
      return NextResponse.json(
        { success: false, message: "keys array is required." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const failed = [];
    for (const key of keys) {
      try {
        await deleteFromS3(key);
      } catch {
        failed.push(key);
      }
    }

    const deletableKeys = keys.filter((key) => !failed.includes(key));
    if (deletableKeys.length > 0) {
      await MediaAsset.deleteMany({ key: { $in: deletableKeys } });
    }

    return NextResponse.json({
      success: failed.length === 0,
      message:
        failed.length === 0
          ? "Media assets deleted successfully."
          : `${deletableKeys.length} deleted, ${failed.length} failed.`,
      deletedCount: deletableKeys.length,
      failedKeys: failed,
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to delete media assets." },
      { status: 500 },
    );
  }
}

