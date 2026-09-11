"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  EmptyRow,
  Field,
  SectionCard,
  StatCard,
  inputClass,
} from "@/components/admin/inventory/InventoryUi";
import { INVENTORY_PART_TYPE_LABELS, INVENTORY_SLOT_PART_TYPES } from "@/utils/inventoryConstants";
import { formatDate, formatMoney, todayInputValue } from "@/utils/inventoryFormat";

const EMPTY_FILTERS = { partType: "", vendorId: "", availability: "" };

function buildInitialForm() {
  return {
    id: "",
    partId: "",
    vendorId: "",
    quantityPurchased: "",
    unitCost: "",
    purchaseRef: "",
    receivedDate: todayInputValue(),
    notes: "",
  };
}

function buildStockUrl(filters) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value) {
      params.set(key, value);
    }
  });
  const query = params.toString();
  return query ? `/api/admin/inventory/part-stock?${query}` : "/api/admin/inventory/part-stock";
}

export default function InventoryPartStockPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [rows, setRows] = useState([]);
  const [parts, setParts] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [form, setForm] = useState(buildInitialForm);
  const [filters, setFilters] = useState(EMPTY_FILTERS);

  const loadPage = useCallback(async (currentFilters) => {
    setLoading(true);
    try {
      const [mastersResponse, stockResponse] = await Promise.all([
        fetch("/api/admin/inventory/masters", { method: "GET", cache: "no-store" }),
        fetch(buildStockUrl(currentFilters), { method: "GET", cache: "no-store" }),
      ]);
      const mastersPayload = await mastersResponse.json().catch(() => ({}));
      const stockPayload = await stockResponse.json().catch(() => ({}));

      if (!mastersResponse.ok || !mastersPayload?.success) {
        setError(mastersPayload?.message || "Failed to load inventory masters.");
        return;
      }
      if (!stockResponse.ok || !stockPayload?.success) {
        setError(stockPayload?.message || "Failed to load parts stock.");
        return;
      }

      setParts(Array.isArray(mastersPayload?.parts) ? mastersPayload.parts.filter((row) => row.isActive) : []);
      setVendors(
        Array.isArray(mastersPayload?.vendors) ? mastersPayload.vendors.filter((row) => row.isActive) : [],
      );
      setRows(Array.isArray(stockPayload?.rows) ? stockPayload.rows : []);
    } catch {
      setError("Failed to load parts stock.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPage(filters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.partType, filters.vendorId, filters.availability, loadPage]);

  const summary = useMemo(
    () =>
      rows.reduce(
        (accumulator, row) => ({
          available: accumulator.available + row.quantityAvailable,
          value: accumulator.value + row.availableValue,
          installed: accumulator.installed + row.quantityUsed,
          batches: accumulator.batches + 1,
        }),
        { available: 0, value: 0, installed: 0, batches: 0 },
      ),
    [rows],
  );

  const batchTotal = Number(form.quantityPurchased || 0) * Number(form.unitCost || 0);

  function updateForm(key, value) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  function startEdit(row) {
    setForm({
      id: row.id,
      partId: row.partId,
      vendorId: row.vendorId,
      quantityPurchased: String(row.quantityPurchased),
      unitCost: String(row.unitCost),
      purchaseRef: row.purchaseRef || "",
      receivedDate: row.receivedDate ? row.receivedDate.slice(0, 10) : todayInputValue(),
      notes: row.notes || "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSave() {
    if (!form.partId) {
      setError("Select which component this batch is.");
      return;
    }
    if (Number(form.quantityPurchased || 0) < 1) {
      setError("Quantity must be at least 1.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch(buildStockUrl(filters), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to save the stock batch.");
        return;
      }
      setRows(Array.isArray(payload?.rows) ? payload.rows : []);
      setForm(buildInitialForm());
      setSuccessMessage(payload?.message || "Stock batch saved successfully.");
    } catch {
      setError("Failed to save the stock batch.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(row) {
    if (!window.confirm(`Delete the ${row.partName} batch of ${row.quantityPurchased}?`)) {
      return;
    }
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch(
        `/api/admin/inventory/part-stock?id=${encodeURIComponent(row.id)}`,
        { method: "DELETE" },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to delete the stock batch.");
        return;
      }
      setSuccessMessage(payload?.message || "Stock batch deleted successfully.");
      await loadPage(filters);
    } catch {
      setError("Failed to delete the stock batch.");
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Parts Stock</h1>
          <p className="mt-1 text-sm text-slate-600">
            RAM, SSDs, batteries and accessories bought in bulk. Fitting a piece into a laptop moves its cost
            onto that unit.
          </p>
        </div>
        <Link
          href="/inventory/items"
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
        >
          Laptops Inventory
        </Link>
      </div>

      <Alert tone="error" onDismiss={() => setError("")}>
        {error}
      </Alert>
      <Alert tone="success" onDismiss={() => setSuccessMessage("")}>
        {successMessage}
      </Alert>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Pieces available" value={loading ? "--" : summary.available} />
        <StatCard label="Stock value" value={loading ? "--" : formatMoney(summary.value)} />
        <StatCard label="Pieces installed" value={loading ? "--" : summary.installed} hint="Across laptop units" />
        <StatCard label="Batches" value={loading ? "--" : summary.batches} />
      </section>

      <SectionCard
        title={form.id ? "Edit Stock Batch" : "Add Stock Batch"}
        description="One row per purchase lot, so each piece keeps the cost it was actually bought at."
        actions={
          form.id ? (
            <button
              type="button"
              onClick={() => setForm(buildInitialForm())}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Cancel Edit
            </button>
          ) : null
        }
      >
        <div className="grid gap-3">
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Component">
              <select
                value={form.partId}
                onChange={(event) => updateForm("partId", event.target.value)}
                className={inputClass}
              >
                <option value="">Select component</option>
                {INVENTORY_SLOT_PART_TYPES.concat(
                  Array.from(new Set(parts.map((part) => part.type))).filter(
                    (type) => !INVENTORY_SLOT_PART_TYPES.includes(type),
                  ),
                ).map((type) => {
                  const group = parts.filter((part) => part.type === type);
                  if (group.length === 0) {
                    return null;
                  }
                  return (
                    <optgroup key={type} label={INVENTORY_PART_TYPE_LABELS[type] || type}>
                      {group.map((part) => (
                        <option key={part.id} value={part.id}>
                          {part.label || part.name}
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </select>
            </Field>
            <Field label="Vendor">
              <select
                value={form.vendorId}
                onChange={(event) => updateForm("vendorId", event.target.value)}
                className={inputClass}
              >
                <option value="">No vendor / internal</option>
                {vendors.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Received date">
              <input
                type="date"
                value={form.receivedDate}
                onChange={(event) => updateForm("receivedDate", event.target.value)}
                className={inputClass}
              />
            </Field>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <Field
              label="Quantity"
              hint={form.id ? "Installed pieces cannot be removed by editing" : "Pieces in this lot"}
            >
              <input
                type="number"
                min="1"
                value={form.quantityPurchased}
                onChange={(event) => updateForm("quantityPurchased", event.target.value)}
                placeholder="0"
                className={inputClass}
              />
            </Field>
            <Field label="Unit cost">
              <input
                type="number"
                min="0"
                value={form.unitCost}
                onChange={(event) => updateForm("unitCost", event.target.value)}
                placeholder="0"
                className={inputClass}
              />
            </Field>
            <Field label="Batch reference">
              <input
                value={form.purchaseRef}
                onChange={(event) => updateForm("purchaseRef", event.target.value)}
                placeholder="Optional"
                className={inputClass}
              />
            </Field>
          </div>

          <Field label="Notes">
            <input
              value={form.notes}
              onChange={(event) => updateForm("notes", event.target.value)}
              placeholder="Optional"
              className={inputClass}
            />
          </Field>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {saving ? "Saving..." : form.id ? "Update Batch" : "Add Batch"}
            </button>
            {batchTotal > 0 ? (
              <span className="text-xs text-slate-500">
                Batch value <span className="font-semibold text-slate-800">{formatMoney(batchTotal)}</span>
              </span>
            ) : null}
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Stock Batches"
        actions={
          <div className="flex flex-wrap gap-2">
            <select
              value={filters.partType}
              onChange={(event) => setFilters((prev) => ({ ...prev, partType: event.target.value }))}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">All component types</option>
              {Object.entries(INVENTORY_PART_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <select
              value={filters.vendorId}
              onChange={(event) => setFilters((prev) => ({ ...prev, vendorId: event.target.value }))}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">All vendors</option>
              {vendors.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
            <select
              value={filters.availability}
              onChange={(event) => setFilters((prev) => ({ ...prev, availability: event.target.value }))}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Any availability</option>
              <option value="in_stock">In stock</option>
              <option value="out_of_stock">Fully used</option>
            </select>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">Component</th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">Vendor</th>
                <th className="px-3 py-3 text-right font-semibold text-slate-600">Stock</th>
                <th className="px-3 py-3 text-right font-semibold text-slate-600">Unit cost</th>
                <th className="px-3 py-3 text-right font-semibold text-slate-600">Available value</th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <EmptyRow colSpan={6}>Loading stock...</EmptyRow>
              ) : rows.length === 0 ? (
                <EmptyRow colSpan={6}>No stock batches yet.</EmptyRow>
              ) : (
                rows.map((row) => (
                  <tr key={row.id} className={row.quantityAvailable === 0 ? "opacity-60" : ""}>
                    <td className="px-3 py-4">
                      <div className="font-semibold text-slate-900">{row.partName}</div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {row.partTypeLabel} &middot; {formatDate(row.receivedDate)}
                      </div>
                      {row.purchaseRef ? (
                        <div className="mt-0.5 text-[11px] text-slate-400">{row.purchaseRef}</div>
                      ) : null}
                    </td>
                    <td className="px-3 py-4 text-slate-700">{row.vendorName || "Internal"}</td>
                    <td className="px-3 py-4 text-right">
                      <div className="font-semibold text-slate-900">
                        {row.quantityAvailable} / {row.quantityPurchased}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">{row.quantityUsed} installed</div>
                    </td>
                    <td className="px-3 py-4 text-right text-slate-700">{formatMoney(row.unitCost)}</td>
                    <td className="px-3 py-4 text-right font-semibold text-slate-900">
                      {formatMoney(row.availableValue)}
                    </td>
                    <td className="px-3 py-4">
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEdit(row)}
                          className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(row)}
                          disabled={row.quantityUsed > 0}
                          title={row.quantityUsed > 0 ? "Pieces from this batch are installed" : ""}
                          className="rounded-lg border border-rose-300 px-2.5 py-1 text-xs font-semibold text-rose-700 disabled:opacity-40"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </section>
  );
}
