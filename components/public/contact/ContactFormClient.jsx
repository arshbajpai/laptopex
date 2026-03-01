"use client";

import { useState } from "react";

const INITIAL_FORM = {
  name: "",
  email: "",
  phone: "",
  subject: "",
  message: "",
};

export default function ContactFormClient() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  function updateField(key, value) {
    setForm((previous) => ({
      ...previous,
      [key]: value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) {
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccessMessage("");

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to submit form.");
        return;
      }

      setSuccessMessage(payload?.message || "Form submitted successfully.");
      setForm(INITIAL_FORM);
    } catch {
      setError("Failed to submit form.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-xl bg-white p-6 shadow-sm">
      <h2 className="text-2xl font-bold text-[#0B3C5D]">Contact Us Form</h2>
      <p className="text-sm text-slate-600">
        Fill the form and our team will connect with you shortly.
      </p>

      <input
        type="text"
        value={form.name}
        onChange={(event) => updateField("name", event.target.value)}
        placeholder="Full Name"
        className="h-12 w-full rounded-lg border border-slate-300 px-4 text-sm text-slate-900 focus:border-[#0B3C5D] focus:outline-none"
        required
      />
      <input
        type="email"
        value={form.email}
        onChange={(event) => updateField("email", event.target.value)}
        placeholder="Email"
        className="h-12 w-full rounded-lg border border-slate-300 px-4 text-sm text-slate-900 focus:border-[#0B3C5D] focus:outline-none"
        required
      />
      <input
        type="tel"
        value={form.phone}
        onChange={(event) => updateField("phone", event.target.value)}
        placeholder="Phone Number"
        className="h-12 w-full rounded-lg border border-slate-300 px-4 text-sm text-slate-900 focus:border-[#0B3C5D] focus:outline-none"
        required
      />
      <input
        type="text"
        value={form.subject}
        onChange={(event) => updateField("subject", event.target.value)}
        placeholder="Subject (Optional)"
        className="h-12 w-full rounded-lg border border-slate-300 px-4 text-sm text-slate-900 focus:border-[#0B3C5D] focus:outline-none"
      />
      <textarea
        rows={5}
        value={form.message}
        onChange={(event) => updateField("message", event.target.value)}
        placeholder="Message"
        className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm text-slate-900 focus:border-[#0B3C5D] focus:outline-none"
        required
      />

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

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex h-11 items-center justify-center rounded-lg bg-[#F5A623] px-8 text-sm font-bold text-slate-950 transition hover:bg-[#f7b748] disabled:opacity-60"
      >
        {submitting ? "Submitting..." : "Submit"}
      </button>
    </form>
  );
}
