"use client";

import { useEffect, useState } from "react";

const INITIAL_FORM = {
  siteKey: "",
  secretKey: "",
};

function normalizeText(value) {
  return String(value || "").trim();
}

export default function AdminCaptchaModulePage() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [secretConfigured, setSecretConfigured] = useState(false);
  const [updatedAt, setUpdatedAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  async function loadSettings() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/settings/captcha", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.settings) {
        setError(data?.message || "Failed to load captcha settings.");
        return;
      }

      setForm({
        siteKey: data.settings.siteKey || "",
        secretKey: "",
      });
      setSecretConfigured(Boolean(data.settings.secretConfigured));
      setUpdatedAt(data.settings.updatedAt || "");
    } catch {
      setError("Failed to load captcha settings.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSettings();
  }, []);

  function updateField(key, value) {
    setForm((previous) => ({
      ...previous,
      [key]: value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccessMessage("");

    try {
      const payload = {
        siteKey: normalizeText(form.siteKey),
      };
      if (normalizeText(form.secretKey)) {
        payload.secretKey = normalizeText(form.secretKey);
      }

      const response = await fetch("/api/admin/settings/captcha", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.message || "Failed to save captcha settings.");
        return;
      }

      setSuccessMessage(data?.message || "Captcha settings saved.");
      setForm({
        siteKey: data?.settings?.siteKey || payload.siteKey,
        secretKey: "",
      });
      setSecretConfigured(Boolean(data?.settings?.secretConfigured));
      setUpdatedAt(data?.settings?.updatedAt || "");
    } catch {
      setError("Failed to save captcha settings.");
    } finally {
      setSaving(false);
    }
  }

  const disabled = loading || saving;

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Module: Captcha Setting</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage Google reCAPTCHA v3 keys used by frontend forms and server-side verification.
        </p>
      </div>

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

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          Loading captcha settings...
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Google reCAPTCHA v3</h2>
              <p className="mt-1 text-xs text-slate-500">
                Use a key pair generated for laptopex.com and www.laptopex.com.
              </p>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Site Key
                </label>
                <input
                  type="text"
                  value={form.siteKey}
                  onChange={(event) => updateField("siteKey", event.target.value)}
                  placeholder="6L..."
                  disabled={disabled}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 disabled:cursor-not-allowed disabled:opacity-60"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Secret Key
                </label>
                <input
                  type="password"
                  value={form.secretKey}
                  onChange={(event) => updateField("secretKey", event.target.value)}
                  placeholder={
                    secretConfigured
                      ? "Secret configured. Enter a new key to replace it."
                      : "6L..."
                  }
                  autoComplete="new-password"
                  disabled={disabled}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 disabled:cursor-not-allowed disabled:opacity-60"
                />
                <p className="mt-1 text-xs text-slate-500">
                  {secretConfigured
                    ? "Secret key is saved. It is hidden and will not be overwritten unless you enter a new one."
                    : "Secret key is required before public forms can submit successfully."}
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-semibold text-slate-900">Status</h2>
            <div className="mt-3 grid gap-3 text-sm md:grid-cols-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <span className="block text-xs text-slate-500">Site key</span>
                <span className="font-medium text-slate-900">
                  {form.siteKey ? "Configured" : "Missing"}
                </span>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <span className="block text-xs text-slate-500">Secret key</span>
                <span className="font-medium text-slate-900">
                  {secretConfigured ? "Configured" : "Missing"}
                </span>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <span className="block text-xs text-slate-500">Last updated</span>
                <span className="font-medium text-slate-900">
                  {updatedAt ? new Date(updatedAt).toLocaleString("en-IN") : "Not saved"}
                </span>
              </div>
            </div>
          </section>

          <div>
            <button
              type="submit"
              disabled={disabled}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Captcha Settings"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
