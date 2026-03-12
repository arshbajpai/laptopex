import { NextResponse } from "next/server";
import { getRequestIp } from "@/utils/requestIp";

const RECAPTCHA_VERIFY_URL = "https://www.google.com/recaptcha/api/siteverify";
const DEFAULT_MIN_SCORE = 0.3;

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function resolveRecaptchaSecret() {
  const candidates = [
    process.env.RECAPTCHA_SECRET_KEY,
    process.env.GOOGLE_RECAPTCHA_SECRET_KEY,
    process.env.RECAPTCHA_SECRET,
  ];

  for (const candidate of candidates) {
    const value = normalizeText(candidate);
    if (value) {
      return value;
    }
  }

  return "";
}

function parseMinScore(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_MIN_SCORE;
  }
  return Math.min(1, Math.max(0, parsed));
}

function buildCaptchaErrorResponse(message, status = 400) {
  return NextResponse.json(
    {
      success: false,
      message,
      code: "captcha_verification_failed",
    },
    { status },
  );
}

export function isRecaptchaEnforced() {
  return Boolean(resolveRecaptchaSecret());
}

export async function verifyRecaptchaToken({
  request,
  token,
  action = "",
  minScore = process.env.RECAPTCHA_MIN_SCORE,
}) {
  const secret = resolveRecaptchaSecret();
  if (!secret) {
    return null;
  }

  const normalizedToken = normalizeText(token);
  if (!normalizedToken) {
    return buildCaptchaErrorResponse("Captcha verification is required.");
  }

  try {
    const payload = new URLSearchParams();
    payload.set("secret", secret);
    payload.set("response", normalizedToken);

    const ip = getRequestIp(request);
    if (ip && ip !== "unknown") {
      payload.set("remoteip", ip);
    }

    const response = await fetch(RECAPTCHA_VERIFY_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: payload.toString(),
      cache: "no-store",
    });

    if (!response.ok) {
      return buildCaptchaErrorResponse(
        "Captcha service is temporarily unavailable. Please try again.",
        502,
      );
    }

    const data = await response.json().catch(() => ({}));
    if (!data?.success) {
      return buildCaptchaErrorResponse("Captcha verification failed. Please try again.");
    }

    const expectedAction = normalizeText(action);
    const returnedAction = normalizeText(data?.action);
    if (expectedAction && returnedAction && returnedAction !== expectedAction) {
      return buildCaptchaErrorResponse("Captcha verification failed due to invalid action.");
    }

    const requiredMinScore = parseMinScore(minScore);
    if (typeof data?.score === "number" && data.score < requiredMinScore) {
      return buildCaptchaErrorResponse("Captcha score is too low. Please try again.");
    }

    return null;
  } catch {
    return buildCaptchaErrorResponse(
      "Captcha verification failed due to network error. Please try again.",
      502,
    );
  }
}
