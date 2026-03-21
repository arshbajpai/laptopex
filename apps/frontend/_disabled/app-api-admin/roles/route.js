import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import AdminRole from "@/models/AdminRole";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  ADMIN_PERMISSION_CATALOG,
  getBaseRoleOptions,
  listAdminRoles,
  normalizePermissionMatrix,
  normalizeRoleKey,
} from "@/utils/adminRoles";
import { CREATABLE_ADMIN_ROLE_IDS, normalizeRoleId } from "@/config/user-access";

function normalizeText(value) {
  return String(value || "").trim();
}

function isValidRoleName(value) {
  const text = normalizeText(value);
  return text.length >= 2 && text.length <= 60;
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!auth.admin.isSuperAdmin) {
    return NextResponse.json(
      { success: false, message: "Only Super Admin can manage roles." },
      { status: 403 },
    );
  }

  try {
    await connectToDatabase();
    const roles = await listAdminRoles();
    return NextResponse.json(
      {
        success: true,
        roles,
        permissionCatalog: ADMIN_PERMISSION_CATALOG,
        baseRoleOptions: getBaseRoleOptions(),
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("Failed to fetch roles:", error);
    return NextResponse.json(
      { success: false, message: "Failed to fetch roles." },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!auth.admin.isSuperAdmin) {
    return NextResponse.json(
      { success: false, message: "Only Super Admin can create roles." },
      { status: 403 },
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const name = normalizeText(body?.name);
    const key = normalizeRoleKey(body?.key || name);
    const description = normalizeText(body?.description);
    const baseRole = normalizeRoleId(body?.baseRole);
    const isActive = body?.isActive !== false;
    const permissions = normalizePermissionMatrix(body?.permissions || []);

    if (!isValidRoleName(name)) {
      return NextResponse.json(
        { success: false, message: "Role name must be between 2 and 60 characters." },
        { status: 400 },
      );
    }

    if (!key) {
      return NextResponse.json(
        { success: false, message: "Role key is required." },
        { status: 400 },
      );
    }

    if (!CREATABLE_ADMIN_ROLE_IDS.includes(baseRole)) {
      return NextResponse.json(
        { success: false, message: "Invalid base role selected." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const exists = await AdminRole.exists({ key });
    if (exists) {
      return NextResponse.json(
        { success: false, message: "Role key already exists." },
        { status: 409 },
      );
    }

    const created = await AdminRole.create({
      name,
      key,
      description,
      baseRole,
      isActive,
      permissions,
      isSystem: false,
      createdBy: auth.admin.id,
      updatedBy: auth.admin.id,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Role created successfully.",
        role: {
          id: created._id?.toString() || "",
          name: created.name,
          key: created.key,
          description: created.description || "",
          baseRole: created.baseRole,
          isSystem: Boolean(created.isSystem),
          isActive: created.isActive !== false,
          permissions: normalizePermissionMatrix(created.permissions || []),
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (error?.code === 11000) {
      return NextResponse.json(
        { success: false, message: "Role key already exists." },
        { status: 409 },
      );
    }

    console.error("Failed to create role:", error);
    return NextResponse.json(
      { success: false, message: "Failed to create role." },
      { status: 500 },
    );
  }
}

