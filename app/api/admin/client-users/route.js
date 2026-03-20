import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { BUYER_ROLE_IDS, normalizeRoleId, normalizeUserStatus } from "@/config/user-access";
import { createCustomerAccountFromAdmin } from "@/utils/customerAccount";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const CLIENT_MANAGEMENT_PERMISSION_KEY = "admin.users";

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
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

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(value));
}

function normalizePhoneDigits(value) {
  return normalizeText(value).replace(/\D+/g, "");
}

export async function GET(request) {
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
    const statusFilter = normalizeUserStatus(searchParams.get("status"), "");

    const query = {
      role: { $in: BUYER_ROLE_IDS.map((item) => normalizeRoleId(item)).filter(Boolean) },
    };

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
      query.$or = [{ name: regex }, { email: regex }, { mobileNumber: regex }, { phone: regex }];
    }

    const [clients, totalCount] = await Promise.all([
      User.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .select(
          "_id name email mobileNumber phone role roleId roleName status isActive loginType lastLoginAt createdAt updatedAt",
        )
        .lean(),
      User.countDocuments(query),
    ]);

    const totalPages = totalCount === 0 ? 0 : Math.ceil(totalCount / limit);

    return NextResponse.json(
      {
        success: true,
        clients: clients.map(toClientPayload),
        totalCount,
        totalPages,
        currentPage: page,
        currentAdmin: {
          id: auth.admin.id,
          role: auth.admin.role,
          roleId: auth.admin.roleId,
          roleName: auth.admin.roleName,
          isSuperAdmin: Boolean(auth.admin.isSuperAdmin),
          permissions: Array.isArray(auth.admin.permissions) ? auth.admin.permissions : [],
        },
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch client users." },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!hasAdminPermission(auth.admin, CLIENT_MANAGEMENT_PERMISSION_KEY, "edit")) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to create client users." },
      { status: 403 },
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const name = normalizeText(body?.name);
    const email = normalizeEmail(body?.email);
    const mobileNumber = normalizeText(body?.mobileNumber);

    if (!name || !email || !mobileNumber) {
      return NextResponse.json(
        { success: false, message: "Name, email and mobile number are required." },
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

    await connectToDatabase();
    const accountResult = await createCustomerAccountFromAdmin({
      name,
      email,
      phone: mobileNumber,
    });

    if (accountResult?.alreadyExists) {
      return NextResponse.json(
        { success: false, message: "Client user already exists with this email." },
        { status: 409 },
      );
    }

    if (!accountResult?.created || !accountResult?.userId) {
      return NextResponse.json(
        { success: false, message: "Failed to create client user." },
        { status: 500 },
      );
    }

    const createdUser = await User.findById(accountResult.userId)
      .select(
        "_id name email mobileNumber phone role roleId roleName status isActive loginType lastLoginAt createdAt updatedAt",
      )
      .lean();

    if (!createdUser) {
      return NextResponse.json(
        { success: false, message: "Client user created but could not be loaded." },
        { status: 500 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: accountResult?.emailSent
          ? "Client user created and password email sent."
          : "Client user created, but password email could not be delivered.",
        client: toClientPayload(createdUser),
        emailSent: Boolean(accountResult?.emailSent),
        emailError: accountResult?.emailSent ? "" : normalizeText(accountResult?.emailError),
        generatedPassword: normalizeText(accountResult?.generatedPassword),
      },
      { status: 201 },
    );
  } catch (error) {
    if (
      error?.code === 11000 ||
      (error?.name === "MongoServerError" && /E11000/i.test(String(error?.message || "")))
    ) {
      return NextResponse.json(
        { success: false, message: "Client user already exists with this email." },
        { status: 409 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to create client user." },
      { status: 500 },
    );
  }
}
