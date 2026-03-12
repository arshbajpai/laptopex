import { NextResponse } from "next/server";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { HOME_PAGE_STATIC_TAG } from "@/utils/cacheTags";
import { revalidateAndWarmStaticPaths } from "@/utils/staticRevalidation";

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const warmResults = await revalidateAndWarmStaticPaths(request, {
      paths: ["/"],
      tags: [HOME_PAGE_STATIC_TAG],
    });

    return NextResponse.json({
      success: true,
      message: "Home page static version regenerated successfully.",
      regeneratedAt: new Date().toISOString(),
      warmResults,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to regenerate home page static version." },
      { status: 500 },
    );
  }
}
