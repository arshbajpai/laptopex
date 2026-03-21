import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import BlogComment from "@/models/BlogComment";
import { authorizeAdminRequest } from "@/utils/adminAuth";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function parsePositiveInt(value, fallback) {
  if (value === null || value === undefined || value === "") {
    return fallback;
  }

  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }

  return parsed;
}

function parseStatus(value) {
  const status = normalizeText(value).toLowerCase();
  if (!status || status === "all") {
    return "";
  }
  if (!["pending", "approved", "rejected"].includes(status)) {
    return "";
  }
  return status;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function serializeComment(commentDoc) {
  return {
    _id: commentDoc?._id?.toString() || "",
    blogId: commentDoc?.blogId?._id?.toString?.() || commentDoc?.blogId?.toString?.() || "",
    blogTitle: normalizeText(commentDoc?.blogId?.title),
    blogSlug: normalizeText(commentDoc?.blogId?.slug),
    name: normalizeText(commentDoc?.name),
    email: normalizeText(commentDoc?.email),
    website: normalizeText(commentDoc?.website),
    comment: normalizeText(commentDoc?.comment),
    status: normalizeText(commentDoc?.status) || "pending",
    ipAddress: normalizeText(commentDoc?.ipAddress),
    createdAt: commentDoc?.createdAt || null,
    updatedAt: commentDoc?.updatedAt || null,
  };
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const searchParams = request.nextUrl.searchParams;
    const page = parsePositiveInt(searchParams.get("page"), 1);
    const limit = Math.min(parsePositiveInt(searchParams.get("limit"), DEFAULT_LIMIT), MAX_LIMIT);
    const skip = (page - 1) * limit;
    const status = parseStatus(searchParams.get("status"));
    const search = normalizeText(searchParams.get("search"));

    const filter = {};
    if (status) {
      filter.status = status;
    }
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ name: regex }, { email: regex }, { comment: regex }];
    }

    await connectToDatabase();

    const [rows, totalCount, statusRows] = await Promise.all([
      BlogComment.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("blogId", "title slug")
        .lean(),
      BlogComment.countDocuments(filter),
      BlogComment.aggregate([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const counts = {
      pending: 0,
      approved: 0,
      rejected: 0,
    };
    statusRows.forEach((row) => {
      const key = normalizeText(row?._id).toLowerCase();
      if (["pending", "approved", "rejected"].includes(key)) {
        counts[key] = Number(row?.count) || 0;
      }
    });

    const totalPages = totalCount > 0 ? Math.ceil(totalCount / limit) : 0;

    return NextResponse.json({
      success: true,
      comments: Array.isArray(rows) ? rows.map(serializeComment) : [],
      totalCount,
      totalPages,
      currentPage: page,
      counts,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch blog comments." },
      { status: 500 },
    );
  }
}
