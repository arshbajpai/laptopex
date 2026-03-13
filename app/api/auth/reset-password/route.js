import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import { BUYER_ROLE_IDS } from "@/config/user-access";
import { PASSWORD_RULES_TEXT, isStrongPassword } from "@/utils/passwords";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";
import { verifyRecaptchaToken } from "@/lib/recaptchaServer";
import { sendPasswordResetSuccessEmail } from "@/utils/customerAuthEmail";

function hashToken(token) {
  return crypto.createHash("sha256").update(String(token || "")).digest("hex");
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const token = String(body?.token || "").trim();
    const password = String(body?.password || "");
    const confirmPassword = String(body?.confirmPassword || "");
    const recaptchaToken = String(body?.recaptchaToken || body?.captchaToken || "").trim();
    const ip = getRequestIp(request);

    const limiter = consumeRateLimit({
      key: `auth:reset:${ip}`,
      limit: 8,
      windowMs: 60_000,
    });

    if (!limiter.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many requests. Please try again shortly." },
        {
          status: 429,
          headers: { "Retry-After": String(limiter.retryAfterSeconds) },
        },
      );
    }

    const captchaError = await verifyRecaptchaToken({
      request,
      token: recaptchaToken,
      action: "auth_reset_password",
    });
    if (captchaError) {
      return captchaError;
    }

    if (!token || !password || !confirmPassword) {
      return NextResponse.json(
        { success: false, message: "Token and password fields are required." },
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

    const user = await User.findOne({
      passwordResetTokenHash: hashToken(token),
      passwordResetExpiresAt: { $gt: new Date() },
      role: { $in: BUYER_ROLE_IDS },
      status: "active",
      isActive: true,
    });

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Reset link is invalid or expired." },
        { status: 400 },
      );
    }

    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          password: await bcrypt.hash(password, 10),
          passwordResetTokenHash: "",
          passwordResetExpiresAt: null,
          updatedAt: new Date(),
        },
      },
    );

    await sendPasswordResetSuccessEmail({
      email: user.email,
      name: user.name,
    });

    return NextResponse.json(
      { success: true, message: "Password reset successful. Please login." },
      { status: 200 },
    );
  } catch (error) {
    console.error("Reset password failed:", error);
    return NextResponse.json(
      { success: false, message: "Unable to reset password right now." },
      { status: 500 },
    );
  }
}
