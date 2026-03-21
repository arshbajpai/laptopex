import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import AdminRole from "@/models/AdminRole";
import User from "@/models/User";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { CREATABLE_ADMIN_ROLE_IDS, normalizeRoleId, toRoleMetadata } from "@/config/user-access";
import {
  flattenPermissionTokens,
  normalizePermissionMatrix,
  normalizeRoleKey,
} from "@/utils/adminRoles";

function normalizeText(value) {
  return String(value || "").trim();
}

function isValidRoleName(value) {
  const text = normalizeText(value);
  return text.length >= 2 && text.length <= 60;
}

export async function PATCH(request, context) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!auth.admin.isSuperAdmin) {
    return NextResponse.json(
      { success: false, message: "Only Super Admin can update roles." },
      { status: 403 },
    );
  }

  try {
    const params = await Promise.resolve(context?.params);
    const roleId = normalizeText(params?.id);
    if (!roleId) {
      return NextResponse.json(
        { success: false, message: "Role id is required." },
        { status: 400 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const name = body?.name !== undefined ? normalizeText(body.name) : undefined;
    const key = body?.key !== undefined ? normalizeRoleKey(body.key) : undefined;
    const description = body?.description !== undefined ? normalizeText(body.description) : undefined;
    const baseRole = body?.baseRole !== undefined ? normalizeRoleId(body.baseRole) : undefined;
    const isActive = body?.isActive !== undefined ? Boolean(body.isActive) : undefined;
    const permissions = body?.permissions !== undefined ? normalizePermissionMatrix(body.permissions) : undefined;

    await connectToDatabase();
    const currentRole = await AdminRole.findById(roleId);
    if (!currentRole) {
      return NextResponse.json(
        { success: false, message: "Role not found." },
        { status: 404 },
      );
    }

    if (currentRole.isSystem && key && key !== currentRole.key) {
      return NextResponse.json(
        { success: false, message: "System role key cannot be changed." },
        { status: 400 },
      );
    }

    if (name !== undefined && !isValidRoleName(name)) {
      return NextResponse.json(
        { success: false, message: "Role name must be between 2 and 60 characters." },
        { status: 400 },
      );
    }

    if (baseRole !== undefined && !CREATABLE_ADMIN_ROLE_IDS.includes(baseRole)) {
      return NextResponse.json(
        { success: false, message: "Invalid base role selected." },
        { status: 400 },
      );
    }

    if (key !== undefined && !key) {
      return NextResponse.json(
        { success: false, message: "Role key cannot be empty." },
        { status: 400 },
      );
    }

    if (key && key !== currentRole.key) {
      const exists = await AdminRole.exists({ _id: { $ne: currentRole._id }, key });
      if (exists) {
        return NextResponse.json(
          { success: false, message: "Role key already exists." },
          { status: 409 },
        );
      }
    }

    if (currentRole.isSystem && isActive === false) {
      return NextResponse.json(
        { success: false, message: "System role cannot be deactivated." },
        { status: 400 },
      );
    }

    const previousKey = currentRole.key;
    const previousName = currentRole.name;
    const previousBaseRole = currentRole.baseRole;
    const previousPermissions = normalizePermissionMatrix(currentRole.permissions || []);

    if (name !== undefined) {
      currentRole.name = name;
    }
    if (key !== undefined) {
      currentRole.key = key;
    }
    if (description !== undefined) {
      currentRole.description = description;
    }
    if (baseRole !== undefined) {
      currentRole.baseRole = baseRole;
    }
    if (isActive !== undefined) {
      currentRole.isActive = isActive;
    }
    if (permissions !== undefined) {
      currentRole.permissions = permissions;
    }
    currentRole.updatedBy = auth.admin.id;
    await currentRole.save();

    const normalizedNextPermissions = normalizePermissionMatrix(currentRole.permissions || []);
    const roleKeyChanged = previousKey !== currentRole.key;
    const roleNameChanged = previousName !== currentRole.name;
    const baseRoleChanged = previousBaseRole !== currentRole.baseRole;
    const permissionsChanged =
      JSON.stringify(previousPermissions) !== JSON.stringify(normalizedNextPermissions);

    if (roleKeyChanged || roleNameChanged || baseRoleChanged || permissionsChanged) {
      const roleMeta = toRoleMetadata(currentRole.baseRole);
      await User.updateMany(
        { accessRoleId: previousKey },
        {
          $set: {
            accessRoleId: currentRole.key,
            accessRoleName: currentRole.name,
            role: currentRole.baseRole,
            roleId: roleMeta.roleId,
            roleName: roleMeta.roleName,
            permissions: flattenPermissionTokens(normalizedNextPermissions),
          },
        },
      );
    }

    return NextResponse.json(
      { success: true, message: "Role updated successfully." },
      { status: 200 },
    );
  } catch (error) {
    if (error?.code === 11000) {
      return NextResponse.json(
        { success: false, message: "Role key already exists." },
        { status: 409 },
      );
    }

    console.error("Failed to update role:", error);
    return NextResponse.json(
      { success: false, message: "Failed to update role." },
      { status: 500 },
    );
  }
}

export async function DELETE(request, context) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!auth.admin.isSuperAdmin) {
    return NextResponse.json(
      { success: false, message: "Only Super Admin can delete roles." },
      { status: 403 },
    );
  }

  try {
    const params = await Promise.resolve(context?.params);
    const roleId = normalizeText(params?.id);
    if (!roleId) {
      return NextResponse.json(
        { success: false, message: "Role id is required." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const roleDoc = await AdminRole.findById(roleId).select("_id key name isSystem").lean();
    if (!roleDoc) {
      return NextResponse.json(
        { success: false, message: "Role not found." },
        { status: 404 },
      );
    }

    if (roleDoc.isSystem) {
      return NextResponse.json(
        { success: false, message: "System role cannot be deleted." },
        { status: 400 },
      );
    }

    const assignedUsers = await User.countDocuments({ accessRoleId: roleDoc.key });
    if (assignedUsers > 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Role is assigned to users. Reassign users before deleting this role.",
        },
        { status: 400 },
      );
    }

    await AdminRole.deleteOne({ _id: roleDoc._id });
    return NextResponse.json(
      { success: true, message: "Role deleted successfully." },
      { status: 200 },
    );
  } catch (error) {
    console.error("Failed to delete role:", error);
    return NextResponse.json(
      { success: false, message: "Failed to delete role." },
      { status: 500 },
    );
  }
}
