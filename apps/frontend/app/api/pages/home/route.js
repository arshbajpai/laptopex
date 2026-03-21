import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { isAdminRequestFromNextRequest } from "@/utils/cityPageAccess";
import { resolveHomePageDataFromSettings } from "@/config/home-page-defaults";

export async function GET(request) {
  try {
    await connectToDatabase();
    const settings = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();
    const isAdmin = isAdminRequestFromNextRequest(request);
    const resolved = resolveHomePageDataFromSettings(settings, { isAdmin });

    return NextResponse.json({
      success: true,
      source: resolved.source,
      homePage: resolved.page,
      hasPublished: resolved.hasPublished,
    });
  } catch {
    const resolved = resolveHomePageDataFromSettings(null, { isAdmin: false });
    return NextResponse.json({
      success: true,
      source: "default",
      homePage: resolved.page,
      hasPublished: false,
    });
  }
}
