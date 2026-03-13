"use client";

import { useMemo, useState } from "react";
import { ensureRfidCookie } from "@/utils/rfidClient";
import { getVisitorTrackingContext } from "@/utils/visitorTrackingClient";
import { executeRecaptcha } from "@/utils/recaptchaClient";
import FaIcon from "@/components/shared/FaIcon";

const DEFAULT_EMPLOYEES = 50;
const DEFAULT_NEW_PRICE = 60000;
const DEFAULT_REFURB_PRICE = 22000;

function normalizeText(value) {
  return String(value || "").trim();
}

function toPositiveNumber(value, fallback = 0) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return fallback;
  }
  return parsed;
}

function formatInr(value) {
  return `\u20B9${Math.max(0, Number(value) || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 0,
  })}`;
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
}

function isValidPhone(value) {
  return /^[0-9+\-\s()]{7,20}$/.test(String(value || "").trim());
}

const INITIAL_FORM = {
  companyName: "",
  contactPerson: "",
  workEmail: "",
  mobileNumber: "",
  city: "",
  laptopsRequired: "",
  message: "",
};

export default function CorporateInteractiveSection() {
  const [employees, setEmployees] = useState(DEFAULT_EMPLOYEES);
  const [newLaptopPrice, setNewLaptopPrice] = useState(DEFAULT_NEW_PRICE);
  const [laptopexPrice, setLaptopexPrice] = useState(DEFAULT_REFURB_PRICE);
  const [formValues, setFormValues] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const calculator = useMemo(() => {
    const teamSize = Math.max(1, Math.round(toPositiveNumber(employees, DEFAULT_EMPLOYEES)));
    const newCost = Math.max(1, Math.round(toPositiveNumber(newLaptopPrice, DEFAULT_NEW_PRICE)));
    const refurbCost = Math.max(1, Math.round(toPositiveNumber(laptopexPrice, DEFAULT_REFURB_PRICE)));
    const perLaptopSavings = Math.max(0, newCost - refurbCost);
    const totalSavings = teamSize * perLaptopSavings;
    return {
      teamSize,
      newCost,
      refurbCost,
      perLaptopSavings,
      totalSavings,
    };
  }, [employees, laptopexPrice, newLaptopPrice]);

  function updateFormField(key, value) {
    setFormValues((previous) => ({
      ...previous,
      [key]: value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) {
      return;
    }

    const companyName = normalizeText(formValues.companyName);
    const contactPerson = normalizeText(formValues.contactPerson);
    const workEmail = normalizeText(formValues.workEmail).toLowerCase();
    const mobileNumber = normalizeText(formValues.mobileNumber);
    const city = normalizeText(formValues.city);
    const laptopsRequired = normalizeText(formValues.laptopsRequired);
    const messageInput = normalizeText(formValues.message);

    if (!companyName) {
      setError("Company name is required.");
      return;
    }
    if (!contactPerson) {
      setError("Contact person is required.");
      return;
    }
    if (!workEmail || !isValidEmail(workEmail)) {
      setError("Valid work email is required.");
      return;
    }
    if (!mobileNumber || !isValidPhone(mobileNumber)) {
      setError("Valid mobile number is required.");
      return;
    }
    if (!city) {
      setError("City is required.");
      return;
    }
    if (!laptopsRequired) {
      setError("Number of laptops required is mandatory.");
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccess("");

    const trackingContext = getVisitorTrackingContext();
    const message = messageInput
      ? messageInput
      : `Corporate enquiry for ${laptopsRequired} laptops from ${companyName}.`;

    try {
      const recaptchaToken = await executeRecaptcha("contact_submit");
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: contactPerson,
          email: workEmail,
          phone: mobileNumber,
          subject: "Corporate Laptop Quote Request",
          message,
          source: "corporate-landing",
          looking_for: "corporate",
          rfid: ensureRfidCookie(),
          page_url: typeof window !== "undefined" ? window.location.href : "",
          timestamp: new Date().toISOString(),
          recaptchaToken,
          custom_fields: [
            { key: "company_name", label: "Company Name", value: companyName },
            { key: "city", label: "City", value: city },
            { key: "laptops_required", label: "Laptops Required", value: laptopsRequired },
            {
              key: "calculator_total_savings",
              label: "Estimated Total Savings",
              value: String(calculator.totalSavings),
            },
          ],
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
        setError(payload?.message || "Failed to submit request.");
        return;
      }

      setSuccess("Thank you. Our corporate team will contact you shortly.");
      setFormValues(INITIAL_FORM);
    } catch {
      setError("Failed to submit request.");
    } finally {
      setSubmitting(false);
    }
  }

  const prefilledWhatsAppMessage = encodeURIComponent(
    "Hi LaptopEx,%0AWe need laptops for our company.",
  );

  return (
    <>
      <section
        id="corporate-calculator"
        className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8"
      >
        <h2 className="text-2xl font-bold text-slate-900 md:text-3xl">Cost Savings Calculator</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Compare your current procurement cost vs LaptopEx corporate pricing.
        </p>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <label className="space-y-2">
            <span className="text-sm font-semibold text-slate-700">Number of Employees</span>
            <input
              type="number"
              min={1}
              value={employees}
              onChange={(event) => setEmployees(event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-[#ffd531] focus:outline-none focus:ring-2 focus:ring-[#ffd531]/30"
            />
          </label>
          <label className="space-y-2">
            <span className="text-sm font-semibold text-slate-700">Average New Laptop Price</span>
            <input
              type="number"
              min={1}
              value={newLaptopPrice}
              onChange={(event) => setNewLaptopPrice(event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-[#ffd531] focus:outline-none focus:ring-2 focus:ring-[#ffd531]/30"
            />
          </label>
          <label className="space-y-2">
            <span className="text-sm font-semibold text-slate-700">LaptopEx Corporate Price</span>
            <input
              type="number"
              min={1}
              value={laptopexPrice}
              onChange={(event) => setLaptopexPrice(event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-[#ffd531] focus:outline-none focus:ring-2 focus:ring-[#ffd531]/30"
            />
          </label>
        </div>

        <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">New Laptop Cost</p>
            <p className="mt-2 text-xl font-semibold text-slate-900">{formatInr(calculator.newCost)}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">LaptopEx Cost</p>
            <p className="mt-2 text-xl font-semibold text-slate-900">{formatInr(calculator.refurbCost)}</p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
            <p className="text-xs uppercase tracking-wide text-emerald-700">Savings Per Laptop</p>
            <p className="mt-2 text-xl font-semibold text-emerald-800">
              {formatInr(calculator.perLaptopSavings)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#ffd531]/60 bg-[#fff9db] p-4">
            <p className="text-xs uppercase tracking-wide text-slate-700">Total Savings</p>
            <p className="mt-2 text-xl font-semibold text-slate-900">
              {formatInr(calculator.totalSavings)}
            </p>
          </div>
        </div>
      </section>

      <section
        id="corporate-lead-form"
        className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8"
      >
        <div className="max-w-2xl">
          <h2 className="text-2xl font-bold text-slate-900 md:text-3xl">Request Corporate Pricing</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Share your requirements and get enterprise laptop pricing for your team.
          </p>
        </div>

        <form className="mt-6 grid gap-4 md:grid-cols-2" onSubmit={handleSubmit}>
          <label className="space-y-2">
            <span className="text-sm font-semibold text-slate-700">Company Name</span>
            <input
              type="text"
              value={formValues.companyName}
              onChange={(event) => updateFormField("companyName", event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-[#ffd531] focus:outline-none focus:ring-2 focus:ring-[#ffd531]/30"
              required
            />
          </label>
          <label className="space-y-2">
            <span className="text-sm font-semibold text-slate-700">Contact Person</span>
            <input
              type="text"
              value={formValues.contactPerson}
              onChange={(event) => updateFormField("contactPerson", event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-[#ffd531] focus:outline-none focus:ring-2 focus:ring-[#ffd531]/30"
              required
            />
          </label>
          <label className="space-y-2">
            <span className="text-sm font-semibold text-slate-700">Work Email</span>
            <input
              type="email"
              value={formValues.workEmail}
              onChange={(event) => updateFormField("workEmail", event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-[#ffd531] focus:outline-none focus:ring-2 focus:ring-[#ffd531]/30"
              required
            />
          </label>
          <label className="space-y-2">
            <span className="text-sm font-semibold text-slate-700">Mobile Number</span>
            <input
              type="tel"
              value={formValues.mobileNumber}
              onChange={(event) => updateFormField("mobileNumber", event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-[#ffd531] focus:outline-none focus:ring-2 focus:ring-[#ffd531]/30"
              required
            />
          </label>
          <label className="space-y-2">
            <span className="text-sm font-semibold text-slate-700">City</span>
            <input
              type="text"
              value={formValues.city}
              onChange={(event) => updateFormField("city", event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-[#ffd531] focus:outline-none focus:ring-2 focus:ring-[#ffd531]/30"
              required
            />
          </label>
          <label className="space-y-2">
            <span className="text-sm font-semibold text-slate-700">Number of Laptops Required</span>
            <input
              type="number"
              min={1}
              value={formValues.laptopsRequired}
              onChange={(event) => updateFormField("laptopsRequired", event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-[#ffd531] focus:outline-none focus:ring-2 focus:ring-[#ffd531]/30"
              required
            />
          </label>
          <label className="space-y-2 md:col-span-2">
            <span className="text-sm font-semibold text-slate-700">Message</span>
            <textarea
              rows={4}
              value={formValues.message}
              onChange={(event) => updateFormField("message", event.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-[#ffd531] focus:outline-none focus:ring-2 focus:ring-[#ffd531]/30"
              placeholder="Tell us your expected model, configuration and delivery timeline."
            />
          </label>

          {error ? (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 md:col-span-2">
              {error}
            </p>
          ) : null}
          {success ? (
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 md:col-span-2">
              {success}
            </p>
          ) : null}

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-11 items-center rounded-xl bg-[#ffd531] px-6 text-sm font-semibold text-slate-900 transition hover:bg-[#e6bf2d] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Submitting..." : "Request Quote"}
            </button>
          </div>
        </form>
      </section>

      <a
        href={`https://wa.me/919999999999?text=${prefilledWhatsAppMessage}`}
        data-laptopex-whatsapp-link="1"
        className="fixed bottom-[88px] right-4 z-[60] inline-flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-black/20 transition hover:bg-[#1fa855] md:bottom-6"
      >
        <FaIcon iconClassName="fa-brands fa-whatsapp" className="text-base" />
        WhatsApp Corporate Sales
      </a>
    </>
  );
}
