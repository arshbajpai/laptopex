import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Category from "@/models/Category";

export async function GET(request) {
  try {
    const slug = request.nextUrl.searchParams.get("slug")?.trim();

    await connectToDatabase();

    if (slug) {
      const category = await Category.findOne({ slug, isDeleted: false }).lean();

      if (!category) {
        return NextResponse.json(
          { success: false, message: "Category not found." },
          { status: 404 },
        );
      }

      return NextResponse.json({
        success: true,
        category,
      });
    }

    const categories = await Category.find({ isDeleted: false })
      .sort({ createdAt: -1 })
      .lean();

    return NextResponse.json({
      success: true,
      categories,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch categories." },
      { status: 500 },
    );
  }
}
