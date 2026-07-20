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

function normalizeOptionalRecaptchaSecret(value) {
  if (typeof value !== "string") {
    return { provided: false, value: "" };
  }

  const normalized = value.trim();
  if (!normalized) {
    return { provided: false, value: "" };
  }

  if (!/^[A-Za-z0-9_-]{20,200}$/.test(normalized)) {
    return { error: "reCAPTCHA secret key format is invalid." };
  }

  return { provided: true, value: normalized };
}

function buildSeoSettingsResponse(settings) {
  return {
    ...normalizeSeoSettingsForResponse(settings),
    recaptcha: {
      secretConfigured: Boolean(settings?.recaptchaSecretKey),
    },
  };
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

    const settings = await SeoSettings.findOne({})
      .sort({ updatedAt: -1 })
      .select("+recaptchaSecretKey")
      .lean();

    return NextResponse.json({
      success: true,
      settings: buildSeoSettingsResponse(settings),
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
    const recaptchaSecretResult = normalizeOptionalRecaptchaSecret(body?.recaptchaSecretKey);

    if (robotsContentResult.error) {
      return NextResponse.json(
        { success: false, message: robotsContentResult.error },
        { status: 400 },
      );
    }
    if (recaptchaSecretResult.error) {
      return NextResponse.json(
        { success: false, message: recaptchaSecretResult.error },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const existingSettings = await SeoSettings.findOne({})
      .sort({ updatedAt: -1 })
      .select("+recaptchaSecretKey")
      .lean();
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

    const updateFields = {
      robotsContent: robotsContentResult.value,
      ...nextDefaults,
      integrations: nextIntegrations,
    };
    if (recaptchaSecretResult.provided) {
      updateFields.recaptchaSecretKey = recaptchaSecretResult.value;
    }

    const settings = await SeoSettings.findOneAndUpdate(
      {},
      {
        $set: updateFields,
      },
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: true },
    )
      .select("+recaptchaSecretKey")
      .lean();

    return NextResponse.json({
      success: true,
      message: "SEO settings updated successfully.",
      settings: buildSeoSettingsResponse(settings),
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
