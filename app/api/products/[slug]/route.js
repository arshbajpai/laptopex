import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Product from "@/models/Product";
import Category from "@/models/Category";
import { getReviewSummaryForProduct } from "@/utils/reviewSummary";

export async function GET(_request, { params }) {
  try {
    const slug = typeof params?.slug === "string" ? params.slug.trim() : "";

    if (!slug) {
      return NextResponse.json(
        { success: false, message: "Invalid product slug." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const product = await Product.findOne({
      slug,
      isDeleted: false,
      isActive: true,
    }).lean();

    if (!product) {
      return NextResponse.json(
        { success: false, message: "Product not found." },
        { status: 404 },
      );
    }

    const category = await Category.findOne({
      _id: product.categoryId,
      isDeleted: false,
      isActive: true,
    })
      .select("name slug")
      .lean();

    if (category) {
      product.category = {
        name: category.name,
        slug: category.slug,
      };
    }

    const [relatedProducts, reviewSummary] = await Promise.all([
      Product.find({
        _id: { $ne: product._id },
        categoryId: product.categoryId,
        isDeleted: false,
        isActive: true,
      })
        .sort({ createdAt: -1 })
        .limit(4)
        .lean(),
      getReviewSummaryForProduct(product._id),
    ]);

    product.reviewSummary = reviewSummary;

    return NextResponse.json({
      success: true,
      product,
      relatedProducts,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch product details." },
      { status: 500 },
    );
  }
}
