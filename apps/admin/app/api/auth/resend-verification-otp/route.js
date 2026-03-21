import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import { sendRegistrationVerificationOtpEmail } from "@/utils/customerAuthEmail";
import {
  generateEmailVerificationOtp,
  getEmailVerificationExpiryDate,
  isCustomerEmailVerified,
  normalizeCustomerEmail,
  hashOtp,
} from "@/utils/customerEmailVerification";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";
import { verifyRecaptchaToken } from "@/lib/recaptchaServer";

function normalizeText(value) {
  return String(value || "").trim();
}

export async function POST(request) {
  try {
    const ip = getRequestIp(request);
    const body = await request.json().catch(() => ({}));
    const email = normalizeCustomerEmail(body?.email);
    const recaptchaToken = normalizeText(body?.recaptchaToken || body?.captchaToken);

    const limiter = consumeRateLimit({
      key: `auth:resend-email-otp:${ip}:${email || "unknown"}`,
      limit: 4,
      windowMs: 60_000,
    });

    if (!limiter.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: "Too many OTP requests. Please try again shortly.",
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
      action: "auth_resend_email_otp",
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

    const otp = generateEmailVerificationOtp();
    user.emailVerificationOtpHash = hashOtp(otp);
    user.emailVerificationOtpExpiresAt = getEmailVerificationExpiryDate();
    user.emailVerificationOtpSentAt = new Date();
    await user.save();

    const emailResult = await sendRegistrationVerificationOtpEmail({
      email: user.email,
      name: user.name,
      otp,
    });

    if (!emailResult?.sent) {
      return NextResponse.json(
        { success: false, message: "Unable to send verification OTP right now." },
        { status: 500 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "A new verification OTP has been sent to your email.",
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("Resend verification OTP failed:", error);
    return NextResponse.json(
      { success: false, message: "Unable to resend OTP right now." },
      { status: 500 },
    );
  }
}
