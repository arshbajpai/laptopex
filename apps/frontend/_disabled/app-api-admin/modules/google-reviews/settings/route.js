import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  buildGoogleReviewsSettingsPayload,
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

export async function PUT(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json();
    const payloadResult = buildGoogleReviewsSettingsPayload(body);
    if (payloadResult.error) {
      return NextResponse.json(
        { success: false, message: payloadResult.error },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const settings = await Settings.findOneAndUpdate(
      {},
      { $set: payloadResult.value },
      {
        sort: { updatedAt: -1, _id: -1 },
        returnDocument: "after",
        upsert: true,
        setDefaultsOnInsert: true,
        runValidators: true,
      },
    ).lean();

    await revalidateGoogleReviewConsumerPages(request);

    return NextResponse.json({
      success: true,
      message: "Google review settings updated successfully.",
      settings: toAdminGoogleReviewsSettings(settings),
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }
    return handleDatabaseError(error, "Failed to update Google review settings.");
  }
}
