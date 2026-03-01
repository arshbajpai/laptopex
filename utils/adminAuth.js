import { NextResponse } from "next/server";
import { verifyToken } from "@/utils/auth";

export function authorizeAdminRequest(request) {
  const token = request.cookies.get("admin_token")?.value;

  if (!token) {
    return {
      error: NextResponse.json(
        { success: false, message: "Authentication required." },
        { status: 401 },
      ),
    };
  }

  const decoded = verifyToken(token);

  if (!decoded) {
    return {
      error: NextResponse.json(
        { success: false, message: "Invalid or expired token." },
        { status: 401 },
      ),
    };
  }

  if (decoded.role !== "admin") {
    return {
      error: NextResponse.json(
        { success: false, message: "Forbidden." },
        { status: 403 },
      ),
    };
  }

  return { admin: decoded };
}
