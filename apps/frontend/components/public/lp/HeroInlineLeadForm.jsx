"use client";
import LeadCaptureDetails from "@/components/public/common/LeadCaptureDetails";
import { readLeadCaptureDetails } from "@/utils/leadCaptureClient";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ensureRfidCookie } from "@/utils/rfidClient";
import { getVisitorTrackingContext } from "@/utils/visitorTrackingClient";
import { executeRecaptcha } from "@/utils/recaptchaClient";
import { NCR_BUDGET_OPTIONS } from "@/config/ncr-lp-content";

// Reuses the exact conversion plumbing proven in QuoteLeadForm.jsx:
// getVisitorTrackingContext -> ensureRfidCookie -> executeRecaptcha("contact_submit")
// -> POST /api/contact -> dataLayer form_submitted -> /thank-you.
// Do NOT change the event name or the request shape (§9 tracking is load-bearing).
const CONTACT_FORM_REDIRECT_PATH = "/thank-you";
const BULK_OPTION = "Bulk / Corporate order";

function digitsOnly(value) {
  return String(value || "").replace(/\D+/g, "");
}

export default function HeroInlineLeadForm({
  source = "ncr-lp",
  tone = "dark", // "dark" (over the hero panel) | "light" (on a pale CTA band)
  submitLabel = "Get Free Demo at Home",
  className = "",
  budgetOptions = NCR_BUDGET_OPTIONS,
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [budget, setBudget] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isDark = tone === "dark";
  const labelClass = isDark ? "text-white/85" : "text-slate-700";
  const inputClass =
    "h-12 w-full rounded-lg border bg-white px-3.5 text-[16px] text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#ff8a00] focus:ring-4 focus:ring-[#ff8a00]/20 border-slate-300";

  async function handleSubmit(event) {
    event.preventDefault();
    const captureDetails = readLeadCaptureDetails(event.currentTarget);
    if (submitting) {
      return;
    }

    const cleanName = name.trim();
    const cleanPhone = digitsOnly(phone);

    if (!cleanName) {
      setError("Please enter your name.");
      return;
    }
    if (cleanPhone.length !== 10) {
      setError("Enter a 10-digit mobile number.");
      return;
    }
    if (!budget) {
      setError("Please select a budget.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const trackingContext = getVisitorTrackingContext();
      const recaptchaToken = await executeRecaptcha("contact_submit");
      const isBulk = budget === BULK_OPTION;

      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...captureDetails,
          name: cleanName,
          email: "",
          phone: cleanPhone,
          message: `Free demo request — budget: ${budget}.`,
          subject: "NCR landing page lead",
          source,
          formKey: "popup-lead-form",
          captureForm: "all_pages",
          // Bulk / Corporate is a qualification signal — route it as corporate.
          looking_for: isBulk ? "corporate" : "individual",
          rfid: ensureRfidCookie(),
          custom_fields: [{ key: "budget", label: "Budget", value: budget }],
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
        setError(
          (typeof payload?.message === "string" && payload.message.trim()) ||
            "Something went wrong. Please try again or WhatsApp us.",
        );
        return;
      }

      if (typeof window !== "undefined" && typeof window.dataLayer !== "undefined") {
        window.dataLayer.push({ event: "form_submitted", form_name: source });
      }

      router.push(CONTACT_FORM_REDIRECT_PATH);
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again or WhatsApp us.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className={`space-y-2.5 ${className}`} onSubmit={handleSubmit} noValidate>
      <div>
        <label htmlFor={`${source}-name`} className={`sr-only ${labelClass}`}>
          Your name
        </label>
        <input
          id={`${source}-name`}
          type="text"
          name="name"
          autoComplete="name"
          placeholder="Your name"
          className={inputClass}
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
        />
      </div>

      <div>
        <label htmlFor={`${source}-phone`} className={`sr-only ${labelClass}`}>
          10-digit mobile number
        </label>
        <input
          id={`${source}-phone`}
          type="tel"
          name="phone"
          inputMode="numeric"
          autoComplete="tel-national"
          maxLength={10}
          placeholder="10-digit mobile number"
          className={inputClass}
          value={phone}
          onChange={(event) => setPhone(digitsOnly(event.target.value).slice(0, 10))}
          required
        />
      </div>

      <div>
        <label htmlFor={`${source}-budget`} className={`sr-only ${labelClass}`}>
          Your budget
        </label>
        <select
          id={`${source}-budget`}
          name="budget"
          className={`${inputClass} appearance-none`}
          value={budget}
          onChange={(event) => setBudget(event.target.value)}
          required
        >
          <option value="" disabled>
            Select your budget
          </option>
          {budgetOptions.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-md bg-rose-50 px-3 py-2 text-[13px] font-semibold text-rose-700"
        >
          {error}
        </p>
      ) : null}

      <LeadCaptureDetails />
              <button
        type="submit"
        disabled={submitting}
        className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#ff8a00] px-6 text-[16px] font-bold text-white shadow-[0_8px_24px_rgba(255,138,0,0.35)] transition hover:brightness-105 disabled:opacity-70"
      >
        {submitting ? "Sending…" : submitLabel}
      </button>

      <p className={`text-center text-[11px] ${isDark ? "text-white/45" : "text-slate-400"}`}>
        No spam. We only call about your enquiry.
      </p>
    </form>
  );
}
