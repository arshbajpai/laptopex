import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { isAdminRequestFromNextRequest } from "@/utils/cityPageAccess";
import { resolveAboutPageDataFromSettings } from "@/config/about-page-defaults";

export async function GET(request) {
  try {
    await connectToDatabase();
    const settings = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();
    const isAdmin = isAdminRequestFromNextRequest(request);
    const resolved = resolveAboutPageDataFromSettings(settings, { isAdmin });

    return NextResponse.json({
      success: true,
      source: resolved.source,
      aboutPage: resolved.page,
      hasPublished: resolved.hasPublished,
    });
  } catch {
    const resolved = resolveAboutPageDataFromSettings(null, { isAdmin: false });
    return NextResponse.json({
      success: true,
      source: "default",
      aboutPage: resolved.page,
      hasPublished: false,
    });
  }
}
