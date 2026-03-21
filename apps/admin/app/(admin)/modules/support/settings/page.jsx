"use client";

import { useEffect, useMemo, useState } from "react";

const INITIAL_FORM = {
  enabled: true,
  ticketPrefix: "LEX-",
  maxAttachmentsPerTicket: 3,
  maxAttachmentSizeMb: 5,
  acceptedAttachmentExtensionsText: ".jpg, .jpeg, .png, .webp, .pdf",
  autoAssignEnabled: false,
  customerCanReopen: true,
  issueCategories: [
    { label: "Battery", value: "battery" },
    { label: "Charger", value: "charger" },
    { label: "Hardware", value: "hardware" },
    { label: "Software", value: "software" },
    { label: "Windows", value: "windows" },
    { label: "MS Office", value: "ms-office" },
    { label: "Other Support", value: "other-support" },
  ],
};

function normalizeText(value) {
  return String(value || "").trim();
}

function slugify(value = "") {
  return normalizeText(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function extensionsToText(value) {
  if (!Array.isArray(value) || value.length === 0) {
    return "";
  }
  return value.join(", ");
}

function textToExtensions(value) {
  return String(value || "")
    .split(/[\n,]+/g)
    .map((item) => item.trim())
    .filter(Boolean);
}

function toForm(payload) {
  return {
    enabled: payload?.enabled !== false,
    ticketPrefix: normalizeText(payload?.ticketPrefix || "LEX-"),
    maxAttachmentsPerTicket: Number(payload?.maxAttachmentsPerTicket) || 3,
    maxAttachmentSizeMb: Number(payload?.maxAttachmentSizeMb) || 5,
    acceptedAttachmentExtensionsText: extensionsToText(payload?.acceptedAttachmentExtensions),
    autoAssignEnabled: payload?.autoAssignEnabled === true,
    customerCanReopen: payload?.customerCanReopen !== false,
    issueCategories: Array.isArray(payload?.issueCategories) && payload.issueCategories.length
      ? payload.issueCategories.map((item) => ({
          label: normalizeText(item?.label),
          value: normalizeText(item?.value || slugify(item?.label)),
        }))
      : INITIAL_FORM.issueCategories,
  };
}

export default function AdminSupportSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [lastNumber, setLastNumber] = useState(0);
  const [form, setForm] = useState(INITIAL_FORM);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch("/api/admin/support/settings", {
          method: "GET",
          cache: "no-store",
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload?.success) {
          setError(payload?.message || "Failed to load support settings.");
          return;
        }

        setForm(toForm(payload.settings || {}));
        setLastNumber(Number(payload?.settings?.supportLastTicketNumber) || 0);
      } catch {
        setError("Failed to load support settings.");
      } finally {
        setLoading(false);
      }
    }

    load();
  }, []);

  const categorySummary = useMemo(() => {
    return form.issueCategories
      .map((item) => normalizeText(item.label))
      .filter(Boolean)
      .join(", ");
  }, [form.issueCategories]);

  function addCategory() {
    setForm((previous) => ({
      ...previous,
      issueCategories: [...previous.issueCategories, { label: "", value: "" }],
    }));
  }

  function updateCategory(index, field, value) {
    setForm((previous) => ({
      ...previous,
      issueCategories: previous.issueCategories.map((item, itemIndex) => {
        if (itemIndex !== index) {
          return item;
        }

        const next = { ...item, [field]: value };
        if (field === "label" && !normalizeText(item.value)) {
          next.value = slugify(value);
        }
        if (field === "value") {
          next.value = slugify(value);
        }
        return next;
      }),
    }));
  }

  function removeCategory(index) {
    setForm((previous) => ({
      ...previous,
      issueCategories: previous.issueCategories.filter((_, itemIndex) => itemIndex !== index),
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/admin/support/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: form.enabled,
          ticketPrefix: form.ticketPrefix,
          maxAttachmentsPerTicket: form.maxAttachmentsPerTicket,
          maxAttachmentSizeMb: form.maxAttachmentSizeMb,
          acceptedAttachmentExtensions: textToExtensions(form.acceptedAttachmentExtensionsText),
          autoAssignEnabled: form.autoAssignEnabled,
          customerCanReopen: form.customerCanReopen,
          issueCategories: form.issueCategories,
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to save support settings.");
        return;
      }

      setSuccess(payload?.message || "Support settings updated.");
      setForm(toForm(payload.settings || {}));
      setLastNumber(Number(payload?.settings?.supportLastTicketNumber) || lastNumber);
    } catch {
      setError("Failed to save support settings.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        Loading support settings...
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Module: Support Settings</h1>
        <p className="mt-1 text-sm text-slate-600">
          Configure support ticket behavior, categories, attachment limits, and assignment flow.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900">Core Settings</h2>
            <p className="text-xs text-slate-500">Last Ticket Number: {lastNumber || "-"}</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Ticket Prefix</span>
              <input
                value={form.ticketPrefix}
                onChange={(event) => setForm((previous) => ({ ...previous, ticketPrefix: event.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="LEX-"
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Status</span>
              <select
                value={form.enabled ? "enabled" : "disabled"}
                onChange={(event) => setForm((previous) => ({ ...previous, enabled: event.target.value === "enabled" }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="enabled">Enabled</option>
                <option value="disabled">Disabled</option>
              </select>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.autoAssignEnabled}
                onChange={(event) => setForm((previous) => ({ ...previous, autoAssignEnabled: event.target.checked }))}
                className="h-4 w-4"
              />
              Auto assign new tickets to support team
            </label>

            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.customerCanReopen}
                onChange={(event) => setForm((previous) => ({ ...previous, customerCanReopen: event.target.checked }))}
                className="h-4 w-4"
              />
              Customer can reopen resolved/closed tickets via reply
            </label>
          </div>
        </section>

        <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <h2 className="text-sm font-semibold text-slate-900">Attachment Rules</h2>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Max Files Per Ticket</span>
              <input
                type="number"
                min="1"
                max="10"
                value={form.maxAttachmentsPerTicket}
                onChange={(event) => setForm((previous) => ({ ...previous, maxAttachmentsPerTicket: event.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Max Size Per File (MB)</span>
              <input
                type="number"
                min="1"
                max="20"
                value={form.maxAttachmentSizeMb}
                onChange={(event) => setForm((previous) => ({ ...previous, maxAttachmentSizeMb: event.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
          </div>

          <label className="space-y-1 block">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Allowed Extensions</span>
            <textarea
              rows={3}
              value={form.acceptedAttachmentExtensionsText}
              onChange={(event) =>
                setForm((previous) => ({ ...previous, acceptedAttachmentExtensionsText: event.target.value }))
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder=".jpg, .jpeg, .png, .pdf"
            />
          </label>
        </section>

        <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900">Issue Categories</h2>
            <button
              type="button"
              onClick={addCategory}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Add Category
            </button>
          </div>

          <div className="space-y-2">
            {form.issueCategories.map((item, index) => (
              <div key={`${index}-${item.value}`} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,220px)_auto]">
                <input
                  value={item.label}
                  onChange={(event) => updateCategory(index, "label", event.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder="Category label"
                />
                <input
                  value={item.value}
                  onChange={(event) => updateCategory(index, "value", event.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder="category-slug"
                />
                <button
                  type="button"
                  onClick={() => removeCategory(index)}
                  className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          <p className="text-xs text-slate-500">Current categories: {categorySummary || "-"}</p>
        </section>

        {error ? (
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
        ) : null}
        {success ? (
          <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            {success}
          </p>
        ) : null}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#ead585] px-5 py-2 text-sm font-semibold text-slate-900 hover:bg-[#dbc56f] disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Support Settings"}
          </button>
        </div>
      </form>
    </section>
  );
}
