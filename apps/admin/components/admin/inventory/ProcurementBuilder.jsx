"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  INVENTORY_CUSTOMER_TYPES,
  INVENTORY_CUSTOMER_TYPE_LABELS,
  INVENTORY_SALES_GST_PERCENT,
  INVENTORY_SELLABLE_STATUSES,
  INVENTORY_STATUS_LABELS,
} from "@/utils/inventoryConstants";
import { calculateLine, calculateProcurementTotals } from "@/utils/inventoryProcurement";
import { formatMoney } from "@/utils/inventoryFormat";
import { Field, SectionCard, inputClass } from "./InventoryUi";

function emptyCustomer() {
  return {
    name: "",
    type: "individual",
    companyName: "",
    mobile: "",
    email: "",
    gstNumber: "",
    deliveryAddress: "",
    billingAddress: "",
  };
}

/** One product line being edited, with the maths for it recomputed as you type. */
function LineCard({ line, index, warrantyPlans, onChange, onRemove }) {
  const computed = calculateLine(line);
  const overQuoted = line.availableAtCreation > 0 && computed.quantity > line.availableAtCreation;

  function set(patch) {
    onChange(index, { ...line, ...patch });
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-sm font-semibold text-slate-900">
            {index + 1}. {line.modelName}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            RAM {line.ram || "-"} &middot; Storage {line.storage || "-"}
            {line.availableAtCreation > 0 ? ` · ${line.availableAtCreation} in stock` : ""}
          </div>
        </div>
        <button
          type="button"
          onClick={() => onRemove(index)}
          className="rounded-lg border border-rose-300 px-2.5 py-1 text-xs font-semibold text-rose-700"
        >
          Remove
        </button>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-4">
        <Field
          label="Quantity"
          hint={overQuoted ? `Only ${line.availableAtCreation} in stock right now` : ""}
        >
          <input
            type="number"
            min="1"
            value={line.quantity}
            onChange={(event) => set({ quantity: event.target.value })}
            className={`${inputClass} ${overQuoted ? "border-amber-400" : ""}`}
          />
        </Field>
        <Field label="Unit sale price">
          <input
            type="number"
            min="0"
            value={line.unitPrice}
            onChange={(event) => set({ unitPrice: event.target.value })}
            placeholder="0"
            className={inputClass}
          />
        </Field>
        <Field label="Discount type">
          <select
            value={line.discountType}
            onChange={(event) => set({ discountType: event.target.value })}
            className={inputClass}
          >
            <option value="amount">Amount (INR)</option>
            <option value="percent">Percent (%)</option>
          </select>
        </Field>
        <Field label="Discount value">
          <input
            type="number"
            min="0"
            value={line.discountValue}
            onChange={(event) => set({ discountValue: event.target.value })}
            placeholder="0"
            className={inputClass}
          />
        </Field>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <Field label="Warranty">
          <select
            value={line.warrantyPlanId}
            onChange={(event) => set({ warrantyPlanId: event.target.value })}
            className={inputClass}
          >
            <option value="">No warranty selected</option>
            {warrantyPlans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.title}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Line note">
          <input
            value={line.notes}
            onChange={(event) => set({ notes: event.target.value })}
            placeholder="Optional"
            className={inputClass}
          />
        </Field>
      </div>

      {line.warrantyPlanId ? (
        <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
          {warrantyPlans.find((plan) => plan.id === line.warrantyPlanId)?.description || ""}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-3 text-xs text-slate-600">
          {[
            { key: "includesCharger", label: "Charger" },
            { key: "includesBag", label: "Bag" },
            { key: "includesMouse", label: "Mouse" },
          ].map((option) => (
            <label key={option.key} className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={Boolean(line[option.key])}
                onChange={(event) => set({ [option.key]: event.target.checked })}
              />
              {option.label}
            </label>
          ))}
        </div>
        <div className="text-right text-sm">
          {computed.lineDiscount > 0 ? (
            <div className="text-xs text-slate-500">
              {formatMoney(computed.gross)} &minus; {formatMoney(computed.lineDiscount)}
            </div>
          ) : null}
          <div className="font-semibold text-slate-900">{formatMoney(computed.lineTotal)}</div>
        </div>
      </div>
    </div>
  );
}

/**
 * Builds a procurement: who it is for, what stock it covers, and what it comes to.
 * The stock picker reads live inventory grouped by model and configuration, so the
 * team quotes against machines that actually exist.
 */
export default function ProcurementBuilder({
  laptopModels,
  locations,
  warrantyPlans,
  onCreated,
  onError,
}) {
  const [customer, setCustomer] = useState(emptyCustomer);
  const [withGst, setWithGst] = useState(false);
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState([]);
  const [saving, setSaving] = useState(false);

  const [stockFilters, setStockFilters] = useState({
    search: "",
    status: "",
    laptopModelId: "",
    locationId: "",
  });
  const [stockGroups, setStockGroups] = useState([]);
  const [loadingStock, setLoadingStock] = useState(false);

  const loadStock = useCallback(async (filters) => {
    setLoadingStock(true);
    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => {
        if (value) {
          params.set(key, value);
        }
      });
      const query = params.toString();
      const response = await fetch(
        `/api/admin/inventory/available-stock${query ? `?${query}` : ""}`,
        { cache: "no-store" },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        onError?.(payload?.message || "Failed to load available stock.");
        return;
      }
      setStockGroups(Array.isArray(payload?.groups) ? payload.groups : []);
    } catch {
      onError?.("Failed to load available stock.");
    } finally {
      setLoadingStock(false);
    }
  }, [onError]);

  useEffect(() => {
    void loadStock(stockFilters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stockFilters.status, stockFilters.laptopModelId, stockFilters.locationId, loadStock]);

  const totals = useMemo(() => calculateProcurementTotals(lines, withGst), [lines, withGst]);

  const visibleGroups = useMemo(() => {
    const term = stockFilters.search.trim().toLowerCase();
    if (!term) {
      return stockGroups;
    }
    return stockGroups.filter(
      (group) =>
        group.modelName.toLowerCase().includes(term) ||
        group.ram.toLowerCase().includes(term) ||
        group.storage.toLowerCase().includes(term),
    );
  }, [stockGroups, stockFilters.search]);

  function addLine(group) {
    setLines((previous) => [
      ...previous,
      {
        key: `${group.key}-${Date.now()}`,
        laptopModelId: group.laptopModelId,
        modelName: group.modelName,
        ram: group.ram,
        storage: group.storage,
        quantity: 1,
        unitPrice: "",
        discountType: "amount",
        discountValue: "",
        warrantyPlanId: warrantyPlans[0]?.id || "",
        includesBag: false,
        includesCharger: true,
        includesMouse: false,
        notes: "",
        availableAtCreation: group.available,
      },
    ]);
  }

  function updateLine(index, next) {
    setLines((previous) => previous.map((row, rowIndex) => (rowIndex === index ? next : row)));
  }

  function removeLine(index) {
    setLines((previous) => previous.filter((_, rowIndex) => rowIndex !== index));
  }

  function resetAll() {
    setCustomer(emptyCustomer());
    setWithGst(false);
    setNotes("");
    setLines([]);
  }

  async function handleSubmit() {
    if (!customer.name.trim()) {
      onError?.("Customer name is required.");
      return;
    }
    if (customer.type === "corporate" && !customer.companyName.trim()) {
      onError?.("Company name is required for a corporate customer.");
      return;
    }
    if (lines.length === 0) {
      onError?.("Add at least one laptop to the procurement.");
      return;
    }

    setSaving(true);
    onError?.("");
    try {
      const response = await fetch("/api/admin/inventory/procurements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customer, withGst, notes, lines }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        onError?.(payload?.message || "Failed to create the procurement.");
        return;
      }
      resetAll();
      onCreated?.(payload);
    } catch {
      onError?.("Failed to create the procurement.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <SectionCard title="Customer" description="Who this procurement is for.">
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Customer type">
            <select
              value={customer.type}
              onChange={(event) => setCustomer((prev) => ({ ...prev, type: event.target.value }))}
              className={inputClass}
            >
              {INVENTORY_CUSTOMER_TYPES.map((type) => (
                <option key={type} value={type}>
                  {INVENTORY_CUSTOMER_TYPE_LABELS[type]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Customer name">
            <input
              value={customer.name}
              onChange={(event) => setCustomer((prev) => ({ ...prev, name: event.target.value }))}
              placeholder="Contact person"
              className={inputClass}
            />
          </Field>
          <Field
            label="Company name"
            hint={customer.type === "corporate" ? "Required for corporate" : "Optional"}
          >
            <input
              value={customer.companyName}
              onChange={(event) => setCustomer((prev) => ({ ...prev, companyName: event.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label="Mobile">
            <input
              value={customer.mobile}
              onChange={(event) => setCustomer((prev) => ({ ...prev, mobile: event.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label="Email">
            <input
              value={customer.email}
              onChange={(event) => setCustomer((prev) => ({ ...prev, email: event.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label="GST number" hint={withGst ? "Shown on the WhatsApp message" : "Optional"}>
            <input
              value={customer.gstNumber}
              onChange={(event) => setCustomer((prev) => ({ ...prev, gstNumber: event.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label="Delivery address" className="md:col-span-3">
            <textarea
              rows={2}
              value={customer.deliveryAddress}
              onChange={(event) =>
                setCustomer((prev) => ({ ...prev, deliveryAddress: event.target.value }))
              }
              className={inputClass}
            />
          </Field>
          <Field label="Billing address" className="md:col-span-3" hint="Leave blank to reuse delivery address">
            <textarea
              rows={2}
              value={customer.billingAddress}
              onChange={(event) =>
                setCustomer((prev) => ({ ...prev, billingAddress: event.target.value }))
              }
              className={inputClass}
            />
          </Field>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Billing</span>
          <div className="inline-flex overflow-hidden rounded-lg border border-slate-300 bg-white">
            <button
              type="button"
              onClick={() => setWithGst(false)}
              className={`px-3 py-1.5 text-xs font-semibold ${
                withGst ? "bg-white text-slate-600" : "bg-slate-900 text-white"
              }`}
            >
              Without GST
            </button>
            <button
              type="button"
              onClick={() => setWithGst(true)}
              className={`px-3 py-1.5 text-xs font-semibold ${
                withGst ? "bg-slate-900 text-white" : "bg-white text-slate-600"
              }`}
            >
              With GST
            </button>
          </div>
          <span className="text-xs text-slate-500">
            {withGst
              ? `${INVENTORY_SALES_GST_PERCENT}% GST is added on top of the discounted amount.`
              : "No GST is added to the quoted amount."}
          </span>
        </div>
      </SectionCard>

      <SectionCard
        title="Add Laptops from Stock"
        description="Live availability grouped by model and configuration. Sold units are excluded."
      >
        <div className="grid gap-3 md:grid-cols-4">
          <Field label="Search">
            <input
              value={stockFilters.search}
              onChange={(event) => setStockFilters((prev) => ({ ...prev, search: event.target.value }))}
              placeholder="Model, RAM, storage"
              className={inputClass}
            />
          </Field>
          <Field label="Model">
            <select
              value={stockFilters.laptopModelId}
              onChange={(event) =>
                setStockFilters((prev) => ({ ...prev, laptopModelId: event.target.value }))
              }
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
          <Field label="Status">
            <select
              value={stockFilters.status}
              onChange={(event) => setStockFilters((prev) => ({ ...prev, status: event.target.value }))}
              className={inputClass}
            >
              <option value="">All sellable statuses</option>
              {INVENTORY_SELLABLE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {INVENTORY_STATUS_LABELS[status] || status}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Location">
            <select
              value={stockFilters.locationId}
              onChange={(event) =>
                setStockFilters((prev) => ({ ...prev, locationId: event.target.value }))
              }
              className={inputClass}
            >
              <option value="">All locations</option>
              {locations.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="mt-4 max-h-80 overflow-y-auto rounded-xl border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="sticky top-0 bg-slate-50">
              <tr>
                <th className="px-3 py-2 text-left font-semibold text-slate-600">Model / Config</th>
                <th className="px-3 py-2 text-left font-semibold text-slate-600">Where</th>
                <th className="px-3 py-2 text-right font-semibold text-slate-600">Available</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingStock ? (
                <tr>
                  <td className="px-3 py-6 text-center text-slate-500" colSpan={4}>
                    Loading stock...
                  </td>
                </tr>
              ) : visibleGroups.length === 0 ? (
                <tr>
                  <td className="px-3 py-6 text-center text-slate-500" colSpan={4}>
                    No stock matches this filter.
                  </td>
                </tr>
              ) : (
                visibleGroups.map((group) => (
                  <tr key={group.key}>
                    <td className="px-3 py-3">
                      <div className="font-medium text-slate-900">{group.modelName}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        RAM {group.ram} &middot; Storage {group.storage}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">{group.statusSummary}</div>
                    </td>
                    <td className="px-3 py-3 text-[11px] text-slate-500">{group.locationSummary}</td>
                    <td className="px-3 py-3 text-right font-semibold text-slate-900">
                      {group.available}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => addLine(group)}
                        className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        Add
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard
        title={`Procurement Lines (${lines.length})`}
        description="Set the sale price, discount and warranty for each laptop."
      >
        {lines.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">
            Nothing added yet. Pick laptops from the stock list above.
          </div>
        ) : (
          <div className="space-y-3">
            {lines.map((line, index) => (
              <LineCard
                key={line.key}
                line={line}
                index={index}
                warrantyPlans={warrantyPlans}
                onChange={updateLine}
                onRemove={removeLine}
              />
            ))}
          </div>
        )}

        <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_320px]">
          <Field label="Procurement note">
            <textarea
              rows={3}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Anything the customer should see on the message"
              className={inputClass}
            />
          </Field>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex justify-between py-1 text-sm">
              <span className="text-slate-600">Sub total</span>
              <span className="font-medium text-slate-900">{formatMoney(totals.subTotal)}</span>
            </div>
            {totals.totalDiscount > 0 ? (
              <div className="flex justify-between py-1 text-sm">
                <span className="text-emerald-700">Discount</span>
                <span className="font-medium text-emerald-700">
                  -{formatMoney(totals.totalDiscount)}
                </span>
              </div>
            ) : null}
            {withGst ? (
              <div className="flex justify-between py-1 text-sm">
                <span className="text-slate-600">GST ({totals.gstPercent}%)</span>
                <span className="font-medium text-slate-900">{formatMoney(totals.gstAmount)}</span>
              </div>
            ) : null}
            <div className="mt-2 flex items-baseline justify-between rounded-lg bg-slate-900 px-3 py-2 text-white">
              <span className="text-sm">Final payable</span>
              <span className="text-lg font-semibold">{formatMoney(totals.grandTotal)}</span>
            </div>
            <div className="mt-2 text-center text-[11px] text-slate-500">
              {totals.totalQuantity} unit(s)
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving || lines.length === 0}
            className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {saving ? "Creating..." : "Create Procurement"}
          </button>
          <button
            type="button"
            onClick={resetAll}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
          >
            Reset
          </button>
        </div>
      </SectionCard>
    </div>
  );
}
