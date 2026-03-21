import mongoose from "mongoose";
import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { BUYER_ROLE_IDS, normalizeRoleId, normalizeUserStatus } from "@/config/user-access";

const CLIENT_MANAGEMENT_PERMISSION_KEY = "admin.users";

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

function normalizePhoneDigits(value) {
  return normalizeText(value).replace(/\D+/g, "");
}

function hasAdminPermission(admin, permissionKey, mode = "view") {
  if (admin?.isSuperAdmin) {
    return true;
  }

  const key = normalizeText(permissionKey);
  if (!key) {
    return true;
  }

  const tokens = Array.isArray(admin?.permissions) ? admin.permissions : [];
  if (mode === "edit") {
    return tokens.includes(`${key}:edit`);
  }

  return tokens.includes(`${key}:view`) || tokens.includes(`${key}:edit`);
}

function toClientPayload(userDoc) {
  return {
    id: userDoc?._id?.toString?.() || "",
    userId: userDoc?._id?.toString?.() || "",
    name: normalizeText(userDoc?.name),
    email: normalizeEmail(userDoc?.email),
    mobileNumber: normalizeText(userDoc?.mobileNumber || userDoc?.phone),
    status: normalizeUserStatus(userDoc?.status, userDoc?.isActive === false ? "inactive" : "active"),
    loginType: normalizeText(userDoc?.loginType || "password"),
    lastLogin: userDoc?.lastLoginAt ? new Date(userDoc.lastLoginAt).toISOString() : "",
    createdAt: userDoc?.createdAt ? new Date(userDoc.createdAt).toISOString() : "",
    updatedAt: userDoc?.updatedAt ? new Date(userDoc.updatedAt).toISOString() : "",
  };
}

function isClientRole(roleValue) {
  const role = normalizeRoleId(roleValue);
  return BUYER_ROLE_IDS.map((item) => normalizeRoleId(item)).includes(role);
}

function getClientId(params) {
  return normalizeText(params?.id);
}

export async function GET(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!hasAdminPermission(auth.admin, CLIENT_MANAGEMENT_PERMISSION_KEY, "view")) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to view client users." },
      { status: 403 },
    );
  }

  try {
    const clientId = getClientId(params);
    if (!mongoose.Types.ObjectId.isValid(clientId)) {
      return NextResponse.json(
        { success: false, message: "Invalid client id." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const client = await User.findById(clientId)
      .select(
        "_id name email mobileNumber phone role roleId roleName status isActive loginType lastLoginAt createdAt updatedAt",
      )
      .lean();

    if (!client || !isClientRole(client.role)) {
      return NextResponse.json(
        { success: false, message: "Client user not found." },
        { status: 404 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        client: toClientPayload(client),
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch client user." },
      { status: 500 },
    );
  }
}

export async function PATCH(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!hasAdminPermission(auth.admin, CLIENT_MANAGEMENT_PERMISSION_KEY, "edit")) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to update client users." },
      { status: 403 },
    );
  }

  try {
    const clientId = getClientId(params);
    if (!mongoose.Types.ObjectId.isValid(clientId)) {
      return NextResponse.json(
        { success: false, message: "Invalid client id." },
        { status: 400 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const update = {};

    if (body?.name !== undefined) {
      const name = normalizeText(body.name);
      if (!name) {
        return NextResponse.json(
          { success: false, message: "Name cannot be empty." },
          { status: 400 },
        );
      }
      update.name = name;
    }

    if (body?.mobileNumber !== undefined) {
      const mobileNumber = normalizeText(body.mobileNumber);
      const digits = normalizePhoneDigits(mobileNumber);
      if (digits.length < 10 || digits.length > 15) {
        return NextResponse.json(
          { success: false, message: "Please enter a valid mobile number." },
          { status: 400 },
        );
      }
      update.mobileNumber = mobileNumber;
      update.phone = mobileNumber;
    }

    if (body?.status !== undefined) {
      const status = normalizeUserStatus(body.status, "");
      if (!status || !["active", "inactive"].includes(status)) {
        return NextResponse.json(
          { success: false, message: "Invalid status selected." },
          { status: 400 },
        );
      }
      update.status = status;
      update.isActive = status === "active";
    }

    if (Object.keys(update).length === 0) {
      return NextResponse.json(
        { success: false, message: "No valid fields to update." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const existing = await User.findById(clientId).select("_id role").lean();
    if (!existing || !isClientRole(existing.role)) {
      return NextResponse.json(
        { success: false, message: "Client user not found." },
        { status: 404 },
      );
    }

    const updated = await User.findByIdAndUpdate(clientId, { $set: update }, { returnDocument: "after" })
      .select(
        "_id name email mobileNumber phone role roleId roleName status isActive loginType lastLoginAt createdAt updatedAt",
      )
      .lean();

    if (!updated) {
      return NextResponse.json(
        { success: false, message: "Client user not found." },
        { status: 404 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Client user updated successfully.",
        client: toClientPayload(updated),
      },
      { status: 200 },
    );
  } catch (error) {
    if (error?.code === 11000) {
      return NextResponse.json(
        { success: false, message: "Mobile number already in use." },
        { status: 409 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to update client user." },
      { status: 500 },
    );
  }
}
