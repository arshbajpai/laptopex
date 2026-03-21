import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Page from "@/models/Page";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { getCmsPageStaticPaths } from "@/utils/publicStaticPaths";
import { revalidateAndWarmStaticPaths } from "@/utils/staticRevalidation";
import { getDefaultStaticPageBySlug } from "@/utils/staticPageDefaults";

function getSlug(params) {
  return typeof params?.slug === "string" ? params.slug.trim().toLowerCase() : "";
}

export async function POST(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const slug = getSlug(params);
    if (!slug) {
      return NextResponse.json({ success: false, message: "Invalid slug." }, { status: 400 });
    }

    await connectToDatabase();

    const page = await Page.findOne({
      slug,
      isDeleted: false,
    })
      .select("slug")
      .lean();

    if (!page && !getDefaultStaticPageBySlug(slug)) {
      return NextResponse.json(
        { success: false, message: "Page not found." },
        { status: 404 },
      );
    }

    const paths = getCmsPageStaticPaths(slug);
    const warmResults = await revalidateAndWarmStaticPaths(request, { paths });

    return NextResponse.json({
      success: true,
      message: "Page static version regenerated successfully.",
      regeneratedAt: new Date().toISOString(),
      paths,
      warmResults,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to regenerate page static version." },
      { status: 500 },
    );
  }
}
