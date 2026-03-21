"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { INVENTORY_ITEM_STATUSES, INVENTORY_STATUS_LABELS } from "@/utils/inventoryConstants";

const INITIAL_FORM = {
  serials: "",
  laptopModelId: "",
  vendorId: "",
  purchaseDate: "",
  buyingPrice: 0,
  carryingPrice: 0,
  suggestedSellPrice: 0,
  status: "intake",
  notes: "",
  ramSlot1PartId: "",
  ramSlot1Label: "",
  ramSlot2PartId: "",
  ramSlot2Label: "",
  storageSlot1PartId: "",
  storageSlot1Label: "",
  storageSlot2PartId: "",
  storageSlot2Label: "",
  batterySlot1PartId: "",
  batterySlot1Label: "",
  batterySlot2PartId: "",
  batterySlot2Label: "",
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

function buildItemsUrl(filters) {
  const params = new URLSearchParams();
  if (filters.search) {
    params.set("search", filters.search);
  }
  if (filters.status) {
    params.set("status", filters.status);
  }
  if (filters.vendorId) {
    params.set("vendorId", filters.vendorId);
  }
  if (filters.laptopModelId) {
    params.set("laptopModelId", filters.laptopModelId);
  }
  const query = params.toString();
  return query ? `/api/admin/inventory/items?${query}` : "/api/admin/inventory/items";
}

export default function InventoryItemsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [rows, setRows] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [laptopModels, setLaptopModels] = useState([]);
  const [parts, setParts] = useState([]);
  const [expenseTypes, setExpenseTypes] = useState([]);
  const [form, setForm] = useState(INITIAL_FORM);
  const [filters, setFilters] = useState({
    search: "",
    status: "",
    vendorId: "",
    laptopModelId: "",
  });
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkExpense, setBulkExpense] = useState({
    expenseTypeId: "",
    amount: "",
    note: "",
  });

  const loadPage = useCallback(async (currentFilters) => {
    setLoading(true);
    setError("");
    try {
      const [mastersResponse, itemsResponse] = await Promise.all([
        fetch("/api/admin/inventory/masters", { method: "GET", cache: "no-store" }),
        fetch(buildItemsUrl(currentFilters), { method: "GET", cache: "no-store" }),
      ]);
      const mastersPayload = await mastersResponse.json().catch(() => ({}));
      const itemsPayload = await itemsResponse.json().catch(() => ({}));

      if (!mastersResponse.ok || !mastersPayload?.success) {
        setError(mastersPayload?.message || "Failed to load inventory masters.");
        return;
      }
      if (!itemsResponse.ok || !itemsPayload?.success) {
        setError(itemsPayload?.message || "Failed to load inventory units.");
        return;
      }

      setVendors(Array.isArray(mastersPayload?.vendors) ? mastersPayload.vendors.filter((row) => row.isActive) : []);
      setLaptopModels(
        Array.isArray(mastersPayload?.laptopModels)
          ? mastersPayload.laptopModels.filter((row) => row.isActive)
          : [],
      );
      setParts(Array.isArray(mastersPayload?.parts) ? mastersPayload.parts.filter((row) => row.isActive) : []);
      setExpenseTypes(
        Array.isArray(mastersPayload?.expenseTypes)
          ? mastersPayload.expenseTypes.filter((row) => row.isActive)
          : [],
      );
      setRows(Array.isArray(itemsPayload?.rows) ? itemsPayload.rows : []);
      setSelectedIds([]);
    } catch {
      setError("Failed to load inventory units.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPage(filters);
  }, [filters, loadPage]);

  const slotOptions = useMemo(
    () => ({
      ram: parts.filter((part) => part.type === "ram"),
      storage: parts.filter((part) => part.type === "storage"),
      battery: parts.filter((part) => part.type === "battery"),
    }),
    [parts],
  );

  function updateForm(key, value) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  function updateFilters(key, value) {
    setFilters((previous) => ({ ...previous, [key]: value }));
  }

  function toggleSelect(id) {
    setSelectedIds((previous) =>
      previous.includes(id) ? previous.filter((value) => value !== id) : [...previous, id],
    );
  }

  function toggleSelectAll() {
    if (selectedIds.length === rows.length) {
      setSelectedIds([]);
      return;
    }
    setSelectedIds(rows.map((row) => row.id));
  }

  async function handleCreate() {
    setSaving(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch("/api/admin/inventory/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to create inventory units.");
        return;
      }
      setRows(Array.isArray(payload?.rows) ? payload.rows : []);
      setForm(INITIAL_FORM);
      const skipped = Array.isArray(payload?.skippedSerials) && payload.skippedSerials.length > 0
        ? ` Skipped existing: ${payload.skippedSerials.join(", ")}.`
        : "";
      setSuccessMessage((payload?.message || "Inventory units created successfully.") + skipped);
    } catch {
      setError("Failed to create inventory units.");
    } finally {
      setSaving(false);
    }
  }

  async function handleApplyFilters() {
    await loadPage(filters);
  }

  async function handleBulkExpense() {
    setBulkSaving(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch("/api/admin/inventory/items/bulk-expense", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemIds: selectedIds,
          ...bulkExpense,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to apply bulk expense.");
        return;
      }
      setBulkExpense({ expenseTypeId: "", amount: "", note: "" });
      setSuccessMessage(payload?.message || "Bulk expense applied successfully.");
      await loadPage(filters);
    } catch {
      setError("Failed to apply bulk expense.");
    } finally {
      setBulkSaving(false);
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Laptop Units</h1>
          <p className="mt-1 text-sm text-slate-600">
            Intake physical laptop units by serial number, then track cost, readiness, and refurb changes per unit.
          </p>
        </div>
        <Link
          href="/admin/inventory/part-stock"
          className="rounded-lg bg-[#ead585] px-4 py-2 text-sm font-semibold text-slate-900"
        >
          Open Parts Stock
        </Link>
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
          <div className="text-sm font-semibold text-slate-900">Bulk Intake</div>
          <p className="mt-1 text-xs text-slate-500">
            Add multiple serial numbers in one shot for the same model, vendor, and opening configuration.
          </p>

          <div className="mt-4 grid gap-3">
            <textarea
              rows={5}
              value={form.serials}
              onChange={(event) => updateForm("serials", event.target.value)}
              placeholder={"Enter one serial per line\nABC123\nABC124\nABC125"}
              className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <select
                value={form.laptopModelId}
                onChange={(event) => updateForm("laptopModelId", event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              >
                <option value="">Select laptop model</option>
                {laptopModels.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.label}
                  </option>
                ))}
              </select>
              <select
                value={form.vendorId}
                onChange={(event) => updateForm("vendorId", event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              >
                <option value="">Internal / no vendor</option>
                {vendors.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="date"
                value={form.purchaseDate}
                onChange={(event) => updateForm("purchaseDate", event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
              <select
                value={form.status}
                onChange={(event) => updateForm("status", event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              >
                {INVENTORY_ITEM_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {INVENTORY_STATUS_LABELS[status] || status}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                type="number"
                min="0"
                value={form.buyingPrice}
                onChange={(event) => updateForm("buyingPrice", event.target.value)}
                placeholder="Buying price"
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
              <input
                type="number"
                min="0"
                value={form.carryingPrice}
                onChange={(event) => updateForm("carryingPrice", event.target.value)}
                placeholder="Carrying price"
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
              <input
                type="number"
                min="0"
                value={form.suggestedSellPrice}
                onChange={(event) => updateForm("suggestedSellPrice", event.target.value)}
                placeholder="Suggested sell price"
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <select
                value={form.ramSlot1PartId}
                onChange={(event) => updateForm("ramSlot1PartId", event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              >
                <option value="">RAM slot 1</option>
                {slotOptions.ram.map((part) => (
                  <option key={part.id} value={part.id}>
                    {part.label || part.name}
                  </option>
                ))}
              </select>
              <select
                value={form.ramSlot2PartId}
                onChange={(event) => updateForm("ramSlot2PartId", event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              >
                <option value="">RAM slot 2</option>
                {slotOptions.ram.map((part) => (
                  <option key={part.id} value={part.id}>
                    {part.label || part.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <select
                value={form.storageSlot1PartId}
                onChange={(event) => updateForm("storageSlot1PartId", event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              >
                <option value="">Storage slot 1</option>
                {slotOptions.storage.map((part) => (
                  <option key={part.id} value={part.id}>
                    {part.label || part.name}
                  </option>
                ))}
              </select>
              <select
                value={form.storageSlot2PartId}
                onChange={(event) => updateForm("storageSlot2PartId", event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              >
                <option value="">Storage slot 2</option>
                {slotOptions.storage.map((part) => (
                  <option key={part.id} value={part.id}>
                    {part.label || part.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <select
                value={form.batterySlot1PartId}
                onChange={(event) => updateForm("batterySlot1PartId", event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              >
                <option value="">Battery slot 1</option>
                {slotOptions.battery.map((part) => (
                  <option key={part.id} value={part.id}>
                    {part.label || part.name}
                  </option>
                ))}
              </select>
              <select
                value={form.batterySlot2PartId}
                onChange={(event) => updateForm("batterySlot2PartId", event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              >
                <option value="">Battery slot 2</option>
                {slotOptions.battery.map((part) => (
                  <option key={part.id} value={part.id}>
                    {part.label || part.name}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={3}
              value={form.notes}
              onChange={(event) => updateForm("notes", event.target.value)}
              placeholder="Opening notes"
              className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCreate}
                disabled={saving}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {saving ? "Saving..." : "Create Units"}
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
          <div className="text-sm font-semibold text-slate-900">Filters & Bulk Expense</div>
          <div className="mt-4 grid gap-3">
            <input
              value={filters.search}
              onChange={(event) => updateFilters("search", event.target.value)}
              placeholder="Search serial or note"
              className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            />
            <div className="grid gap-3 sm:grid-cols-3">
              <select
                value={filters.status}
                onChange={(event) => updateFilters("status", event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              >
                <option value="">All statuses</option>
                {INVENTORY_ITEM_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {INVENTORY_STATUS_LABELS[status] || status}
                  </option>
                ))}
              </select>
              <select
                value={filters.vendorId}
                onChange={(event) => updateFilters("vendorId", event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              >
                <option value="">All vendors</option>
                {vendors.map((vendor) => (
                  <option key={vendor.id} value={vendor.id}>
                    {vendor.name}
                  </option>
                ))}
              </select>
              <select
                value={filters.laptopModelId}
                onChange={(event) => updateFilters("laptopModelId", event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              >
                <option value="">All models</option>
                {laptopModels.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleApplyFilters}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
              >
                Apply Filters
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = { search: "", status: "", vendorId: "", laptopModelId: "" };
                  setFilters(next);
                  loadPage(next);
                }}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
              >
                Clear
              </button>
            </div>

            <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <div className="text-sm font-semibold text-slate-900">
                Apply Expense to Selected Units ({selectedIds.length})
              </div>
              <div className="mt-3 grid gap-3">
                <select
                  value={bulkExpense.expenseTypeId}
                  onChange={(event) =>
                    setBulkExpense((previous) => ({ ...previous, expenseTypeId: event.target.value }))
                  }
                  className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                >
                  <option value="">Select expense type</option>
                  {expenseTypes.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.title}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="0"
                  value={bulkExpense.amount}
                  onChange={(event) =>
                    setBulkExpense((previous) => ({ ...previous, amount: event.target.value }))
                  }
                  placeholder="Amount per unit"
                  className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                />
                <textarea
                  rows={2}
                  value={bulkExpense.note}
                  onChange={(event) =>
                    setBulkExpense((previous) => ({ ...previous, note: event.target.value }))
                  }
                  placeholder="Optional note"
                  className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                />
                <button
                  type="button"
                  onClick={handleBulkExpense}
                  disabled={bulkSaving || selectedIds.length === 0}
                  className="rounded-lg bg-[#ead585] px-4 py-2 text-sm font-semibold text-slate-900 disabled:opacity-60"
                >
                  {bulkSaving ? "Applying..." : "Apply Bulk Expense"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Inventory Unit Register</h2>
            <p className="mt-1 text-xs text-slate-500">
              Open any unit to manage refurb expense, slot swaps, and operational history.
            </p>
          </div>
          <div className="text-xs text-slate-500">{rows.length} unit(s)</div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-3 py-3 text-left">
                  <input
                    type="checkbox"
                    checked={rows.length > 0 && selectedIds.length === rows.length}
                    onChange={toggleSelectAll}
                  />
                </th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">Serial</th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">Model</th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">Vendor</th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">Status</th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">Final Cost</th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">Bought On</th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td className="px-3 py-4 text-slate-500" colSpan={8}>
                    Loading units...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td className="px-3 py-4 text-slate-500" colSpan={8}>
                    No units found for the selected filter.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id}>
                    <td className="px-3 py-4">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(row.id)}
                        onChange={() => toggleSelect(row.id)}
                      />
                    </td>
                    <td className="px-3 py-4 font-medium text-slate-900">{row.serialNumber}</td>
                    <td className="px-3 py-4">
                      <div className="font-medium text-slate-900">{row.laptopModelName}</div>
                      <div className="mt-1 text-xs text-slate-500">{row.brand || "-"}</div>
                    </td>
                    <td className="px-3 py-4 text-slate-700">{row.vendorName || "Internal"}</td>
                    <td className="px-3 py-4">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                        {row.statusLabel}
                      </span>
                    </td>
                    <td className="px-3 py-4 text-slate-700">{formatMoney(row.finalCost)}</td>
                    <td className="px-3 py-4 text-slate-500">{formatDate(row.purchaseDate)}</td>
                    <td className="px-3 py-4">
                      <Link
                        href={`/admin/inventory/items/${row.id}`}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
                      >
                        Open Unit
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}
