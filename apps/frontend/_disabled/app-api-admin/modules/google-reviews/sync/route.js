import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  buildGoogleReviewsStats,
  ensureGoogleReviewsSeeded,
  listAdminGoogleReviews,
  syncGoogleReviewsFromGoogle,
  toAdminGoogleReviewsSettings,
} from "@/utils/googleReviews";
import { revalidateGoogleReviewConsumerPages } from "@/utils/googleReviewsRevalidation";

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

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    await connectToDatabase();
    await ensureGoogleReviewsSeeded();
    const settingsDoc = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();
    const syncResult = await syncGoogleReviewsFromGoogle({ settingsDoc, force: true });
    if (!syncResult?.success) {
      return NextResponse.json(
        { success: false, message: syncResult?.message || "Failed to sync Google reviews." },
        { status: 400 },
      );
    }

    const latestSettings = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();
    const reviews = await listAdminGoogleReviews();

    await revalidateGoogleReviewConsumerPages(request);

    return NextResponse.json({
      success: true,
      message: syncResult?.message || "Google reviews synced successfully.",
      sync: syncResult,
      settings: toAdminGoogleReviewsSettings(latestSettings),
      stats: buildGoogleReviewsStats(reviews),
      reviews,
    });
  } catch (error) {
    await Settings.findOneAndUpdate(
      {},
      {
        $set: {
          googleReviewsLastSyncStatus: "failed",
          googleReviewsLastSyncMessage:
            String(error?.message || "Failed to sync Google reviews.").trim(),
        },
      },
      { upsert: true, setDefaultsOnInsert: true },
    ).catch(() => {});

    return handleDatabaseError(error, "Failed to sync Google reviews.");
  }
}
