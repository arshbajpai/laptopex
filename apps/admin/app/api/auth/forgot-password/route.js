import crypto from "node:crypto";
import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import { BUYER_ROLE_IDS } from "@/config/user-access";
import { sendPasswordResetEmail } from "@/utils/customerAuthEmail";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";
import { verifyRecaptchaToken } from "@/lib/recaptchaServer";
import { isCustomerEmailVerified } from "@/utils/customerEmailVerification";

const RESET_WINDOW_MINUTES = 30;

function normalizeEmail(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = normalizeEmail(body?.email);
    const recaptchaToken = String(body?.recaptchaToken || body?.captchaToken || "").trim();
    const ip = getRequestIp(request);

    const limiter = consumeRateLimit({
      key: `auth:forgot:${ip}:${email || "unknown"}`,
      limit: 5,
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
      action: "auth_forgot_password",
    });
    if (captchaError) {
      return captchaError;
    }

    if (!email) {
      return NextResponse.json(
        { success: false, message: "Email is required." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const user = await User.findOne({
      email,
      role: { $in: BUYER_ROLE_IDS },
      status: "active",
      isActive: true,
    });
    if (!user) {
      return NextResponse.json(
        { success: false, message: "Email not found." },
        { status: 404 },
      );
    }

    if (!isCustomerEmailVerified(user)) {
      return NextResponse.json(
        {
          success: false,
          verificationRequired: true,
          email: user.email,
          message: "Please verify your email address first.",
        },
        { status: 403 },
      );
    }

    const resetToken = crypto.randomBytes(32).toString("hex");
    const resetTokenHash = hashToken(resetToken);
    const expiresAt = new Date(Date.now() + RESET_WINDOW_MINUTES * 60 * 1000);

    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          passwordResetTokenHash: resetTokenHash,
          passwordResetExpiresAt: expiresAt,
          updatedAt: new Date(),
        },
      },
    );

    const emailResult = await sendPasswordResetEmail({
      email: user.email,
      name: user.name,
      token: resetToken,
    });

    if (!emailResult?.sent) {
      return NextResponse.json(
        {
          success: false,
          message: "Unable to send reset email right now.",
        },
        { status: 500 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Password reset link sent. Please check your email.",
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("Forgot password failed:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Unable to process this request right now.",
      },
      { status: 500 },
    );
  }
}
