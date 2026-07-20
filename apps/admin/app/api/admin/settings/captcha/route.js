import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import SeoSettings from "@/models/SeoSettings";
import { canConfigureCaptchaSettings } from "@/config/user-access";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { normalizeSeoIntegrations } from "@/utils/seoIntegrations";

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeRecaptchaSiteKey(value) {
  const normalized = normalizeText(value);
  if (!normalized) {
    return { value: "" };
  }
  if (!/^6L[A-Za-z0-9_-]{20,200}$/.test(normalized)) {
    return { error: "reCAPTCHA site key format is invalid." };
  }
  return { value: normalized };
}

function normalizeOptionalRecaptchaSecret(value) {
  const normalized = normalizeText(value);
  if (!normalized) {
    return { provided: false, value: "" };
  }
  if (!/^6L[A-Za-z0-9_-]{20,200}$/.test(normalized)) {
    return { error: "reCAPTCHA secret key format is invalid." };
  }
  return { provided: true, value: normalized };
}

function canAccessCaptchaSettings(admin) {
  return canConfigureCaptchaSettings(admin?.role || admin?.roleId || admin?.accessRoleId);
}

function toCaptchaSettingsResponse(settings) {
  return {
    siteKey: normalizeText(settings?.integrations?.recaptchaSiteKey),
    secretConfigured: Boolean(normalizeText(settings?.recaptchaSecretKey)),
    updatedAt: settings?.updatedAt || null,
  };
}

function handleDatabaseError(error, fallbackMessage) {
  const isMongoSelectionError =
    error?.name === "MongooseServerSelectionError" ||
    /Could not connect to any servers/i.test(String(error?.message || ""));

  if (isMongoSelectionError) {
    return NextResponse.json(
      {
        success: false,
        message:
          "Database connection failed. Please whitelist your current IP in MongoDB Atlas Network Access and try again.",
      },
      { status: 503 },
    );
  }

  return NextResponse.json({ success: false, message: fallbackMessage }, { status: 500 });
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }
  if (!canAccessCaptchaSettings(auth.admin)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to manage captcha settings." },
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
      settings: toCaptchaSettingsResponse(settings),
    });
  } catch (error) {
    return handleDatabaseError(error, "Failed to fetch captcha settings.");
  }
}

export async function PUT(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }
  if (!canAccessCaptchaSettings(auth.admin)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to manage captcha settings." },
      { status: 403 },
    );
  }

  try {
    const body = await request.json();
    const siteKeyResult = normalizeRecaptchaSiteKey(body?.siteKey);
    const secretResult = normalizeOptionalRecaptchaSecret(body?.secretKey);

    if (siteKeyResult.error) {
      return NextResponse.json({ success: false, message: siteKeyResult.error }, { status: 400 });
    }
    if (secretResult.error) {
      return NextResponse.json({ success: false, message: secretResult.error }, { status: 400 });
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
      recaptchaSiteKey: siteKeyResult.value,
    });

    const updateFields = {
      integrations: nextIntegrations,
    };
    if (secretResult.provided) {
      updateFields.recaptchaSecretKey = secretResult.value;
    }

    const settings = await SeoSettings.findOneAndUpdate(
      {},
      { $set: updateFields },
      {
        sort: { updatedAt: -1, _id: -1 },
        returnDocument: "after",
        upsert: true,
        setDefaultsOnInsert: true,
        runValidators: true,
      },
    )
      .select("+recaptchaSecretKey")
      .lean();

    return NextResponse.json({
      success: true,
      message: "Captcha settings updated successfully.",
      settings: toCaptchaSettingsResponse(settings),
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    return handleDatabaseError(error, "Failed to update captcha settings.");
  }
}
