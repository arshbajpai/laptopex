import { NextResponse } from "next/server";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessVisitorCrm } from "@/config/user-access";

export async function GET(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }
  if (!canAccessVisitorCrm(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to access Visitor CRM." },
      { status: 403 },
    );
  }

  return NextResponse.json(
    {
      success: true,
      session: {
        sessionId: String(params?.sessionId || "").trim().toUpperCase(),
      },
      leadSummary: {
        total: 0,
        hot: 0,
        warm: 0,
        cold: 0,
      },
      timeline: [],
      message: "Session activity timeline has been disabled. Only landing page analytics is retained.",
    },
    { status: 200 },
  );
}
