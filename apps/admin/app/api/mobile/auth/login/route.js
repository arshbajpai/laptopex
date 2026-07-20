import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import { isAdminRole } from "@/config/user-access";
import { generateToken } from "@/utils/auth";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";

const MOBILE_TOKEN_EXPIRY_SECONDS = 60 * 60 * 8;

function normalizeText(value) {
  return String(value || "").trim();
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = normalizeText(body?.email).toLowerCase();
    const password = String(body?.password || "");
    const ip = getRequestIp(request);

    const limiter = consumeRateLimit({
      key: `mobile:team-discussion:login:${ip}:${email || "unknown"}`,
      limit: 10,
      windowMs: 60_000,
    });

    if (!limiter.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many login attempts. Please try again shortly." },
        { status: 429, headers: { "Retry-After": String(limiter.retryAfterSeconds) } },
      );
    }

    if (!email || !password) {
      return NextResponse.json(
        { success: false, message: "Email and password are required." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const user = await User.findOne({ email })
      .select("_id name email role roleId roleName accessRoleId accessRoleName status isActive permissions")
      .lean();
    if (!user) {
      return NextResponse.json(
        { success: false, message: "Invalid email or password." },
        { status: 401 },
      );
    }

    if (!isAdminRole(user.role) || user.status === "inactive" || user.isActive === false) {
      return NextResponse.json(
        { success: false, message: "Access forbidden." },
        { status: 403 },
      );
    }

    const fullUser = await User.findById(user._id).select("password").lean();
    const validPassword = await bcrypt.compare(password, String(fullUser?.password || ""));
    if (!validPassword) {
      return NextResponse.json(
        { success: false, message: "Invalid email or password." },
        { status: 401 },
      );
    }

    const token = generateToken(
      {
        id: user._id.toString(),
        role: user.role || "",
        roleId: user.roleId || "",
        roleName: user.roleName || "",
        status: user.status || "active",
        source: "mobile-team-discussion",
      },
      { expiresIn: "8h" },
    );

    await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });

    return NextResponse.json({
      success: true,
      token,
      expiresInSeconds: MOBILE_TOKEN_EXPIRY_SECONDS,
      user: {
        id: user._id.toString(),
        name: normalizeText(user?.name),
        email: normalizeText(user?.email).toLowerCase(),
        role: normalizeText(user?.role),
        roleId: normalizeText(user?.roleId || user?.accessRoleId),
        roleName: normalizeText(user?.roleName || user?.accessRoleName),
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Login failed." },
      { status: 500 },
    );
  }
}
