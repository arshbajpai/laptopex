import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { toPublicHeaderSettings } from "@/utils/headerSettingsPayload";
import { DEFAULT_HEADER_SETTINGS } from "@/config/header-settings-defaults";

export async function GET() {
  try {
    await connectToDatabase();
    const settings = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();

    return NextResponse.json({
      success: true,
      settings: toPublicHeaderSettings(settings),
    });
  } catch {
    return NextResponse.json(
      {
        success: true,
        settings: DEFAULT_HEADER_SETTINGS,
      },
      { status: 200 },
    );
  }
}

