"use client";

import { useEffect, useState } from "react";
import { DEFAULT_SMTP_SETTINGS } from "@/config/smtp-settings-defaults";

const INITIAL_FORM = { ...DEFAULT_SMTP_SETTINGS };

export default function AdminSmtpModulePage() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [testEmail, setTestEmail] = useState("");
  const [testError, setTestError] = useState("");
  const [testSuccessMessage, setTestSuccessMessage] = useState("");

  async function loadSettings() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/settings/smtp", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.settings) {
        setError(data?.message || "Failed to load SMTP settings.");
        return;
      }

      const nextForm = {
        ...DEFAULT_SMTP_SETTINGS,
        enabled: Boolean(data.settings.enabled),
        host: data.settings.host || DEFAULT_SMTP_SETTINGS.host,
        port: Number(data.settings.port) || DEFAULT_SMTP_SETTINGS.port,
        secure: Boolean(data.settings.secure),
        username: data.settings.username || "",
        password: data.settings.password || "",
        fromName: data.settings.fromName || DEFAULT_SMTP_SETTINGS.fromName,
        fromEmail: data.settings.fromEmail || DEFAULT_SMTP_SETTINGS.fromEmail,
        replyToEmail: data.settings.replyToEmail || "",
      };

      setForm(nextForm);
      setTestEmail((currentValue) => currentValue || nextForm.replyToEmail || nextForm.fromEmail || "");
    } catch {
      setError("Failed to load SMTP settings.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSettings();
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccessMessage("");
    setTestError("");
    setTestSuccessMessage("");

    try {
      const response = await fetch("/api/admin/settings/smtp", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.message || "Failed to save SMTP settings.");
        return;
      }

      setSuccessMessage(data?.message || "SMTP settings saved.");
      await loadSettings();
    } catch {
      setError("Failed to save SMTP settings.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSendTestEmail() {
    setTesting(true);
    setTestError("");
    setTestSuccessMessage("");
    setError("");
    setSuccessMessage("");

    try {
      const response = await fetch("/api/admin/settings/smtp/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: testEmail,
          settings: form,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setTestError(data?.message || "Failed to send test email.");
        return;
      }

      setTestSuccessMessage(data?.message || "Test email sent.");
    } catch {
      setTestError("Failed to send test email.");
    } finally {
      setTesting(false);
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Module: SMTP Settings</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage SMTP credentials for password reset, account and notification emails.
        </p>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          Loading SMTP settings...
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Transport</h2>
              <p className="mt-1 text-xs text-slate-500">
                Enter the SMTP provider details you want to use. When disabled, the server falls back to environment mail settings or Resend if available.
              </p>
            </div>

            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, enabled: event.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300"
              />
              Enable SMTP from admin settings
            </label>

            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">SMTP Host</label>
                <input
                  type="text"
                  value={form.host}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, host: event.target.value }))
                  }
                  placeholder="smtp.example.com"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">SMTP Port</label>
                <input
                  type="number"
                  min="1"
                  max="65535"
                  value={form.port}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, port: event.target.value }))
                  }
                  placeholder="587"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.secure}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, secure: event.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300"
              />
              Use secure connection (`true` for port 465, usually `false` for port 587)
            </label>
          </section>

          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h2 className="text-sm font-semibold text-slate-900">Authentication</h2>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Username</label>
                <input
                  type="text"
                  value={form.username}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, username: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Password</label>
                <input
                  type="password"
                  value={form.password}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, password: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                />
              </div>
            </div>
            <p className="text-xs text-slate-500">
              Leave both username and password blank only if your SMTP server allows unauthenticated sending.
            </p>
          </section>

          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h2 className="text-sm font-semibold text-slate-900">Sender Identity</h2>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">From Name</label>
                <input
                  type="text"
                  value={form.fromName}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, fromName: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">From Email</label>
                <input
                  type="email"
                  value={form.fromEmail}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, fromEmail: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                />
              </div>
              <div className="md:col-span-2">
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Reply-To Email
                </label>
                <input
                  type="email"
                  value={form.replyToEmail}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, replyToEmail: event.target.value }))
                  }
                  placeholder="Optional"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                />
              </div>
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h2 className="text-sm font-semibold text-slate-900">Test Email</h2>
            <p className="text-xs text-slate-500">
              Send a test email using the current form values. This checks SMTP directly and does not fall back to Resend.
            </p>
            <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Test Recipient Email</label>
                <input
                  type="email"
                  value={testEmail}
                  onChange={(event) => setTestEmail(event.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                />
              </div>
              <button
                type="button"
                onClick={handleSendTestEmail}
                disabled={testing || saving || loading}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:border-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {testing ? "Sending..." : "Send Test Email"}
              </button>
            </div>

            {testError ? (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {testError}
              </p>
            ) : null}

            {testSuccessMessage ? (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                {testSuccessMessage}
              </p>
            ) : null}
          </section>

          {error ? (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </p>
          ) : null}

          {successMessage ? (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
              {successMessage}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save SMTP Settings"}
          </button>
        </form>
      )}
    </section>
  );
}
