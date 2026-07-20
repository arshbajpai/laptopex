import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import SeoSettings from "@/models/SeoSettings";
import { getRequestIp } from "@/utils/requestIp";

const RECAPTCHA_VERIFY_URL = "https://www.google.com/recaptcha/api/siteverify";
const DEFAULT_MIN_SCORE = 0.3;
const STORED_SECRET_CACHE_MS = 60_000;
let storedSecretCache = { value: "", loadedAt: 0 };

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function resolveEnvRecaptchaSecret() {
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

async function resolveStoredRecaptchaSecret() {
  const now = Date.now();
  if (now - storedSecretCache.loadedAt < STORED_SECRET_CACHE_MS) {
    return storedSecretCache.value;
  }

  try {
    await connectToDatabase();
    const settings = await SeoSettings.findOne({})
      .sort({ updatedAt: -1 })
      .select("+recaptchaSecretKey")
      .lean();
    storedSecretCache = {
      value: normalizeText(settings?.recaptchaSecretKey),
      loadedAt: now,
    };
  } catch {
    storedSecretCache = { value: "", loadedAt: now };
  }

  return storedSecretCache.value;
}

async function resolveRecaptchaSecret() {
  return resolveEnvRecaptchaSecret() || (await resolveStoredRecaptchaSecret());
}

function isTruthy(value) {
  const normalized = normalizeText(value).toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes" || normalized === "on";
}

function isFalsy(value) {
  const normalized = normalizeText(value).toLowerCase();
  return normalized === "0" || normalized === "false" || normalized === "no" || normalized === "off";
}

function isRecaptchaBypassAllowed() {
  const explicit = process.env.RECAPTCHA_ALLOW_BYPASS;
  if (isTruthy(explicit)) {
    return true;
  }
  if (isFalsy(explicit)) {
    return false;
  }
  return process.env.NODE_ENV !== "production";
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

export async function isRecaptchaEnforced() {
  return Boolean(await resolveRecaptchaSecret()) || !isRecaptchaBypassAllowed();
}

export async function verifyRecaptchaToken({
  request,
  token,
  action = "",
  minScore = process.env.RECAPTCHA_MIN_SCORE,
}) {
  const secret = await resolveRecaptchaSecret();
  if (!secret) {
    if (!isRecaptchaBypassAllowed()) {
      return buildCaptchaErrorResponse(
        "Captcha is unavailable due to server configuration. Please try again later.",
        503,
      );
    }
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
      console.warn("[recaptcha] verification failed", {
        action,
        errors: Array.isArray(data?.["error-codes"]) ? data["error-codes"] : [],
        hostname: data?.hostname || "",
      });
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
