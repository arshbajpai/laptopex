"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import SlotConfigurator, {
  buildEmptySlotState,
  findIncompleteSlot,
  toSlotPayload,
} from "@/components/admin/inventory/SlotConfigurator";
import {
  Alert,
  EmptyRow,
  ExternalPill,
  Field,
  QcPill,
  SectionCard,
  StatusPill,
  inputClass,
} from "@/components/admin/inventory/InventoryUi";
import {
  INVENTORY_INTAKE_STATUSES,
  INVENTORY_ITEM_STATUSES,
  INVENTORY_QC_STATUSES,
  INVENTORY_QC_STATUS_LABELS,
  INVENTORY_STATUS_LABELS,
} from "@/utils/inventoryConstants";
import { formatDate, formatMoney, todayInputValue } from "@/utils/inventoryFormat";

const EMPTY_FILTERS = {
  search: "",
  status: "",
  vendorId: "",
  laptopModelId: "",
  hasExternalParts: "",
  qcStatus: "",
  assignedTo: "",
  locationId: "",
};

function buildInitialForm() {
  return {
    serials: "",
    laptopModelId: "",
    vendorId: "",
    locationId: "",
    purchaseDate: todayInputValue(),
    buyingPrice: "",
    carryingPrice: "",
    suggestedSellPrice: "",
    status: "intake",
    notes: "",
    slots: buildEmptySlotState(),
  };
}

function buildItemsUrl(filters) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value) {
      params.set(key, value);
    }
  });
  const query = params.toString();
  return query ? `/api/admin/inventory/items?${query}` : "/api/admin/inventory/items";
}

function countSerials(text) {
  return new Set(
    String(text || "")
      .split(/\r?\n|,/)
      .map((value) => value.trim().toUpperCase())
      .filter(Boolean),
  ).size;
}

