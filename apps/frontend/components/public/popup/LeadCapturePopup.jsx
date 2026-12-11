"use client";
import LeadCaptureDetails from "@/components/public/common/LeadCaptureDetails";
import { readLeadCaptureDetails } from "@/utils/leadCaptureClient";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ensureRfidCookie } from "@/utils/rfidClient";
import { getVisitorTrackingContext } from "@/utils/visitorTrackingClient";
import { executeRecaptcha } from "@/utils/recaptchaClient";
import { DEFAULT_POPUP_SETTINGS } from "@/config/popup-settings-defaults";
import {
  fetchFormConfiguration,
  getDefaultFormConfiguration,
} from "@/utils/formConfigurationClient";

const DISPLAY_COUNT_KEY = "lapx_popup_display_count_v1";
const SUBMITTED_KEY = "lapx_popup_submitted_v1";
const POPUP_FORM_KEY = "popup-lead-form";
const CONTACT_FORM_REDIRECT_PATH = "/thank-you";
const ENQUIRY_TRIGGER_SELECTOR = "[data-laptopex-enquiry-trigger='1']";
const ENQUIRY_OPEN_EVENT = "laptopex:open-enquiry-popup";

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

function isValidPhone(value) {
  return /^[0-9+\-\s()]{7,20}$/.test(normalizeText(value));
}

