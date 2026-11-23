"use client";
import LeadCaptureDetails from "@/components/public/common/LeadCaptureDetails";
import { readLeadCaptureDetails } from "@/utils/leadCaptureClient";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ensureRfidCookie } from "@/utils/rfidClient";
import { getVisitorTrackingContext } from "@/utils/visitorTrackingClient";
import { executeRecaptcha } from "@/utils/recaptchaClient";
import {
  fetchFormConfiguration,
  getDefaultFormConfiguration,
} from "@/utils/formConfigurationClient";

const VIDEO_CALL_FORM_KEY = "video-call-form";
const CONTACT_FORM_REDIRECT_PATH = "/thank-you";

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

function buildInitialValues(fields) {
  return (Array.isArray(fields) ? fields : []).reduce((accumulator, field) => {
    accumulator[field.key] = field.inputType === "checkbox" ? false : "";
    return accumulator;
  }, {});
}

function findFieldValueByPurpose(fields, values, purpose) {
  const match = (Array.isArray(fields) ? fields : []).find((field) => field?.purpose === purpose);
  if (!match) {
    return "";
  }
  return normalizeText(values?.[match.key]);
}

export default function ProductVideoCallModal({ open = false, onClose, productTitle = "" }) {
  const router = useRouter();
  const [formConfig, setFormConfig] = useState(() => getDefaultFormConfiguration(VIDEO_CALL_FORM_KEY));
  const [fieldValues, setFieldValues] = useState(() =>
    buildInitialValues(getDefaultFormConfiguration(VIDEO_CALL_FORM_KEY)?.fields || []),
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const activeFields = useMemo(
    () =>
      Array.isArray(formConfig?.fields)
        ? formConfig.fields.filter((field) => field.enabled !== false && normalizeText(field?.key))
        : [],
    [formConfig?.fields],
  );

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    let mounted = true;

    async function loadFormConfig() {
      const resolved = await fetchFormConfiguration(VIDEO_CALL_FORM_KEY);
      if (!mounted) {
        return;
      }
      setFormConfig(resolved);
      setFieldValues(buildInitialValues(resolved.fields || []));
    }

    loadFormConfig();
    return () => {
      mounted = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      setSubmitting(false);
      setError("");
      setSuccessMessage("");
      setFieldValues(buildInitialValues(activeFields));
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [activeFields, open]);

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
      const rawValue = fieldValues[field.key];
      const value = field.inputType === "checkbox" ? Boolean(rawValue) : normalizeText(rawValue);
      if (field.required && !value) {
        setError(`${field.label || field.key} is required.`);
        return;
      }
      if (field.purpose === "phone" && value && !isValidPhone(value)) {
        setError("Please enter a valid mobile number.");
        return;
      }
      if ((field.purpose === "email" || field.inputType === "email") && value && !isValidEmail(value)) {
        setError("Please enter a valid email address.");
        return;
      }
    }

    const name = findFieldValueByPurpose(activeFields, fieldValues, "name");
    const phone = findFieldValueByPurpose(activeFields, fieldValues, "phone");
    const email = normalizeEmail(findFieldValueByPurpose(activeFields, fieldValues, "email"));
    const subject =
      normalizeText(formConfig?.content?.formHeading) || "Schedule a Video Call";
    const message = `Schedule a video call request received for ${normalizeText(productTitle) || "selected product"}.`;

    const customFields = activeFields
      .filter((field) => !["name", "phone", "email", "subject", "message"].includes(field.purpose))
      .map((field) => ({
        key: field.key,
        label: field.label,
        value:
          field.inputType === "checkbox"
            ? fieldValues[field.key]
              ? "Yes"
              : ""
            : normalizeText(fieldValues[field.key]),
      }))
      .filter((item) => item.value);

    if (productTitle) {
      customFields.push({
        key: "product_title",
        label: "Product Title",
        value: normalizeText(productTitle),
      });
    }

    setError("");
    setSubmitting(true);

    try {
      const trackingContext = getVisitorTrackingContext();
      const recaptchaToken = await executeRecaptcha("contact_submit");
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
          source: normalizeText(formConfig?.source) || "product-video-call",
          formKey: normalizeText(formConfig?.key) || VIDEO_CALL_FORM_KEY,
          looking_for: "video_call",
          leadType: "video_call",
          captureForm: "video_call",
          product_title: normalizeText(productTitle),
          product_slug:
            typeof window !== "undefined"
              ? normalizeText(window.location.pathname).replace(/^\/product\//, "")
              : "",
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
        setError(normalizeText(payload?.message) || "Failed to schedule video call.");
        return;
      }

      setSuccessMessage(
        normalizeText(payload?.message) ||
          normalizeText(formConfig?.successMessage) ||
          "Our executive will call you back for confirmation of the video call.",
      );
      setFieldValues(buildInitialValues(activeFields));
      router.push(CONTACT_FORM_REDIRECT_PATH);
      router.refresh();
    } catch {
      setError("Failed to schedule video call.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[131] flex items-center justify-center bg-slate-950/60 p-4">
      <button
        type="button"
        className="absolute inset-0"
        onClick={onClose}
        aria-label="Close schedule video call form"
      />
      <div className="relative z-10 max-h-[calc(100dvh-32px)] w-full max-w-[460px] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-sm font-semibold text-slate-500 transition hover:border-slate-300 hover:text-slate-900"
          aria-label="Close popup"
        >
          X
        </button>

        <div className="p-5 sm:p-6">
          <h2 className="pr-10 text-xl font-bold text-slate-900">
            {normalizeText(formConfig?.content?.heading) || "Schedule a Video Call"}
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {normalizeText(formConfig?.content?.description) ||
              "Share your details and preferred date/time. Our executive will call you back to confirm the video call."}
          </p>
          {productTitle ? (
            <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600">
              Product: <span className="font-semibold text-slate-900">{productTitle}</span>
            </p>
          ) : null}

          {formConfig?.enabled === false ? (
            <div className="mt-5 space-y-4">
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm font-medium text-amber-800">
                Video call scheduling is currently unavailable.
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
                >
                  Close
                </button>
              </div>
            </div>
          ) : successMessage ? (
            <div className="mt-5 space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-sm font-medium text-emerald-700">
                {successMessage}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
                >
                  Close
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {activeFields.map((field) => {
                const placeholder =
                  normalizeText(field?.placeholder) || field?.label || field?.key;
                if (field.inputType === "checkbox") {
                  return (
                    <label
                      key={field.key}
                      className="flex items-start gap-3 rounded-lg border border-slate-200 px-3 py-3"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(fieldValues[field.key])}
                        onChange={(event) => updateValue(field.key, event.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0B3C5D] focus:ring-[#0B3C5D]"
                        required={Boolean(field.required)}
                      />
                      <span className="text-sm font-medium leading-5 text-slate-700">{field.label}</span>
                    </label>
                  );
                }

                if (field.inputType === "textarea") {
                  return (
                    <label key={field.key} className="block space-y-1">
                      <span className="text-sm font-medium text-slate-700">{field.label}</span>
                      <textarea
                        rows={4}
                        value={fieldValues[field.key] || ""}
                        onChange={(event) => updateValue(field.key, event.target.value)}
                        placeholder={placeholder}
                        className="min-h-[120px] w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#0B3C5D] focus:ring-2 focus:ring-[#0B3C5D]/20"
                        required={Boolean(field.required)}
                      />
                    </label>
                  );
                }

                if (field.inputType === "select") {
                  return (
                    <label key={field.key} className="block space-y-1">
                      <span className="text-sm font-medium text-slate-700">{field.label}</span>
                      <select
                        value={fieldValues[field.key] || ""}
                        onChange={(event) => updateValue(field.key, event.target.value)}
                        className="h-12 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 outline-none transition focus:border-[#0B3C5D] focus:ring-2 focus:ring-[#0B3C5D]/20"
                        required={Boolean(field.required)}
                      >
                        <option value="">{placeholder}</option>
                      </select>
                    </label>
                  );
                }

                return (
                  <label key={field.key} className="block space-y-1">
                    <span className="text-sm font-medium text-slate-700">{field.label}</span>
                    <input
                      type={field.inputType || "text"}
                      value={fieldValues[field.key] || ""}
                      onChange={(event) => updateValue(field.key, event.target.value)}
                      placeholder={field.inputType === "datetime-local" ? "" : placeholder}
                      className="h-12 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 outline-none transition focus:border-[#0B3C5D] focus:ring-2 focus:ring-[#0B3C5D]/20"
                      required={Boolean(field.required)}
                    />
                  </label>
                );
              })}

              {normalizeText(formConfig?.content?.bottomNote) ? (
                <p className="text-xs leading-5 text-slate-500">
                  {normalizeText(formConfig?.content?.bottomNote)}
                </p>
              ) : null}

              {error ? (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                  {error}
                </p>
              ) : null}

              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex justify-center rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
                <LeadCaptureDetails />
              <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex justify-center rounded-lg bg-[#0B3C5D] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0a324f] disabled:opacity-60"
                >
                  {submitting
                    ? normalizeText(formConfig?.submittingLabel) || "Scheduling..."
                    : normalizeText(formConfig?.submitLabel) || "Schedule Video Call"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
