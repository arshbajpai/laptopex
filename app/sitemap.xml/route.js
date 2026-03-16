import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Product from "@/models/Product";
import Category from "@/models/Category";
import Blog from "@/models/Blog";
import CityPage from "@/models/CityPage";
import Page from "@/models/Page";
import { getDefaultStaticPageSummaries } from "@/utils/staticPageDefaults";

export const dynamic = "force-dynamic";

function escapeXml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function normalizeBaseUrl(url) {
  return typeof url === "string" ? url.trim().replace(/\/+$/, "") : "";
}

function resolveBaseUrl(request) {
  const envBaseUrl = normalizeBaseUrl(
    process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL,
  );
  if (envBaseUrl) {
    return envBaseUrl;
  }

  const requestUrl = typeof request?.url === "string" ? request.url : "";
  if (requestUrl) {
    try {
      const parsed = new URL(requestUrl);
      const origin = normalizeBaseUrl(parsed.origin);
      if (origin && origin !== "null") {
        return origin;
      }
    } catch {
      // Ignore malformed request URLs and continue with header-based fallbacks.
    }
  }

  const forwardedHost =
    request?.headers?.get("x-forwarded-host") || request?.headers?.get("host") || "";
  if (!forwardedHost) {
    return "";
  }

  const forwardedProto =
    request?.headers?.get("x-forwarded-proto") ||
    (forwardedHost.includes("localhost") ? "http" : "https");

  return normalizeBaseUrl(`${forwardedProto}://${forwardedHost}`);
}

function toIsoDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date.toISOString();
}

function buildUrlNode({ loc, lastmod }) {
  const escapedLoc = escapeXml(loc);
  const escapedLastmod = lastmod ? escapeXml(lastmod) : null;

  if (!escapedLastmod) {
    return `<url><loc>${escapedLoc}</loc></url>`;
  }

  return `<url><loc>${escapedLoc}</loc><lastmod>${escapedLastmod}</lastmod></url>`;
}

export async function GET(request) {
  const siteUrl = resolveBaseUrl(request);

  if (!siteUrl) {
    return NextResponse.json(
      { success: false, message: "Could not resolve site URL for sitemap generation." },
      { status: 500 },
    );
  }

  try {
    await connectToDatabase();

    const [products, categories, blogs, cityPages, pages] = await Promise.all([
      Product.find({ isDeleted: false, isActive: true })
        .select("slug updatedAt tagSlugs")
        .lean(),
      Category.find({ isDeleted: false, isActive: true })
        .select("slug updatedAt")
        .lean(),
      Blog.find({ isDeleted: false, isActive: true })
        .select("slug publishedAt updatedAt tagSlugs")
        .lean(),
      CityPage.find({ isDeleted: false })
        .select("slug updatedAt")
        .lean(),
      Page.find({ isDeleted: false })
        .select("slug updatedAt")
        .lean(),
    ]);

    const entries = [];
    const defaultStaticPages = getDefaultStaticPageSummaries();

    products.forEach((item) => {
      if (!item?.slug) {
        return;
      }
      entries.push({
        loc: `${siteUrl}/product/${item.slug}`,
        updatedAt: item.updatedAt || null,
      });
    });

    categories.forEach((item) => {
      if (!item?.slug) {
        return;
      }
      entries.push({
        loc: `${siteUrl}/${item.slug}`,
        updatedAt: item.updatedAt || null,
      });
    });

    blogs.forEach((item) => {
      if (!item?.slug) {
        return;
      }
      entries.push({
        loc: `${siteUrl}/${item.slug}`,
        updatedAt: item.publishedAt || item.updatedAt || null,
      });
    });

    const productTagSlugs = new Set();
    products.forEach((item) => {
      const tagSlugs = Array.isArray(item?.tagSlugs) ? item.tagSlugs : [];
      tagSlugs.forEach((slug) => {
        if (typeof slug === "string" && slug.trim()) {
          productTagSlugs.add(slug.trim());
        }
      });
    });

    const blogTagSlugs = new Set();
    blogs.forEach((item) => {
      const tagSlugs = Array.isArray(item?.tagSlugs) ? item.tagSlugs : [];
      tagSlugs.forEach((slug) => {
        if (typeof slug === "string" && slug.trim()) {
          blogTagSlugs.add(slug.trim());
        }
      });
    });

    blogTagSlugs.forEach((slug) => {
      entries.push({
        loc: `${siteUrl}/tag/${slug}`,
        updatedAt: null,
      });
    });

    productTagSlugs.forEach((slug) => {
      entries.push({
        loc: `${siteUrl}/product-tag/${slug}`,
        updatedAt: null,
      });
    });

    cityPages.forEach((item) => {
      if (!item?.slug) {
        return;
      }
      entries.push({
        loc: `${siteUrl}/${item.slug}`,
        updatedAt: item.updatedAt || null,
      });
    });

    pages.forEach((item) => {
      if (!item?.slug) {
        return;
      }
      entries.push({
        loc: `${siteUrl}/${item.slug}`,
        updatedAt: item.updatedAt || null,
      });
    });

    const pageSlugSet = new Set(pages.map((item) => item?.slug).filter(Boolean));
    defaultStaticPages.forEach((item) => {
      if (!item?.slug || pageSlugSet.has(item.slug)) {
        return;
      }
      entries.push({
        loc: `${siteUrl}/${item.slug}`,
        updatedAt: null,
      });
    });

    entries.sort((a, b) => {
      const aTime = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
      const bTime = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      return bTime - aTime;
    });

    const xmlItems = entries.map((entry) =>
      buildUrlNode({
        loc: entry.loc,
        lastmod: toIsoDate(entry.updatedAt),
      }),
    );

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${xmlItems.join("\n")}\n</urlset>`;

    return new NextResponse(xml, {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
      },
    });
  } catch (error) {
    console.error("Failed to generate sitemap.xml", error);
    return NextResponse.json(
      { success: false, message: "Failed to generate sitemap." },
      { status: 500 },
    );
  }
}
