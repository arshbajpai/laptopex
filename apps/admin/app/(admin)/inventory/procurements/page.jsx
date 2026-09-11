"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import ProcurementBuilder from "@/components/admin/inventory/ProcurementBuilder";
import {
  Alert,
  EmptyRow,
  Field,
  SectionCard,
  inputClass,
} from "@/components/admin/inventory/InventoryUi";
import { formatDateTime, formatMoney } from "@/utils/inventoryFormat";

export default function InventoryProcurementsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [rows, setRows] = useState([]);
  const [masters, setMasters] = useState({ laptopModels: [], locations: [], warrantyPlans: [] });
  const [showBuilder, setShowBuilder] = useState(false);
  const [filters, setFilters] = useState({ search: "", gstType: "" });
  const [applied, setApplied] = useState({ search: "", gstType: "" });

  const loadPage = useCallback(async (currentFilters) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      Object.entries(currentFilters).forEach(([key, value]) => {
        if (value) {
          params.set(key, value);
        }
      });
      const query = params.toString();

      const [listResponse, mastersResponse] = await Promise.all([
        fetch(`/api/admin/inventory/procurements${query ? `?${query}` : ""}`, { cache: "no-store" }),
        fetch("/api/admin/inventory/masters", { cache: "no-store" }),
      ]);
      const listPayload = await listResponse.json().catch(() => ({}));
      const mastersPayload = await mastersResponse.json().catch(() => ({}));

      if (!listResponse.ok || !listPayload?.success) {
        setError(listPayload?.message || "Failed to load procurements.");
        return;
      }

      const activeOnly = (list) => (Array.isArray(list) ? list.filter((row) => row.isActive) : []);
      setRows(Array.isArray(listPayload?.rows) ? listPayload.rows : []);
      setMasters({
        laptopModels: activeOnly(mastersPayload?.laptopModels),
        locations: activeOnly(mastersPayload?.locations),
        warrantyPlans: activeOnly(mastersPayload?.warrantyPlans),
      });
    } catch {
      setError("Failed to load procurements.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPage(applied);
  }, [applied, loadPage]);

  const totals = useMemo(
    () =>
      rows.reduce(
        (accumulator, row) => ({
          value: accumulator.value + Number(row.grandTotal || 0),
          units: accumulator.units + Number(row.totalQuantity || 0),
        }),
        { value: 0, units: 0 },
      ),
    [rows],
  );

  async function handleCreated(payload) {
    setSuccessMessage(payload?.message || "Procurement created.");
    setShowBuilder(false);
    await loadPage(applied);
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Order Create</h1>
          <p className="mt-1 text-sm text-slate-600">
            Build a procurement against current stock and share it with the customer on WhatsApp.
            Nothing here reserves inventory - it is a proposal, not a commitment.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowBuilder((previous) => !previous)}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
        >
          {showBuilder ? "Close Builder" : "+ Create Procurement"}
        </button>
      </div>

      <Alert tone="error" onDismiss={() => setError("")}>
        {error}
      </Alert>
      <Alert tone="success" onDismiss={() => setSuccessMessage("")}>
        {successMessage}
      </Alert>

      {showBuilder ? (
        <ProcurementBuilder
          laptopModels={masters.laptopModels}
          locations={masters.locations}
          warrantyPlans={masters.warrantyPlans}
          onCreated={handleCreated}
          onError={setError}
        />
      ) : null}

      <SectionCard
        title="Procurement Register"
        description={`${rows.length} procurement(s) - ${totals.units} unit(s) quoted, ${formatMoney(totals.value)} total value.`}
        actions={
          <div className="flex flex-wrap items-end gap-2">
            <Field label="Search">
              <input
                value={filters.search}
                onChange={(event) => setFilters((prev) => ({ ...prev, search: event.target.value }))}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    setApplied({ ...filters });
                  }
                }}
                placeholder="Number, customer, mobile"
                className={inputClass}
              />
            </Field>
            <Field label="Bill type">
              <select
                value={filters.gstType}
                onChange={(event) => setFilters((prev) => ({ ...prev, gstType: event.target.value }))}
                className={inputClass}
              >
                <option value="">All</option>
                <option value="gst">With GST</option>
                <option value="non_gst">Without GST</option>
              </select>
            </Field>
            <button
              type="button"
              onClick={() => setApplied({ ...filters })}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              Apply
            </button>
            <button
              type="button"
              onClick={() => {
                setFilters({ search: "", gstType: "" });
                setApplied({ search: "", gstType: "" });
              }}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Clear
            </button>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">Procurement</th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">Customer</th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">Items</th>
                <th className="px-3 py-3 text-right font-semibold text-slate-600">Total</th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <EmptyRow colSpan={5}>Loading procurements...</EmptyRow>
              ) : rows.length === 0 ? (
                <EmptyRow colSpan={5}>
                  No procurements yet. Use <span className="font-semibold">+ Create Procurement</span> to
                  build one.
                </EmptyRow>
              ) : (
                rows.map((row) => (
                  <tr key={row.id}>
                    <td className="px-3 py-4 align-top">
                      <div className="font-semibold text-slate-900">{row.procurementNumber}</div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {formatDateTime(row.createdAt)}
                      </div>
                      <div className="mt-1">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            row.withGst
                              ? "border-teal-200 bg-teal-50 text-teal-800"
                              : "border-slate-200 bg-slate-50 text-slate-500"
                          }`}
                        >
                          {row.withGst ? `With GST ${row.gstPercent}%` : "Without GST"}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-4 align-top">
                      <div className="font-medium text-slate-900">
                        {row.customer?.type === "corporate" && row.customer?.companyName
                          ? row.customer.companyName
                          : row.customer?.name}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {row.customer?.typeLabel}
                        {row.customer?.mobile ? ` · ${row.customer.mobile}` : ""}
                      </div>
                    </td>
                    <td className="px-3 py-4 align-top">
                      <div className="text-slate-700">{row.totalQuantity} unit(s)</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {row.lines
                          .slice(0, 2)
                          .map((line) => `${line.modelName} x${line.quantity}`)
                          .join(", ")}
                        {row.lines.length > 2 ? ` +${row.lines.length - 2} more` : ""}
                      </div>
                    </td>
                    <td className="px-3 py-4 text-right align-top">
                      <div className="font-semibold text-slate-900">{formatMoney(row.grandTotal)}</div>
                      {row.totalDiscount > 0 ? (
                        <div className="mt-0.5 text-[11px] text-emerald-700">
                          -{formatMoney(row.totalDiscount)} discount
                        </div>
                      ) : null}
                    </td>
                    <td className="px-3 py-4 align-top">
                      <Link
                        href={`/inventory/procurements/${row.id}`}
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
    </section>
  );
}
