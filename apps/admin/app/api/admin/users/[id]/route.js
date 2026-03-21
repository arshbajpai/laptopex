import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  ADMIN_ROLE_IDS,
  SUPER_ADMIN_ROLE_IDS,
  isSuperAdminRole,
  normalizeRoleId,
  normalizeUserStatus,
  toRoleMetadata,
} from "@/config/user-access";
import { findAdminRoleByKey, flattenPermissionTokens } from "@/utils/adminRoles";

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

function toUserPayload(userDoc) {
  const roleMeta = toRoleMetadata(userDoc?.role);
  const accessRoleId = normalizeRoleId(userDoc?.accessRoleId) || roleMeta.roleId || roleMeta.role || "";
  const accessRoleName = normalizeText(userDoc?.accessRoleName) || roleMeta.roleName || "";
  return {
    id: userDoc?._id?.toString?.() || "",
    userId: userDoc?._id?.toString?.() || "",
    name: normalizeText(userDoc?.name),
    email: normalizeEmail(userDoc?.email),
    mobileNumber: normalizeText(userDoc?.mobileNumber || userDoc?.phone),
    whatsappNumber: normalizeText(userDoc?.whatsappNumber),
    role: accessRoleId,
    roleId: accessRoleId,
    roleName: accessRoleName,
    baseRole: roleMeta.roleId || roleMeta.role || "",
    baseRoleName: roleMeta.roleName || "",
    status: normalizeUserStatus(userDoc?.status, userDoc?.isActive === false ? "inactive" : "active"),
    lastLogin: userDoc?.lastLoginAt ? new Date(userDoc.lastLoginAt).toISOString() : "",
    createdAt: userDoc?.createdAt ? new Date(userDoc.createdAt).toISOString() : "",
    updatedAt: userDoc?.updatedAt ? new Date(userDoc.updatedAt).toISOString() : "",
  };
}

async function ensureAnotherActiveSuperAdminExists(excludedUserId) {
  const count = await User.countDocuments({
    _id: { $ne: excludedUserId },
    role: { $in: SUPER_ADMIN_ROLE_IDS },
    isActive: { $ne: false },
    $or: [{ status: "active" }, { status: { $exists: false } }, { status: null }],
  });
  return count > 0;
}

