import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import CityPage from "@/models/CityPage";
import { isAdminRequestFromNextRequest, toRenderableCityPage } from "@/utils/cityPageAccess";

function getSlug(params) {
  return typeof params?.slug === "string" ? params.slug.trim() : "";
}

function handleDatabaseError(error, fallbackMessage) {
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

export async function GET(request, { params }) {
  try {
    const slug = getSlug(params);
    if (!slug) {
      return NextResponse.json(
        { success: false, message: "Invalid city page slug." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const cityPage = await CityPage.findOne({ slug, isDeleted: false }).lean();
    if (!cityPage) {
      return NextResponse.json(
        { success: false, message: "City page not found." },
        { status: 404 },
      );
    }

    const isAdmin = isAdminRequestFromNextRequest(request);
    if (cityPage.status !== "public" && !isAdmin) {
      return NextResponse.json(
        { success: false, message: "City page not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      cityPage: toRenderableCityPage(cityPage),
    });
  } catch (error) {
    return handleDatabaseError(error, "Failed to fetch city page.");
  }
}

