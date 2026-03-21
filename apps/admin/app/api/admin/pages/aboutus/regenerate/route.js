import { NextResponse } from "next/server";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { getCmsPageStaticPaths } from "@/utils/publicStaticPaths";
import { revalidateAndWarmStaticPaths } from "@/utils/staticRevalidation";

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const paths = getCmsPageStaticPaths("aboutus");
    const warmResults = await revalidateAndWarmStaticPaths(request, { paths });

    return NextResponse.json({
      success: true,
      message: "About Us static version regenerated successfully.",
      regeneratedAt: new Date().toISOString(),
      paths,
      warmResults,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to regenerate About Us static version." },
      { status: 500 },
    );
  }
}
