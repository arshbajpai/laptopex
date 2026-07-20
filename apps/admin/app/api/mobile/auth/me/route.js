import { NextResponse } from "next/server";
import { authorizeAdminRequest } from "@/utils/adminAuth";

function normalizeText(value) {
  return String(value || "").trim();
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  return NextResponse.json({
    success: true,
    user: {
      id: normalizeText(auth?.admin?.id),
      name: normalizeText(auth?.admin?.name),
      email: normalizeText(auth?.admin?.email).toLowerCase(),
      role: normalizeText(auth?.admin?.role),
      roleId: normalizeText(auth?.admin?.roleId || auth?.admin?.accessRoleId),
      roleName: normalizeText(auth?.admin?.roleName || auth?.admin?.accessRoleName),
      permissions: Array.isArray(auth?.admin?.permissions) ? auth.admin.permissions : [],
    },
  });
}
