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
import { sendGoogleWelcomeEmail } from "@/utils/customerAuthEmail";
import { generateRandomPassword } from "@/utils/passwords";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";
import { verifyRecaptchaToken } from "@/lib/recaptchaServer";
import { mapRfidToCustomerFromRequest } from "@/utils/customerRfidMapping";

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeEmail(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

async function verifyGoogleIdToken(idToken) {
  const response = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
    {
      headers: { Accept: "application/json" },
      cache: "no-store",
    },
  );

  if (!response.ok) {
    return null;
  }

  const payload = await response.json().catch(() => ({}));
  const email = normalizeEmail(payload?.email);
  const name = normalizeText(payload?.name);
  const picture = normalizeText(payload?.picture);
  const googleId = normalizeText(payload?.sub);
  const audience = normalizeText(payload?.aud);
  const emailVerified = String(payload?.email_verified || "").toLowerCase() === "true";

  if (!email || !googleId || !emailVerified) {
    return null;
  }

  const expectedAudience =
    normalizeText(process.env.GOOGLE_CLIENT_ID) ||
    normalizeText(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID);

  if (expectedAudience && audience && audience !== expectedAudience) {
    return null;
  }

  return {
    email,
    name: name || email.split("@")[0],
    picture,
    googleId,
  };
}

async function verifyGoogleAccessToken(accessToken) {
  const token = normalizeText(accessToken);
  if (!token) {
    return null;
  }

  const [tokenInfoResponse, userInfoResponse] = await Promise.all([
    fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    }),
    fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    }),
  ]);

  if (!userInfoResponse.ok) {
    return null;
  }

  const userPayload = await userInfoResponse.json().catch(() => ({}));
  const tokenInfo = tokenInfoResponse.ok
    ? await tokenInfoResponse.json().catch(() => ({}))
    : {};

  const email = normalizeEmail(userPayload?.email);
  const name = normalizeText(userPayload?.name);
  const picture = normalizeText(userPayload?.picture);
  const googleId = normalizeText(userPayload?.sub);
  const emailVerified = String(userPayload?.email_verified || "").toLowerCase() === "true";
  const audience = normalizeText(tokenInfo?.aud);
  const expectedAudience =
    normalizeText(process.env.GOOGLE_CLIENT_ID) ||
    normalizeText(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID);

  if (!email || !googleId || !emailVerified) {
    return null;
  }

  if (expectedAudience && audience && audience !== expectedAudience) {
    return null;
  }

  return {
    email,
    name: name || email.split("@")[0],
    picture,
    googleId,
  };
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const idToken = normalizeText(body?.idToken);
    const accessToken = normalizeText(body?.accessToken);
    const rememberMe = Boolean(body?.rememberMe);
    const recaptchaToken = String(body?.recaptchaToken || body?.captchaToken || "").trim();
    const ip = getRequestIp(request);

    const limiter = consumeRateLimit({
      key: `auth:google:${ip}`,
      limit: 8,
      windowMs: 60_000,
    });

    if (!limiter.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many login attempts. Please try again shortly." },
        {
          status: 429,
          headers: { "Retry-After": String(limiter.retryAfterSeconds) },
        },
      );
    }

    const captchaError = await verifyRecaptchaToken({
      request,
      token: recaptchaToken,
      action: "auth_google_login",
    });
    if (captchaError) {
      return captchaError;
    }

    if (!idToken && !accessToken) {
      return NextResponse.json(
        { success: false, message: "Google credential is missing." },
        { status: 400 },
      );
    }

    const googleProfile = idToken
      ? await verifyGoogleIdToken(idToken)
      : await verifyGoogleAccessToken(accessToken);
    if (!googleProfile) {
      return NextResponse.json(
        { success: false, message: "Google sign-in could not be verified." },
        { status: 401 },
      );
    }

    await connectToDatabase();

    let user = await User.findOne({ email: googleProfile.email });
    let isNewUser = false;

    if (user) {
      if (!isBuyerRole(user.role) || user.status === "inactive" || user.isActive === false) {
        return NextResponse.json(
          { success: false, message: "This account is not available for customer login." },
          { status: 403 },
        );
      }

      const nextName = normalizeText(user.name) || googleProfile.name;
      await User.updateOne(
        { _id: user._id },
        {
          $set: {
            name: nextName,
            googleId: googleProfile.googleId,
            profilePicture: googleProfile.picture,
            loginType: "google",
            emailVerifiedAt: user.emailVerifiedAt || new Date(),
            lastLoginAt: new Date(),
          },
        },
      );
      user.name = nextName;
      user.googleId = googleProfile.googleId;
      user.profilePicture = googleProfile.picture;
      user.loginType = "google";
      user.emailVerifiedAt = user.emailVerifiedAt || new Date();
      user.lastLoginAt = new Date();
    } else {
      isNewUser = true;
      const randomPassword = generateRandomPassword(12);
      const hashedPassword = await bcrypt.hash(randomPassword, 10);

      user = await User.create({
        name: googleProfile.name,
        email: googleProfile.email,
        password: hashedPassword,
        role: "buyer",
        status: "active",
        isActive: true,
        googleId: googleProfile.googleId,
        profilePicture: googleProfile.picture,
        loginType: "google",
        emailVerifiedAt: new Date(),
        lastLoginAt: new Date(),
      });

      await sendGoogleWelcomeEmail({
        email: googleProfile.email,
        name: googleProfile.name,
      });
    }

    try {
      await mapRfidToCustomerFromRequest({
        request,
        user,
        source: "google_login",
      });
    } catch (mappingError) {
      console.error("[auth-google] RFID mapping failed:", mappingError);
    }

    const token = createCustomerToken(user, { rememberMe });
    const message = isNewUser
      ? `Welcome, ${googleProfile.name}`
      : `Welcome back, ${googleProfile.name}`;

    const response = NextResponse.json(
      {
        success: true,
        message,
        isNewUser,
        user: toPublicCustomer(user),
      },
      { status: 200 },
    );

    appendCustomerAuthCookie(response, token, { rememberMe });
    return response;
  } catch (error) {
    console.error("Customer Google login failed:", error);
    return NextResponse.json(
      { success: false, message: "Google login failed. Please try again." },
      { status: 500 },
    );
  }
}
