import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { DEFAULT_FOOTER_SETTINGS } from "@/config/footer-settings-defaults";
import { toPublicFooterSettings } from "@/utils/footerSettingsPayload";

export async function GET() {
  try {
    await connectToDatabase();
    const settings = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();

    return NextResponse.json({
      success: true,
      settings: toPublicFooterSettings(settings),
    });
  } catch {
    return NextResponse.json(
      {
        success: true,
        settings: DEFAULT_FOOTER_SETTINGS,
      },
      { status: 200 },
    );
  }
}

