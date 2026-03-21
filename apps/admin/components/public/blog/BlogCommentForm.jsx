"use client";

import { useEffect, useState } from "react";
import { executeRecaptcha } from "@/utils/recaptchaClient";
import {
  fetchFormConfiguration,
  getDefaultFormConfiguration,
} from "@/utils/formConfigurationClient";

const INITIAL_FORM = {
  name: "",
  email: "",
  website: "",
  comment: "",
};
const FORM_KEY = "blog-comment-form";

function normalizeText(value) {
  return typeof value === "string" ? value : "";
}

function resolveField(fields, key) {
  return Array.isArray(fields) ? fields.find((field) => field?.key === key) || null : null;
}

export default function BlogCommentForm({ slug }) {
  const [config, setConfig] = useState(() => getDefaultFormConfiguration(FORM_KEY));
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let mounted = true;

    async function loadConfig() {
      const resolved = await fetchFormConfiguration(FORM_KEY);
      if (mounted) {
        setConfig(resolved);
      }
    }

    loadConfig();

    return () => {
      mounted = false;
    };
  }, []);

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

    const nameField = resolveField(config?.fields, "name");
    const emailField = resolveField(config?.fields, "email");
    const commentField = resolveField(config?.fields, "comment");
    const successMessage =
      normalizeText(config?.successMessage) || "Your comment is awaiting moderation.";

    if (!payload.name || !payload.email || !payload.comment) {
      setError(
        `${nameField?.label || "Name"}, ${emailField?.label || "Email"} and ${
          commentField?.label || "Comment"
        } are required.`,
      );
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
      setSuccess(data?.message || successMessage);
    } catch {
      setError("Failed to submit comment.");
    } finally {
      setSubmitting(false);
    }
  }

  if (config?.enabled === false) {
    return null;
  }

  const heading = normalizeText(config?.content?.heading) || "Leave a Comment";
  const description = normalizeText(config?.content?.description);
  const nameField = resolveField(config?.fields, "name");
  const emailField = resolveField(config?.fields, "email");
  const websiteField = resolveField(config?.fields, "website");
  const commentField = resolveField(config?.fields, "comment");
  const submitLabel = normalizeText(config?.submitLabel) || "Submit Comment";
  const submittingLabel = normalizeText(config?.submittingLabel) || "Submitting...";

  return (
    <form onSubmit={onSubmit} className="mt-5 space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4 md:p-5">
      <div className="space-y-1">
        <h3 className="text-lg font-semibold text-slate-900">{heading}</h3>
        {description ? <p className="text-sm text-slate-600">{description}</p> : null}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <label className="space-y-1">
          <span className="text-sm font-medium text-slate-700">{nameField?.label || "Name"}</span>
          <input
            type="text"
            value={form.name}
            onChange={(event) => updateField("name", event.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-slate-500"
            maxLength={120}
            placeholder={normalizeText(nameField?.placeholder) || nameField?.label || "Name"}
            required
          />
        </label>
        <label className="space-y-1">
          <span className="text-sm font-medium text-slate-700">{emailField?.label || "Email"}</span>
          <input
            type="email"
            value={form.email}
            onChange={(event) => updateField("email", event.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-slate-500"
            maxLength={255}
            placeholder={normalizeText(emailField?.placeholder) || emailField?.label || "Email"}
            required
          />
        </label>
      </div>

      <label className="space-y-1">
        <span className="text-sm font-medium text-slate-700">
          {websiteField?.label || "Website (optional)"}
        </span>
        <input
          type="url"
          value={form.website}
          onChange={(event) => updateField("website", event.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-slate-500"
          maxLength={500}
          placeholder={
            normalizeText(websiteField?.placeholder) || "https://example.com"
          }
        />
      </label>

      <label className="space-y-1">
        <span className="text-sm font-medium text-slate-700">{commentField?.label || "Comment"}</span>
        <textarea
          value={form.comment}
          onChange={(event) => updateField("comment", event.target.value)}
          className="min-h-[140px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-slate-500"
          maxLength={3000}
          placeholder={normalizeText(commentField?.placeholder) || commentField?.label || "Comment"}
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
        {submitting ? submittingLabel : submitLabel}
      </button>
    </form>
  );
}
