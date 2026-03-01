import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import SeoSettings from "@/models/SeoSettings";
import { authorizeAdminRequest } from "@/utils/adminAuth";

function normalizeRobotsContent(value) {
  if (typeof value !== "string") {
    return { error: "robotsContent must be a string." };
  }

  return { value: value.replace(/\r\n/g, "\n") };
}

export async function GET(request) {
  const auth = authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    await connectToDatabase();

    const settings = await SeoSettings.findOne({}).sort({ updatedAt: -1 }).lean();

    return NextResponse.json({
      success: true,
      settings: settings || { robotsContent: "" },
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch SEO settings." },
      { status: 500 },
    );
  }
}

export async function PUT(request) {
  const auth = authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json();
    const robotsContentResult = normalizeRobotsContent(body?.robotsContent);

    if (robotsContentResult.error) {
      return NextResponse.json(
        { success: false, message: robotsContentResult.error },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const settings = await SeoSettings.findOneAndUpdate(
      {},
      { $set: { robotsContent: robotsContentResult.value } },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    ).lean();

    return NextResponse.json({
      success: true,
      message: "SEO settings updated successfully.",
      settings,
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to update SEO settings." },
      { status: 500 },
    );
  }
}
