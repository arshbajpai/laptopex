const RECAPTCHA_SCRIPT_ID = "laptopex-recaptcha-v3-script";
const RECAPTCHA_FALLBACK_CONTAINER_ID = "laptopex-recaptcha-v2-fallback";
const DEFAULT_TIMEOUT_MS = 10000;
let recaptchaLoadPromise = null;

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

function getGrecaptcha() {
  if (typeof window === "undefined") {
    return null;
  }

  const grecaptcha = window.grecaptcha;
  if (
    grecaptcha &&
    typeof grecaptcha.ready === "function" &&
    typeof grecaptcha.execute === "function"
  ) {
    return grecaptcha;
  }

  return null;
}

function getOrCreateFallbackContainer() {
  let container = document.getElementById(RECAPTCHA_FALLBACK_CONTAINER_ID);
  if (container) {
    return container;
  }

  container = document.createElement("div");
  container.id = RECAPTCHA_FALLBACK_CONTAINER_ID;
  container.style.position = "fixed";
  container.style.left = "-10000px";
  container.style.bottom = "0";
  container.style.width = "1px";
  container.style.height = "1px";
  container.style.overflow = "hidden";
  document.body.appendChild(container);
  return container;
}

function shouldTryInvisibleFallback(error) {
  const message = normalizeText(error?.message);
  return /is not a function|invalid key type|not loaded|invalid site key/i.test(message);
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

    const grecaptcha = getGrecaptcha();
    if (grecaptcha) {
      grecaptcha.ready(() => {
        window.clearTimeout(timeoutId);
        resolve();
      });
      return;
    }

    reject(new Error("reCAPTCHA is not available."));
  });
}

async function ensureRecaptchaLoaded(siteKey, timeoutMs) {
  if (getGrecaptcha()) {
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
      if (getGrecaptcha()) {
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

function loadRecaptchaOnce(siteKey, timeoutMs) {
  if (!recaptchaLoadPromise) {
    recaptchaLoadPromise = ensureRecaptchaLoaded(siteKey, timeoutMs).catch((error) => {
      recaptchaLoadPromise = null;
      throw error;
    });
  }

  return recaptchaLoadPromise;
}

/**
 * Loads reCAPTCHA ahead of the submit click.
 *
 * v3 scores a visitor from what it observes while they are on the page, so a
 * script that only arrives at submit time leaves Google with nothing to go on
 * and real people get scored as bots. Call this when a form mounts.
 */
export function preloadRecaptcha(options = {}) {
  if (typeof window === "undefined") {
    return;
  }

  const siteKey = normalizeText(options?.siteKey) || getRecaptchaSiteKey();
  if (!siteKey) {
    return;
  }

  const timeoutMs = Number(options?.timeoutMs) > 0 ? Number(options.timeoutMs) : DEFAULT_TIMEOUT_MS;
  loadRecaptchaOnce(siteKey, timeoutMs).catch(() => {
    // Best effort only — executeRecaptcha loads it again at submit time.
  });
}

function executeInvisibleRecaptcha(grecaptcha, siteKey, timeoutMs) {
  if (typeof grecaptcha.render !== "function") {
    throw new Error("Captcha could not be completed. Please refresh the page and try again.");
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const timeoutId = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error("Captcha verification timed out. Please try again."));
      }
    }, timeoutMs);

    function finish(error, token = "") {
      if (settled) {
        return;
      }
      settled = true;
      window.clearTimeout(timeoutId);
      if (error) {
        reject(error);
        return;
      }
      resolve(token);
    }

    try {
      const container = getOrCreateFallbackContainer();
      const existingWidgetId = window.__laptopexInvisibleRecaptchaWidgetId;
      const widgetId =
        typeof existingWidgetId === "number"
          ? existingWidgetId
          : grecaptcha.render(container, {
              sitekey: siteKey,
              size: "invisible",
              callback: (token) => finish(null, token),
              "error-callback": () =>
                finish(new Error("Captcha verification failed. Please try again.")),
              "expired-callback": () =>
                finish(new Error("Captcha expired. Please try again.")),
            });

      window.__laptopexInvisibleRecaptchaWidgetId = widgetId;
      if (typeof grecaptcha.reset === "function") {
        grecaptcha.reset(widgetId);
      }
      grecaptcha.execute(widgetId);
    } catch (error) {
      finish(error);
    }
  });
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
  await loadRecaptchaOnce(siteKey, timeoutMs);

  const grecaptcha = getGrecaptcha();
  if (!grecaptcha) {
    throw new Error("Captcha could not be initialized. Please refresh the page and try again.");
  }

  let token = "";
  try {
    token = await grecaptcha.execute(siteKey, { action });
  } catch (error) {
    if (shouldTryInvisibleFallback(error)) {
      token = await executeInvisibleRecaptcha(grecaptcha, siteKey, timeoutMs);
    } else {
      throw error;
    }
  }

  if (!normalizeText(token)) {
    throw new Error("Captcha token could not be generated.");
  }

  return token;
}
