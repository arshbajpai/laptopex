import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  buildPopupSettingsPayload,
  toAdminPopupSettings,
} from "@/utils/popupSettingsPayload";
import { canConfigurePopupSettings } from "@/config/user-access";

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

function ensurePopupPermission(auth) {
  if (auth.error) {
    return auth.error;
  }

  if (!canConfigurePopupSettings(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to configure popup settings." },
      { status: 403 },
    );
  }

  return null;
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  const permissionError = ensurePopupPermission(auth);
  if (permissionError) {
    return permissionError;
  }

  try {
    await connectToDatabase();
    const settings = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();

    return NextResponse.json({
      success: true,
      settings: toAdminPopupSettings(settings),
    });
  } catch (error) {
    return handleDatabaseError(error, "Failed to fetch popup settings.");
  }
}

export async function PUT(request) {
  const auth = await authorizeAdminRequest(request);
  const permissionError = ensurePopupPermission(auth);
  if (permissionError) {
    return permissionError;
  }

  try {
    const body = await request.json();
    const payloadResult = buildPopupSettingsPayload(body);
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
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: true },
    ).lean();

    return NextResponse.json({
      success: true,
      message: "Popup settings updated successfully.",
      settings: toAdminPopupSettings(settings),
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }
    return handleDatabaseError(error, "Failed to update popup settings.");
  }
}
