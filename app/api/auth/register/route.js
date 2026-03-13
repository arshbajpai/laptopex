import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import { PASSWORD_RULES_TEXT, isStrongPassword } from "@/utils/passwords";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";
import { verifyRecaptchaToken } from "@/lib/recaptchaServer";
import {
  generateEmailVerificationOtp,
  getEmailVerificationExpiryDate,
  hashOtp,
  isCustomerEmailVerified,
} from "@/utils/customerEmailVerification";
import { sendRegistrationVerificationOtpEmail } from "@/utils/customerAuthEmail";

function normalizeEmail(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function normalizeText(value) {
  return String(value || "").trim();
}

export async function POST(request) {
  try {
    const ip = getRequestIp(request);
    const body = await request.json().catch(() => ({}));
    const name = normalizeText(body?.name);
    const email = normalizeEmail(body?.email);
    const phone = normalizeText(body?.phone);
    const password = String(body?.password || "");
    const confirmPassword = String(body?.confirmPassword || "");
    const rememberMe = Boolean(body?.rememberMe);
    const recaptchaToken = String(body?.recaptchaToken || body?.captchaToken || "").trim();

    const limiter = consumeRateLimit({
      key: `auth:register:${ip}:${email || "unknown"}`,
      limit: 6,
      windowMs: 60_000,
    });

    if (!limiter.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: "Too many attempts. Please try again shortly.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(limiter.retryAfterSeconds) },
        },
      );
    }

    const captchaError = await verifyRecaptchaToken({
      request,
      token: recaptchaToken,
      action: "auth_register",
    });
    if (captchaError) {
      return captchaError;
    }

    if (!name || !email || !phone || !password || !confirmPassword) {
      return NextResponse.json(
        { success: false, message: "Name, email, phone and password are required." },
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

    const hashedPassword = await bcrypt.hash(password, 10);
    const otp = generateEmailVerificationOtp();
    const otpHash = hashOtp(otp);
    const otpExpiresAt = getEmailVerificationExpiryDate();
    const existingUser = await User.findOne({ email });

    if (existingUser && isCustomerEmailVerified(existingUser)) {
      return NextResponse.json(
        { success: false, message: "Email already registered. Please login." },
        { status: 409 },
      );
    }

    if (existingUser && existingUser.loginType === "google") {
      return NextResponse.json(
        {
          success: false,
          message: "This email is registered with Google login. Please continue with Google.",
        },
        { status: 409 },
      );
    }

    let user = existingUser;
    if (user) {
      user.name = name;
      user.phone = phone;
      user.mobileNumber = phone;
      user.password = hashedPassword;
      user.role = "buyer";
      user.status = "active";
      user.loginType = "password";
      user.isActive = true;
      user.emailVerifiedAt = null;
      user.emailVerificationOtpHash = otpHash;
      user.emailVerificationOtpExpiresAt = otpExpiresAt;
      user.emailVerificationOtpSentAt = new Date();
      user.lastLoginAt = null;
      await user.save();
    } else {
      user = await User.create({
        name,
        email,
        phone,
        mobileNumber: phone,
        password: hashedPassword,
        role: "buyer",
        status: "active",
        loginType: "password",
        isActive: true,
        emailVerifiedAt: null,
        emailVerificationOtpHash: otpHash,
        emailVerificationOtpExpiresAt: otpExpiresAt,
        emailVerificationOtpSentAt: new Date(),
        lastLoginAt: null,
      });
    }

    const emailResult = await sendRegistrationVerificationOtpEmail({
      email,
      name,
      otp,
    });

    if (!emailResult?.sent) {
      return NextResponse.json(
        {
          success: false,
          message: "Unable to send verification OTP right now.",
        },
        { status: 500 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        requiresVerification: true,
        email,
        rememberMe,
        message: "Verification OTP sent to your email. Please verify your account.",
      },
      { status: existingUser ? 200 : 201 },
    );
  } catch (error) {
    if (error?.code === 11000) {
      return NextResponse.json(
        { success: false, message: "Email already registered. Please login." },
        { status: 409 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Registration failed." },
      { status: 500 },
    );
  }
}
