import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import ProductDataSet from "@/models/ProductDataSet";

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

export async function GET() {
  try {
    await connectToDatabase();

    const dataSets = await ProductDataSet.find({
      isDeleted: false,
      isActive: { $ne: false },
    })
      .sort({ createdAt: -1 })
      .select("name slug products")
      .lean();

    return NextResponse.json({
      success: true,
      dataSets: dataSets.map((item) => ({
        _id: item._id,
        name: item.name,
        slug: item.slug,
        productsCount: Array.isArray(item.products) ? item.products.length : 0,
      })),
    });
  } catch (error) {
    return buildErrorResponse(error, "Failed to fetch product data sets.");
  }
}
