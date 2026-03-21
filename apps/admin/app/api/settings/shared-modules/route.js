import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { toPublicSharedModulesSettings } from "@/utils/sharedModulesPayload";
import { DEFAULT_SHARED_MODULE_SETTINGS } from "@/config/shared-modules-defaults";

export async function GET() {
  try {
    await connectToDatabase();
    const settings = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();

    return NextResponse.json({
      success: true,
      settings: toPublicSharedModulesSettings(settings),
    });
  } catch {
    return NextResponse.json(
      {
        success: true,
        settings: DEFAULT_SHARED_MODULE_SETTINGS,
      },
      { status: 200 },
    );
  }
}
