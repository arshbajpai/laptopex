"use client";

import { useEffect, useMemo, useState } from "react";

const INITIAL_FORM = {
  codConfirmationFee: 100,
  codMessage:
    "100 rup has to be pay for Order confirmation, our Executive will call you for order confirmation before order placement.",
  payAfterDeliveryMessage:
    "Place the order. Our technical person will visit your place, you have to pay only if you are satisfied. After that you have 20 Days Return and Replacement. At least your satisfaction is important for us.",
  payAfterDeliveryPincodes: "",
  phonePe: {
    enabled: true,
    merchantId: "",
    saltKey: "",
    saltIndex: "1",
    environment: "PRODUCTION",
  },
};

function listToTextarea(value) {
  if (!Array.isArray(value) || value.length === 0) {
    return "";
  }
  return value.join("\n");
}

function textareaToList(value) {
  return String(value || "")
    .split(/[\s,]+/g)
    .map((item) => item.trim())
    .filter(Boolean);
}

export default function AdminCheckoutModulePage() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const payAfterDeliveryPincodeCount = useMemo(
    () => textareaToList(form.payAfterDeliveryPincodes).length,
    [form.payAfterDeliveryPincodes],
  );

  async function loadSettings() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/settings/checkout", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.settings) {
        setError(data?.message || "Failed to load checkout settings.");
        return;
      }

      const settings = data.settings;
      setForm({
        codConfirmationFee: Number(settings.codConfirmationFee) || 0,
        codMessage: settings.codMessage || INITIAL_FORM.codMessage,
        payAfterDeliveryMessage:
          settings.payAfterDeliveryMessage || INITIAL_FORM.payAfterDeliveryMessage,
        payAfterDeliveryPincodes: listToTextarea(settings.payAfterDeliveryPincodes),
        phonePe: {
          enabled: Boolean(settings.phonePe?.enabled),
          merchantId: settings.phonePe?.merchantId || "",
          saltKey: settings.phonePe?.saltKey || "",
          saltIndex: settings.phonePe?.saltIndex || "1",
          environment: settings.phonePe?.environment || "PRODUCTION",
        },
      });
    } catch {
      setError("Failed to load checkout settings.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSettings();
  }, []);

  async function importFromWordpress() {
    setImporting(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch("/api/admin/settings/checkout/import-wordpress", {
        method: "POST",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.message || "Failed to import PhonePe settings.");
        return;
      }
      setSuccessMessage(data?.message || "Imported successfully.");
      await loadSettings();
    } catch {
      setError("Failed to import PhonePe settings.");
    } finally {
      setImporting(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch("/api/admin/settings/checkout", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          codConfirmationFee: form.codConfirmationFee,
          codMessage: form.codMessage,
          payAfterDeliveryMessage: form.payAfterDeliveryMessage,
          payAfterDeliveryPincodes: textareaToList(form.payAfterDeliveryPincodes),
          phonePe: form.phonePe,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.message || "Failed to save checkout settings.");
        return;
      }
      setSuccessMessage(data?.message || "Checkout settings saved.");
      await loadSettings();
    } catch {
      setError("Failed to save checkout settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Module: Checkout & Payments</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage COD/Pay After Delivery pincode rules and PhonePe credentials.
        </p>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          Loading checkout settings...
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h2 className="text-sm font-semibold text-slate-900">COD Settings</h2>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  COD Confirmation Fee (INR)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={form.codConfirmationFee}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      codConfirmationFee: event.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                />
              </div>
              <div className="text-xs text-slate-500 md:pt-8">
                This fee is shown to customers only for COD confirmation.
              </div>
              <div className="md:col-span-2">
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  COD Message
                </label>
                <textarea
                  rows={3}
                  value={form.codMessage}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, codMessage: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                />
              </div>
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h2 className="text-sm font-semibold text-slate-900">Pay After Delivery Rules</h2>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Serviceable Pincodes ({payAfterDeliveryPincodeCount})
              </label>
              <textarea
                rows={10}
                value={form.payAfterDeliveryPincodes}
                onChange={(event) =>
                  setForm((previous) => ({
                    ...previous,
                    payAfterDeliveryPincodes: event.target.value,
                  }))
                }
                placeholder="One pincode per line or comma separated"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Pay After Delivery Message
              </label>
              <textarea
                rows={4}
                value={form.payAfterDeliveryMessage}
                onChange={(event) =>
                  setForm((previous) => ({
                    ...previous,
                    payAfterDeliveryMessage: event.target.value,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">PhonePe Gateway</h2>
              <button
                type="button"
                onClick={importFromWordpress}
                disabled={importing}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
              >
                {importing ? "Importing..." : "Import from WordPress"}
              </button>
            </div>
            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.phonePe.enabled}
                onChange={(event) =>
                  setForm((previous) => ({
                    ...previous,
                    phonePe: { ...previous.phonePe, enabled: event.target.checked },
                  }))
                }
                className="h-4 w-4 rounded border-slate-300"
              />
              Enable PhonePe payment option
            </label>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Merchant ID
                </label>
                <input
                  type="text"
                  value={form.phonePe.merchantId}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      phonePe: { ...previous.phonePe, merchantId: event.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Salt Key</label>
                <input
                  type="text"
                  value={form.phonePe.saltKey}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      phonePe: { ...previous.phonePe, saltKey: event.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Salt Key Index
                </label>
                <input
                  type="text"
                  value={form.phonePe.saltIndex}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      phonePe: { ...previous.phonePe, saltIndex: event.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Environment
                </label>
                <select
                  value={form.phonePe.environment}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      phonePe: { ...previous.phonePe, environment: event.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                >
                  <option value="PRODUCTION">PRODUCTION</option>
                  <option value="UAT">UAT</option>
                  <option value="STAGE">STAGE</option>
                </select>
              </div>
            </div>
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
            {saving ? "Saving..." : "Save Checkout Settings"}
          </button>
        </form>
      )}
    </section>
  );
}
