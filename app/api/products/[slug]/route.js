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

    const categoryIds = Array.isArray(product.categoryIds)
      ? product.categoryIds.filter(Boolean)
      : [];
    if (categoryIds.length === 0 && product.categoryId) {
      categoryIds.push(product.categoryId);
    }

    const categories = categoryIds.length
      ? await Category.find({
          _id: { $in: categoryIds },
          isDeleted: false,
          isActive: true,
        })
          .select("_id name slug")
          .lean()
      : [];
    const categoryById = new Map(
      categories.map((item) => [String(item._id), item]),
    );
    const orderedCategories = categoryIds
      .map((id) => categoryById.get(String(id)))
      .filter(Boolean)
      .map((item) => ({
        name: item.name,
        slug: item.slug,
      }));

    if (orderedCategories.length > 0) {
      product.category = orderedCategories[0];
      product.categories = orderedCategories;
    }

    const [relatedProducts, reviewSummary] = await Promise.all([
      Product.find({
        _id: { $ne: product._id },
        isDeleted: false,
        isActive: true,
        ...(categoryIds.length > 0
          ? {
              $or: [
                { categoryId: { $in: categoryIds } },
                { categoryIds: { $in: categoryIds } },
              ],
            }
          : {}),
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
