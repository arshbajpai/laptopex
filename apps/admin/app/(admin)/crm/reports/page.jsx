"use client";

import { useEffect, useMemo, useState } from "react";

const RANGE_OPTIONS = [
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
  { value: "today", label: "Today" },
  { value: "custom", label: "Custom Date" },
];

function normalizeText(value) {
  return String(value || "").trim();
}

function formatPercent(value) {
  return `${Number(value || 0).toFixed(1)}%`;
}

function SimpleBarRows({ rows = [], labelKey = "label", valueKey = "count" }) {
  const maxValue = rows.reduce((acc, row) => Math.max(acc, Number(row?.[valueKey] || 0)), 0);

  if (rows.length === 0) {
    return <p className="text-sm text-slate-500">No data found.</p>;
  }

  return (
    <div className="space-y-2">
      {rows.map((row, index) => {
        const label = normalizeText(row?.[labelKey]);
        const value = Number(row?.[valueKey]) || 0;
        const width = maxValue ? Math.max(8, Math.round((value / maxValue) * 100)) : 8;
        return (
          <div key={`${label}-${index}`}>
            <div className="mb-1 flex items-center justify-between text-xs text-slate-600">
              <span>{label || "Unknown"}</span>
              <span>{value}</span>
            </div>
            <div className="h-2 rounded-full bg-slate-100">
              <div className="h-2 rounded-full bg-slate-900" style={{ width: `${width}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function AdminCrmReportsPage() {
  const [range, setRange] = useState("30d");
  const [customDateFrom, setCustomDateFrom] = useState("");
  const [customDateTo, setCustomDateTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState(null);

  useEffect(() => {
    let ignore = false;
    async function load() {
      setLoading(true);
      setError("");
      if (range === "custom" && (!customDateFrom || !customDateTo)) {
        setLoading(false);
        return;
      }
      if (range === "custom" && customDateFrom > customDateTo) {
        setError("From date cannot be after To date.");
        setLoading(false);
        return;
      }
      try {
        const query = new URLSearchParams();
        if (range === "custom") {
          query.set("dateFrom", customDateFrom);
          query.set("dateTo", customDateTo);
        } else {
          query.set("range", range);
        }

        const response = await fetch(`/api/admin/crm/reports?${query.toString()}`, {
          method: "GET",
          cache: "no-store",
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload?.success) {
          if (!ignore) {
            setError(normalizeText(payload?.message) || "Failed to load reports.");
          }
          return;
        }
        if (!ignore) {
          setData(payload);
        }
      } catch {
        if (!ignore) {
          setError("Failed to load reports.");
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      ignore = true;
    };
  }, [range, customDateFrom, customDateTo]);

  const leadSourceRows = useMemo(
    () =>
      (Array.isArray(data?.leadSourceDistribution) ? data.leadSourceDistribution : []).map((item) => ({
        label: item.source,
        count: item.count,
      })),
    [data?.leadSourceDistribution],
  );

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">CRM Reports</h1>
          <p className="mt-1 text-sm text-slate-600">
            Analyze lead source and sales qualified performance.
          </p>
        </div>
        <div className="space-y-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
            {RANGE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setRange(option.value)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  option.value === range
                    ? "bg-slate-900 text-white"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          {range === "custom" ? (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-2 shadow-sm">
              <label className="text-xs font-medium text-slate-600" htmlFor="crm-reports-from-date">
                From
              </label>
              <input
                id="crm-reports-from-date"
                type="date"
                value={customDateFrom}
                onChange={(event) => setCustomDateFrom(event.target.value)}
                className="rounded-md border border-slate-300 px-2 py-1.5 text-xs text-slate-700 outline-none focus:border-slate-500"
              />
              <label className="text-xs font-medium text-slate-600" htmlFor="crm-reports-to-date">
                To
              </label>
              <input
                id="crm-reports-to-date"
                type="date"
                value={customDateTo}
                onChange={(event) => setCustomDateTo(event.target.value)}
                className="rounded-md border border-slate-300 px-2 py-1.5 text-xs text-slate-700 outline-none focus:border-slate-500"
              />
            </div>
          ) : null}
        </div>
      </div>

      {error ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
      ) : null}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">Loading reports...</div>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-900">Lead Source Analytics</h2>
              <div className="mt-3">
                <SimpleBarRows rows={leadSourceRows} />
              </div>
            </section>
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-2">
              <h2 className="text-sm font-semibold text-slate-900">Sales Performance</h2>
              {Array.isArray(data?.salesPerformance) && data.salesPerformance.length > 0 ? (
                <div className="mt-3 overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Sales Person</th>
                        <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Assigned</th>
                        <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Contacted</th>
                        <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">
                          Sales Qualified
                        </th>
                        <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">
                          Qualification %
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.salesPerformance.map((row) => (
                        <tr key={row.salesPerson}>
                          <td className="px-3 py-2">{row.salesPerson}</td>
                          <td className="px-3 py-2">{row.leadsAssigned}</td>
                          <td className="px-3 py-2">{row.leadsContacted}</td>
                          <td className="px-3 py-2">{row.salesQualified}</td>
                          <td className="px-3 py-2 font-semibold">{formatPercent(row.conversionRate)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mt-3 text-sm text-slate-500">No sales data found.</p>
              )}
            </section>
          </div>
        </>
      )}
    </section>
  );
}
