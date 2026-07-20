"use client";

import { useEffect, useMemo, useState } from "react";

const INITIAL_FORM = {
  enabled: false,
  delaySeconds: 5,
  autoCloseSeconds: 0,
  maxDisplayPerUser: 3,
  stopAfterSubmission: true,
  deviceMode: "both",
  exitIntentEnabled: false,
  scrollTriggerEnabled: false,
  scrollTriggerPercent: 40,
  allPages: true,
  targetHomePage: true,
  targetCategoryPages: true,
  targetProductPages: true,
  urlContainsRulesText: "",
  excludeUrlContainsRulesText: "",
};

function listToTextarea(value) {
  if (!Array.isArray(value) || value.length === 0) {
    return "";
  }
  return value.join("\n");
}

function textareaToList(value) {
  return String(value || "")
    .split(/[\n,]+/g)
    .map((item) => item.trim())
    .filter(Boolean);
}

function toFormSettings(settings) {
  return {
    enabled: Boolean(settings?.enabled),
    delaySeconds: Number(settings?.delaySeconds) || 0,
    autoCloseSeconds: Number(settings?.autoCloseSeconds) || 0,
    maxDisplayPerUser: Number(settings?.maxDisplayPerUser) || 3,
    stopAfterSubmission: settings?.stopAfterSubmission !== false,
    deviceMode: settings?.deviceMode || "both",
    exitIntentEnabled: Boolean(settings?.exitIntentEnabled),
    scrollTriggerEnabled: Boolean(settings?.scrollTriggerEnabled),
    scrollTriggerPercent: Number(settings?.scrollTriggerPercent) || 40,
    allPages: settings?.allPages !== false,
    targetHomePage: settings?.targetHomePage !== false,
    targetCategoryPages: settings?.targetCategoryPages !== false,
    targetProductPages: settings?.targetProductPages !== false,
    urlContainsRulesText: listToTextarea(settings?.urlContainsRules),
    excludeUrlContainsRulesText: listToTextarea(settings?.excludeUrlContainsRules),
  };
}

export default function AdminPopupSettingsPage() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const ruleCount = useMemo(
    () => textareaToList(form.urlContainsRulesText).length,
    [form.urlContainsRulesText],
  );
  const excludeRuleCount = useMemo(
    () => textareaToList(form.excludeUrlContainsRulesText).length,
    [form.excludeUrlContainsRulesText],
  );

  async function loadSettings() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/settings/popup", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.settings) {
        setError(data?.message || "Failed to load popup settings.");
        return;
      }
      setForm(toFormSettings(data.settings));
    } catch {
      setError("Failed to load popup settings.");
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

    try {
      const response = await fetch("/api/admin/settings/popup", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: form.enabled,
          delaySeconds: form.delaySeconds,
          autoCloseSeconds: form.autoCloseSeconds,
          maxDisplayPerUser: form.maxDisplayPerUser,
          stopAfterSubmission: form.stopAfterSubmission,
          deviceMode: form.deviceMode,
          exitIntentEnabled: form.exitIntentEnabled,
          scrollTriggerEnabled: form.scrollTriggerEnabled,
          scrollTriggerPercent: form.scrollTriggerPercent,
          allPages: form.allPages,
          targetHomePage: form.targetHomePage,
          targetCategoryPages: form.targetCategoryPages,
          targetProductPages: form.targetProductPages,
          urlContainsRules: textareaToList(form.urlContainsRulesText),
          excludeUrlContainsRules: textareaToList(form.excludeUrlContainsRulesText),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to save popup settings.");
        return;
      }
      setSuccessMessage(data?.message || "Popup settings saved.");
      if (data?.settings) {
        setForm(toFormSettings(data.settings));
      } else {
        await loadSettings();
      }
    } catch {
      setError("Failed to save popup settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Module: Popup Settings</h1>
        <p className="mt-1 text-sm text-slate-600">
          Configure popup trigger behavior. Form fields/content are managed from Module: Form Configuration.
        </p>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          Loading popup settings...
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h2 className="text-sm font-semibold text-slate-900">Popup Status</h2>
            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, enabled: event.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300"
              />
              Enable lead capture popup
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.stopAfterSubmission}
                onChange={(event) =>
                  setForm((previous) => ({
                    ...previous,
                    stopAfterSubmission: event.target.checked,
                  }))
                }
                className="h-4 w-4 rounded border-slate-300"
              />
              Stop popup after successful submission
            </label>
          </section>

          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h2 className="text-sm font-semibold text-slate-900">Timing & Frequency</h2>
            <div className="grid gap-3 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Delay (seconds)
                </label>
                <input
                  type="number"
                  min="0"
                  max="120"
                  value={form.delaySeconds}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      delaySeconds: event.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Auto close (seconds)
                </label>
                <input
                  type="number"
                  min="0"
                  max="300"
                  value={form.autoCloseSeconds}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      autoCloseSeconds: event.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Max displays per user
                </label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={form.maxDisplayPerUser}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      maxDisplayPerUser: event.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                />
              </div>
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h2 className="text-sm font-semibold text-slate-900">Trigger Rules</h2>
            <div className="space-y-2">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.exitIntentEnabled}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      exitIntentEnabled: event.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-300"
                />
                Enable exit intent trigger
              </label>

              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.scrollTriggerEnabled}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      scrollTriggerEnabled: event.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-300"
                />
                Enable scroll trigger
              </label>
            </div>

            {form.scrollTriggerEnabled ? (
              <div className="max-w-sm">
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Scroll trigger percentage
                </label>
                <input
                  type="number"
                  min="1"
                  max="95"
                  value={form.scrollTriggerPercent}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      scrollTriggerPercent: event.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                />
              </div>
            ) : null}
          </section>

          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h2 className="text-sm font-semibold text-slate-900">Page Targeting</h2>
            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.allPages}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, allPages: event.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300"
              />
              All pages
            </label>

            <div className="grid gap-2 md:grid-cols-3">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.targetHomePage}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      targetHomePage: event.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-300"
                />
                Home page
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.targetCategoryPages}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      targetCategoryPages: event.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-300"
                />
                Category pages
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.targetProductPages}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      targetProductPages: event.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-300"
                />
                Product pages
              </label>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                URL contains rules ({ruleCount})
              </label>
              <textarea
                rows={5}
                value={form.urlContainsRulesText}
                onChange={(event) =>
                  setForm((previous) => ({
                    ...previous,
                    urlContainsRulesText: event.target.value,
                  }))
                }
                placeholder="/dell&#10;/hp&#10;/product"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Exclude URL rules ({excludeRuleCount})
              </label>
              <textarea
                rows={4}
                value={form.excludeUrlContainsRulesText}
                onChange={(event) =>
                  setForm((previous) => ({
                    ...previous,
                    excludeUrlContainsRulesText: event.target.value,
                  }))
                }
                placeholder="/checkout&#10;/support"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
              <p className="mt-1 text-xs text-slate-500">
                These paths will never show popup, even if All pages is enabled.
              </p>
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h2 className="text-sm font-semibold text-slate-900">Device Target</h2>
            <select
              value={form.deviceMode}
              onChange={(event) =>
                setForm((previous) => ({ ...previous, deviceMode: event.target.value }))
              }
              className="w-full max-w-sm rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
            >
              <option value="both">Desktop + Mobile</option>
              <option value="desktop">Desktop only</option>
              <option value="mobile">Mobile only</option>
            </select>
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

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-11 items-center justify-center rounded-lg bg-slate-900 px-5 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Popup Settings"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
