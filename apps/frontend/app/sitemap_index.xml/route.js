import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Product from "@/models/Product";
import Category from "@/models/Category";
import Blog from "@/models/Blog";
import CityPage from "@/models/CityPage";
import Page from "@/models/Page";
import CustomerFeed from "@/models/CustomerFeed";
import ProductDataSet from "@/models/ProductDataSet";
import { BANGALORE_HERO_IMAGES } from "@/config/bangalore-seo";
import { getDefaultStaticPageSummaries } from "@/utils/staticPageDefaults";
import { getSiteBaseUrl } from "@/utils/siteBaseUrl";
import { buildCustomerFeedAltText } from "@/utils/customerFeeds";

export const dynamic = "force-dynamic";

function escapeXml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toIsoDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date.toISOString();
}

function toAbsoluteImageUrl(value, siteUrl) {
  const normalized = String(value || "").trim();
  if (!normalized) {
    return "";
  }
  if (/^https?:\/\//i.test(normalized)) {
    return normalized;
  }
  const pathname = normalized.startsWith("/") ? normalized : `/${normalized.replace(/^\/+/, "")}`;
  return `${siteUrl}${pathname}`;
}

function buildImageNode(image) {
  const loc = String(image?.loc || "").trim();
  if (!loc) {
    return "";
  }
  const title = String(image?.title || image?.caption || "").trim();
  return [
    "<image:image>",
    `<image:loc>${escapeXml(loc)}</image:loc>`,
    title ? `<image:title>${escapeXml(title)}</image:title>` : "",
    title ? `<image:caption>${escapeXml(title)}</image:caption>` : "",
    "</image:image>",
  ]
    .filter(Boolean)
    .join("");
}

function buildUrlNode({ loc, lastmod, images = [] }) {
  const escapedLoc = escapeXml(loc);
  const escapedLastmod = lastmod ? escapeXml(lastmod) : null;
  const imageNodes = images.map(buildImageNode).filter(Boolean).join("");

  if (!escapedLastmod && !imageNodes) {
    return `<url><loc>${escapedLoc}</loc></url>`;
  }

  return `<url><loc>${escapedLoc}</loc>${escapedLastmod ? `<lastmod>${escapedLastmod}</lastmod>` : ""}${imageNodes}</url>`;
}

async function resolveDatasetProductsForImages(slug, limit = 8) {
  const dataSet = await ProductDataSet.findOne({
    slug,
    isDeleted: false,
    isActive: { $ne: false },
  })
    .select("products")
    .lean();
  const entries = (Array.isArray(dataSet?.products) ? dataSet.products : [])
    .sort((a, b) => Number(a?.priority || 0) - Number(b?.priority || 0))
    .slice(0, limit);
  const productIds = entries.map((entry) => entry?.productId).filter(Boolean);
  if (productIds.length === 0) {
    return [];
  }
  const products = await Product.find({
    _id: { $in: productIds },
    isDeleted: false,
    isActive: true,
  })
    .select("title images")
    .lean();
  const productById = new Map(products.map((product) => [String(product._id), product]));
  return entries.map((entry) => productById.get(String(entry.productId))).filter(Boolean);
}

async function buildBangaloreImageSitemapEntries(siteUrl) {
  const imageMap = new Map();
  const addImage = (loc, title) => {
    const absoluteLoc = toAbsoluteImageUrl(loc, siteUrl);
    if (!absoluteLoc || imageMap.has(absoluteLoc)) {
      return;
    }
    imageMap.set(absoluteLoc, { loc: absoluteLoc, title });
  };

  BANGALORE_HERO_IMAGES.forEach((image) => addImage(image.url, image.title));

  const [trendingProducts, premiumProducts, customerFeeds] = await Promise.all([
    resolveDatasetProductsForImages("high-performance", 8),
    resolveDatasetProductsForImages("3-year-warranty", 8),
    CustomerFeed.find({ status: "active" })
      .sort({ displayOrder: 1, createdAt: -1 })
      .limit(1000)
      .select("imagePath thumbnailPath customerName city laptopModel caption altText")
      .lean(),
  ]);

  [...trendingProducts, ...premiumProducts].forEach((product) => {
    const title = String(product?.title || "").trim();
    (Array.isArray(product?.images) ? product.images : []).forEach((imageUrl) => addImage(imageUrl, title));
  });

  customerFeeds.forEach((item) => {
    const title =
      String(item?.altText || "").trim() ||
      buildCustomerFeedAltText({
        customerName: item?.customerName,
        city: item?.city,
        laptopModel: item?.laptopModel,
        fallbackCaption: item?.caption,
      });
    addImage(item?.imagePath || item?.thumbnailPath, title);
  });

  return Array.from(imageMap.values());
}

export async function GET() {
  const siteUrl = getSiteBaseUrl();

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
      CityPage.find({ isDeleted: false, status: "public" })
        .select("slug updatedAt")
        .lean(),
      Page.find({ isDeleted: false, pageType: { $ne: "home" } })
        .select("slug updatedAt pageType")
        .lean(),
    ]);

    const entries = [];
    const defaultStaticPages = getDefaultStaticPageSummaries();

    products.forEach((item) => {
      if (!item?.slug) {
        return;
      }
      entries.push({
        loc: `${siteUrl}/product/${item.slug}/`,
        updatedAt: item.updatedAt || null,
      });
    });

    categories.forEach((item) => {
      if (!item?.slug) {
        return;
      }
      entries.push({
        loc: `${siteUrl}/${item.slug}/`,
        updatedAt: item.updatedAt || null,
      });
    });

    blogs.forEach((item) => {
      if (!item?.slug) {
        return;
      }
      entries.push({
        loc: `${siteUrl}/${item.slug}/`,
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
        loc: `${siteUrl}/tag/${slug}/`,
        updatedAt: null,
      });
    });

    productTagSlugs.forEach((slug) => {
      entries.push({
        loc: `${siteUrl}/product-tag/${slug}/`,
        updatedAt: null,
      });
    });

    cityPages.forEach((item) => {
      if (!item?.slug) {
        return;
      }
      entries.push({
        loc: `${siteUrl}/${item.slug}/`,
        updatedAt: item.updatedAt || null,
      });
    });

    pages.forEach((item) => {
      if (!item?.slug) {
        return;
      }
      entries.push({
        loc: `${siteUrl}/${item.slug}/`,
        updatedAt: item.updatedAt || null,
      });
    });

    const pageSlugSet = new Set(pages.map((item) => item?.slug).filter(Boolean));
    defaultStaticPages.forEach((item) => {
      if (!item?.slug || pageSlugSet.has(item.slug)) {
        return;
      }
      entries.push({
        loc: `${siteUrl}/${item.slug}/`,
        updatedAt: null,
      });
    });

    entries.sort((a, b) => {
      const aTime = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
      const bTime = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      return bTime - aTime;
    });

    const bangaloreUrl = `${siteUrl}/second-hand-laptop-in-bangalore/`;
    const bangaloreImages = await buildBangaloreImageSitemapEntries(siteUrl);
    const xmlItems = entries.map((entry) =>
      buildUrlNode({
        loc: entry.loc,
        lastmod: toIsoDate(entry.updatedAt),
        images: entry.loc === bangaloreUrl ? bangaloreImages : [],
      }),
    );

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${xmlItems.join("\n")}\n</urlset>`;

    return new NextResponse(xml, {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
      },
    });
  } catch (error) {
    console.error("Failed to generate sitemap_index.xml", error);
    return NextResponse.json(
      { success: false, message: "Failed to generate sitemap." },
      { status: 500 },
    );
  }
}
