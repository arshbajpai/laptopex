import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { isAdminRole } from "@/config/user-access";
import { PASSWORD_RULES_TEXT, isStrongPassword } from "@/utils/passwords";

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

function toProfilePayload(userDoc) {
  return {
    id: userDoc?._id?.toString?.() || "",
    name: normalizeText(userDoc?.name),
    email: normalizeEmail(userDoc?.email),
    mobileNumber: normalizeText(userDoc?.mobileNumber || userDoc?.phone),
    whatsappNumber: normalizeText(userDoc?.whatsappNumber),
    role: normalizeText(userDoc?.role),
    roleId: normalizeText(userDoc?.roleId),
    roleName: normalizeText(userDoc?.roleName),
    accessRoleId: normalizeText(userDoc?.accessRoleId || userDoc?.roleId),
    accessRoleName: normalizeText(userDoc?.accessRoleName || userDoc?.roleName),
    permissions: Array.isArray(userDoc?.permissions) ? userDoc.permissions : [],
    status: normalizeText(userDoc?.status || (userDoc?.isActive ? "active" : "inactive")),
    lastLogin: userDoc?.lastLoginAt ? new Date(userDoc.lastLoginAt).toISOString() : "",
  };
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    await connectToDatabase();
    const user = await User.findById(auth.admin.id)
      .select(
        "_id name email mobileNumber whatsappNumber phone role roleId roleName accessRoleId accessRoleName permissions status isActive lastLoginAt",
      )
      .lean();

    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json(
        { success: false, message: "Profile not found." },
        { status: 404 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        profile: toProfilePayload(user),
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch profile." },
      { status: 500 },
    );
  }
}

export async function PATCH(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json().catch(() => ({}));
    const name = body?.name !== undefined ? normalizeText(body.name) : undefined;
    const mobileNumber =
      body?.mobileNumber !== undefined ? normalizeText(body.mobileNumber) : undefined;
    const whatsappNumber =
      body?.whatsappNumber !== undefined ? normalizeText(body.whatsappNumber) : undefined;
    const currentPassword = String(body?.currentPassword || "");
    const newPassword = String(body?.newPassword || "");
    const confirmNewPassword = String(body?.confirmNewPassword || "");
    const wantsPasswordChange = Boolean(newPassword || confirmNewPassword || currentPassword);

    await connectToDatabase();

    const user = await User.findById(auth.admin.id);
    if (!user || !isAdminRole(user.role)) {
      return NextResponse.json(
        { success: false, message: "Profile not found." },
        { status: 404 },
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

    if (wantsPasswordChange) {
      if (!currentPassword || !newPassword || !confirmNewPassword) {
        return NextResponse.json(
          { success: false, message: "Current and new password fields are required." },
          { status: 400 },
        );
      }

      const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.password);
      if (!isCurrentPasswordValid) {
        return NextResponse.json(
          { success: false, message: "Current password is incorrect." },
          { status: 400 },
        );
      }

      if (newPassword !== confirmNewPassword) {
        return NextResponse.json(
          { success: false, message: "New password and confirm password do not match." },
          { status: 400 },
        );
      }

      if (!isStrongPassword(newPassword)) {
        return NextResponse.json(
          { success: false, message: PASSWORD_RULES_TEXT },
          { status: 400 },
        );
      }

      updatePayload.password = await bcrypt.hash(newPassword, 10);
      updatePayload.passwordResetTokenHash = "";
      updatePayload.passwordResetExpiresAt = null;
    }

    updatePayload.updatedAt = new Date();
    const updatedUser = await User.findByIdAndUpdate(
      user._id,
      { $set: updatePayload },
      { returnDocument: "after", runValidators: true },
    ).lean();
    if (!updatedUser) {
      return NextResponse.json(
        { success: false, message: "Profile not found." },
        { status: 404 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: wantsPasswordChange
          ? "Profile and password updated successfully."
          : "Profile updated successfully.",
        profile: toProfilePayload(updatedUser),
      },
      { status: 200 },
    );
  } catch (error) {
    if (error?.name === "ValidationError") {
      const firstError = Object.values(error.errors || {})[0];
      const message = normalizeText(firstError?.message) || "Validation failed.";
      return NextResponse.json(
        { success: false, message },
        { status: 400 },
      );
    }

    console.error("Admin profile update failed:", error);
    return NextResponse.json(
      { success: false, message: "Failed to update profile." },
      { status: 500 },
    );
  }
}
