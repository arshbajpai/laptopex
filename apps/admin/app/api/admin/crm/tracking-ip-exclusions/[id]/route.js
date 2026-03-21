import { NextResponse } from "next/server";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessCrm } from "@/config/user-access";
import { removeExcludedTrackingIpById } from "@/utils/trackingIpExclusions";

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

export async function DELETE(request, { params }) {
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
    const result = await removeExcludedTrackingIpById(params?.id);
    if (!result.deleted) {
      return NextResponse.json({ success: false, message: "IP entry not found." }, { status: 404 });
    }
    return NextResponse.json(
      { success: true, message: "IP removed from exclusion list." },
      { status: 200 },
    );
  } catch (error) {
    return handleDatabaseError(error, "Failed to remove excluded tracking IP.");
  }
}

