import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import SeoSettings from "@/models/SeoSettings";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canManageSeoRedirects } from "@/config/user-access";
import {
  normalizeGlobalSeoDefaultsFromPayload,
  normalizeSeoIntegrations,
  normalizeSeoSettingsForResponse,
} from "@/utils/seoIntegrations";

function normalizeRobotsContent(value) {
  if (typeof value !== "string") {
    return { error: "robotsContent must be a string." };
  }

  return { value: value.replace(/\r\n/g, "\n") };
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }
  if (!canManageSeoRedirects(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to manage SEO settings." },
      { status: 403 },
    );
  }

  try {
    await connectToDatabase();

    const settings = await SeoSettings.findOne({}).sort({ updatedAt: -1 }).lean();

    return NextResponse.json({
      success: true,
      settings: normalizeSeoSettingsForResponse(settings),
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch SEO settings." },
      { status: 500 },
    );
  }
}

export async function PUT(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }
  if (!canManageSeoRedirects(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to manage SEO settings." },
      { status: 403 },
    );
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

    const existingSettings = await SeoSettings.findOne({}).sort({ updatedAt: -1 }).lean();
    const nextIntegrations = normalizeSeoIntegrations({
      ...(existingSettings?.integrations && typeof existingSettings.integrations === "object"
        ? existingSettings.integrations
        : {}),
      ...(body?.integrations && typeof body.integrations === "object" ? body.integrations : {}),
    });
    const nextDefaults = normalizeGlobalSeoDefaultsFromPayload({
      ...(existingSettings && typeof existingSettings === "object" ? existingSettings : {}),
      ...(body?.defaults && typeof body.defaults === "object" ? body.defaults : {}),
    });

    const settings = await SeoSettings.findOneAndUpdate(
      {},
      {
        $set: {
          robotsContent: robotsContentResult.value,
          ...nextDefaults,
          integrations: nextIntegrations,
        },
      },
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: true },
    ).lean();

    return NextResponse.json({
      success: true,
      message: "SEO settings updated successfully.",
      settings: normalizeSeoSettingsForResponse(settings),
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
