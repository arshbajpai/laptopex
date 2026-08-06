import { createDefaultGlobalSeo } from "@/config/seo-defaults";

const INTEGRATION_DEFAULTS = Object.freeze({
  googleTagManagerId: "",
  googleAnalyticsId: "",
  googleAdsId: "",
  facebookPixelId: "",
  microsoftClarityId: "",
  googleSearchConsoleVerification: "",
  googleMerchantVerification: "",
  bingSiteVerification: "",
  facebookDomainVerification: "",
  recaptchaSiteKey: "",
  customScriptUrls: [],
  customInlineHeadScript: "",
  customInlineBodyScript: "",
});

const GLOBAL_SEO_DEFAULTS = Object.freeze(createDefaultGlobalSeo());

const THIRD_PARTY_SCRIPT_HOST_ALLOW_LIST = [
  /googletagmanager\.com/i,
  /connect\.facebook\.net/i,
  /clarity\.ms/i,
  /cdn\.trustindex\.io/i,
  /google\.com\/recaptcha/i,
  /gstatic\.com\/recaptcha/i,
  /googleads\.g\.doubleclick\.net/i,
];

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeGlobalSeoDefaults(input) {
  const source = input && typeof input === "object" ? input : {};

  return {
    defaultMetaTitle: normalizeText(source.defaultMetaTitle) || GLOBAL_SEO_DEFAULTS.defaultMetaTitle,
    defaultMetaDescription:
      normalizeText(source.defaultMetaDescription) || GLOBAL_SEO_DEFAULTS.defaultMetaDescription,
    defaultOgTitle: normalizeText(source.defaultOgTitle) || GLOBAL_SEO_DEFAULTS.defaultOgTitle,
    defaultOgDescription:
      normalizeText(source.defaultOgDescription) || GLOBAL_SEO_DEFAULTS.defaultOgDescription,
    defaultOgImage: normalizeText(source.defaultOgImage) || GLOBAL_SEO_DEFAULTS.defaultOgImage,
  };
}

function normalizeUppercaseId(value) {
  return normalizeText(value).toUpperCase();
}

function toScriptUrl(value) {
  const raw = normalizeText(value);
  if (!raw) {
    return "";
  }

  const normalized = raw.startsWith("//") ? `https:${raw}` : raw;
  if (!/^https?:\/\//i.test(normalized)) {
    return "";
  }

  try {
    const url = new URL(normalized);
    return url.toString();
  } catch {
    return "";
  }
}

function toUniqueList(values) {
  return Array.from(new Set(values.filter(Boolean)));
}

function parseScriptUrlInput(value) {
  if (Array.isArray(value)) {
    return toUniqueList(value.map(toScriptUrl)).slice(0, 50);
  }

  if (typeof value === "string") {
    return toUniqueList(
      value
        .split(/\r?\n|,/)
        .map((item) => toScriptUrl(item))
        .filter(Boolean),
    ).slice(0, 50);
  }

  return [];
}

function pickFirstMatch(regex, input) {
  const match = input.match(regex);
  if (!match || !match[0]) {
    return "";
  }
  return normalizeText(match[0]);
}

function pickFirstCapture(regex, input) {
  const match = input.match(regex);
  if (!match || !match[1]) {
    return "";
  }
  return normalizeText(match[1]);
}

function collectMatches(regex, input) {
  const matches = [];
  let currentMatch = regex.exec(input);
  while (currentMatch) {
    matches.push(normalizeText(currentMatch[1] || currentMatch[0]));
    currentMatch = regex.exec(input);
  }
  return toUniqueList(matches.filter(Boolean));
}

function isAllowedThirdPartyScriptUrl(url) {
  return THIRD_PARTY_SCRIPT_HOST_ALLOW_LIST.some((pattern) => pattern.test(url));
}

function sanitizeInlineScript(value) {
  const script = normalizeText(value);
  if (!script) {
    return "";
  }
  return script.length > 12000 ? script.slice(0, 12000) : script;
}

