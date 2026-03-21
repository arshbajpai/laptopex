"use client";

import { useEffect, useMemo, useState } from "react";
import { INVENTORY_PAYMENT_MODE_LABELS, INVENTORY_PAYMENT_MODES } from "@/utils/inventoryConstants";

const INITIAL_FORM = {
  id: "",
  partId: "",
  vendorId: "",
  quantityPurchased: 1,
  quantityAvailable: 1,
  unitCost: 0,
  paymentMode: "cash",
  purchaseRef: "",
  notes: "",
  receivedDate: "",
};

function formatMoney(value) {
  const amount = Number(value || 0);
  return amount.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  });
}

function formatDate(value) {
  if (!value) {
    return "-";
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return parsed.toLocaleDateString("en-IN", { dateStyle: "medium" });
}

function formatDateTime(value) {
  if (!value) {
    return "-";
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return parsed.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function InventoryPartStockPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [rows, setRows] = useState([]);
  const [parts, setParts] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState(INITIAL_FORM);

  async function loadPage() {
    setLoading(true);
    setError("");
    try {
      const [mastersResponse, stockResponse] = await Promise.all([
        fetch("/api/admin/inventory/masters", { method: "GET", cache: "no-store" }),
        fetch("/api/admin/inventory/part-stock", { method: "GET", cache: "no-store" }),
      ]);
      const mastersPayload = await mastersResponse.json().catch(() => ({}));
      const stockPayload = await stockResponse.json().catch(() => ({}));

      if (!mastersResponse.ok || !mastersPayload?.success) {
        setError(mastersPayload?.message || "Failed to load parts master data.");
        return;
      }
      if (!stockResponse.ok || !stockPayload?.success) {
        setError(stockPayload?.message || "Failed to load parts stock.");
        return;
      }

      setParts(Array.isArray(mastersPayload?.parts) ? mastersPayload.parts.filter((part) => part.isStockTracked) : []);
      setVendors(Array.isArray(mastersPayload?.vendors) ? mastersPayload.vendors.filter((vendor) => vendor.isActive) : []);
      setRows(Array.isArray(stockPayload?.rows) ? stockPayload.rows : []);
    } catch {
      setError("Failed to load parts stock.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPage();
  }, []);

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) {
      return rows;
    }
    return rows.filter((row) => {
      return (
        String(row.partName || "").toLowerCase().includes(query) ||
        String(row.vendorName || "").toLowerCase().includes(query) ||
        String(row.purchaseRef || "").toLowerCase().includes(query)
      );
    });
  }, [rows, search]);

  function updateForm(key, value) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  function beginEdit(row) {
    setForm({
      id: row.id,
      partId: row.partId || "",
      vendorId: row.vendorId || "",
      quantityPurchased: row.quantityPurchased || 1,
      quantityAvailable: row.quantityAvailable || 0,
      unitCost: row.unitCost || 0,
      paymentMode: row.paymentMode || "cash",
      purchaseRef: row.purchaseRef || "",
      notes: row.notes || "",
      receivedDate: row.receivedDate ? row.receivedDate.slice(0, 10) : "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSave() {
    setSaving(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch("/api/admin/inventory/part-stock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to save parts stock.");
        return;
      }
      setRows(Array.isArray(payload?.rows) ? payload.rows : []);
      setForm(INITIAL_FORM);
      setSuccessMessage(payload?.message || "Parts stock saved successfully.");
    } catch {
      setError("Failed to save parts stock.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Parts Stock</h1>
        <p className="mt-1 text-sm text-slate-600">
          Purchase and track reusable refurb components separately from laptop units.
        </p>
      </div>

      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      ) : null}
      {successMessage ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {successMessage}
        </div>
      ) : null}

      <section className="grid gap-5 xl:grid-cols-[0.95fr_1.05fr]">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-sm font-semibold text-slate-900">
            {form.id ? "Edit Stock Batch" : "Add Stock Batch"}
          </div>
          <div className="mt-4 grid gap-3">
            <select
              value={form.partId}
              onChange={(event) => updateForm("partId", event.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            >
              <option value="">Select part</option>
              {parts.map((part) => (
                <option key={part.id} value={part.id}>
                  {part.typeLabel} - {part.label || part.name}
                </option>
              ))}
            </select>
            <select
              value={form.vendorId}
              onChange={(event) => updateForm("vendorId", event.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            >
              <option value="">Internal / no vendor</option>
              {vendors.map((vendor) => (
                <option key={vendor.id} value={vendor.id}>
                  {vendor.name}
                </option>
              ))}
            </select>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="number"
                min="1"
                value={form.quantityPurchased}
                onChange={(event) => updateForm("quantityPurchased", event.target.value)}
                placeholder="Quantity purchased"
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
              <input
                type="number"
                min="0"
                value={form.quantityAvailable}
                onChange={(event) => updateForm("quantityAvailable", event.target.value)}
                placeholder="Available quantity"
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="number"
                min="0"
                value={form.unitCost}
                onChange={(event) => updateForm("unitCost", event.target.value)}
                placeholder="Unit cost"
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
              <input
                type="date"
                value={form.receivedDate}
                onChange={(event) => updateForm("receivedDate", event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
            <select
              value={form.paymentMode}
              onChange={(event) => updateForm("paymentMode", event.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            >
              {INVENTORY_PAYMENT_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {INVENTORY_PAYMENT_MODE_LABELS[mode] || mode}
                </option>
              ))}
            </select>
            <input
              value={form.purchaseRef}
              onChange={(event) => updateForm("purchaseRef", event.target.value)}
              placeholder="Purchase reference / bill no."
              className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            />
            <textarea
              rows={3}
              value={form.notes}
              onChange={(event) => updateForm("notes", event.target.value)}
              placeholder="Notes"
              className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {saving ? "Saving..." : form.id ? "Update Batch" : "Save Batch"}
              </button>
              <button
                type="button"
                onClick={() => setForm(INITIAL_FORM)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
              >
                Reset
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Stock Ledger</h2>
              <p className="mt-1 text-xs text-slate-500">
                Search by part, vendor, or batch reference.
              </p>
            </div>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search stock..."
              className="w-full max-w-xs rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-3 py-3 text-left font-semibold text-slate-600">Part</th>
                  <th className="px-3 py-3 text-left font-semibold text-slate-600">Batch Ref</th>
                  <th className="px-3 py-3 text-left font-semibold text-slate-600">Vendor</th>
                  <th className="px-3 py-3 text-left font-semibold text-slate-600">Available</th>
                  <th className="px-3 py-3 text-left font-semibold text-slate-600">Value</th>
                  <th className="px-3 py-3 text-left font-semibold text-slate-600">Last Updated</th>
                  <th className="px-3 py-3 text-left font-semibold text-slate-600">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td className="px-3 py-4 text-slate-500" colSpan={7}>
                      Loading stock...
                    </td>
                  </tr>
                ) : filteredRows.length === 0 ? (
                  <tr>
                    <td className="px-3 py-4 text-slate-500" colSpan={7}>
                      No stock batches found.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => (
                    <tr key={row.id}>
                      <td className="px-3 py-4">
                        <div className="font-medium text-slate-900">{row.partName}</div>
                        <div className="mt-1 text-xs text-slate-500">{row.partType}</div>
                      </td>
                      <td className="px-3 py-4">
                        <div className="font-medium text-slate-900">{row.purchaseRef || "No reference"}</div>
                        <div className="mt-1 text-xs text-slate-500">
                          Received {formatDate(row.receivedDate)}
                        </div>
                      </td>
                      <td className="px-3 py-4 text-slate-700">{row.vendorName || "Internal"}</td>
                      <td className="px-3 py-4">
                        <div className="font-semibold text-slate-900">{row.quantityAvailable}</div>
                        <div className="text-xs text-slate-500">of {row.quantityPurchased}</div>
                      </td>
                      <td className="px-3 py-4 text-slate-700">{formatMoney(row.totalCost)}</td>
                      <td className="px-3 py-4">
                        <div className="text-slate-700">{formatDateTime(row.updatedAt)}</div>
                        <div className="mt-1 text-xs text-slate-500">
                          {row.updatedAt !== row.receivedDate ? "Recent stock movement" : "Initial stock entry"}
                        </div>
                      </td>
                      <td className="px-3 py-4">
                        <button
                          type="button"
                          onClick={() => beginEdit(row)}
                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </section>
  );
}
