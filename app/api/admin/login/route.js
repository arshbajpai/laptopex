import bcrypt from "bcryptjs";
import { serialize } from "cookie";
import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import { isAdminRole, toRoleMetadata } from "@/config/user-access";
import { generateToken } from "@/utils/auth";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";

const ADMIN_SESSION_TIMEOUT_SECONDS = 60 * 60 * 8;

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = String(body?.email || "")
      .toLowerCase()
      .trim();
    const password = String(body?.password || "");
    const ip = getRequestIp(request);

    const limiter = consumeRateLimit({
      key: `admin:login:${ip}:${email || "unknown"}`,
      limit: 8,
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

    const user = await User.findOne({ email });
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

    const passwordMatched = await bcrypt.compare(password, user.password);
    if (!passwordMatched) {
      return NextResponse.json(
        { success: false, message: "Invalid email or password." },
        { status: 401 },
      );
    }

    const roleMeta = toRoleMetadata(user.role);
    const token = generateToken(
      {
        id: user._id.toString(),
        role: user.role,
        roleId: roleMeta.roleId,
        roleName: roleMeta.roleName,
        status: user.status || "active",
      },
      { expiresIn: "8h" },
    );

    await User.updateOne(
      { _id: user._id },
      { $set: { lastLoginAt: new Date() } },
    );

    const response = NextResponse.json({
      success: true,
      message: "Login successful.",
    });

    response.headers.append(
      "Set-Cookie",
      serialize("admin_token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: ADMIN_SESSION_TIMEOUT_SECONDS,
        path: "/",
      }),
    );

    return response;
  } catch (error) {
    console.error("Admin login failed:", error);
    return NextResponse.json(
      { success: false, message: "Login failed." },
      { status: 500 },
    );
  }
}
