import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import CityPage from "@/models/CityPage";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { getCityPageStaticPaths } from "@/utils/publicStaticPaths";
import { revalidateAndWarmStaticPaths } from "@/utils/staticRevalidation";
import { isValidObjectId } from "@/utils/cmsPayload";

function getCityPageId(params) {
  return typeof params?.id === "string" ? params.id.trim() : "";
}

export async function POST(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getCityPageId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid city page id." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const cityPage = await CityPage.findById(id)
      .select("slug status isDeleted")
      .lean();

    if (!cityPage) {
      return NextResponse.json(
        { success: false, message: "City page not found." },
        { status: 404 },
      );
    }

    if (cityPage.isDeleted || cityPage.status !== "public" || !cityPage.slug) {
      return NextResponse.json(
        {
          success: false,
          message: "Only public city pages can be regenerated.",
        },
        { status: 400 },
      );
    }

    const paths = getCityPageStaticPaths(cityPage);
    const warmResults = await revalidateAndWarmStaticPaths(request, { paths });

    return NextResponse.json({
      success: true,
      message: "City page static version regenerated successfully.",
      regeneratedAt: new Date().toISOString(),
      paths,
      warmResults,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to regenerate city page static version." },
      { status: 500 },
    );
  }
}
