import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { toPublicPopupSettings } from "@/utils/popupSettingsPayload";
import { DEFAULT_POPUP_SETTINGS } from "@/config/popup-settings-defaults";

export async function GET() {
  try {
    await connectToDatabase();
    const settings = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();

    return NextResponse.json({
      success: true,
      settings: toPublicPopupSettings(settings),
    });
  } catch {
    return NextResponse.json(
      {
        success: true,
        settings: DEFAULT_POPUP_SETTINGS,
      },
      { status: 200 },
    );
  }
}
