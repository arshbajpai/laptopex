import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import CityModule from "@/models/CityModule";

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

    const cities = await CityModule.find({
      isDeleted: false,
      isActive: { $ne: false },
    })
      .sort({ cityName: 1, createdAt: -1 })
      .select("cityName href")
      .lean();

    return NextResponse.json({
      success: true,
      cities: cities.map((item) => ({
        _id: item._id,
        cityName: item.cityName,
        href: item.href,
      })),
    });
  } catch (error) {
    return buildErrorResponse(error, "Failed to fetch city module entries.");
  }
}
