import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import {
  appendCustomerAuthCookie,
  createCustomerToken,
  toPublicCustomer,
} from "@/utils/customerAuth";
import { isBuyerRole } from "@/config/user-access";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";
import { verifyRecaptchaToken } from "@/lib/recaptchaServer";
import { isCustomerEmailVerified } from "@/utils/customerEmailVerification";
import { mapRfidToCustomerFromRequest } from "@/utils/customerRfidMapping";

function normalizeEmail(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

export async function POST(request) {
  try {
    const ip = getRequestIp(request);
    const body = await request.json().catch(() => ({}));
    const email = normalizeEmail(body?.email);
    const password = String(body?.password || "");
    const rememberMe = Boolean(body?.rememberMe);
    const recaptchaToken = String(body?.recaptchaToken || body?.captchaToken || "").trim();

    const limiter = consumeRateLimit({
      key: `auth:login:${ip}:${email || "unknown"}`,
      limit: 8,
      windowMs: 60_000,
    });

    if (!limiter.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: "Too many login attempts. Please try again shortly.",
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
      action: "auth_login",
    });
    if (captchaError) {
      return captchaError;
    }

    if (!email || !password) {
      return NextResponse.json(
        { success: false, message: "Email and password are required." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const user = await User.findOne({ email });
    if (!user || !isBuyerRole(user.role) || user.status === "inactive" || user.isActive === false) {
      return NextResponse.json(
        { success: false, message: "Email not found." },
        { status: 404 },
      );
    }

    if (user.loginType === "password" && !isCustomerEmailVerified(user)) {
      return NextResponse.json(
        {
          success: false,
          verificationRequired: true,
          email: user.email,
          message: "Please verify your email address before logging in.",
        },
        { status: 403 },
      );
    }

    const passwordMatched = await bcrypt.compare(password, user.password);
    if (!passwordMatched) {
      return NextResponse.json(
        { success: false, message: "Invalid password." },
        { status: 401 },
      );
    }

    await User.updateOne(
      { _id: user._id },
      { $set: { lastLoginAt: new Date() } },
    );
    user.lastLoginAt = new Date();

    try {
      await mapRfidToCustomerFromRequest({
        request,
        user,
        source: "password_login",
      });
    } catch (mappingError) {
      console.error("[auth-login] RFID mapping failed:", mappingError);
    }

    const token = createCustomerToken(user, { rememberMe });
    const response = NextResponse.json(
      {
        success: true,
        message: `Welcome back, ${user.name}`,
        user: toPublicCustomer(user),
      },
      { status: 200 },
    );

    appendCustomerAuthCookie(response, token, { rememberMe });
    return response;
  } catch (error) {
    console.error("Customer login failed:", error);
    return NextResponse.json(
      { success: false, message: "Unable to login right now." },
      { status: 500 },
    );
  }
}
