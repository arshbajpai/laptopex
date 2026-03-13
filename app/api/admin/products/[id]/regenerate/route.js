import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Category from "@/models/Category";
import Product from "@/models/Product";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { getProductStaticPaths } from "@/utils/publicStaticPaths";
import { revalidateAndWarmStaticPaths } from "@/utils/staticRevalidation";
import { isValidObjectId } from "@/utils/productPayload";
import { getProductDetailCacheTag } from "@/utils/cacheTags";

function getProductId(params) {
  return typeof params?.id === "string" ? params.id.trim() : "";
}

export async function POST(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getProductId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid product id." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const product = await Product.findById(id)
      .select("slug categoryId categoryIds tagSlugs isActive isDeleted")
      .lean();

    if (!product) {
      return NextResponse.json(
        { success: false, message: "Product not found." },
        { status: 404 },
      );
    }

    if (product.isDeleted || product.isActive === false || !product.slug) {
      return NextResponse.json(
        {
          success: false,
          message: "Only active public products can be regenerated.",
        },
        { status: 400 },
      );
    }

    const categoryIds = Array.isArray(product.categoryIds)
      ? product.categoryIds.filter(Boolean)
      : product.categoryId
        ? [product.categoryId]
        : [];

    const categories = categoryIds.length
      ? await Category.find({
          _id: { $in: categoryIds },
          isDeleted: false,
          isActive: true,
        })
          .select("slug")
          .lean()
      : [];

    const paths = getProductStaticPaths(product, categories);
    const warmResults = await revalidateAndWarmStaticPaths(request, {
      paths,
      tags: [getProductDetailCacheTag(product.slug)],
    });

    return NextResponse.json({
      success: true,
      message: "Product page static version regenerated successfully.",
      regeneratedAt: new Date().toISOString(),
      paths,
      warmResults,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to regenerate product static version." },
      { status: 500 },
    );
  }
}
