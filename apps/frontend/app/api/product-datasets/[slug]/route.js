import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Product from "@/models/Product";
import ProductDataSet from "@/models/ProductDataSet";
import { getSiteBaseUrl } from "@/utils/siteBaseUrl";
import { getProductWarrantyLabel } from "@/utils/productWarranty";
import { resolveProductCardPricing } from "@/utils/productCardPricing";

function parseLimit(value) {
  if (!value) {
    return undefined;
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return undefined;
  }

  return Math.min(parsed, 100);
}

function buildErrorResponse(error, fallbackMessage) {
  const isMongoSelectionError =
    error?.name === "MongooseServerSelectionError" ||
    /Could not connect to any servers/i.test(String(error?.message || ""));

  if (isMongoSelectionError) {
    return NextResponse.json(
      {
        success: false,
        message:
          "Database connection failed. Please whitelist your current IP in MongoDB Atlas Network Access and try again.",
      },
      { status: 503 },
    );
  }

  return NextResponse.json({ success: false, message: fallbackMessage }, { status: 500 });
}

function toProductCardPayload(product, dataSetPriority) {
  const pricing = resolveProductCardPricing(product);

  return {
    _id: product?._id,
    title: product?.title || "",
    slug: product?.slug || "",
    basePrice: pricing.basePrice,
    comparePrice: pricing.comparePrice,
    images: Array.isArray(product?.images) ? product.images.slice(0, 2) : [],
    warrantyLabel: getProductWarrantyLabel(product, "3 Year Warranty"),
    dataSetPriority,
  };
}

export async function GET(request, context) {
  try {
    const params = context?.params;
    const requestUrl =
      request?.nextUrl && typeof request.nextUrl === "object"
        ? request.nextUrl
        : new URL(String(request?.url || `${getSiteBaseUrl()}/`));
    const pathnameSegments = String(requestUrl.pathname || "")
      .split("/")
      .filter(Boolean);
    const slugFromPath = pathnameSegments[pathnameSegments.length - 1] || "";
    const slug =
      typeof params?.slug === "string" && params.slug.trim()
        ? params.slug.trim()
        : decodeURIComponent(slugFromPath).trim();
    if (!slug) {
      return NextResponse.json(
        { success: false, message: "Invalid product data set slug." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const dataSet = await ProductDataSet.findOne({
      slug,
      isDeleted: false,
      isActive: { $ne: false },
    })
      .select("name slug products")
      .lean();

    if (!dataSet) {
      return NextResponse.json(
        { success: false, message: "Product data set not found." },
        { status: 404 },
      );
    }

    const entries = Array.isArray(dataSet.products) ? dataSet.products : [];
    const sortedEntries = [...entries].sort((a, b) => a.priority - b.priority);
    const limit = parseLimit(requestUrl.searchParams.get("limit"));
    const limitedEntries = limit ? sortedEntries.slice(0, limit) : sortedEntries;

    const productIds = limitedEntries.map((item) => item.productId);
    const products = await Product.find({
      _id: { $in: productIds },
      isDeleted: false,
    })
      .select(
        "title slug basePrice comparePrice variations.price variations.comparePrice variations.stock variations.stockStatus images warranty attributes.warranty productAttributes filterAttributeIndex",
      )
      .lean();

    const productById = new Map(products.map((product) => [String(product._id), product]));
    const orderedProducts = limitedEntries
      .map((entry) => {
        const product = productById.get(String(entry.productId));
        if (!product) {
          return null;
        }
        return toProductCardPayload(product, entry.priority);
      })
      .filter(Boolean);

    return NextResponse.json({
      success: true,
      dataSet: {
        _id: dataSet._id,
        name: dataSet.name,
        slug: dataSet.slug,
      },
      products: orderedProducts,
    });
  } catch (error) {
    return buildErrorResponse(error, "Failed to fetch product data set products.");
  }
}