function SlotSummaryCell({ summary }) {
  if (!summary) {
    return <span className="text-slate-400">-</span>;
  }
  return (
    <div className="space-y-1">
      {["ram", "storage", "battery"].map((group) => (
        <div key={group} className="flex items-center gap-1.5 text-xs">
          <span className="w-14 shrink-0 uppercase tracking-wide text-slate-400">{group}</span>
          <span className="text-slate-700">{summary[group]?.text || "-"}</span>
          {summary[group]?.hasExternal ? <ExternalPill /> : null}
        </div>
      ))}
    </div>
  );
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
  const [locations, setLocations] = useState([]);
  const [assignableUsers, setAssignableUsers] = useState([]);
  const [form, setForm] = useState(buildInitialForm);
  const [showIntake, setShowIntake] = useState(false);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(EMPTY_FILTERS);
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkExpense, setBulkExpense] = useState({
    expenseTypeId: "",
    amount: "",
    splitMode: "per_unit",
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

      const activeOnly = (list) => (Array.isArray(list) ? list.filter((row) => row.isActive) : []);
      setVendors(activeOnly(mastersPayload?.vendors));
      setLaptopModels(activeOnly(mastersPayload?.laptopModels));
      setParts(activeOnly(mastersPayload?.parts));
      setExpenseTypes(activeOnly(mastersPayload?.expenseTypes));
      setLocations(activeOnly(mastersPayload?.locations));
      setRows(Array.isArray(itemsPayload?.rows) ? itemsPayload.rows : []);
      setAssignableUsers(
        Array.isArray(itemsPayload?.assignableUsers) ? itemsPayload.assignableUsers : [],
      );
      setSelectedIds([]);
    } catch {
      setError("Failed to load inventory units.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPage(appliedFilters);
  }, [appliedFilters, loadPage]);

  const serialCount = useMemo(() => countSerials(form.serials), [form.serials]);
  const selectedRows = useMemo(
    () => rows.filter((row) => selectedIds.includes(row.id)),
    [rows, selectedIds],
  );
  const totals = useMemo(
    () =>
      rows.reduce(
        (accumulator, row) => ({
          finalCost: accumulator.finalCost + Number(row.finalCost || 0),
          partsCost: accumulator.partsCost + Number(row.partsCost || 0),
        }),
        { finalCost: 0, partsCost: 0 },
      ),
    [rows],
  );

  function updateForm(key, value) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  function toggleSelect(id) {
    setSelectedIds((previous) =>
      previous.includes(id) ? previous.filter((value) => value !== id) : [...previous, id],
    );
  }

  function toggleSelectAll() {
    setSelectedIds((previous) => (previous.length === rows.length ? [] : rows.map((row) => row.id)));
  }

  async function handleCreate() {
    if (serialCount === 0) {
      setError("Enter at least one serial number.");
      return;
    }
    if (!form.laptopModelId) {
      setError("Select the laptop model.");
      return;
    }
    const incompleteSlot = findIncompleteSlot(form.slots);
    if (incompleteSlot) {
      setError(`${incompleteSlot.label} is marked as fitted but no component is selected.`);
      return;
    }

    setSaving(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch("/api/admin/inventory/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serials: form.serials,
          laptopModelId: form.laptopModelId,
          vendorId: form.vendorId,
          locationId: form.locationId,
          purchaseDate: form.purchaseDate,
          buyingPrice: form.buyingPrice,
          carryingPrice: form.carryingPrice,
          suggestedSellPrice: form.suggestedSellPrice,
          status: form.status,
          notes: form.notes,
          slots: toSlotPayload(form.slots),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to create inventory units.");
        return;
      }
      setRows(Array.isArray(payload?.rows) ? payload.rows : []);
      setForm(buildInitialForm());
      setShowIntake(false);
      setSuccessMessage(payload?.message || "Inventory units created successfully.");
    } catch {
      setError("Failed to create inventory units.");
    } finally {
      setSaving(false);
    }
  }

  async function handleBulkExpense() {
    setBulkSaving(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch("/api/admin/inventory/items/bulk-expense", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemIds: selectedIds, ...bulkExpense }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to apply bulk expense.");
        return;
      }
      setBulkExpense({ expenseTypeId: "", amount: "", splitMode: "per_unit", note: "" });
      setSuccessMessage(payload?.message || "Bulk expense applied successfully.");
      await loadPage(appliedFilters);
    } catch {
      setError("Failed to apply bulk expense.");
    } finally {
      setBulkSaving(false);
    }
  }

  const buyingPriceNumber = Number(form.buyingPrice || 0);

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Laptops Inventory</h1>
          <p className="mt-1 text-sm text-slate-600">
            Every physical laptop by serial number, with the components it arrived with and everything
            added to it since.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/inventory/part-stock"
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
          >
            Parts Stock
          </Link>
          <button
            type="button"
            onClick={() => setShowIntake((previous) => !previous)}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
          >
            {showIntake ? "Close Intake" : "+ Add Units"}
          </button>
        </div>
      </div>

      <Alert tone="error" onDismiss={() => setError("")}>
        {error}
      </Alert>
      <Alert tone="success" onDismiss={() => setSuccessMessage("")}>
        {successMessage}
      </Alert>

      {showIntake ? (
        <SectionCard
          title="Add Units to Inventory"
          description="One entry for a batch bought together: same model, same vendor, same condition. Every serial gets its own unit record."
        >
          <div className="grid gap-4">
            <div className="grid gap-3 lg:grid-cols-[1.1fr_1fr_1fr]">
              <Field
                label={`Serial numbers ${serialCount > 0 ? `(${serialCount} unit${serialCount > 1 ? "s" : ""})` : ""}`}
                hint="One per line, or comma separated"
              >
                <textarea
                  rows={4}
                  value={form.serials}
                  onChange={(event) => updateForm("serials", event.target.value)}
                  placeholder={"PF2XA1B9\nPF2XA1C0\nPF2XA1C1"}
                  className={inputClass}
                />
              </Field>
              <div className="grid content-start gap-3">
                <Field label="Laptop model">
                  <select
                    value={form.laptopModelId}
                    onChange={(event) => updateForm("laptopModelId", event.target.value)}
                    className={inputClass}
                  >
                    <option value="">Select model</option>
                    {laptopModels.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.label}
                      </option>
                    ))}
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
              </div>
              <div className="grid content-start gap-3">
                <Field label="Location" hint="Where these units are landing">
                  <select
                    value={form.locationId}
                    onChange={(event) => updateForm("locationId", event.target.value)}
                    className={inputClass}
                  >
                    <option value="">No location set</option>
                    {locations.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Purchase date">
                  <input
                    type="date"
                    value={form.purchaseDate}
                    onChange={(event) => updateForm("purchaseDate", event.target.value)}
                    className={inputClass}
                  />
                </Field>
                <Field label="Opening status" hint="Ready for Sale is reached through quality testing">
                  <select
                    value={form.status}
                    onChange={(event) => updateForm("status", event.target.value)}
                    className={inputClass}
                  >
                    {INVENTORY_INTAKE_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {INVENTORY_STATUS_LABELS[status] || status}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Buying price per unit">
                <input
                  type="number"
                  min="0"
                  value={form.buyingPrice}
                  onChange={(event) => updateForm("buyingPrice", event.target.value)}
                  placeholder="0"
                  className={inputClass}
                />
              </Field>
              <Field label="Carrying price per unit" hint="Freight, packing, handling">
                <input
                  type="number"
                  min="0"
                  value={form.carryingPrice}
                  onChange={(event) => updateForm("carryingPrice", event.target.value)}
                  placeholder="0"
                  className={inputClass}
                />
              </Field>
              <Field label="Target sell price" hint="Optional, used for the margin view">
                <input
                  type="number"
                  min="0"
                  value={form.suggestedSellPrice}
                  onChange={(event) => updateForm("suggestedSellPrice", event.target.value)}
                  placeholder="0"
                  className={inputClass}
                />
              </Field>
            </div>

            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Condition at intake
              </div>
              <p className="mb-3 text-xs text-slate-500">
                Set what this laptop physically has. Components marked here came with the purchase, so their
                value is already inside the buying price. Anything you fit later from parts stock is added on
                top of the cost.
              </p>
              <SlotConfigurator
                parts={parts}
                value={form.slots}
                onChange={(next) => updateForm("slots", next)}
              />
            </div>

            <Field label="Notes">
              <textarea
                rows={2}
                value={form.notes}
                onChange={(event) => updateForm("notes", event.target.value)}
                placeholder="Scratches, missing keys, anything worth remembering"
                className={inputClass}
              />
            </Field>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCreate}
                disabled={saving}
                className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {saving ? "Saving..." : `Create ${serialCount || 0} Unit(s)`}
              </button>
              <button
                type="button"
                onClick={() => setForm(buildInitialForm())}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
              >
                Reset
              </button>
              {serialCount > 0 && buyingPriceNumber > 0 ? (
                <span className="text-xs text-slate-500">
                  Total inventory value being added:{" "}
                  <span className="font-semibold text-slate-800">
                    {formatMoney(serialCount * (buyingPriceNumber + Number(form.carryingPrice || 0)))}
                  </span>
                </span>
              ) : null}
            </div>
          </div>
        </SectionCard>
      ) : null}

      <SectionCard
        title="Filters"
        actions={
          <>
            <button
              type="button"
              onClick={() => setAppliedFilters({ ...filters })}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              Apply
            </button>
            <button
              type="button"
              onClick={() => {
                setFilters(EMPTY_FILTERS);
                setAppliedFilters(EMPTY_FILTERS);
              }}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Clear
            </button>
          </>
        }
      >
        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Field label="Search" className="md:col-span-2 xl:col-span-1">
            <input
              value={filters.search}
              onChange={(event) => setFilters((prev) => ({ ...prev, search: event.target.value }))}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  setAppliedFilters({ ...filters });
                }
              }}
              placeholder="Serial or note"
              className={inputClass}
            />
          </Field>
          <Field label="Status">
            <select
              value={filters.status}
              onChange={(event) => setFilters((prev) => ({ ...prev, status: event.target.value }))}
              className={inputClass}
            >
              <option value="">All statuses</option>
              {INVENTORY_ITEM_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {INVENTORY_STATUS_LABELS[status] || status}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Model">
            <select
              value={filters.laptopModelId}
              onChange={(event) => setFilters((prev) => ({ ...prev, laptopModelId: event.target.value }))}
              className={inputClass}
            >
              <option value="">All models</option>
              {laptopModels.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Vendor">
            <select
              value={filters.vendorId}
              onChange={(event) => setFilters((prev) => ({ ...prev, vendorId: event.target.value }))}
              className={inputClass}
            >
              <option value="">All vendors</option>
              {vendors.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Location">
            <select
              value={filters.locationId}
              onChange={(event) => setFilters((prev) => ({ ...prev, locationId: event.target.value }))}
              className={inputClass}
            >
              <option value="">All locations</option>
              <option value="none">No location set</option>
              {locations.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="QC status">
            <select
              value={filters.qcStatus}
              onChange={(event) => setFilters((prev) => ({ ...prev, qcStatus: event.target.value }))}
              className={inputClass}
            >
              <option value="">Any QC status</option>
              {INVENTORY_QC_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {INVENTORY_QC_STATUS_LABELS[status] || status}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Assigned to">
            <select
              value={filters.assignedTo}
              onChange={(event) => setFilters((prev) => ({ ...prev, assignedTo: event.target.value }))}
              className={inputClass}
            >
              <option value="">Anyone</option>
              <option value="unassigned">Unassigned</option>
              {assignableUsers.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="External parts">
            <select
              value={filters.hasExternalParts}
              onChange={(event) =>
                setFilters((prev) => ({ ...prev, hasExternalParts: event.target.value }))
              }
              className={inputClass}
            >
              <option value="">Any</option>
              <option value="yes">Has external parts</option>
              <option value="no">No external parts</option>
            </select>
          </Field>
        </div>
      </SectionCard>

      {selectedIds.length > 0 ? (
        <SectionCard
          title={`Apply Expense to ${selectedIds.length} Selected Unit(s)`}
          description="Use this for a shared bill - a courier charge, a packing lot, a technician's day."
          className="border-amber-200 bg-amber-50/60"
        >
          <div className="grid gap-3 md:grid-cols-4">
            <Field label="Expense type">
              <select
                value={bulkExpense.expenseTypeId}
                onChange={(event) =>
                  setBulkExpense((prev) => ({ ...prev, expenseTypeId: event.target.value }))
                }
                className={inputClass}
              >
                <option value="">Select expense type</option>
                {expenseTypes.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.title}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Amount">
              <input
                type="number"
                min="0"
                value={bulkExpense.amount}
                onChange={(event) => setBulkExpense((prev) => ({ ...prev, amount: event.target.value }))}
                placeholder="0"
                className={inputClass}
              />
            </Field>
            <Field
              label="Amount is"
              hint={
                bulkExpense.splitMode === "total" && Number(bulkExpense.amount || 0) > 0
                  ? `${formatMoney(Number(bulkExpense.amount) / selectedIds.length, { withDecimals: true })} per unit`
                  : "Charged to every selected unit"
              }
            >
              <select
                value={bulkExpense.splitMode}
                onChange={(event) => setBulkExpense((prev) => ({ ...prev, splitMode: event.target.value }))}
                className={inputClass}
              >
                <option value="per_unit">Per unit</option>
                <option value="total">Total, split equally</option>
              </select>
            </Field>
            <Field label="Note">
              <input
                value={bulkExpense.note}
                onChange={(event) => setBulkExpense((prev) => ({ ...prev, note: event.target.value }))}
                placeholder="Optional"
                className={inputClass}
              />
            </Field>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleBulkExpense}
              disabled={bulkSaving}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {bulkSaving ? "Applying..." : "Apply Expense"}
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Clear Selection
            </button>
          </div>
        </SectionCard>
      ) : null}

      <SectionCard
        title="Unit Register"
        description={`${rows.length} unit(s) listed - total cost ${formatMoney(totals.finalCost)}, of which ${formatMoney(totals.partsCost)} is external parts.`}
      >
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-3 py-3 text-left">
                  <input
                    type="checkbox"
                    aria-label="Select all units"
                    checked={rows.length > 0 && selectedIds.length === rows.length}
                    onChange={toggleSelectAll}
                  />
                </th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">Serial / Model</th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">Configuration</th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">Location</th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">Vendor / Assigned</th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">Status / QC</th>
                <th className="px-3 py-3 text-right font-semibold text-slate-600">Cost</th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <EmptyRow colSpan={8}>Loading units...</EmptyRow>
              ) : rows.length === 0 ? (
                <EmptyRow colSpan={8}>
                  No units match this filter. Use <span className="font-semibold">+ Add Units</span> to record
                  a new purchase.
                </EmptyRow>
              ) : (
                rows.map((row) => (
                  <tr key={row.id} className={selectedIds.includes(row.id) ? "bg-amber-50/50" : ""}>
                    <td className="px-3 py-4 align-top">
                      <input
                        type="checkbox"
                        aria-label={`Select ${row.serialNumber}`}
                        checked={selectedIds.includes(row.id)}
                        onChange={() => toggleSelect(row.id)}
                      />
                    </td>
                    <td className="px-3 py-4 align-top">
                      <div className="font-semibold text-slate-900">{row.serialNumber}</div>
                      <div className="mt-0.5 text-xs text-slate-600">{row.laptopModelName || "-"}</div>
                      <div className="mt-0.5 text-[11px] text-slate-400">{formatDate(row.purchaseDate)}</div>
                    </td>
                    <td className="px-3 py-4 align-top">
                      <SlotSummaryCell summary={row.slotSummary} />
                    </td>
                    <td className="px-3 py-4 align-top">
                      {row.locationName ? (
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            row.locationType === "transit"
                              ? "border-amber-200 bg-amber-50 text-amber-800"
                              : "border-slate-200 bg-slate-50 text-slate-700"
                          }`}
                        >
                          {row.locationName}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">Not set</span>
                      )}
                    </td>
                    <td className="px-3 py-4 align-top">
                      <div className="text-slate-700">{row.vendorName || "Internal"}</div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {row.assignedTo?.name ? `Assigned: ${row.assignedTo.name}` : "Unassigned"}
                      </div>
                    </td>
                    <td className="px-3 py-4 align-top">
                      <StatusPill status={row.status} label={row.statusLabel} />
                      <div className="mt-1">
                        <QcPill qcStatus={row.qcStatus} label={row.qcStatusLabel} />
                      </div>
                    </td>
                    <td className="px-3 py-4 text-right align-top">
                      <div className="font-semibold text-slate-900">{formatMoney(row.finalCost)}</div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        Buy {formatMoney(row.buyingPrice)}
                        {row.partsCost > 0 ? ` + parts ${formatMoney(row.partsCost)}` : ""}
                        {row.totalExpense > 0 ? ` + exp ${formatMoney(row.totalExpense)}` : ""}
                      </div>
                    </td>
                    <td className="px-3 py-4 align-top">
                      <Link
                        href={`/inventory/items/${row.id}`}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {selectedRows.length > 0 ? (
        <p className="text-xs text-slate-500">
          Selected units cost {formatMoney(selectedRows.reduce((sum, row) => sum + Number(row.finalCost || 0), 0))}{" "}
          in total.
        </p>
      ) : null}
    </section>
  );
}
