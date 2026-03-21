import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import SeoSettings from "@/models/SeoSettings";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canManageSeoRedirects } from "@/config/user-access";
import { extractSeoIntegrationsFromHtml, normalizeSeoSettingsForResponse } from "@/utils/seoIntegrations";

const LIVE_SITE_URL = "https://www.laptopex.com/";

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canManageSeoRedirects(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to import SEO settings." },
      { status: 403 },
    );
  }

  try {
    const response = await fetch(LIVE_SITE_URL, {
      method: "GET",
      cache: "no-store",
      headers: {
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        "accept-language": "en-US,en;q=0.9",
      },
    });

    if (!response.ok) {
      return NextResponse.json(
        { success: false, message: `Live site fetch failed with status ${response.status}.` },
        { status: 502 },
      );
    }

    const html = await response.text();
    const importedIntegrations = extractSeoIntegrationsFromHtml(html);

    await connectToDatabase();
    const settings = await SeoSettings.findOneAndUpdate(
      {},
      { $set: { integrations: importedIntegrations } },
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: true },
    ).lean();

    return NextResponse.json({
      success: true,
      message: "Live SEO integrations imported successfully.",
      settings: normalizeSeoSettingsForResponse(settings),
      importedIntegrations,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to import SEO settings from live site." },
      { status: 500 },
    );
  }
}