function normalizeGoogleTagManagerId(value) {
  const normalized = normalizeUppercaseId(value);
  return /^GTM-[A-Z0-9]+$/.test(normalized) ? normalized : "";
}

function normalizeGoogleAnalyticsId(value) {
  const normalized = normalizeUppercaseId(value);
  return /^G-[A-Z0-9]+$/.test(normalized) ? normalized : "";
}

function normalizeGoogleAdsId(value) {
  const normalized = normalizeUppercaseId(value);
  return /^AW-\d+$/.test(normalized) ? normalized : "";
}

function normalizeFacebookPixelId(value) {
  const normalized = normalizeText(value).replace(/[^\d]/g, "");
  return /^\d{6,20}$/.test(normalized) ? normalized : "";
}

function normalizeClarityId(value) {
  const normalized = normalizeText(value).toLowerCase();
  return /^[a-z0-9]{6,40}$/.test(normalized) ? normalized : "";
}

function normalizeVerificationToken(value) {
  const normalized = normalizeText(value);
  return normalized.length > 256 ? normalized.slice(0, 256) : normalized;
}

export function normalizeSeoIntegrations(input) {
  const raw = input && typeof input === "object" ? input : {};

  const next = {
    googleTagManagerId: normalizeGoogleTagManagerId(raw.googleTagManagerId),
    googleAnalyticsId: normalizeGoogleAnalyticsId(raw.googleAnalyticsId),
    googleAdsId: normalizeGoogleAdsId(raw.googleAdsId),
    facebookPixelId: normalizeFacebookPixelId(raw.facebookPixelId),
    microsoftClarityId: normalizeClarityId(raw.microsoftClarityId),
    googleSearchConsoleVerification: normalizeVerificationToken(raw.googleSearchConsoleVerification),
    googleMerchantVerification: normalizeVerificationToken(raw.googleMerchantVerification),
    bingSiteVerification: normalizeVerificationToken(raw.bingSiteVerification),
    facebookDomainVerification: normalizeVerificationToken(raw.facebookDomainVerification),
    recaptchaSiteKey: normalizeVerificationToken(raw.recaptchaSiteKey),
    customScriptUrls: parseScriptUrlInput(raw.customScriptUrls),
    customInlineHeadScript: sanitizeInlineScript(raw.customInlineHeadScript),
    customInlineBodyScript: sanitizeInlineScript(raw.customInlineBodyScript),
  };

  return { ...INTEGRATION_DEFAULTS, ...next };
}

export function getDefaultSeoIntegrations() {
  return { ...INTEGRATION_DEFAULTS };
}

export function getDefaultGlobalSeoDefaults() {
  return { ...GLOBAL_SEO_DEFAULTS };
}

export function normalizeSeoSettingsForResponse(doc) {
  const settings = doc && typeof doc === "object" ? doc : {};
  const robotsContent =
    typeof settings.robotsContent === "string" ? settings.robotsContent : "";

  return {
    robotsContent,
    defaults: normalizeGlobalSeoDefaults(settings),
    integrations: normalizeSeoIntegrations(settings.integrations),
  };
}

export function normalizeGlobalSeoDefaultsFromPayload(value) {
  return normalizeGlobalSeoDefaults(value);
}

