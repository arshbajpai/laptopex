"use client";
import LeadCaptureDetails from "@/components/public/common/LeadCaptureDetails";
import { readLeadCaptureDetails } from "@/utils/leadCaptureClient";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ensureRfidCookie } from "@/utils/rfidClient";
import { getVisitorTrackingContext } from "@/utils/visitorTrackingClient";
import { executeRecaptcha, preloadRecaptcha } from "@/utils/recaptchaClient";
import {
  fetchFormConfiguration,
  getDefaultFormConfiguration,
} from "@/utils/formConfigurationClient";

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
  return fields.reduce((accumulator, field) => {
    accumulator[field.key] = "";
    return accumulator;
  }, {});
}

function findValueByPurpose(fields, values, purpose) {
  const field = fields.find((item) => item.purpose === purpose);
  if (!field) {
    return "";
  }
  return normalizeText(values[field.key]);
}

export default function ContactFormClient({ source = "contact-page", formKey = "contact-page-form" }) {
  const router = useRouter();
  const fallbackConfig = useMemo(() => getDefaultFormConfiguration(formKey), [formKey]);
  const [config, setConfig] = useState(fallbackConfig);
  const [values, setValues] = useState(() => buildInitialValues(fallbackConfig.fields || []));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const activeFields = useMemo(
    () => (Array.isArray(config?.fields) ? config.fields.filter((field) => field.enabled !== false && field.purpose !== "subject" && field.key !== "subject") : []),
    [config?.fields],
  );

  useEffect(() => {
    preloadRecaptcha();
  }, []);

  useEffect(() => {
    let mounted = true;

    async function loadConfig() {
      const resolved = await fetchFormConfiguration(formKey);
      if (!mounted) {
        return;
      }
      setConfig(resolved);
      setValues(buildInitialValues(resolved.fields || []));
    }

    loadConfig();
    return () => {
      mounted = false;
    };
  }, [formKey]);

  function updateField(key, value) {
    setValues((previous) => ({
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
      const value = normalizeText(values[field.key]);
      if (field.required && !value) {
        setError(`${field.label || field.key} is required.`);
        return;
      }
      if (field.purpose === "phone" && value && !isValidPhone(value)) {
        setError("Please enter a valid phone number.");
        return;
      }
      if ((field.purpose === "email" || field.inputType === "email") && value && !isValidEmail(value)) {
        setError("Please enter a valid email address.");
        return;
      }
    }

    const name = findValueByPurpose(activeFields, values, "name");
    const email = normalizeEmail(findValueByPurpose(activeFields, values, "email"));
    const phone = findValueByPurpose(activeFields, values, "phone");
    const message =
      findValueByPurpose(activeFields, values, "message") || "Contact form enquiry submitted.";

    if (!name || !phone) {
      setError("Name and phone number are required.");
      return;
    }

    const customFields = activeFields
      .filter((field) => !["name", "phone", "email", "subject", "message"].includes(field.purpose))
      .map((field) => ({
        key: field.key,
        label: field.label,
        value: normalizeText(values[field.key]),
      }))
      .filter((item) => item.value);

    setSubmitting(true);
    setError("");
    setSuccessMessage("");

    try {
      const rfid = ensureRfidCookie();
      const trackingContext = getVisitorTrackingContext();
      const recaptchaToken = await executeRecaptcha("contact_submit");
      const formNameForTracking = normalizeText(config?.source) || source;
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...captureDetails,
          name,
          email,
          phone,
          message,
          source: formNameForTracking,
          captureForm: "all_pages",
          formKey: normalizeText(config?.key) || formKey,
          custom_fields: customFields,
          rfid,
          page_url: typeof window !== "undefined" ? window.location.href : "",
          timestamp: new Date().toISOString(),
          recaptchaToken,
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
        setError(payload?.message || "Failed to submit form.");
        return;
      }

      const nextSuccessMessage =
        payload?.message || normalizeText(config?.successMessage) || "Form submitted successfully.";
      setSuccessMessage(nextSuccessMessage);
      setValues(buildInitialValues(activeFields));

      if (typeof window.dataLayer !== "undefined") {
        window.dataLayer.push({ event: "form_submitted", form_name: formNameForTracking });
      }

      router.push(CONTACT_FORM_REDIRECT_PATH);
      router.refresh();
    } catch {
      setError("Failed to submit form.");
    } finally {
      setSubmitting(false);
    }
  }

  if (config?.enabled === false) {
    return null;
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-xl bg-white p-6 shadow-sm">
      <h2 className="text-2xl font-bold text-[#0B3C5D]">
        {normalizeText(config?.content?.heading) || "Contact Us Form"}
      </h2>
      <p className="text-sm text-slate-600">
        {normalizeText(config?.content?.description) ||
          "Fill the form and our team will connect with you shortly."}
      </p>

      {activeFields.map((field) => {
        const placeholder = normalizeText(field?.placeholder) || field?.label || field?.key;
        const inputType = field?.inputType === "textarea" ? "textarea" : field?.inputType || "text";
        const value = values[field.key] || "";

        if (inputType === "textarea") {
          return (
            <textarea
              key={field.key}
              rows={5}
              value={value}
              onChange={(event) => updateField(field.key, event.target.value)}
              placeholder={placeholder}
              className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm text-slate-900 focus:border-[#0B3C5D] focus:outline-none"
              required={Boolean(field.required)}
            />
          );
        }

        return (
          <input
            key={field.key}
            type={inputType}
            value={value}
            onChange={(event) => updateField(field.key, event.target.value)}
            placeholder={placeholder}
            className="h-12 w-full rounded-lg border border-slate-300 px-4 text-sm text-slate-900 focus:border-[#0B3C5D] focus:outline-none"
            required={Boolean(field.required)}
          />
        );
      })}

      {error ? (
        <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      {successMessage ? (
        <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {successMessage}
        </p>
      ) : null}

      <LeadCaptureDetails />
              <button
        type="submit"
        disabled={submitting}
        className="inline-flex h-11 items-center justify-center rounded-lg bg-[#F5A623] px-8 text-sm font-bold text-slate-950 transition hover:bg-[#f7b748] disabled:opacity-60"
      >
        {submitting
          ? normalizeText(config?.submittingLabel) || "Submitting..."
          : normalizeText(config?.submitLabel) || "Submit"}
      </button>
    </form>
  );
}
