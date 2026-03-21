import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Blog from "@/models/Blog";
import BlogComment from "@/models/BlogComment";
import sanitizeHtml from "@/utils/sanitizeHtml";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";
import { verifyRecaptchaToken } from "@/lib/recaptchaServer";
import { getFormConfigurationByKey } from "@/utils/formConfigurationServer";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 20;
const MAX_NAME_LENGTH = 120;
const MAX_EMAIL_LENGTH = 255;
const MAX_WEBSITE_LENGTH = 500;
const MAX_COMMENT_LENGTH = 3000;
const BLOCKED_WORDS = [
  "porn",
  "xxx",
  "sex",
  "fuck",
  "bitch",
  "chutiya",
  "mc ",
  "bc ",
  "randi",
];

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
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

function stripTags(value) {
  return String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function sanitizeCommentText(value, maxLength) {
  const cleaned = sanitizeHtml(normalizeText(value));
  return stripTags(cleaned).slice(0, maxLength);
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function normalizeWebsite(value) {
  const raw = normalizeText(value).slice(0, MAX_WEBSITE_LENGTH);
  if (!raw) {
    return "";
  }

  const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;

  try {
    const parsed = new URL(withProtocol);
    if (!/^https?:$/i.test(parsed.protocol)) {
      return "";
    }
    return parsed.toString().slice(0, MAX_WEBSITE_LENGTH);
  } catch {
    return "";
  }
}

function containsBlockedWord(text) {
  const normalized = ` ${normalizeText(text).toLowerCase()} `;
  return BLOCKED_WORDS.some((word) => normalized.includes(word));
}

function buildPublicBlogFilter() {
  const now = new Date();
  return {
    isDeleted: false,
    isActive: true,
    $or: [{ publishedAt: null }, { publishedAt: { $lte: now } }],
  };
}

function serializeComment(commentDoc) {
  return {
    id: commentDoc?._id?.toString() || "",
    name: normalizeText(commentDoc?.name) || "Visitor",
    website: normalizeText(commentDoc?.website),
    comment: normalizeText(commentDoc?.comment),
    createdAt: commentDoc?.createdAt || null,
  };
}

export async function GET(request, { params }) {
  try {
    const slug = normalizeText(params?.slug);
    if (!slug) {
      return NextResponse.json({ success: false, message: "Invalid blog slug." }, { status: 400 });
    }

    const page = parsePositiveInt(request.nextUrl.searchParams.get("page"), 1);
    const limit = Math.min(parsePositiveInt(request.nextUrl.searchParams.get("limit"), DEFAULT_LIMIT), MAX_LIMIT);
    const skip = (page - 1) * limit;

    await connectToDatabase();

    const blog = await Blog.findOne({
      ...buildPublicBlogFilter(),
      slug,
    })
      .select("_id")
      .lean();

    if (!blog?._id) {
      return NextResponse.json({ success: false, message: "Blog not found." }, { status: 404 });
    }

    const [rows, totalCount] = await Promise.all([
      BlogComment.find({
        blogId: blog._id,
        status: "approved",
      })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      BlogComment.countDocuments({
        blogId: blog._id,
        status: "approved",
      }),
    ]);

    const totalPages = totalCount > 0 ? Math.ceil(totalCount / limit) : 0;

    return NextResponse.json({
      success: true,
      comments: Array.isArray(rows) ? rows.map(serializeComment) : [],
      totalCount,
      currentPage: page,
      totalPages,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch blog comments." },
      { status: 500 },
    );
  }
}

export async function POST(request, { params }) {
  try {
    const slug = normalizeText(params?.slug);
    if (!slug) {
      return NextResponse.json({ success: false, message: "Invalid blog slug." }, { status: 400 });
    }

    const body = await request.json();
    const name = sanitizeCommentText(body?.name, MAX_NAME_LENGTH);
    const email = normalizeEmail(body?.email).slice(0, MAX_EMAIL_LENGTH);
    const website = normalizeWebsite(body?.website);
    const comment = sanitizeCommentText(body?.comment, MAX_COMMENT_LENGTH);
    const recaptchaToken = normalizeText(body?.recaptchaToken || body?.captchaToken);
    const ip = getRequestIp(request);

    const limiter = consumeRateLimit({
      key: `blog-comment:${slug}:${ip}:${email || "anonymous"}`,
      limit: 5,
      windowMs: 10 * 60 * 1000,
    });
    if (!limiter.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many comment submissions. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limiter.retryAfterSeconds) } },
      );
    }

    const captchaError = await verifyRecaptchaToken({
      request,
      token: recaptchaToken,
      action: "blog_comment_submit",
    });
    if (captchaError) {
      return captchaError;
    }

    if (!name) {
      return NextResponse.json({ success: false, message: "Name is required." }, { status: 400 });
    }
    if (!email || !isValidEmail(email)) {
      return NextResponse.json({ success: false, message: "Valid email is required." }, { status: 400 });
    }
    if (!comment || comment.length < 3) {
      return NextResponse.json(
        { success: false, message: "Comment must be at least 3 characters." },
        { status: 400 },
      );
    }
    if (containsBlockedWord(`${name} ${comment}`)) {
      return NextResponse.json(
        { success: false, message: "Comment contains blocked words." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const blog = await Blog.findOne({
      ...buildPublicBlogFilter(),
      slug,
    })
      .select("_id")
      .lean();

    if (!blog?._id) {
      return NextResponse.json({ success: false, message: "Blog not found." }, { status: 404 });
    }

    await BlogComment.create({
      blogId: blog._id,
      name,
      email,
      website,
      comment,
      status: "pending",
      ipAddress: ip,
    });

    const formConfig = await getFormConfigurationByKey("blog-comment-form");

    return NextResponse.json(
      {
        success: true,
        message:
          normalizeText(formConfig?.successMessage) || "Your comment is awaiting moderation.",
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to submit comment." },
      { status: 500 },
    );
  }
}
