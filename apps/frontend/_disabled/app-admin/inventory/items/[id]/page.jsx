"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { INVENTORY_SLOT_FIELDS, INVENTORY_STATUS_LABELS } from "@/utils/inventoryConstants";

function formatMoney(value) {
  const amount = Number(value || 0);
  return amount.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  });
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

const EMPTY_GENERAL_FORM = {
  laptopModelId: "",
  vendorId: "",
  purchaseDate: "",
  buyingPrice: 0,
  carryingPrice: 0,
  suggestedSellPrice: 0,
  status: "intake",
  notes: "",
};

export default function InventoryItemDetailPage() {
  const params = useParams();
  const itemId = String(params?.id || "");
  const [loading, setLoading] = useState(true);
  const [savingGeneral, setSavingGeneral] = useState(false);
  const [savingExpense, setSavingExpense] = useState(false);
  const [savingSlot, setSavingSlot] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [item, setItem] = useState(null);
  const [activities, setActivities] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [laptopModels, setLaptopModels] = useState([]);
  const [expenseTypes, setExpenseTypes] = useState([]);
  const [partStock, setPartStock] = useState([]);
  const [generalForm, setGeneralForm] = useState(EMPTY_GENERAL_FORM);
  const [expenseForm, setExpenseForm] = useState({ expenseTypeId: "", amount: "", note: "" });
  const [slotForm, setSlotForm] = useState({
    slotKey: "ramSlot1",
    action: "install",
    stockId: "",
    recoveryValue: "",
  });

  const loadPage = useCallback(async () => {
    if (!itemId) {
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/inventory/items/${itemId}`, {
        method: "GET",
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to load inventory item.");
        return;
      }

      setItem(payload?.item || null);
      setActivities(Array.isArray(payload?.activities) ? payload.activities : []);
      setVendors(Array.isArray(payload?.vendors) ? payload.vendors.filter((row) => row.isActive) : []);
      setLaptopModels(
        Array.isArray(payload?.laptopModels)
          ? payload.laptopModels.filter((row) => row.isActive)
          : [],
      );
      setExpenseTypes(
        Array.isArray(payload?.expenseTypes)
          ? payload.expenseTypes.filter((row) => row.isActive)
          : [],
      );
      setPartStock(Array.isArray(payload?.partStock) ? payload.partStock : []);

      const currentItem = payload?.item || {};
      setGeneralForm({
        laptopModelId: currentItem.laptopModelId || "",
        vendorId: currentItem.vendorId || "",
        purchaseDate: currentItem.purchaseDate ? currentItem.purchaseDate.slice(0, 10) : "",
        buyingPrice: currentItem.buyingPrice || 0,
        carryingPrice: currentItem.carryingPrice || 0,
        suggestedSellPrice: currentItem.suggestedSellPrice || 0,
        status: currentItem.status || "intake",
        notes: currentItem.notes || "",
      });
    } catch {
      setError("Failed to load inventory item.");
    } finally {
      setLoading(false);
    }
  }, [itemId]);

  useEffect(() => {
    void loadPage();
  }, [loadPage]);

  const filteredStock = useMemo(() => {
    const slot = INVENTORY_SLOT_FIELDS.find((entry) => entry.key === slotForm.slotKey);
    const slotType = slot?.type || "";
    return partStock.filter((row) => row.partType === slotType && row.quantityAvailable > 0);
  }, [partStock, slotForm.slotKey]);

  function pickSlot(slotKey) {
    setSlotForm((previous) => ({ ...previous, slotKey }));
  }

  async function handleSaveGeneral() {
    setSavingGeneral(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch(`/api/admin/inventory/items/${itemId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(generalForm),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to update inventory unit.");
        return;
      }
      setSuccessMessage(payload?.message || "Inventory unit updated successfully.");
      await loadPage();
    } catch {
      setError("Failed to update inventory unit.");
    } finally {
      setSavingGeneral(false);
    }
  }

  async function handleAddExpense() {
    setSavingExpense(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch(`/api/admin/inventory/items/${itemId}/expenses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(expenseForm),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to add expense.");
        return;
      }
      setExpenseForm({ expenseTypeId: "", amount: "", note: "" });
      setSuccessMessage(payload?.message || "Expense added successfully.");
      await loadPage();
    } catch {
      setError("Failed to add expense.");
    } finally {
      setSavingExpense(false);
    }
  }

  async function handleSlotAction() {
    setSavingSlot(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch(`/api/admin/inventory/items/${itemId}/parts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(slotForm),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to update slot.");
        return;
      }
      setSuccessMessage(payload?.message || "Slot updated successfully.");
      setSlotForm((previous) => ({ ...previous, stockId: "", recoveryValue: "" }));
      await loadPage();
    } catch {
      setError("Failed to update slot.");
    } finally {
      setSavingSlot(false);
    }
  }

  if (!itemId) {
    return (
      <section className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
        Inventory item id is missing.
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <Link href="/admin/inventory/items" className="text-sm font-medium text-slate-600 underline">
            Back to Laptop Units
          </Link>
          <h1 className="mt-2 text-2xl font-semibold text-slate-900">
            {loading ? "Loading..." : item?.serialNumber || "Inventory Unit"}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Unit workbench for slot swaps, refurb expense, and cost visibility.
          </p>
        </div>
        {item ? (
          <div className="rounded-2xl bg-slate-900 px-5 py-3 text-white">
            <div className="text-xs uppercase tracking-wide text-slate-300">Current Status</div>
            <div className="mt-1 text-lg font-semibold">
              {item.statusLabel || INVENTORY_STATUS_LABELS[item.status] || item.status}
            </div>
          </div>
        ) : null}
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

      {item ? (
        <>
          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="text-xs uppercase tracking-wide text-slate-500">Buying Price</div>
              <div className="mt-2 text-2xl font-semibold text-slate-900">{formatMoney(item.buyingPrice)}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="text-xs uppercase tracking-wide text-slate-500">Refurb Expense</div>
              <div className="mt-2 text-2xl font-semibold text-slate-900">{formatMoney(item.totalExpense)}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="text-xs uppercase tracking-wide text-slate-500">Final Cost</div>
              <div className="mt-2 text-2xl font-semibold text-slate-900">{formatMoney(item.finalCost)}</div>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 shadow-sm">
              <div className="text-xs uppercase tracking-wide text-slate-500">Suggested Sell Price</div>
              <div className="mt-2 text-2xl font-semibold text-slate-900">
                {formatMoney(item.suggestedSellPrice)}
              </div>
            </div>
          </section>

          <section className="grid gap-5 xl:grid-cols-[0.95fr_1.05fr]">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-900">General Details</h2>
              <div className="mt-4 grid gap-3">
                <select
                  value={generalForm.laptopModelId}
                  onChange={(event) =>
                    setGeneralForm((previous) => ({ ...previous, laptopModelId: event.target.value }))
                  }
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
                  value={generalForm.vendorId}
                  onChange={(event) =>
                    setGeneralForm((previous) => ({ ...previous, vendorId: event.target.value }))
                  }
                  className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                >
                  <option value="">Internal / no vendor</option>
                  {vendors.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name}
                    </option>
                  ))}
                </select>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="date"
                    value={generalForm.purchaseDate}
                    onChange={(event) =>
                      setGeneralForm((previous) => ({ ...previous, purchaseDate: event.target.value }))
                    }
                    className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                  />
                  <select
                    value={generalForm.status}
                    onChange={(event) =>
                      setGeneralForm((previous) => ({ ...previous, status: event.target.value }))
                    }
                    className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                  >
                    {Object.entries(INVENTORY_STATUS_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <input
                    type="number"
                    min="0"
                    value={generalForm.buyingPrice}
                    onChange={(event) =>
                      setGeneralForm((previous) => ({ ...previous, buyingPrice: event.target.value }))
                    }
                    placeholder="Buying price"
                    className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                  />
                  <input
                    type="number"
                    min="0"
                    value={generalForm.carryingPrice}
                    onChange={(event) =>
                      setGeneralForm((previous) => ({ ...previous, carryingPrice: event.target.value }))
                    }
                    placeholder="Carrying price"
                    className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                  />
                  <input
                    type="number"
                    min="0"
                    value={generalForm.suggestedSellPrice}
                    onChange={(event) =>
                      setGeneralForm((previous) => ({
                        ...previous,
                        suggestedSellPrice: event.target.value,
                      }))
                    }
                    placeholder="Suggested sell price"
                    className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                  />
                </div>
                <textarea
                  rows={4}
                  value={generalForm.notes}
                  onChange={(event) =>
                    setGeneralForm((previous) => ({ ...previous, notes: event.target.value }))
                  }
                  placeholder="Notes"
                  className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                />
                <button
                  type="button"
                  onClick={handleSaveGeneral}
                  disabled={savingGeneral}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {savingGeneral ? "Saving..." : "Save Details"}
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-900">Add Refurb Expense</h2>
              <div className="mt-4 grid gap-3">
                <select
                  value={expenseForm.expenseTypeId}
                  onChange={(event) =>
                    setExpenseForm((previous) => ({ ...previous, expenseTypeId: event.target.value }))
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
                  value={expenseForm.amount}
                  onChange={(event) =>
                    setExpenseForm((previous) => ({ ...previous, amount: event.target.value }))
                  }
                  placeholder="Amount"
                  className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                />
                <textarea
                  rows={3}
                  value={expenseForm.note}
                  onChange={(event) =>
                    setExpenseForm((previous) => ({ ...previous, note: event.target.value }))
                  }
                  placeholder="Expense note"
                  className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                />
                <button
                  type="button"
                  onClick={handleAddExpense}
                  disabled={savingExpense}
                  className="rounded-lg bg-[#ead585] px-4 py-2 text-sm font-semibold text-slate-900 disabled:opacity-60"
                >
                  {savingExpense ? "Saving..." : "Add Expense"}
                </button>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Slot Workbench</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Install parts from tracked stock or recover removed parts back into stock.
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                Purchase: {formatDateTime(item.purchaseDate)}
              </div>
            </div>

            <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {INVENTORY_SLOT_FIELDS.map((slot) => {
                const current = item.slots?.[slot.key];
                return (
                  <button
                    key={slot.key}
                    type="button"
                    onClick={() => pickSlot(slot.key)}
                    className={`rounded-2xl border p-4 text-left shadow-sm transition ${
                      slotForm.slotKey === slot.key
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-900"
                    }`}
                  >
                    <div className="text-xs font-semibold uppercase tracking-wide opacity-80">
                      {slot.label}
                    </div>
                    <div className="mt-3 text-base font-semibold">
                      {current?.partName || "Empty"}
                    </div>
                    <div className="mt-1 text-xs opacity-80">
                      {current?.partId ? `Unit cost ${formatMoney(current.unitCost)}` : "Select to manage this slot"}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 grid gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 lg:grid-cols-[0.75fr_1.25fr]">
              <div className="space-y-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900">Selected Slot</div>
                  <div className="mt-1 text-sm text-slate-600">
                    {
                      INVENTORY_SLOT_FIELDS.find((slot) => slot.key === slotForm.slotKey)?.label
                    }
                  </div>
                </div>
                <select
                  value={slotForm.action}
                  onChange={(event) =>
                    setSlotForm((previous) => ({
                      ...previous,
                      action: event.target.value,
                      stockId: "",
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                >
                  <option value="install">Install from stock</option>
                  <option value="remove">Remove and recover</option>
                </select>
              </div>

              <div className="space-y-3">
                {slotForm.action === "install" ? (
                  <>
                    <select
                      value={slotForm.stockId}
                      onChange={(event) =>
                        setSlotForm((previous) => ({ ...previous, stockId: event.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                    >
                      <option value="">Select stock batch</option>
                      {filteredStock.map((row) => (
                        <option key={row.id} value={row.id}>
                          {row.partName} • {row.vendorName || "Internal"} • {row.quantityAvailable} left • {formatMoney(row.unitCost)}
                        </option>
                      ))}
                    </select>
                    <div className="text-xs text-slate-500">
                      Installing from stock will reduce available quantity and add the component cost into unit expense.
                    </div>
                  </>
                ) : (
                  <>
                    <input
                      type="number"
                      min="0"
                      value={slotForm.recoveryValue}
                      onChange={(event) =>
                        setSlotForm((previous) => ({
                          ...previous,
                          recoveryValue: event.target.value,
                        }))
                      }
                      placeholder="Recovery value"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                    />
                    <div className="text-xs text-slate-500">
                      If this part originally came from tracked stock it will return there. Otherwise a recovered internal stock batch will be created.
                    </div>
                  </>
                )}
                <button
                  type="button"
                  onClick={handleSlotAction}
                  disabled={savingSlot}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {savingSlot ? "Saving..." : slotForm.action === "install" ? "Install Part" : "Remove Part"}
                </button>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">Activity Timeline</h2>
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-3 py-3 text-left font-semibold text-slate-600">Action</th>
                    <th className="px-3 py-3 text-left font-semibold text-slate-600">Amount</th>
                    <th className="px-3 py-3 text-left font-semibold text-slate-600">By</th>
                    <th className="px-3 py-3 text-left font-semibold text-slate-600">When</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activities.length === 0 ? (
                    <tr>
                      <td className="px-3 py-4 text-slate-500" colSpan={4}>
                        No activity recorded yet.
                      </td>
                    </tr>
                  ) : (
                    activities.map((activity) => (
                      <tr key={activity.id}>
                        <td className="px-3 py-4">
                          <div className="font-medium text-slate-900">{activity.title || activity.type}</div>
                          <div className="mt-1 text-xs text-slate-500">{activity.description || "-"}</div>
                        </td>
                        <td className="px-3 py-4 text-slate-700">
                          {activity.amount ? formatMoney(activity.amount) : "-"}
                        </td>
                        <td className="px-3 py-4 text-slate-700">{activity.actor?.name || "-"}</td>
                        <td className="px-3 py-4 text-slate-500">{formatDateTime(activity.createdAt)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : loading ? (
        <section className="rounded-2xl border border-slate-200 bg-white px-4 py-6 text-sm text-slate-500">
          Loading inventory unit...
        </section>
      ) : null}
    </section>
  );
}
