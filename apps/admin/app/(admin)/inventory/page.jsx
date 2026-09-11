"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Alert, EmptyRow, SectionCard, StatCard } from "@/components/admin/inventory/InventoryUi";
import { formatDateTime, formatMoney } from "@/utils/inventoryFormat";

const EMPTY_STATE = {
  counts: {
    totalUnits: 0,
    inStockUnits: 0,
    intakeUnits: 0,
    readyUnits: 0,
    refurbishingUnits: 0,
    reservedUnits: 0,
    soldUnits: 0,
    issueUnits: 0,
  },
  costSummary: {
    totalBuyingPrice: 0,
    totalPartsCost: 0,
    totalExpense: 0,
    totalFinalCost: 0,
    totalSuggestedSellPrice: 0,
  },
  partsSummary: { totalAvailableUnits: 0, totalAvailableValue: 0 },
  recentActivities: [],
  lowStock: [],
  lowStockThreshold: 3,
};

export default function InventoryDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState(EMPTY_STATE);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/inventory/dashboard", { method: "GET", cache: "no-store" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to load inventory dashboard.");
        return;
      }
      setData({
        counts: payload.counts || EMPTY_STATE.counts,
        costSummary: payload.costSummary || EMPTY_STATE.costSummary,
        partsSummary: payload.partsSummary || EMPTY_STATE.partsSummary,
        recentActivities: Array.isArray(payload.recentActivities) ? payload.recentActivities : [],
        lowStock: Array.isArray(payload.lowStock) ? payload.lowStock : [],
        lowStockThreshold: payload.lowStockThreshold || EMPTY_STATE.lowStockThreshold,
      });
    } catch {
      setError("Failed to load inventory dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  /** Only offered while the module is untouched, so it can never wipe real stock. */
  async function handleSeedDemoData() {
    setSeedingDemo(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch("/api/admin/inventory/demo-seed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ replaceExisting: false }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to load sample data.");
        return;
      }
      setSuccessMessage(payload?.message || "Sample data loaded.");
      await loadDashboard();
    } catch {
      setError("Failed to load sample data.");
    } finally {
      setSeedingDemo(false);
    }
  }

  const show = (value) => (loading ? "--" : value);
  const isEmptyModule = !loading && data.counts.totalUnits === 0;

  const statCards = [
    { label: "Units in stock", value: data.counts.inStockUnits, tone: "bg-slate-900 text-white", hint: "Excludes sold" },
    { label: "New intake", value: data.counts.intakeUnits, tone: "bg-white" },
    { label: "Refurbishing", value: data.counts.refurbishingUnits, tone: "bg-amber-50 text-amber-900" },
    { label: "Ready for sale", value: data.counts.readyUnits, tone: "bg-emerald-50 text-emerald-900" },
    { label: "Reserved", value: data.counts.reservedUnits, tone: "bg-sky-50 text-sky-900" },
    { label: "Issue", value: data.counts.issueUnits, tone: "bg-rose-50 text-rose-900" },
  ];

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Inventory Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600">
            Where the stock, the money and the components stand right now.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={loadDashboard}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
          >
            Refresh
          </button>
          <Link
            href="/inventory/items"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
          >
            Laptops Inventory
          </Link>
          <Link
            href="/inventory/part-stock"
            className="rounded-lg bg-[#ead585] px-4 py-2 text-sm font-semibold text-slate-900"
          >
            Parts Stock
          </Link>
          <Link
            href="/inventory/masters"
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
          >
            Masters
          </Link>
        </div>
      </div>

      <Alert tone="error" onDismiss={() => setError("")}>
        {error}
      </Alert>
      <Alert tone="success" onDismiss={() => setSuccessMessage("")}>
        {successMessage}
      </Alert>

      {isEmptyModule ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-sm font-semibold text-slate-900">No units in inventory yet</div>
            <p className="mt-1 text-sm text-slate-600">
              Set up vendors, models and components under Masters, then add your first units. You can also
              load sample data to see how the module works.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Link
              href="/inventory/masters"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              Set Up Masters
            </Link>
            <button
              type="button"
              onClick={handleSeedDemoData}
              disabled={seedingDemo}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-60"
            >
              {seedingDemo ? "Loading..." : "Load Sample Data"}
            </button>
          </div>
        </div>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {statCards.map((card) => (
          <StatCard key={card.label} label={card.label} value={show(card.value)} hint={card.hint} tone={card.tone} />
        ))}
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <SectionCard title="Capital in Inventory" description="Cost of everything not yet sold.">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-4">
              <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Buying price</div>
              <div className="mt-2 text-2xl font-semibold text-slate-900">
                {show(formatMoney(data.costSummary.totalBuyingPrice))}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
                External parts fitted
              </div>
              <div className="mt-2 text-2xl font-semibold text-slate-900">
                {show(formatMoney(data.costSummary.totalPartsCost))}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Refurb expenses</div>
              <div className="mt-2 text-2xl font-semibold text-slate-900">
                {show(formatMoney(data.costSummary.totalExpense))}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Target sale value</div>
              <div className="mt-2 text-2xl font-semibold text-slate-900">
                {show(formatMoney(data.costSummary.totalSuggestedSellPrice))}
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-baseline justify-between rounded-xl bg-slate-900 px-4 py-3 text-white">
            <span className="text-sm font-medium">Total inventory cost</span>
            <span className="text-xl font-semibold">{show(formatMoney(data.costSummary.totalFinalCost))}</span>
          </div>

          <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-amber-800">
              Parts stock on the shelf
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-2xl font-semibold text-slate-900">
                {show(data.partsSummary.totalAvailableUnits)}
              </span>
              <span className="text-sm text-slate-600">
                pieces worth {show(formatMoney(data.partsSummary.totalAvailableValue))}
              </span>
            </div>
          </div>
        </SectionCard>

        <SectionCard
          title="Low Stock"
          description={`Component batches with ${data.lowStockThreshold} or fewer pieces left.`}
          actions={
            <Link href="/inventory/part-stock" className="text-sm font-medium text-slate-700 underline">
              View all
            </Link>
          }
        >
          <div className="space-y-3">
            {loading ? (
              <div className="text-sm text-slate-500">Loading...</div>
            ) : data.lowStock.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-500">
                Nothing running low right now.
              </div>
            ) : (
              data.lowStock.map((row) => (
                <div key={row.id} className="rounded-xl border border-slate-200 px-4 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-900">{row.partName || "Component"}</div>
                      <div className="text-xs text-slate-500">
                        {row.partTypeLabel || row.partType}
                        {row.vendorName ? ` · ${row.vendorName}` : ""}
                      </div>
                    </div>
                    <div className="shrink-0 rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
                      {row.quantityAvailable} left
                    </div>
                  </div>
                  <div className="mt-2 text-xs text-slate-500">
                    {formatMoney(row.unitCost)} per piece
                  </div>
                </div>
              ))
            )}
          </div>
        </SectionCard>
      </section>

      <SectionCard
        title="Recent Activity"
        description="The latest intake, component and cost changes across all units."
      >
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">Unit</th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">What happened</th>
                <th className="px-3 py-3 text-right font-semibold text-slate-600">Amount</th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">By</th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">When</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <EmptyRow colSpan={5}>Loading activity...</EmptyRow>
              ) : data.recentActivities.length === 0 ? (
                <EmptyRow colSpan={5}>No inventory activity yet.</EmptyRow>
              ) : (
                data.recentActivities.map((activity) => (
                  <tr key={activity.id}>
                    <td className="px-3 py-4">
                      {activity.itemId ? (
                        <Link
                          href={`/inventory/items/${activity.itemId}`}
                          className="font-medium text-slate-900 underline"
                        >
                          {activity.serialNumber || "Open unit"}
                        </Link>
                      ) : (
                        <span className="text-slate-500">-</span>
                      )}
                    </td>
                    <td className="px-3 py-4">
                      <div className="font-medium text-slate-900">{activity.title || activity.type}</div>
                      <div className="mt-1 text-xs text-slate-500">{activity.description || "-"}</div>
                    </td>
                    <td className="px-3 py-4 text-right text-slate-700">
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
      </SectionCard>
    </section>
  );
}
