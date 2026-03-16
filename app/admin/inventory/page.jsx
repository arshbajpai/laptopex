"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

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

const EMPTY_STATE = {
  counts: {
    totalUnits: 0,
    readyUnits: 0,
    refurbishingUnits: 0,
    reservedUnits: 0,
    soldUnits: 0,
    issueUnits: 0,
  },
  costSummary: {
    totalBuyingPrice: 0,
    totalExpense: 0,
    totalFinalCost: 0,
    totalSuggestedSellPrice: 0,
  },
  partsSummary: {
    totalAvailableUnits: 0,
    totalAvailableValue: 0,
  },
  recentActivities: [],
  lowStock: [],
};

export default function InventoryDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState(EMPTY_STATE);
  const [successMessage, setSuccessMessage] = useState("");

  async function loadDashboard() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/inventory/dashboard", {
        method: "GET",
        cache: "no-store",
      });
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
      });
    } catch {
      setError("Failed to load inventory dashboard.");
    } finally {
      setLoading(false);
    }
  }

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
        setError(payload?.message || "Failed to load inventory demo data.");
        return;
      }
      setSuccessMessage(
        payload?.message || "Inventory demo data loaded successfully.",
      );
      await loadDashboard();
    } catch {
      setError("Failed to load inventory demo data.");
    } finally {
      setSeedingDemo(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  const statCards = [
    { label: "Total Units", value: data.counts.totalUnits, tone: "bg-slate-900 text-white" },
    { label: "Ready for Sale", value: data.counts.readyUnits, tone: "bg-emerald-50 text-emerald-800" },
    { label: "Refurbishing", value: data.counts.refurbishingUnits, tone: "bg-amber-50 text-amber-800" },
    { label: "Reserved", value: data.counts.reservedUnits, tone: "bg-sky-50 text-sky-800" },
    { label: "Sold", value: data.counts.soldUnits, tone: "bg-violet-50 text-violet-800" },
    { label: "Issue", value: data.counts.issueUnits, tone: "bg-rose-50 text-rose-800" },
  ];

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Inventory Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600">
            Clean inventory control for laptop units, parts stock, refurb cost, and operational readiness.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleSeedDemoData}
            disabled={seedingDemo}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-60"
          >
            {seedingDemo ? "Loading Demo..." : "Load Demo Data"}
          </button>
          <Link
            href="/admin/inventory/items"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
          >
            Manage Units
          </Link>
          <Link
            href="/admin/inventory/part-stock"
            className="rounded-lg bg-[#ead585] px-4 py-2 text-sm font-semibold text-slate-900"
          >
            Manage Parts Stock
          </Link>
          <Link
            href="/admin/inventory/masters"
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
          >
            Open Masters
          </Link>
        </div>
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

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {statCards.map((card) => (
          <div key={card.label} className={`rounded-2xl border border-slate-200 p-5 shadow-sm ${card.tone}`}>
            <div className="text-sm font-medium opacity-80">{card.label}</div>
            <div className="mt-3 text-3xl font-semibold">{loading ? "--" : card.value}</div>
          </div>
        ))}
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Capital Snapshot</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-4">
              <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Total Buying Price</div>
              <div className="mt-2 text-2xl font-semibold text-slate-900">
                {loading ? "--" : formatMoney(data.costSummary.totalBuyingPrice)}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Refurb Expenses</div>
              <div className="mt-2 text-2xl font-semibold text-slate-900">
                {loading ? "--" : formatMoney(data.costSummary.totalExpense)}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Final Inventory Cost</div>
              <div className="mt-2 text-2xl font-semibold text-slate-900">
                {loading ? "--" : formatMoney(data.costSummary.totalFinalCost)}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Target Sale Value</div>
              <div className="mt-2 text-2xl font-semibold text-slate-900">
                {loading ? "--" : formatMoney(data.costSummary.totalSuggestedSellPrice)}
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <div className="text-sm font-semibold text-slate-900">Parts Stock Position</div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <div className="text-xs uppercase tracking-wide text-slate-500">Available Parts Units</div>
                <div className="mt-1 text-2xl font-semibold text-slate-900">
                  {loading ? "--" : data.partsSummary.totalAvailableUnits}
                </div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wide text-slate-500">Available Parts Value</div>
                <div className="mt-1 text-2xl font-semibold text-slate-900">
                  {loading ? "--" : formatMoney(data.partsSummary.totalAvailableValue)}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Low Stock Attention</h2>
              <p className="mt-1 text-xs text-slate-500">
                Components with 3 or fewer units available.
              </p>
            </div>
            <Link href="/admin/inventory/part-stock" className="text-sm font-medium text-slate-700 underline">
              View all
            </Link>
          </div>
          <div className="mt-4 space-y-3">
            {loading ? (
              <div className="text-sm text-slate-500">Loading...</div>
            ) : data.lowStock.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-500">
                No low-stock part batches right now.
              </div>
            ) : (
              data.lowStock.map((row) => (
                <div key={row.id} className="rounded-xl border border-slate-200 px-4 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-slate-900">{row.partName || "Unnamed Part"}</div>
                      <div className="text-xs text-slate-500">
                        {row.partType || "other"} {row.vendorName ? `• ${row.vendorName}` : ""}
                      </div>
                    </div>
                    <div className="rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
                      {row.quantityAvailable} left
                    </div>
                  </div>
                  <div className="mt-2 text-xs text-slate-500">
                    Batch cost {formatMoney(row.unitCost)} • Received {formatDateTime(row.receivedDate)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Recent Inventory Activity</h2>
            <p className="mt-1 text-xs text-slate-500">
              Latest cost, slot, and status changes across units.
            </p>
          </div>
          <button
            type="button"
            onClick={loadDashboard}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
          >
            Refresh
          </button>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">Title</th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">Amount</th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">By</th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600">When</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td className="px-3 py-4 text-slate-500" colSpan={4}>
                    Loading activity...
                  </td>
                </tr>
              ) : data.recentActivities.length === 0 ? (
                <tr>
                  <td className="px-3 py-4 text-slate-500" colSpan={4}>
                    No inventory activity yet.
                  </td>
                </tr>
              ) : (
                data.recentActivities.map((activity) => (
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
    </section>
  );
}