export function extractSeoIntegrationsFromHtml(htmlInput) {
  const html = typeof htmlInput === "string" ? htmlInput : "";
  if (!html) {
    return getDefaultSeoIntegrations();
  }

  const googleTagManagerId = pickFirstMatch(/GTM-[A-Z0-9]+/i, html).toUpperCase();
  const googleAdsId = pickFirstMatch(/AW-\d+/i, html).toUpperCase();
  const googleAnalyticsCandidates = collectMatches(/\b(G-[A-Z0-9]{6,})\b/g, html)
    .map((item) => item.toUpperCase())
    .filter((item) => /[0-9]/.test(item))
    .filter((item) => item !== "G-RECAPTCHA");
  const googleAnalyticsId = googleAnalyticsCandidates.find((item) => item !== googleAdsId) || "";

  const facebookPixelId =
    pickFirstCapture(/fbq\(['"]init['"]\s*,\s*['"](\d{6,20})['"]/i, html) ||
    pickFirstCapture(/openbridge['"]\s*,\s*['"](\d{6,20})['"]/i, html);

  const microsoftClarityId =
    pickFirstCapture(/clarity["']\s*,\s*["']script["']\s*,\s*["']([a-z0-9]{6,40})["']/i, html) ||
    pickFirstCapture(/clarity\.ms\/tag\/([a-z0-9]{6,40})/i, html);

  const googleSearchConsoleVerification = pickFirstCapture(
    /<meta[^>]+name=["']google-site-verification["'][^>]+content=["']([^"']+)["'][^>]*>/i,
    html,
  );

  const bingSiteVerification = pickFirstCapture(
    /<meta[^>]+name=["']msvalidate\.01["'][^>]+content=["']([^"']+)["'][^>]*>/i,
    html,
  );

  const facebookDomainVerification = pickFirstCapture(
    /<meta[^>]+name=["']facebook-domain-verification["'][^>]+content=["']([^"']+)["'][^>]*>/i,
    html,
  );

  const recaptchaSiteKey = pickFirstCapture(/recaptcha\/api\.js\?render=([A-Za-z0-9_-]+)/i, html);

  const scriptUrls = collectMatches(
    /<script[^>]+(?:src|data-src)=["']([^"']+)["'][^>]*>/gi,
    html,
  )
    .map(toScriptUrl)
    .filter(Boolean)
    .filter(isAllowedThirdPartyScriptUrl)
    .filter((url) => {
      const lowerUrl = url.toLowerCase();
      if (lowerUrl.includes("googletagmanager.com/gtm.js")) {
        return false;
      }
      if (lowerUrl.includes("googletagmanager.com/gtag/js")) {
        return false;
      }
      if (lowerUrl.includes("connect.facebook.net/en_us/fbevents.js")) {
        return false;
      }
      if (lowerUrl.includes("clarity.ms/tag/")) {
        return false;
      }
      if (lowerUrl.includes("google.com/recaptcha/api.js")) {
        return false;
      }
      return true;
    });

  const integrations = normalizeSeoIntegrations({
    googleTagManagerId,
    googleAnalyticsId,
    googleAdsId,
    facebookPixelId,
    microsoftClarityId,
    googleSearchConsoleVerification,
    googleMerchantVerification: googleSearchConsoleVerification,
    bingSiteVerification,
    facebookDomainVerification,
    recaptchaSiteKey,
    customScriptUrls: scriptUrls,
  });

  return integrations;
}

/**
 * Build the inline tracking bootstrap injected into every page.
 *
 * NOTE: everything inside the returned template literal ships to every visitor,
 * so keep in-script comments to one line. Longer rationale belongs out here.
 *
 * Why there is no gtag.js loader in bootstrapPrimaryTag():
 *   The Google Tag (AW-673493595) fires from inside GTM container GTM-5FNDJQT
 *   on "Initialization - All Pages". Loading googletagmanager.com/gtag/js from
 *   the page as well meant the same tag ran twice. Conversion tracking here is
 *   entirely dataLayer-driven (form_submitted, call_click, whatsapp_chat,
 *   purchase) and GTM creates window.dataLayer itself, so nothing on the site
 *   ever calls window.gtag(). Meta Pixel is likewise GTM-owned ("FB Pixel -
 *   HMT"); only Microsoft Clarity still loads directly from the page.
 */
export function buildTrackingBootstrapScript(integrationsInput) {
  const integrations = normalizeSeoIntegrations(integrationsInput);
  const hasAnyConfig = [
    integrations.googleTagManagerId,
    integrations.googleAnalyticsId,
    integrations.googleAdsId,
    integrations.facebookPixelId,
    integrations.microsoftClarityId,
    ...(integrations.customScriptUrls || []),
    integrations.customInlineBodyScript,
  ].some(Boolean);

  if (!hasAnyConfig) {
    return "";
  }

  const configPayload = JSON.stringify({
    googleTagManagerId: integrations.googleTagManagerId,
    googleAnalyticsId: integrations.googleAnalyticsId,
    googleAdsId: integrations.googleAdsId,
    facebookPixelId: integrations.facebookPixelId,
    microsoftClarityId: integrations.microsoftClarityId,
    customScriptUrls: integrations.customScriptUrls,
    customInlineBodyScript: integrations.customInlineBodyScript,
  });

  return `(function () {
  try {
    var cfg = ${configPayload};
    var pathname = window.location && window.location.pathname ? window.location.pathname : "";
    if (pathname.indexOf("/admin") === 0) {
      return;
    }

    var loadedMap = {};
    var primaryBootstrapped = false;
    var bootstrapped = false;
    var scheduled = false;
    var interactionEvents = ["pointerdown", "keydown", "touchstart"];
    var secondaryBootstrapped = false;
    var secondaryScheduled = false;
    var secondaryTimeoutId = 0;
    var secondaryInteractionEvents = ["pointerdown", "keydown", "touchstart", "scroll"];

    function loadScript(src, onLoad, options) {
      if (!src || loadedMap[src]) {
        if (typeof onLoad === "function") {
          onLoad();
        }
        return;
      }
      loadedMap[src] = true;
      var script = document.createElement("script");
      var opts = options && typeof options === "object" ? options : {};
      script.async = opts.async !== false;
      script.defer = opts.defer !== false;
      script.src = src;
      if (opts.crossOrigin) {
        script.crossOrigin = opts.crossOrigin;
      } else {
        script.crossOrigin = "anonymous";
      }
      if (opts.integrity) {
        script.integrity = opts.integrity;
      }
      if (typeof onLoad === "function") {
        script.onload = onLoad;
      }
      var firstScript = document.getElementsByTagName("script")[0];
      if (firstScript && firstScript.parentNode) {
        firstScript.parentNode.insertBefore(script, firstScript);
      } else {
        (document.head || document.body || document.documentElement).appendChild(script);
      }
    }

    function runWhenBrowserIdle(callback) {
      if (typeof callback !== "function") {
        return;
      }

      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(callback, { timeout: 2000 });
        return;
      }

      window.setTimeout(callback, 1200);
    }

    function cleanupInteractionListeners() {
      interactionEvents.forEach(function (eventName) {
        window.removeEventListener(eventName, scheduleBootstrap);
      });
    }

    function cleanupSecondaryInteractionListeners() {
      secondaryInteractionEvents.forEach(function (eventName) {
        window.removeEventListener(eventName, scheduleSecondaryTracking);
      });
    }

    function bootstrapSecondaryTracking() {
      if (secondaryBootstrapped) {
        return;
      }
      secondaryBootstrapped = true;

      // Meta Pixel is initialized by the "FB Pixel - HMT" tag inside GTM
      // (same Pixel ID) - do not also init it here, that caused a
      // duplicate-init warning and double-counted PageView.

      if (cfg.microsoftClarityId) {
        (function (c, l, a, r, i, t, y) {
          c[a] = c[a] || function () {
            (c[a].q = c[a].q || []).push(arguments);
          };
          t = l.createElement(r);
          t.async = 1;
          t.src = "https://www.clarity.ms/tag/" + i;
          y = l.getElementsByTagName(r)[0];
          if (y && y.parentNode) {
            y.parentNode.insertBefore(t, y);
          }
        })(window, document, "clarity", "script", cfg.microsoftClarityId);
      }
    }

    function scheduleSecondaryTracking() {
      if (secondaryScheduled) {
        return;
      }

      secondaryScheduled = true;
      if (secondaryTimeoutId) {
        window.clearTimeout(secondaryTimeoutId);
      }
      cleanupSecondaryInteractionListeners();
      runWhenBrowserIdle(bootstrapSecondaryTracking);
    }

    function armSecondaryTracking() {
      if (!cfg.facebookPixelId && !cfg.microsoftClarityId) {
        return;
      }

      cleanupSecondaryInteractionListeners();
      secondaryInteractionEvents.forEach(function (eventName) {
        window.addEventListener(eventName, scheduleSecondaryTracking, { passive: true });
      });

      function queueTimeout() {
        secondaryTimeoutId = window.setTimeout(scheduleSecondaryTracking, 5000);
      }

      if (document.readyState === "complete") {
        queueTimeout();
      } else {
        window.addEventListener("load", queueTimeout, { once: true });
      }
    }

    // GTM/gtag base tag: eager, async, no interaction/idle gate, no jQuery
    // dependency. This is the piece Google Ads tag diagnostics checks for
    // ("page not tagged") - it must load right after window.load regardless
    // of whether the visitor ever interacts with the page.
    function bootstrapPrimaryTag() {
      if (primaryBootstrapped) {
        return;
      }
      primaryBootstrapped = true;

      if (cfg.googleTagManagerId) {
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({ "gtm.start": new Date().getTime(), event: "gtm.js" });
        loadScript("https://www.googletagmanager.com/gtm.js?id=" + encodeURIComponent(cfg.googleTagManagerId));
      }

      // No standalone gtag.js loader by design - see note above this function.
    }

    function schedulePrimaryTag() {
      if (!cfg.googleTagManagerId && !cfg.googleAnalyticsId && !cfg.googleAdsId) {
        return;
      }

      if (document.readyState === "complete") {
        bootstrapPrimaryTag();
        return;
      }

      window.addEventListener("load", bootstrapPrimaryTag, { once: true });
    }

    // Everything else (admin-configured custom scripts/inline body script,
    // and secondary tracking - Pixel/Clarity) stays behind the existing
    // interaction/idle-timeout gate exactly as before.
    function bootstrapTracking() {
      if (bootstrapped) {
        return;
      }
      bootstrapped = true;

      var customUrls = Array.isArray(cfg.customScriptUrls) ? cfg.customScriptUrls : [];
      customUrls.forEach(loadScript);

      if (cfg.customInlineBodyScript) {
        try {
          new Function(cfg.customInlineBodyScript)();
        } catch (inlineError) {
          console.error("Failed to execute custom tracking script.", inlineError);
        }
      }

      armSecondaryTracking();
    }

    function startBootstrap() {
      var customUrls = Array.isArray(cfg.customScriptUrls) ? cfg.customScriptUrls : [];
      var needsJquery = customUrls.length > 0 || Boolean(cfg.customInlineBodyScript);

      // Some legacy custom scripts depend on global jQuery.
      // Keep the compatibility path, but only pay its cost when one is actually configured.
      if (needsJquery && !window.jQuery) {
        loadScript(
          "https://code.jquery.com/jquery-3.7.1.min.js",
          bootstrapTracking,
          {
            async: false,
            defer: false,
            crossOrigin: "anonymous",
            integrity: "sha256-/JqT3SQfawRcv/BIHPThkBvs0OEvtFFmqPF/lYI/Cxo=",
          },
        );
        return;
      }

      bootstrapTracking();
    }

    function scheduleBootstrap() {
      if (scheduled) {
        return;
      }

      scheduled = true;
      cleanupInteractionListeners();
      runWhenBrowserIdle(function () {
        if (document.readyState === "complete") {
          startBootstrap();
          return;
        }

        window.addEventListener("load", startBootstrap, { once: true });
      });
    }

    schedulePrimaryTag();

    if (document.readyState === "complete") {
      scheduleBootstrap();
    } else {
      window.addEventListener("load", scheduleBootstrap, { once: true });
      interactionEvents.forEach(function (eventName) {
        window.addEventListener(eventName, scheduleBootstrap, { passive: true });
      });
    }
  } catch (error) {
    console.error("Failed to bootstrap SEO integrations.", error);
  }
})();`;
}