export async function PATCH(request, context) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!auth.admin.isSuperAdmin) {
    return NextResponse.json(
      { success: false, message: "Only Super Admin can update users." },
      { status: 403 },
    );
  }

  try {
    const params = await Promise.resolve(context?.params);
    const userId = params?.id;
    if (!userId) {
      return NextResponse.json({ success: false, message: "User id is required." }, { status: 400 });
    }

    const body = await request.json().catch(() => ({}));
    const name = body?.name !== undefined ? normalizeText(body.name) : undefined;
    const mobileNumber =
      body?.mobileNumber !== undefined ? normalizeText(body.mobileNumber) : undefined;
    const whatsappNumber =
      body?.whatsappNumber !== undefined ? normalizeText(body.whatsappNumber) : undefined;
    const role = body?.role !== undefined ? normalizeRoleId(body.role) : undefined;
    const status = body?.status !== undefined ? normalizeUserStatus(body.status, "") : undefined;
    const email = body?.email !== undefined ? normalizeEmail(body.email) : undefined;

    await connectToDatabase();

    const user = await User.findById(userId);
    if (!user || !ADMIN_ROLE_IDS.includes(normalizeRoleId(user.role))) {
      return NextResponse.json({ success: false, message: "User not found." }, { status: 404 });
    }

    if (email && email !== normalizeEmail(user.email)) {
      return NextResponse.json(
        { success: false, message: "Email cannot be edited." },
        { status: 400 },
      );
    }

    let selectedRole = null;
    if (role) {
      selectedRole = await findAdminRoleByKey(role);
      if (!selectedRole) {
        return NextResponse.json(
          { success: false, message: "Invalid or inactive role selected." },
          { status: 400 },
        );
      }
    }

    const nextRole = selectedRole?.baseRole || normalizeRoleId(user.role);
    const nextStatus =
      status ||
      normalizeUserStatus(user.status, user.isActive === false ? "inactive" : "active");

    if (status && !["active", "inactive"].includes(status)) {
      return NextResponse.json(
        { success: false, message: "Invalid status selected." },
        { status: 400 },
      );
    }

    const currentIsSuperAdmin = isSuperAdminRole(user.role);
    const nextIsSuperAdmin = isSuperAdminRole(nextRole);
    const superAdminLosingPrivilege =
      currentIsSuperAdmin && (!nextIsSuperAdmin || nextStatus !== "active");

    if (superAdminLosingPrivilege) {
      const hasAnotherSuperAdmin = await ensureAnotherActiveSuperAdminExists(user._id);
      if (!hasAnotherSuperAdmin) {
        return NextResponse.json(
          {
            success: false,
            message: "At least one active Super Admin is required.",
          },
          { status: 400 },
        );
      }
    }

    if (auth.admin.id === user._id.toString() && nextStatus !== "active") {
      return NextResponse.json(
        { success: false, message: "You cannot deactivate your own account." },
        { status: 400 },
      );
    }

    const updatePayload = {};
    if (name !== undefined) {
      updatePayload.name = name;
    }
    if (mobileNumber !== undefined) {
      updatePayload.mobileNumber = mobileNumber;
      updatePayload.phone = mobileNumber;
    }
    if (whatsappNumber !== undefined) {
      updatePayload.whatsappNumber = whatsappNumber;
    }
    if (role !== undefined) {
      const roleMeta = toRoleMetadata(selectedRole.baseRole);
      updatePayload.role = selectedRole.baseRole;
      updatePayload.roleId = roleMeta.roleId;
      updatePayload.roleName = roleMeta.roleName;
      updatePayload.accessRoleId = selectedRole.key;
      updatePayload.accessRoleName = selectedRole.name;
      updatePayload.permissions = flattenPermissionTokens(selectedRole.permissions);
    }
    if (status !== undefined) {
      updatePayload.status = status;
      updatePayload.isActive = status === "active";
    }

    const updatedUser = await User.findByIdAndUpdate(
      userId,
      { $set: updatePayload },
      { returnDocument: "after", runValidators: true },
    );
    if (!updatedUser) {
      return NextResponse.json({ success: false, message: "User not found." }, { status: 404 });
    }

    return NextResponse.json(
      {
        success: true,
        message: "User updated successfully.",
        user: toUserPayload(updatedUser),
      },
      { status: 200 },
    );
  } catch (error) {
    if (error?.code === 11000) {
      return NextResponse.json(
        { success: false, message: "Email already in use." },
        { status: 409 },
      );
    }

    if (error?.name === "CastError") {
      return NextResponse.json(
        { success: false, message: "Invalid user id." },
        { status: 400 },
      );
    }

    if (error?.name === "ValidationError") {
      const firstError = Object.values(error.errors || {})[0];
      const message = normalizeText(firstError?.message) || "Validation failed.";
      return NextResponse.json(
        { success: false, message },
        { status: 400 },
      );
    }

    console.error("Admin user update failed:", error);
    const debugMessage =
      process.env.NODE_ENV !== "production"
        ? normalizeText(error?.message) || "Failed to update user."
        : "Failed to update user.";
    return NextResponse.json(
      { success: false, message: debugMessage },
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
      { success: false, message: "Only Super Admin can delete users." },
      { status: 403 },
    );
  }

  try {
    const params = await Promise.resolve(context?.params);
    const userId = params?.id;
    if (!userId) {
      return NextResponse.json(
        { success: false, message: "User id is required." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const user = await User.findById(userId)
      .select("_id role status isActive")
      .lean();
    if (!user || !ADMIN_ROLE_IDS.includes(normalizeRoleId(user.role))) {
      return NextResponse.json({ success: false, message: "User not found." }, { status: 404 });
    }

    if (auth.admin.id === String(user._id)) {
      return NextResponse.json(
        { success: false, message: "You cannot delete your own account." },
        { status: 400 },
      );
    }

    const currentStatus = normalizeUserStatus(
      user.status,
      user.isActive === false ? "inactive" : "active",
    );
    const deletingActiveSuperAdmin = isSuperAdminRole(user.role) && currentStatus === "active";
    if (deletingActiveSuperAdmin) {
      const hasAnotherSuperAdmin = await ensureAnotherActiveSuperAdminExists(user._id);
      if (!hasAnotherSuperAdmin) {
        return NextResponse.json(
          {
            success: false,
            message: "At least one active Super Admin is required.",
          },
          { status: 400 },
        );
      }
    }

    await User.deleteOne({ _id: user._id });

    return NextResponse.json(
      { success: true, message: "User deleted successfully." },
      { status: 200 },
    );
  } catch (error) {
    if (error?.name === "CastError") {
      return NextResponse.json(
        { success: false, message: "Invalid user id." },
        { status: 400 },
      );
    }

    console.error("Admin user delete failed:", error);
    const debugMessage =
      process.env.NODE_ENV !== "production"
        ? normalizeText(error?.message) || "Failed to delete user."
        : "Failed to delete user.";
    return NextResponse.json(
      { success: false, message: debugMessage },
      { status: 500 },
    );
  }
}
