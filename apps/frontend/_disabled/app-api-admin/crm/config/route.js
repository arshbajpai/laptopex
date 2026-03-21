import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessCrm, canManageCrmAssignments } from "@/config/user-access";
import { getCrmConfig, saveCrmConfig } from "@/utils/crmConfig";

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

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canAccessCrm(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to view CRM settings." },
      { status: 403 },
    );
  }

  try {
    await connectToDatabase();
    const config = await getCrmConfig();

    return NextResponse.json(
      {
        success: true,
        config,
      },
      { status: 200 },
    );
  } catch (error) {
    return handleDatabaseError(error, "Failed to load CRM settings.");
  }
}

export async function PUT(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canManageCrmAssignments(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "Only Manager or Super Admin can update CRM settings." },
      { status: 403 },
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const leadStatuses = Array.isArray(body?.leadStatuses) ? body.leadStatuses : [];
    const leadQualities = Array.isArray(body?.leadQualities) ? body.leadQualities : [];

    if (leadStatuses.length === 0 || leadQualities.length === 0) {
      return NextResponse.json(
        { success: false, message: "Lead status and quality lists are required." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const updated = await saveCrmConfig({
      leadStatuses,
      leadQualities,
      updatedByUserId: auth.admin.id,
    });

    return NextResponse.json(
      {
        success: true,
        message: "CRM settings updated successfully.",
        config: updated,
      },
      { status: 200 },
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    return handleDatabaseError(error, normalizeText(error?.message) || "Failed to save CRM settings.");
  }
}
