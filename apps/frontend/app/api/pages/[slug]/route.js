import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Page from "@/models/Page";
import { getDefaultStaticPageBySlug } from "@/utils/staticPageDefaults";

function getSlug(params) {
  const slug = typeof params?.slug === "string" ? params.slug.trim().toLowerCase() : "";
  return slug;
}

export async function GET(_request, { params }) {
  const slug = getSlug(params);
  if (!slug) {
    return NextResponse.json({ success: false, message: "Invalid slug." }, { status: 400 });
  }

  try {
    await connectToDatabase();
    const page = await Page.findOne({ slug, isDeleted: false }).lean();

    if (page) {
      return NextResponse.json({
        success: true,
        source: "database",
        page,
      });
    }
  } catch {
    // Continue to fallback content when database is unavailable.
  }

  const fallbackPage = getDefaultStaticPageBySlug(slug);
  if (fallbackPage) {
    return NextResponse.json({
      success: true,
      source: "default",
      page: fallbackPage,
    });
  }

  return NextResponse.json({ success: false, message: "Page not found." }, { status: 404 });
}

