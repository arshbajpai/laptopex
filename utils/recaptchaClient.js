const RECAPTCHA_SCRIPT_ID = "laptopex-recaptcha-v3-script";
const DEFAULT_TIMEOUT_MS = 10000;

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function getSiteKeyFromMetaTag() {
  if (typeof document === "undefined") {
    return "";
  }

  const meta = document.querySelector("meta[name='laptopex-recaptcha-site-key']");
  return normalizeText(meta?.getAttribute("content"));
}

export function getRecaptchaSiteKey() {
  const envKey = normalizeText(process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY);
  if (envKey) {
    return envKey;
  }

  if (typeof window !== "undefined") {
    const runtimeKey = normalizeText(window.__laptopexRecaptchaSiteKey);
    if (runtimeKey) {
      return runtimeKey;
    }
  }

  return getSiteKeyFromMetaTag();
}

function waitForGrecaptchaReady(timeoutMs) {
  return new Promise((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      reject(new Error("reCAPTCHA initialization timed out."));
    }, timeoutMs);

    if (window.grecaptcha?.ready) {
      window.grecaptcha.ready(() => {
        window.clearTimeout(timeoutId);
        resolve();
      });
      return;
    }

    reject(new Error("reCAPTCHA is not available."));
  });
}

async function ensureRecaptchaLoaded(siteKey, timeoutMs) {
  if (window.grecaptcha?.execute && window.grecaptcha?.ready) {
    await waitForGrecaptchaReady(timeoutMs);
    return;
  }

  const existingScript = document.getElementById(RECAPTCHA_SCRIPT_ID);
  if (!existingScript) {
    const script = document.createElement("script");
    script.id = RECAPTCHA_SCRIPT_ID;
    script.src = `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(siteKey)}`;
    script.async = true;
    script.defer = true;
    document.head.appendChild(script);
  }

  await new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const interval = window.setInterval(() => {
      if (window.grecaptcha?.execute && window.grecaptcha?.ready) {
        window.clearInterval(interval);
        resolve();
        return;
      }

      if (Date.now() - startedAt > timeoutMs) {
        window.clearInterval(interval);
        reject(new Error("reCAPTCHA script load timed out."));
      }
    }, 100);
  });

  await waitForGrecaptchaReady(timeoutMs);
}

export async function executeRecaptcha(action = "submit", options = {}) {
  if (typeof window === "undefined") {
    return "";
  }

  const siteKey = normalizeText(options?.siteKey) || getRecaptchaSiteKey();
  if (!siteKey) {
    return "";
  }

  const timeoutMs = Number(options?.timeoutMs) > 0 ? Number(options.timeoutMs) : DEFAULT_TIMEOUT_MS;
  await ensureRecaptchaLoaded(siteKey, timeoutMs);

  const token = await window.grecaptcha.execute(siteKey, { action });
  if (!normalizeText(token)) {
    throw new Error("Captcha token could not be generated.");
  }

  return token;
}
