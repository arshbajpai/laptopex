import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { isAdminRole } from "@/config/user-access";
import { DEFAULT_SHARED_MODULE_SETTINGS } from "@/config/shared-modules-defaults";
import { normalizeInstagramUrl, normalizeText } from "@/utils/customerFeeds";

function ensurePermission(auth) {
  if (auth.error) {
    return auth.error;
  }

  if (!isAdminRole(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to manage happy customer settings." },
      { status: 403 },
    );
  }

  return null;
}

function toSettingsPayload(settingsDoc) {
  return {
    happyCustomersTitle:
      normalizeText(settingsDoc?.sharedHappyCustomersTitle, { maxLength: 120 }) ||
      DEFAULT_SHARED_MODULE_SETTINGS.happyCustomersTitle,
    happyCustomersProfileUrl:
      normalizeText(settingsDoc?.sharedHappyCustomersProfileUrl, { maxLength: 600 }) ||
      DEFAULT_SHARED_MODULE_SETTINGS.happyCustomersProfileUrl,
  };
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  const permissionError = ensurePermission(auth);
  if (permissionError) {
    return permissionError;
  }

  try {
    await connectToDatabase();
    const settingsDoc = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();

    return NextResponse.json({
      success: true,
      settings: toSettingsPayload(settingsDoc),
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to load settings." },
      { status: 500 },
    );
  }
}

export async function PUT(request) {
  const auth = await authorizeAdminRequest(request);
  const permissionError = ensurePermission(auth);
  if (permissionError) {
    return permissionError;
  }

  try {
    const body = await request.json().catch(() => ({}));
    const happyCustomersTitle =
      normalizeText(body?.happyCustomersTitle, { maxLength: 120 }) ||
      DEFAULT_SHARED_MODULE_SETTINGS.happyCustomersTitle;
    const profileUrlInput = normalizeText(body?.happyCustomersProfileUrl, { maxLength: 600 });
    const normalizedProfileUrl = profileUrlInput
      ? normalizeInstagramUrl(profileUrlInput)
      : DEFAULT_SHARED_MODULE_SETTINGS.happyCustomersProfileUrl;

    if (profileUrlInput && normalizedProfileUrl === null) {
      return NextResponse.json(
        { success: false, message: "Profile URL must be a valid Instagram URL." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const updated = await Settings.findOneAndUpdate(
      {},
      {
        $set: {
          sharedHappyCustomersTitle: happyCustomersTitle,
          sharedHappyCustomersProfileUrl:
            normalizedProfileUrl || DEFAULT_SHARED_MODULE_SETTINGS.happyCustomersProfileUrl,
        },
      },
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: true },
    ).lean();

    return NextResponse.json({
      success: true,
      message: "Happy customer section settings saved successfully.",
      settings: toSettingsPayload(updated),
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to save settings." },
      { status: 500 },
    );
  }
}