function isValidEmail(value) {
  if (!value) {
    return true;
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function readDisplayCount() {
  if (typeof window === "undefined") {
    return 0;
  }
  const parsed = Number.parseInt(window.localStorage.getItem(DISPLAY_COUNT_KEY) || "0", 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return 0;
  }
  return parsed;
}

function writeDisplayCount(value) {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(DISPLAY_COUNT_KEY, String(Math.max(0, Number(value) || 0)));
}

function wasSubmitted() {
  if (typeof window === "undefined") {
    return false;
  }
  return window.localStorage.getItem(SUBMITTED_KEY) === "1";
}

function markSubmitted() {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(SUBMITTED_KEY, "1");
}

function matchesDevice(deviceMode) {
  if (typeof window === "undefined") {
    return false;
  }
  if (deviceMode === "both") {
    return true;
  }
  const isMobile = window.matchMedia("(max-width: 767px)").matches;
  if (deviceMode === "mobile") {
    return isMobile;
  }
  if (deviceMode === "desktop") {
    return !isMobile;
  }
  return true;
}

function isProductPage(pathname) {
  return pathname.startsWith("/product/");
}

function isCategoryPage(pathname) {
  return (
    pathname === "/store" ||
    pathname.startsWith("/store/") ||
    pathname.startsWith("/category/")
  );
}

function matchesPageTarget(pathname, settings) {
  const path = String(pathname || "/").toLowerCase();
  // Keep manual enquiries available without interrupting the guides or product browsing.
  if (/^\/(?:second-hand-laptop|why-buy-refurbished-laptop|(?:lenovo|dell|hp)-second-hand-laptop)\/?$/.test(path)) return false;
  const urlContainsRules = Array.isArray(settings?.urlContainsRules) ? settings.urlContainsRules : [];
  const excludeUrlContainsRules = Array.isArray(settings?.excludeUrlContainsRules)
    ? settings.excludeUrlContainsRules
    : [];
  const matchesExcludeRule = excludeUrlContainsRules.some((rule) =>
    path.includes(normalizeText(rule).toLowerCase()),
  );
  if (matchesExcludeRule) {
    return false;
  }
  const matchesRule = urlContainsRules.some((rule) => path.includes(normalizeText(rule).toLowerCase()));

  if (settings?.allPages) {
    return true;
  }
  if (matchesRule) {
    return true;
  }
  if (settings?.targetHomePage && path === "/") {
    return true;
  }
  if (settings?.targetProductPages && isProductPage(path)) {
    return true;
  }
  if (settings?.targetCategoryPages && isCategoryPage(path)) {
    return true;
  }
  return false;
}

function shouldIgnorePath(pathname) {
  return (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/thank-you")
  );
}

function getActiveFields(settings) {
  const allFields = Array.isArray(settings?.formFields) ? settings.formFields : [];
  return allFields.filter((field) => field?.enabled !== false && normalizeText(field?.key));
}

function buildInitialFieldValues(fields) {
  return fields.reduce((accumulator, field) => {
    accumulator[field.key] = "";
    return accumulator;
  }, {});
}

function findFieldValueByPurpose(fields, values, purpose) {
  const match = fields.find((field) => field.purpose === purpose);
  if (!match) {
    return "";
  }
  return normalizeText(values[match.key]);
}

export default function LeadCapturePopup() {
  const pathname = usePathname();
  const router = useRouter();

  const [settings, setSettings] = useState(DEFAULT_POPUP_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [formConfig, setFormConfig] = useState(() => getDefaultFormConfiguration(POPUP_FORM_KEY));
  const [formConfigLoaded, setFormConfigLoaded] = useState(false);
  const [visible, setVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [fieldValues, setFieldValues] = useState(() =>
    buildInitialFieldValues(getDefaultFormConfiguration(POPUP_FORM_KEY).fields || []),
  );

  const hasShownRef = useRef(false);
  const delayTimerRef = useRef(null);
  const autoCloseTimerRef = useRef(null);
  const formConfigRequestRef = useRef(null);

  const shouldSkip = useMemo(() => shouldIgnorePath(pathname || "/"), [pathname]);
  const activeFields = useMemo(() => getActiveFields({ formFields: formConfig?.fields }), [formConfig?.fields]);
  const trustPoints = useMemo(
    () =>
      Array.isArray(formConfig?.content?.trustPoints) && formConfig.content.trustPoints.length > 0
        ? formConfig.content.trustPoints
        : DEFAULT_POPUP_SETTINGS.trustPoints,
    [formConfig?.content?.trustPoints],
  );
  const isAutoDisplayEligible = useMemo(() => {
    if (!settingsLoaded || shouldSkip) {
      return false;
    }
    if (!settings.enabled) {
      return false;
    }
    if (!matchesDevice(settings.deviceMode)) {
      return false;
    }
    if (!matchesPageTarget(pathname || "/", settings)) {
      return false;
    }
    if (settings.stopAfterSubmission && wasSubmitted()) {
      return false;
    }
    if (readDisplayCount() >= Number(settings.maxDisplayPerUser || 0)) {
      return false;
    }
    return true;
  }, [pathname, settings, settingsLoaded, shouldSkip]);

  const applyFormConfiguration = useCallback((resolved) => {
    setFormConfig(resolved);
    setFieldValues(buildInitialFieldValues(getActiveFields({ formFields: resolved.fields })));
    setFormConfigLoaded(true);
  }, []);

  const ensurePopupFormConfiguration = useCallback(async () => {
    if (formConfigLoaded) {
      return formConfig;
    }

    if (!formConfigRequestRef.current) {
      formConfigRequestRef.current = fetchFormConfiguration(POPUP_FORM_KEY);
    }

    const resolved = await formConfigRequestRef.current;
    applyFormConfiguration(resolved);
    return resolved;
  }, [applyFormConfiguration, formConfig, formConfigLoaded]);

  useEffect(() => {
    if (shouldSkip) {
      setSettingsLoaded(true);
      return;
    }

    let mounted = true;

    async function loadPopupSettings() {
      try {
        const response = await fetch("/api/settings/popup", {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));
        if (!mounted || !response.ok || !data?.settings) {
          return;
        }
        const mergedSettings = {
          ...DEFAULT_POPUP_SETTINGS,
          ...data.settings,
        };
        setSettings(mergedSettings);
      } catch {
        // Keep defaults.
      } finally {
        if (mounted) {
          setSettingsLoaded(true);
        }
      }
    }

    function scheduleLoad() {
      if (typeof window === "undefined") {
        return loadPopupSettings();
      }

      const run = () => {
        const requestIdle = window.requestIdleCallback;
        if (typeof requestIdle === "function") {
          requestIdle(() => {
            loadPopupSettings();
          });
          return;
        }
        window.setTimeout(loadPopupSettings, 0);
      };

      if (document.readyState === "complete") {
        run();
        return;
      }

      window.addEventListener("load", run, { once: true });
    }

    scheduleLoad();

    return () => {
      mounted = false;
    };
  }, [shouldSkip]);

  useEffect(() => {
    if (!isAutoDisplayEligible || formConfigLoaded) {
      return;
    }

    let mounted = true;
    let timeoutId = null;
    let idleId = null;

    async function loadFormConfiguration() {
      const resolved = await fetchFormConfiguration(POPUP_FORM_KEY);
      if (!mounted) {
        return;
      }
      applyFormConfiguration(resolved);
    }

    function scheduleLoad() {
      if (typeof window === "undefined") {
        loadFormConfiguration();
        return;
      }

      const requestIdle = window.requestIdleCallback;
      if (typeof requestIdle === "function") {
        idleId = requestIdle(loadFormConfiguration, { timeout: 2500 });
        return;
      }
      timeoutId = window.setTimeout(loadFormConfiguration, 250);
    }

    scheduleLoad();

    return () => {
      mounted = false;
      if (idleId && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleId);
      }
      if (timeoutId) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [applyFormConfiguration, formConfigLoaded, isAutoDisplayEligible]);

  useEffect(() => {
    hasShownRef.current = false;
    setVisible(false);
    setError("");
  }, [pathname]);

  useEffect(() => {
    if (!settingsLoaded || shouldSkip || !formConfigLoaded) {
      return;
    }
    if (!settings.enabled) {
      return;
    }
    if (formConfig?.enabled === false) {
      return;
    }
    if (activeFields.length === 0) {
      return;
    }
    if (!matchesDevice(settings.deviceMode)) {
      return;
    }
    if (!matchesPageTarget(pathname || "/", settings)) {
      return;
    }
    if (settings.stopAfterSubmission && wasSubmitted()) {
      return;
    }
    if (readDisplayCount() >= Number(settings.maxDisplayPerUser || 0)) {
      return;
    }

    function openPopup() {
      if (hasShownRef.current) {
        return;
      }
      hasShownRef.current = true;
      writeDisplayCount(readDisplayCount() + 1);
      setVisible(true);
    }

    const delayMs = Math.max(0, Number(settings.delaySeconds) || 0) * 1000;
    delayTimerRef.current = window.setTimeout(openPopup, delayMs);

    const onMouseLeave = (event) => {
      if (!settings.exitIntentEnabled) {
        return;
      }
      if (window.matchMedia("(max-width: 767px)").matches) {
        return;
      }
      if (Number(event?.clientY) <= 10) {
        openPopup();
      }
    };

    const onScroll = () => {
      if (!settings.scrollTriggerEnabled) {
        return;
      }
      const viewportHeight = window.innerHeight;
      const pageHeight = document.documentElement.scrollHeight;
      const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      const totalScrollable = Math.max(1, pageHeight - viewportHeight);
      const progress = (scrollTop / totalScrollable) * 100;
      const threshold = Number(settings.scrollTriggerPercent) || 40;
      if (progress >= threshold) {
        openPopup();
      }
    };

    window.addEventListener("mouseleave", onMouseLeave);
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      if (delayTimerRef.current) {
        window.clearTimeout(delayTimerRef.current);
      }
      window.removeEventListener("mouseleave", onMouseLeave);
      window.removeEventListener("scroll", onScroll);
    };
  }, [
    activeFields.length,
    formConfig?.enabled,
    formConfigLoaded,
    pathname,
    settings,
    settingsLoaded,
    shouldSkip,
  ]);

  useEffect(() => {
    if (!visible || Number(settings.autoCloseSeconds) <= 0) {
      return;
    }

    autoCloseTimerRef.current = window.setTimeout(() => {
      setVisible(false);
    }, Number(settings.autoCloseSeconds) * 1000);

    return () => {
      if (autoCloseTimerRef.current) {
        window.clearTimeout(autoCloseTimerRef.current);
      }
    };
  }, [settings.autoCloseSeconds, visible]);

  useEffect(() => {
    if (shouldSkip) {
      return;
    }

    async function openPopupManually() {
      const resolvedConfig = await ensurePopupFormConfiguration();
      const resolvedFields = getActiveFields({ formFields: resolvedConfig?.fields });
      if (resolvedConfig?.enabled === false || resolvedFields.length === 0) {
        return;
      }
      setSettingsLoaded(true);
      setVisible(true);
      setError("");
      hasShownRef.current = true;
    }

    function onDocumentClick(event) {
      const trigger = event.target?.closest?.(ENQUIRY_TRIGGER_SELECTOR);
      if (!trigger) {
        return;
      }
      event.preventDefault();
      openPopupManually();
    }

    function onOpenEvent() {
      openPopupManually();
    }

    document.addEventListener("click", onDocumentClick);
    window.addEventListener(ENQUIRY_OPEN_EVENT, onOpenEvent);
    return () => {
      document.removeEventListener("click", onDocumentClick);
      window.removeEventListener(ENQUIRY_OPEN_EVENT, onOpenEvent);
    };
  }, [ensurePopupFormConfiguration, shouldSkip]);

  useEffect(() => {
    if (!visible) {
      return;
    }

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [visible]);

  if (!visible || shouldSkip) {
    return null;
  }

  function updateValue(key, value) {
    setFieldValues((previous) => ({
      ...previous,
      [key]: value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const captureDetails = readLeadCaptureDetails(event.currentTarget);
    if (submitting) {
      return;
    }

    for (const field of activeFields) {
      const value = normalizeText(fieldValues[field.key]);
      if (field.required && !value) {
        setError(`${field.label || field.key} is required.`);
        return;
      }
      if (field.purpose === "phone" && value && !isValidPhone(value)) {
        setError("Please enter a valid mobile number.");
        return;
      }
      if (field.purpose === "email" && value && !isValidEmail(value)) {
        setError("Please enter a valid email address.");
        return;
      }
      if (field.inputType === "email" && value && !isValidEmail(value)) {
        setError("Please enter a valid email address.");
        return;
      }
    }

    const name = findFieldValueByPurpose(activeFields, fieldValues, "name");
    const phone = findFieldValueByPurpose(activeFields, fieldValues, "phone");
    const email = normalizeEmail(findFieldValueByPurpose(activeFields, fieldValues, "email"));
    const subject =
      findFieldValueByPurpose(activeFields, fieldValues, "subject") ||
      normalizeText(formConfig?.content?.formHeading) ||
      "Lead Capture Popup";
    const message =
      findFieldValueByPurpose(activeFields, fieldValues, "message") ||
      "Lead captured from standard popup.";

    if (!name || !phone) {
      setError("Popup form must include Name and Phone.");
      return;
    }

    const customFields = activeFields
      .filter((field) => !["name", "phone", "email", "message", "subject"].includes(field.purpose))
      .map((field) => ({
        key: field.key,
        label: field.label,
        value: normalizeText(fieldValues[field.key]),
      }));

    setError("");
    setSubmitting(true);

    try {
      const trackingContext = getVisitorTrackingContext();
      const recaptchaToken = await executeRecaptcha("contact_submit");
      const formNameForTracking = normalizeText(formConfig?.source) || "lead-popup";
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...captureDetails,
          name,
          phone,
          email,
          subject,
          message,
          source: formNameForTracking,
          captureForm: "popup",
          formKey: normalizeText(formConfig?.key) || POPUP_FORM_KEY,
          rfid: ensureRfidCookie(),
          page_url: typeof window !== "undefined" ? window.location.href : "",
          timestamp: new Date().toISOString(),
          recaptchaToken,
          custom_fields: customFields,
          tracking: {
            ...(trackingContext?.tracking || {}),
            sessionId: trackingContext?.sessionId || "",
            location: trackingContext?.location || {},
            pageUrl: trackingContext?.pageUrl || "",
            pagePath: trackingContext?.pagePath || "",
          },
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to submit request.");
        return;
      }

      if (settings.stopAfterSubmission) {
        markSubmitted();
      }

      if (typeof window.dataLayer !== "undefined") {
        window.dataLayer.push({ event: "form_submitted", form_name: formNameForTracking });
      }

      setVisible(false);
      router.push(CONTACT_FORM_REDIRECT_PATH);
      router.refresh();
    } catch {
      setError("Failed to submit request.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/55 p-3 md:p-6">
      <div className="relative w-full max-w-[420px] max-h-[calc(100dvh-24px)] overflow-y-auto rounded-2xl bg-white shadow-2xl md:max-h-[calc(100dvh-48px)] md:max-w-[860px]">
        <button
          type="button"
          onClick={() => setVisible(false)}
          className="absolute right-3 top-3 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-sm font-semibold text-slate-500 transition hover:border-slate-300 hover:text-slate-900"
          aria-label="Close popup"
        >
          X
        </button>

        <div className="grid gap-0 md:grid-cols-[1fr_1fr]">
          <div className="hidden bg-[#ffd531] px-6 py-7 text-slate-950 md:block md:px-8 md:py-9">
            <h2 className="text-2xl font-black leading-tight text-slate-950 md:text-3xl">
              {formConfig?.content?.heading || DEFAULT_POPUP_SETTINGS.heading}
            </h2>
            <ul className="mt-6 space-y-3 text-[16px] font-semibold text-slate-950">
              {trustPoints.map((point) => (
                <li key={point} className="flex items-start gap-2.5">
                  <span className="mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-950 text-[#ffd531]">
                    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
                      <path
                        fillRule="evenodd"
                        d="M16.704 5.29a1 1 0 0 1 .006 1.414l-7.2 7.263a1 1 0 0 1-1.42 0L3.29 9.153a1 1 0 1 1 1.42-1.408l4.09 4.127 6.49-6.541a1 1 0 0 1 1.414-.006Z"
                        clipRule="evenodd"
                      />
                    </svg>
                  </span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>
            <p className="mt-6 text-sm leading-6 text-slate-800">
              {formConfig?.content?.description || DEFAULT_POPUP_SETTINGS.description}
            </p>
          </div>

          <div className="px-6 py-7 md:px-8 md:py-9">
            <h3 className="text-2xl font-extrabold text-slate-900">
              {formConfig?.content?.formHeading || DEFAULT_POPUP_SETTINGS.formHeading}
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              {formConfig?.content?.formDescription || DEFAULT_POPUP_SETTINGS.formDescription}
            </p>

            <form onSubmit={handleSubmit} className="mt-5 space-y-3">
              {activeFields.map((field) => {
                const inputType = field.inputType === "textarea" ? "textarea" : field.inputType;
                const label = field.label || field.key;
                const placeholder = field.placeholder || label;
                const value = fieldValues[field.key] || "";

                if (inputType === "textarea") {
                  return (
                    <textarea
                      key={field.key}
                      rows={4}
                      value={value}
                      onChange={(event) => updateValue(field.key, event.target.value)}
                      placeholder={placeholder}
                      className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-[#0B3C5D]"
                      required={field.required}
                    />
                  );
                }

                return (
                  <input
                    key={field.key}
                    type={inputType || "text"}
                    value={value}
                    onChange={(event) => updateValue(field.key, event.target.value)}
                    placeholder={placeholder}
                    className="h-12 w-full rounded-xl border border-slate-300 px-4 text-sm text-slate-900 outline-none transition focus:border-[#0B3C5D]"
                    required={field.required}
                  />
                );
              })}

              {error ? (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                  {error}
                </p>
              ) : null}

              <LeadCaptureDetails />
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-[#ffd531] px-4 text-[15px] font-bold text-slate-950 transition hover:bg-[#ffcd12] disabled:opacity-60"
              >
                {submitting
                  ? formConfig?.submittingLabel || DEFAULT_POPUP_SETTINGS.submittingLabel
                  : formConfig?.submitLabel || DEFAULT_POPUP_SETTINGS.submitLabel}
              </button>
            </form>

            <p className="mt-3 text-xs text-slate-500">
              {formConfig?.content?.bottomNote || DEFAULT_POPUP_SETTINGS.bottomNote}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
