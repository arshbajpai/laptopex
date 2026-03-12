"use client";

import { useState } from "react";
import { executeRecaptcha } from "@/utils/recaptchaClient";

const INITIAL_FORM = {
  name: "",
  email: "",
  website: "",
  comment: "",
};

function normalizeText(value) {
  return typeof value === "string" ? value : "";
}

export default function BlogCommentForm({ slug }) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function updateField(key, value) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  async function onSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    const payload = {
      name: normalizeText(form.name).trim(),
      email: normalizeText(form.email).trim(),
      website: normalizeText(form.website).trim(),
      comment: normalizeText(form.comment).trim(),
    };

    if (!payload.name || !payload.email || !payload.comment) {
      setError("Name, email and comment are required.");
      return;
    }

    setSubmitting(true);

    try {
      const recaptchaToken = await executeRecaptcha("blog_comment_submit");
      const response = await fetch(`/api/blogs/${encodeURIComponent(slug)}/comments`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...payload,
          recaptchaToken,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to submit comment.");
        return;
      }

      setForm(INITIAL_FORM);
      setSuccess("Your comment is awaiting moderation.");
    } catch {
      setError("Failed to submit comment.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-5 space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4 md:p-5">
      <h3 className="text-lg font-semibold text-slate-900">Leave a Comment</h3>

      <div className="grid gap-3 md:grid-cols-2">
        <label className="space-y-1">
          <span className="text-sm font-medium text-slate-700">Name</span>
          <input
            type="text"
            value={form.name}
            onChange={(event) => updateField("name", event.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-slate-500"
            maxLength={120}
            required
          />
        </label>
        <label className="space-y-1">
          <span className="text-sm font-medium text-slate-700">Email</span>
          <input
            type="email"
            value={form.email}
            onChange={(event) => updateField("email", event.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-slate-500"
            maxLength={255}
            required
          />
        </label>
      </div>

      <label className="space-y-1">
        <span className="text-sm font-medium text-slate-700">Website (optional)</span>
        <input
          type="url"
          value={form.website}
          onChange={(event) => updateField("website", event.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-slate-500"
          maxLength={500}
          placeholder="https://example.com"
        />
      </label>

      <label className="space-y-1">
        <span className="text-sm font-medium text-slate-700">Comment</span>
        <textarea
          value={form.comment}
          onChange={(event) => updateField("comment", event.target.value)}
          className="min-h-[140px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-slate-500"
          maxLength={3000}
          required
        />
      </label>

      {error ? (
        <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {success}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex items-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-70"
      >
        {submitting ? "Submitting..." : "Submit Comment"}
      </button>
    </form>
  );
}
