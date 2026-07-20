import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessCrm } from "@/config/user-access";
import { getCrmConfig, normalizeCrmOptionKey, saveCrmConfig } from "@/utils/crmConfig";

function normalizeText(value) {
  return String(value || "").trim();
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

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canAccessCrm(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to add lost reasons." },
      { status: 403 },
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const label = normalizeText(body?.label || body?.reason).slice(0, 120);
    const key = normalizeCrmOptionKey(body?.key || label);

    if (!label || !key) {
      return NextResponse.json(
        { success: false, message: "Valid lost reason is required." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const current = await getCrmConfig();
    const existing = Array.isArray(current?.lostReasonOptions) ? current.lostReasonOptions : [];
    const existingIndex = existing.findIndex((item) => normalizeCrmOptionKey(item?.key) === key);

    if (existingIndex >= 0) {
      const updatedExisting = [...existing];
      updatedExisting[existingIndex] = {
        ...updatedExisting[existingIndex],
        label: updatedExisting[existingIndex]?.label || label,
        isActive: true,
      };

      const config = await saveCrmConfig({
        lostReasonOptions: updatedExisting,
        updatedByUserId: auth?.admin?.id,
      });

      return NextResponse.json(
        {
          success: true,
          message: "Lost reason option already exists.",
          option: updatedExisting[existingIndex],
          config,
        },
        { status: 200 },
      );
    }

    const nextSortOrder =
      existing.length > 0 ? Math.max(...existing.map((item) => Number(item?.sortOrder) || 0)) + 10 : 0;
    const nextOption = {
      key,
      label,
      isActive: true,
      isDefault: false,
      sortOrder: nextSortOrder,
    };

    const config = await saveCrmConfig({
      lostReasonOptions: [...existing, nextOption],
      updatedByUserId: auth?.admin?.id,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Lost reason option added successfully.",
        option: nextOption,
        config,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    return handleDatabaseError(error, "Failed to add lost reason option.");
  }
}
