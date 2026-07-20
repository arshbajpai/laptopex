import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { cleanupRfidLeadDataBatch } from "@/utils/rfidOwnershipCleanup";

function normalizeBoolean(value, fallback = false) {
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "string") {
    const text = value.trim().toLowerCase();
    if (["1", "true", "yes", "y"].includes(text)) {
      return true;
    }
    if (["0", "false", "no", "n"].includes(text)) {
      return false;
    }
  }
  return fallback;
}

function normalizeLimit(value, fallback = 500) {
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.max(1, Math.min(5000, parsed));
}

function normalizeRfids(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => String(item || "").trim().toUpperCase())
    .filter((item) => /^LAPX-[A-Z0-9]{6,32}$/.test(item));
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }
  if (!auth?.admin?.isSuperAdmin) {
    return NextResponse.json(
      { success: false, message: "Only super admin can run RFID cleanup." },
      { status: 403 },
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const dryRun = normalizeBoolean(body?.dryRun, false);
    const limit = normalizeLimit(body?.limit, 500);
    const rfids = normalizeRfids(body?.rfids);

    await connectToDatabase();
    const report = await cleanupRfidLeadDataBatch({
      rfids,
      limit,
      dryRun,
    });

    return NextResponse.json(
      {
        success: true,
        dryRun,
        limit,
        totalProcessed: report.totalProcessed,
        totalContactDeleted: report.totalContactDeleted,
        totalCrmDeleted: report.totalCrmDeleted,
        totalContactUpdated: report.totalContactUpdated,
        totalCrmUpdated: report.totalCrmUpdated,
        totalAssignmentUpdated: report.totalAssignmentUpdated,
        rows: report.rows,
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json({ success: false, message: "RFID cleanup failed." }, { status: 500 });
  }
}
