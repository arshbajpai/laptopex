import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import {
  appendCustomerAuthCookie,
  createCustomerToken,
  toPublicCustomer,
} from "@/utils/customerAuth";
import { PASSWORD_RULES_TEXT, isStrongPassword } from "@/utils/passwords";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";
import { verifyRecaptchaToken } from "@/lib/recaptchaServer";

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

    const existingUser = await User.exists({ email });
    if (existingUser) {
      return NextResponse.json(
        { success: false, message: "Email already registered. Please login." },
        { status: 409 },
      );
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email,
      phone,
      mobileNumber: phone,
      password: hashedPassword,
      role: "buyer",
      status: "active",
      loginType: "password",
      isActive: true,
      lastLoginAt: new Date(),
    });

    const token = createCustomerToken(user, { rememberMe });
    const response = NextResponse.json(
      {
        success: true,
        message: `Welcome, ${name}`,
        user: toPublicCustomer(user),
      },
      { status: 201 },
    );
    appendCustomerAuthCookie(response, token, { rememberMe });

    return response;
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
