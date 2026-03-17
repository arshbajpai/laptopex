import { NextResponse } from "next/server";
import { buildSiteUrl } from "@/utils/siteBaseUrl";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.redirect(buildSiteUrl("/sitemap_index.xml"), 301);
}
