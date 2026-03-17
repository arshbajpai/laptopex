import { NextResponse } from "next/server";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildSiteUrl } from "@/utils/siteBaseUrl";

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const sitemapUrl = buildSiteUrl("/sitemap_index.xml");
    const response = await fetch(sitemapUrl, {
      method: "GET",
      cache: "no-store",
      headers: {
        "x-laptopex-sitemap-refresh": "1",
      },
    });

    if (!response.ok) {
      return NextResponse.json(
        { success: false, message: "Failed to regenerate sitemap." },
        { status: 500 },
      );
    }

    return NextResponse.json({
      success: true,
      message: "Sitemap regenerated successfully.",
      url: sitemapUrl,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to regenerate sitemap." },
      { status: 500 },
    );
  }
}
