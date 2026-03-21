import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Product from "@/models/Product";
import Blog from "@/models/Blog";
import Page from "@/models/Page";
import CityPage from "@/models/CityPage";
import { consumeRateLimit } from "@/utils/rateLimit";
import {
  DEFAULT_POPULAR_SEARCHES,
  DEFAULT_TRENDING_SEARCHES,
} from "@/config/search-defaults";

export const dynamic = "force-dynamic";

function normalizeText(value) {
  return String(value || "").trim();
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getClientIp(request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return normalizeText(forwarded.split(",")[0]);
  }
  return normalizeText(request.headers.get("x-real-ip")) || "unknown";
}

function filterByQuery(list, query) {
  const q = normalizeText(query).toLowerCase();
  if (!q) {
    return list;
  }
  return list.filter((item) => normalizeText(item).toLowerCase().includes(q));
}

export async function GET(request) {
  try {
    const ip = getClientIp(request);
    const rateLimit = consumeRateLimit({
      key: `search-suggest:${ip}`,
      limit: 120,
      windowMs: 60_000,
    });
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many requests." },
        { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
      );
    }

    const query = normalizeText(request.nextUrl.searchParams.get("q"));
    if (query.length < 2) {
      return NextResponse.json({
        success: true,
        suggestions: filterByQuery(
          [...DEFAULT_TRENDING_SEARCHES, ...DEFAULT_POPULAR_SEARCHES],
          query,
        ).slice(0, 8),
      });
    }

    await connectToDatabase();
    const regex = new RegExp(escapeRegex(query), "i");

    const [products, blogs, pages, cityPages] = await Promise.all([
      Product.find({
        isDeleted: false,
        isActive: true,
        $or: [{ title: regex }, { brand: regex }, { "filterAttributeIndex.values": regex }],
      })
        .sort({ createdAt: -1 })
        .limit(6)
        .select("title")
        .lean(),
      Blog.find({
        isDeleted: false,
        isActive: true,
        $or: [{ title: regex }, { tags: regex }],
      })
        .sort({ publishedAt: -1, createdAt: -1 })
        .limit(3)
        .select("title")
        .lean(),
      Page.find({
        isDeleted: false,
        $or: [{ title: regex }, { slug: regex }],
      })
        .sort({ updatedAt: -1 })
        .limit(2)
        .select("title")
        .lean(),
      CityPage.find({
        isDeleted: false,
        status: "public",
        $or: [{ cityName: regex }, { slug: regex }],
      })
        .sort({ updatedAt: -1 })
        .limit(2)
        .select("cityName")
        .lean(),
    ]);

    const suggestions = Array.from(
      new Set([
        ...products.map((item) => normalizeText(item?.title)),
        ...blogs.map((item) => normalizeText(item?.title)),
        ...pages.map((item) => normalizeText(item?.title)),
        ...cityPages.map((item) => normalizeText(item?.cityName)),
        ...filterByQuery(DEFAULT_TRENDING_SEARCHES, query),
        ...filterByQuery(DEFAULT_POPULAR_SEARCHES, query),
      ].filter(Boolean)),
    ).slice(0, 10);

    return NextResponse.json({
      success: true,
      suggestions,
    });
  } catch (error) {
    console.error("GET /api/search/suggestions failed", error);
    return NextResponse.json(
      { success: false, message: "Failed to load suggestions." },
      { status: 500 },
    );
  }
}
