import { NextResponse } from "next/server";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessCrm } from "@/config/user-access";
import { getRequestIp } from "@/utils/requestIp";
import {
  listExcludedTrackingIps,
  normalizeIpAddress,
  upsertExcludedTrackingIp,
} from "@/utils/trackingIpExclusions";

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
      { success: false, message: "You do not have permission to access CRM." },
      { status: 403 },
    );
  }

  try {
    const rows = await listExcludedTrackingIps();
    const currentIp = normalizeIpAddress(getRequestIp(request));
    return NextResponse.json(
      {
        success: true,
        currentIp,
        rows,
      },
      { status: 200 },
    );
  } catch (error) {
    return handleDatabaseError(error, "Failed to load excluded tracking IPs.");
  }
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }
  if (!canAccessCrm(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to update CRM settings." },
      { status: 403 },
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const requestedIp = normalizeText(body?.ipAddress || body?.ip);
    const currentIp = normalizeIpAddress(getRequestIp(request));
    const targetIp = normalizeIpAddress(requestedIp || currentIp);
    const note = normalizeText(body?.note);

    if (!targetIp) {
      return NextResponse.json(
        { success: false, message: "Unable to detect current IP address." },
        { status: 400 },
      );
    }

    const result = await upsertExcludedTrackingIp({
      ipAddress: targetIp,
      note,
      admin: auth.admin,
    });

    if (!result.success) {
      return NextResponse.json(
        { success: false, message: result.message || "Failed to exclude IP." },
        { status: 400 },
      );
    }

    const rows = await listExcludedTrackingIps();
    return NextResponse.json(
      {
        success: true,
        message: "IP excluded from visitor tracking and existing data cleaned.",
        item: result.item,
        rows,
      },
      { status: 200 },
    );
  } catch (error) {
    return handleDatabaseError(error, "Failed to exclude tracking IP.");
  }
}

