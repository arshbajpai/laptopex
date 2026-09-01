import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import SeoSettings from "@/models/SeoSettings";
import { getRequestIp } from "@/utils/requestIp";

const RECAPTCHA_VERIFY_URL = "https://www.google.com/recaptcha/api/siteverify";
const DEFAULT_MIN_SCORE = 0.3;
const STORED_SECRET_CACHE_MS = 60_000;
// A v3 token is only valid for two minutes and for a single verification, so a
// slow attachment upload can outlive it. Those rejections say nothing about the
// visitor, so the client is allowed to mint a fresh token and try once more.
const RETRYABLE_ERROR_CODES = new Set(["timeout-or-duplicate", "browser-error"]);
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

function buildCaptchaErrorResponse(message, status = 400, { retryable = false } = {}) {
  return NextResponse.json(
    {
      success: false,
      message,
      code: "captcha_verification_failed",
      retryable,
    },
    { status },
  );
}

function buildAssessment(overrides = {}) {
  return {
    response: null,
    verified: false,
    skipped: false,
    score: null,
    lowScore: false,
    hostname: "",
    errorCodes: [],
    ...overrides,
  };
}

export async function isRecaptchaEnforced() {
  return Boolean(await resolveRecaptchaSecret()) || !isRecaptchaBypassAllowed();
}

/**
 * Verifies a reCAPTCHA v3 token and reports what Google said about it.
 *
 * Set `blockOnLowScore` to false for flows where turning a real person away is
 * worse than letting a low-scoring submission through — the score still comes
 * back on the assessment so the caller can record it.
 */
export async function assessRecaptchaToken({
  request,
  token,
  action = "",
  minScore = process.env.RECAPTCHA_MIN_SCORE,
  blockOnLowScore = true,
}) {
  const secret = await resolveRecaptchaSecret();
  if (!secret) {
    if (!isRecaptchaBypassAllowed()) {
      return buildAssessment({
        response: buildCaptchaErrorResponse(
          "Captcha is unavailable due to server configuration. Please try again later.",
          503,
        ),
      });
    }
    return buildAssessment({ skipped: true });
  }

  const normalizedToken = normalizeText(token);
  if (!normalizedToken) {
    return buildAssessment({
      response: buildCaptchaErrorResponse("Captcha verification is required.", 400, {
        retryable: true,
      }),
    });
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
      return buildAssessment({
        response: buildCaptchaErrorResponse(
          "Captcha service is temporarily unavailable. Please try again.",
          502,
          { retryable: true },
        ),
      });
    }

    const data = await response.json().catch(() => ({}));
    const errorCodes = Array.isArray(data?.["error-codes"]) ? data["error-codes"] : [];
    const hostname = normalizeText(data?.hostname);

    if (!data?.success) {
      const retryable = errorCodes.some((code) => RETRYABLE_ERROR_CODES.has(code));
      console.warn("[recaptcha] verification failed", { action, errors: errorCodes, hostname });
      return buildAssessment({
        errorCodes,
        hostname,
        response: buildCaptchaErrorResponse(
          retryable
            ? "Captcha check expired. Please submit again."
            : "Captcha verification failed. Please try again.",
          400,
          { retryable },
        ),
      });
    }

    const expectedAction = normalizeText(action);
    const returnedAction = normalizeText(data?.action);
    if (expectedAction && returnedAction && returnedAction !== expectedAction) {
      console.warn("[recaptcha] action mismatch", {
        action: expectedAction,
        returnedAction,
        hostname,
      });
      return buildAssessment({
        errorCodes,
        hostname,
        response: buildCaptchaErrorResponse("Captcha verification failed due to invalid action."),
      });
    }

    const requiredMinScore = parseMinScore(minScore);
    const score = typeof data?.score === "number" ? data.score : null;
    const lowScore = score !== null && score < requiredMinScore;

    if (lowScore) {
      console.warn("[recaptcha] low score", {
        action,
        score,
        requiredMinScore,
        hostname,
        blocked: blockOnLowScore,
      });

      if (blockOnLowScore) {
        return buildAssessment({
          score,
          lowScore,
          hostname,
          errorCodes,
          response: buildCaptchaErrorResponse("Captcha score is too low. Please try again.", 400, {
            retryable: true,
          }),
        });
      }
    }

    return buildAssessment({ verified: true, score, lowScore, hostname, errorCodes });
  } catch {
    return buildAssessment({
      response: buildCaptchaErrorResponse(
        "Captcha verification failed due to network error. Please try again.",
        502,
        { retryable: true },
      ),
    });
  }
}

export async function verifyRecaptchaToken(options) {
  const assessment = await assessRecaptchaToken(options);
  return assessment.response;
}
