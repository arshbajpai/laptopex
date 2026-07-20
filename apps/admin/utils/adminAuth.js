import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import { isAdminRole, isSuperAdminRole } from "@/config/user-access";
import { verifyToken } from "@/utils/auth";

function readTokenFromAuthHeader(request) {
  const authHeader = String(
    request?.headers?.get?.("authorization") || request?.headers?.get?.("Authorization") || "",
  ).trim();
  if (!authHeader) {
    return "";
  }
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return "";
  }
  return String(match[1] || "").trim();
}

function readTokenFromRequest(request) {
  const cookieToken = request.cookies.get("admin_token")?.value;
  if (cookieToken) {
    return cookieToken;
  }
  const bearerToken = readTokenFromAuthHeader(request);
  if (bearerToken) {
    return bearerToken;
  }
  const rawHeaderToken = String(request?.headers?.get?.("x-admin-token") || "").trim();
  return rawHeaderToken;
}

export async function authorizeAdminRequest(request) {
  const token = readTokenFromRequest(request);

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

  if (!isAdminRole(decoded.role) || !decoded.id) {
    return {
      error: NextResponse.json(
        { success: false, message: "Forbidden." },
        { status: 403 },
      ),
    };
  }

  try {
    await connectToDatabase();
    const user = await User.findById(decoded.id)
      .select(
        "_id name email role roleId roleName accessRoleId accessRoleName permissions status isActive mobileNumber whatsappNumber",
      )
      .lean();

    if (!user || !isAdminRole(user.role) || user.status === "inactive" || user.isActive === false) {
      return {
        error: NextResponse.json(
          { success: false, message: "Account is inactive." },
          { status: 403 },
        ),
      };
    }

    return {
      admin: {
        id: user._id?.toString() || "",
        name: user.name || "",
        email: user.email || "",
        role: user.role || "",
        roleId: user.roleId || "",
        roleName: user.roleName || "",
        accessRoleId: user.accessRoleId || user.roleId || "",
        accessRoleName: user.accessRoleName || user.roleName || "",
        permissions: Array.isArray(user.permissions) ? user.permissions : [],
        status: user.status || "",
        mobileNumber: user.mobileNumber || "",
        whatsappNumber: user.whatsappNumber || "",
        isSuperAdmin: isSuperAdminRole(user.role),
      },
    };
  } catch {
    return {
      error: NextResponse.json(
        { success: false, message: "Authentication failed." },
        { status: 401 },
      ),
    };
  }
}
