"use client";
import LeadCaptureDetails from "@/components/public/common/LeadCaptureDetails";
import { readLeadCaptureDetails } from "@/utils/leadCaptureClient";

import { useEffect, useId, useMemo, useState } from "react";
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
  const target = fields.find((field) => field.purpose === purpose);
  if (!target) {
    return "";
  }
  return normalizeText(values[target.key]);
}

export default function QuoteLeadForm({
  formClassName = "mt-5 space-y-4",
  radioName = "lookingFor",
  showLookingFor = true,
  lookingForLabel = "Looking For:",
  individualLabel = "Individual",
  corporateLabel = "Corporate",
  groupClassName = "flex flex-wrap items-center gap-4 text-white",
  inputClassName = "h-12 w-full border-0 bg-[#efefef] px-4 text-[16px] text-[#303030] placeholder:text-[#7a7a7a] focus:outline-none",
  textareaClassName = "w-full border-0 bg-[#efefef] px-4 py-3 text-[16px] text-[#303030] placeholder:text-[#7a7a7a] focus:outline-none",
  namePlaceholder = "Name",
  emailPlaceholder = "Email",
  phonePlaceholder = "Mobile Number",
  messagePlaceholder = "Message",
  textareaRows = 4,
  submitClassName = "inline-flex h-11 items-center justify-center rounded-[4px] bg-[#ff9800] px-8 text-[16px] font-bold text-white transition hover:bg-[#ea8a00]",
  submitLabel = "Submit",
  submittingLabel = "Submitting...",
  source = "quote-form",
  subject = "",
  formKey = "home-business-quote-form",
  errorClassName = "rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-[13px] text-rose-700",
  successClassName = "rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-[13px] text-emerald-700",
}) {
  const router = useRouter();
  const formId = useId();
  const fallbackConfig = useMemo(() => getDefaultFormConfiguration(formKey), [formKey]);
  const [config, setConfig] = useState(fallbackConfig);
  const [values, setValues] = useState(() => buildInitialValues(fallbackConfig.fields || []));
  const [lookingFor, setLookingFor] = useState("individual");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const activeFields = useMemo(
    () => (Array.isArray(config?.fields) ? config.fields.filter((field) => field.enabled !== false) : []),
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

  function updateFieldValue(key, value) {
    setValues((previous) => ({
      ...previous,
      [key]: value,
    }));
  }

  function getFallbackPlaceholder(field) {
    if (field?.purpose === "name") {
      return namePlaceholder;
    }
    if (field?.purpose === "email") {
      return emailPlaceholder;
    }
    if (field?.purpose === "phone") {
      return phonePlaceholder;
    }
    if (field?.purpose === "message") {
      return messagePlaceholder;
    }
    return field?.label || field?.key || "Enter value";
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
        setError("Please enter a valid mobile number.");
        return;
      }
      if ((field.purpose === "email" || field.inputType === "email") && value && !isValidEmail(value)) {
        setError("Please enter a valid email address.");
        return;
      }
    }

    const name = findValueByPurpose(activeFields, values, "name");
    const phone = findValueByPurpose(activeFields, values, "phone");
    const email = normalizeEmail(findValueByPurpose(activeFields, values, "email"));
    const message =
      findValueByPurpose(activeFields, values, "message") || "Lead captured from website form.";
    const subjectValue = normalizeText(subject) || findValueByPurpose(activeFields, values, "subject");

    if (!name || !phone) {
      setError("Name and mobile number are required.");
      return;
    }

    const customFields = activeFields
      .filter((field) => !["name", "phone", "email", "message", "subject"].includes(field.purpose))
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
      const trackingContext = getVisitorTrackingContext();
      const recaptchaToken = await executeRecaptcha("contact_submit");
      const formNameForTracking = normalizeText(config?.source) || normalizeText(source) || "quote-form";
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...captureDetails,
          name,
          email,
          phone,
          message,
          subject: subjectValue,
          source: formNameForTracking,
          captureForm: formKey === "city-partner-lead-form" ? "partner" : "all_pages",
          formKey: normalizeText(config?.key) || formKey,
          looking_for: showLookingFor ? lookingFor : "",
          rfid: ensureRfidCookie(),
          custom_fields: customFields,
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
        setError(normalizeText(payload?.message) || "Failed to submit form.");
        return;
      }

      const successText =
        normalizeText(payload?.message) || normalizeText(config?.successMessage) || "Submitted successfully.";
      setSuccessMessage(successText);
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
    <form className={formClassName} onSubmit={handleSubmit}>
      {showLookingFor ? (
        <div className={groupClassName}>
          <span className="text-[16px] font-bold text-[#ffb300]">{lookingForLabel}</span>
          <label className="inline-flex items-center gap-2 text-[14px]">
            <input
              type="radio"
              name={radioName}
              className="h-4 w-4"
              value="individual"
              checked={lookingFor === "individual"}
              onChange={(event) => setLookingFor(event.target.value)}
            />
            {individualLabel}
          </label>
          <label className="inline-flex items-center gap-2 text-[14px]">
            <input
              type="radio"
              name={radioName}
              className="h-4 w-4"
              value="corporate"
              checked={lookingFor === "corporate"}
              onChange={(event) => setLookingFor(event.target.value)}
            />
            {corporateLabel}
          </label>
        </div>
      ) : null}

      {activeFields.map((field) => {
        const placeholder = normalizeText(field?.placeholder) || getFallbackPlaceholder(field);
        const inputType = field?.inputType === "textarea" ? "textarea" : field?.inputType || "text";
        const value = values[field.key] || "";
        const fieldId = `${formId}-${field.key}`;
        const label = normalizeText(field?.label) || placeholder;

        if (inputType === "textarea") {
          return (
            <div key={field.key}>
              <label htmlFor={fieldId} className="sr-only">
                {label}
              </label>
              <textarea
                id={fieldId}
                name={field.key}
                rows={textareaRows}
                placeholder={placeholder}
                className={textareaClassName}
                value={value}
                onChange={(event) => updateFieldValue(field.key, event.target.value)}
                required={Boolean(field.required)}
              />
            </div>
          );
        }

        return (
          <div key={field.key}>
            <label htmlFor={fieldId} className="sr-only">
              {label}
            </label>
            <input
              id={fieldId}
              type={inputType}
              name={field.key}
              placeholder={placeholder}
              className={inputClassName}
              value={value}
              onChange={(event) => updateFieldValue(field.key, event.target.value)}
              required={Boolean(field.required)}
            />
          </div>
        );
      })}

      {error ? <p className={errorClassName}>{error}</p> : null}
      {successMessage ? <p className={successClassName}>{successMessage}</p> : null}

      <LeadCaptureDetails />
              <button type="submit" disabled={submitting} className={submitClassName}>
        {submitting
          ? normalizeText(config?.submittingLabel) || submittingLabel
          : normalizeText(config?.submitLabel) || submitLabel}
      </button>
    </form>
  );
}
