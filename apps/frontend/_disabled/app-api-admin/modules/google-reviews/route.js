import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  buildGoogleReviewsStats,
  ensureGoogleReviewsSeeded,
  listAdminGoogleReviews,
  toAdminGoogleReviewsSettings,
} from "@/utils/googleReviews";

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

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    await connectToDatabase();
    await ensureGoogleReviewsSeeded();

    const settingsDoc = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();
    const reviews = await listAdminGoogleReviews();

    return NextResponse.json({
      success: true,
      settings: toAdminGoogleReviewsSettings(settingsDoc),
      stats: buildGoogleReviewsStats(reviews),
      reviews,
    });
  } catch (error) {
    return handleDatabaseError(error, "Failed to load Google reviews module.");
  }
}
