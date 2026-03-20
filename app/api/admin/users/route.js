import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { PASSWORD_RULES_TEXT, isStrongPassword } from "@/utils/passwords";
import {
  ADMIN_ROLE_IDS,
  BUYER_ROLE_IDS,
  normalizeRoleId,
  normalizeUserStatus,
  toRoleMetadata,
} from "@/config/user-access";
import {
  findAdminRoleByKey,
  flattenPermissionTokens,
  listActiveAdminRoleOptions,
} from "@/utils/adminRoles";
import CustomerRfidLink from "@/models/CustomerRfidLink";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(value));
}

function normalizePhoneDigits(value) {
  return normalizeText(value).replace(/\D+/g, "");
}

function parsePositiveInt(value, fallback, fieldName) {
  if (value === null) {
    return { value: fallback };
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return { error: `${fieldName} must be a positive integer.` };
  }

  return { value: parsed };
}

function toUserPayload(userDoc, extra = {}) {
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
    rfidCount: Number(extra?.rfidCount) || 0,
    lastRfidSeenAt: extra?.lastRfidSeenAt ? new Date(extra.lastRfidSeenAt).toISOString() : "",
  };
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    await connectToDatabase();

    const searchParams = request.nextUrl.searchParams;
    const pageResult = parsePositiveInt(searchParams.get("page"), 1, "page");
    if (pageResult.error) {
      return NextResponse.json({ success: false, message: pageResult.error }, { status: 400 });
    }

    const limitResult = parsePositiveInt(searchParams.get("limit"), DEFAULT_LIMIT, "limit");
    if (limitResult.error) {
      return NextResponse.json({ success: false, message: limitResult.error }, { status: 400 });
    }

    const page = pageResult.value;
    const limit = Math.min(limitResult.value, MAX_LIMIT);
    const skip = (page - 1) * limit;

    const search = normalizeText(searchParams.get("search"));
    const roleFilter = normalizeRoleId(searchParams.get("role"));
    const statusFilter = normalizeUserStatus(searchParams.get("status"), "");
    const userType = normalizeText(searchParams.get("userType")).toLowerCase();
    const isClientView = userType === "client" || userType === "clients";

    const query = {
      role: { $in: isClientView ? BUYER_ROLE_IDS : ADMIN_ROLE_IDS },
    };

    if (!isClientView && roleFilter) {
      query.$and = [
        ...(Array.isArray(query.$and) ? query.$and : []),
        {
          $or: [{ accessRoleId: roleFilter }, { role: roleFilter }, { roleId: roleFilter }],
        },
      ];
    }

    if (statusFilter) {
      if (statusFilter === "active") {
        query.$and = [
          ...(Array.isArray(query.$and) ? query.$and : []),
          {
            $or: [{ status: "active" }, { status: { $exists: false } }, { status: null }],
          },
          { isActive: { $ne: false } },
        ];
      } else {
        query.status = statusFilter;
      }
    }

    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      query.$or = [
        { name: regex },
        { email: regex },
        { mobileNumber: regex },
        { whatsappNumber: regex },
      ];
    }

    const [users, totalCount] = await Promise.all([
      User.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .select(
          "_id name email mobileNumber whatsappNumber phone role roleId roleName accessRoleId accessRoleName status isActive lastLoginAt createdAt updatedAt",
        )
        .lean(),
      User.countDocuments(query),
    ]);

    const totalPages = totalCount === 0 ? 0 : Math.ceil(totalCount / limit);
    const roleOptions = isClientView ? [] : await listActiveAdminRoleOptions();
    let rfidStatsByUserId = new Map();

    if (isClientView && users.length > 0) {
      const userObjectIds = users.map((item) => item?._id).filter(Boolean);

      if (userObjectIds.length > 0) {
        const rfidStats = await CustomerRfidLink.aggregate([
          {
            $match: {
              customerUserId: { $in: userObjectIds },
            },
          },
          {
            $group: {
              _id: "$customerUserId",
              rfidCount: { $sum: 1 },
              lastRfidSeenAt: { $max: "$lastSeenAt" },
            },
          },
        ]);

        rfidStatsByUserId = new Map(
          (Array.isArray(rfidStats) ? rfidStats : []).map((item) => [
            String(item?._id || ""),
            {
              rfidCount: Number(item?.rfidCount) || 0,
              lastRfidSeenAt: item?.lastRfidSeenAt || null,
            },
          ]),
        );
      }
    }

    return NextResponse.json(
      {
        success: true,
        users: users.map((userDoc) =>
          toUserPayload(userDoc, rfidStatsByUserId.get(String(userDoc?._id || ""))),
        ),
        totalCount,
        totalPages,
        currentPage: page,
        roleOptions,
        viewType: isClientView ? "client" : "admin",
        currentAdmin: {
          id: auth.admin.id,
          role: auth.admin.role,
          roleId: auth.admin.roleId,
          roleName: auth.admin.roleName,
          isSuperAdmin: Boolean(auth.admin.isSuperAdmin),
        },
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch users." },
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
      { success: false, message: "Only Super Admin can create admin users." },
      { status: 403 },
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const name = normalizeText(body?.name);
    const email = normalizeEmail(body?.email);
    const mobileNumber = normalizeText(body?.mobileNumber);
    const whatsappNumber = normalizeText(body?.whatsappNumber);
    const role = normalizeRoleId(body?.role);
    const password = String(body?.password || "");
    const confirmPassword = String(body?.confirmPassword || "");
    const status = normalizeUserStatus(body?.status, "active");

    if (!name || !email || !mobileNumber || !role || !password || !confirmPassword) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Name, email, mobile number, role, password and confirm password are required.",
        },
        { status: 400 },
      );
    }

    if (!isValidEmail(email)) {
      return NextResponse.json(
        { success: false, message: "Please enter a valid email address." },
        { status: 400 },
      );
    }

    const mobileDigits = normalizePhoneDigits(mobileNumber);
    if (mobileDigits.length < 10 || mobileDigits.length > 15) {
      return NextResponse.json(
        { success: false, message: "Please enter a valid mobile number." },
        { status: 400 },
      );
    }

    if (password !== confirmPassword) {
      return NextResponse.json(
        { success: false, message: "Password and confirm password do not match." },
        { status: 400 },
      );
    }

    if (!isStrongPassword(password)) {
      return NextResponse.json(
        { success: false, message: PASSWORD_RULES_TEXT },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const selectedRole = await findAdminRoleByKey(role);
    if (!selectedRole) {
      return NextResponse.json(
        { success: false, message: "Invalid or inactive role selected." },
        { status: 400 },
      );
    }

    const existingUser = await User.exists({ email });
    if (existingUser) {
      return NextResponse.json(
        { success: false, message: "Email already in use." },
        { status: 409 },
      );
    }

    const roleMeta = toRoleMetadata(selectedRole.baseRole);
    const hashedPassword = await bcrypt.hash(password, 10);

    const now = new Date();
    const insertPayload = {
      name,
      email,
      mobileNumber,
      whatsappNumber,
      phone: mobileNumber,
      role: selectedRole.baseRole,
      roleId: roleMeta.roleId,
      roleName: roleMeta.roleName,
      password: hashedPassword,
      accessRoleId: selectedRole.key,
      accessRoleName: selectedRole.name,
      permissions: flattenPermissionTokens(selectedRole.permissions),
      status,
      isActive: status === "active",
      lastLoginAt: null,
      loginType: "password",
      createdAt: now,
      updatedAt: now,
    };

    const insertResult = await User.collection.insertOne(insertPayload);
    const createdUser = await User.findById(insertResult?.insertedId).lean();
    if (!createdUser) {
      return NextResponse.json(
        { success: false, message: "Failed to create user." },
        { status: 500 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "User created successfully.",
        user: toUserPayload(createdUser),
      },
      { status: 201 },
    );
  } catch (error) {
    if (
      error?.code === 11000 ||
      (error?.name === "MongoServerError" && /E11000/i.test(String(error?.message || "")))
    ) {
      const duplicateField = Object.keys(error?.keyPattern || {})[0] || "";
      const duplicateLabel =
        duplicateField === "email"
          ? "Email"
          : duplicateField === "mobileNumber"
            ? "Mobile number"
            : duplicateField === "phone"
              ? "Mobile number"
              : duplicateField === "whatsappNumber"
                ? "WhatsApp number"
                : "Value";
      return NextResponse.json(
        { success: false, message: `${duplicateLabel} already in use.` },
        { status: 409 },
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

    console.error("Admin user creation failed:", error);
    const debugMessage =
      process.env.NODE_ENV !== "production"
        ? normalizeText(error?.message) || "Failed to create user."
        : "Failed to create user.";
    return NextResponse.json(
      { success: false, message: debugMessage },
      { status: 500 },
    );
  }
}
