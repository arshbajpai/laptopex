import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import {
  appendCustomerAuthCookie,
  createCustomerToken,
  toPublicCustomer,
} from "@/utils/customerAuth";
import { sendRegistrationWelcomeEmail } from "@/utils/customerAuthEmail";
import {
  hashOtp,
  isCustomerEmailVerified,
  normalizeCustomerEmail,
} from "@/utils/customerEmailVerification";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";
import { verifyRecaptchaToken } from "@/lib/recaptchaServer";
import { mapRfidToCustomerFromRequest } from "@/utils/customerRfidMapping";

function normalizeText(value) {
  return String(value || "").trim();
}

export async function POST(request) {
  try {
    const ip = getRequestIp(request);
    const body = await request.json().catch(() => ({}));
    const email = normalizeCustomerEmail(body?.email);
    const otp = normalizeText(body?.otp);
    const rememberMe = Boolean(body?.rememberMe);
    const recaptchaToken = normalizeText(body?.recaptchaToken || body?.captchaToken);

    const limiter = consumeRateLimit({
      key: `auth:verify-email:${ip}:${email || "unknown"}`,
      limit: 8,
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
      action: "auth_verify_email_otp",
    });
    if (captchaError) {
      return captchaError;
    }

    if (!email || !otp) {
      return NextResponse.json(
        { success: false, message: "Email and OTP are required." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const user = await User.findOne({ email });
    if (!user) {
      return NextResponse.json(
        { success: false, message: "Account not found." },
        { status: 404 },
      );
    }

    if (isCustomerEmailVerified(user)) {
      return NextResponse.json(
        { success: false, message: "This account is already verified. Please login." },
        { status: 409 },
      );
    }

    if (
      !user.emailVerificationOtpHash ||
      user.emailVerificationOtpHash !== hashOtp(otp) ||
      !user.emailVerificationOtpExpiresAt ||
      user.emailVerificationOtpExpiresAt <= new Date()
    ) {
      return NextResponse.json(
        { success: false, message: "OTP is invalid or expired." },
        { status: 400 },
      );
    }

    user.emailVerifiedAt = new Date();
    user.emailVerificationOtpHash = "";
    user.emailVerificationOtpExpiresAt = null;
    user.lastLoginAt = new Date();
    await user.save();

    await sendRegistrationWelcomeEmail({
      email: user.email,
      name: user.name,
    });

    try {
      await mapRfidToCustomerFromRequest({
        request,
        user,
        source: "email_verification_login",
      });
    } catch (mappingError) {
      console.error("[auth-verify-email] RFID mapping failed:", mappingError);
    }

    const token = createCustomerToken(user, { rememberMe });
    const response = NextResponse.json(
      {
        success: true,
        message: `Welcome, ${user.name}`,
        user: toPublicCustomer(user),
      },
      { status: 200 },
    );
    appendCustomerAuthCookie(response, token, { rememberMe });
    return response;
  } catch (error) {
    console.error("Verify email OTP failed:", error);
    return NextResponse.json(
      { success: false, message: "Unable to verify email right now." },
      { status: 500 },
    );
  }
}
