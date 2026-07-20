"use client";

import { useEffect, useMemo, useState } from "react";

const RANGE_OPTIONS = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
];

function normalizeText(value) {
  return String(value || "").trim();
}

function formatPercent(value) {
  return `${Number(value || 0).toFixed(1)}%`;
}

function SummaryCard({ title, value, subtitle = "" }) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</p>
      <p className="mt-2 text-3xl font-bold text-slate-900">{value}</p>
      {subtitle ? <p className="mt-1 text-xs text-slate-500">{subtitle}</p> : null}
    </article>
  );
}

function MiniBarList({ title, rows = [] }) {
  const max = rows.reduce((acc, item) => Math.max(acc, Number(item?.count || 0)), 0);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">No data found.</p>
      ) : (
        <div className="mt-3 space-y-3">
          {rows.map((row) => {
            const width = max ? Math.max(8, Math.round((Number(row.count || 0) / max) * 100)) : 8;
            return (
              <div key={`${row.source || row.label}-${row.count}`}>
                <div className="mb-1 flex items-center justify-between text-xs text-slate-600">
                  <span>{row.label || row.source}</span>
                  <span>{row.count}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100">
                  <div className="h-2 rounded-full bg-slate-900" style={{ width: `${width}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default function AdminCrmDashboardPage() {
  const [range, setRange] = useState("7d");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState(null);

  useEffect(() => {
    let ignore = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`/api/admin/crm/dashboard?range=${encodeURIComponent(range)}`, {
          method: "GET",
          cache: "no-store",
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload?.success) {
          if (!ignore) {
            setError(normalizeText(payload?.message) || "Failed to load CRM dashboard.");
          }
          return;
        }
        if (!ignore) {
          setData(payload);
        }
      } catch {
        if (!ignore) {
          setError("Failed to load CRM dashboard.");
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
  }, [range]);

  const leadSummary = data?.leadSummary || {};
  const conversion = data?.conversionStats || {};
  const pipelineRows = useMemo(() => {
    const counts = data?.pipelineCounts && typeof data.pipelineCounts === "object" ? data.pipelineCounts : {};
    const statusMeta = Array.isArray(data?.statusMeta) ? data.statusMeta : [];
    if (statusMeta.length > 0) {
      return statusMeta.map((item) => {
        const key = normalizeText(item?.key).toLowerCase();
        return {
          key,
          label: normalizeText(item?.label) || key.replaceAll("_", " "),
          count: Number(counts[key]) || 0,
        };
      });
    }

    return Object.entries(counts).map(([key, count]) => ({
      key,
      label: key.replaceAll("_", " "),
      count: Number(count) || 0,
    }));
  }, [data?.pipelineCounts, data?.statusMeta]);

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">CRM Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600">
            Monitor lead inflow, follow-ups, sales-qualified and team performance.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
          {RANGE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setRange(option.value)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                range === option.value
                  ? "bg-slate-900 text-white"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
      ) : null}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">Loading dashboard...</div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <SummaryCard title="Leads Today" value={leadSummary.today || 0} />
            <SummaryCard title="Leads This Week" value={leadSummary.week || 0} />
            <SummaryCard title="Leads This Month" value={leadSummary.month || 0} />
            <SummaryCard title="Total Leads" value={conversion.totalLeads || 0} />
            <SummaryCard
              title="Sales Qualified"
              value={conversion.salesQualifiedLeads ?? conversion.convertedLeads ?? 0}
            />
            <SummaryCard title="Qualification Rate" value={formatPercent(conversion.conversionRate || 0)} />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <MiniBarList
              title="Lead Source Distribution"
              rows={(Array.isArray(data?.leadSourceDistribution) ? data.leadSourceDistribution : []).map((item) => ({
                source: item.source,
                label: item.source,
                count: item.count,
              }))}
            />
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-900">Follow Ups</h2>
              <div className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
                <div className="rounded-lg bg-slate-50 px-3 py-2">
                  <p className="text-xs text-slate-500">Today</p>
                  <p className="text-lg font-bold text-slate-900">{data?.followUps?.today || 0}</p>
                </div>
                <div className="rounded-lg bg-slate-50 px-3 py-2">
                  <p className="text-xs text-slate-500">Overdue</p>
                  <p className="text-lg font-bold text-rose-600">{data?.followUps?.overdue || 0}</p>
                </div>
                <div className="rounded-lg bg-slate-50 px-3 py-2">
                  <p className="text-xs text-slate-500">Upcoming</p>
                  <p className="text-lg font-bold text-slate-900">{data?.followUps?.upcoming || 0}</p>
                </div>
              </div>
            </section>
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-900">Notifications</h2>
              <div className="mt-3 space-y-2">
                {(Array.isArray(data?.notifications) ? data.notifications : []).map((item) => (
                  <div key={item.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
                    <span className="text-slate-700">{item.label}</span>
                    <span className="font-semibold text-slate-900">{item.count}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-900">Pipeline Overview</h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {pipelineRows.map((row) => (
                  <div key={row.key} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                    <p className="text-xs uppercase tracking-wide text-slate-500">{row.label}</p>
                    <p className="text-lg font-bold text-slate-900">{row.count}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-900">Sales Team Performance</h2>
              {Array.isArray(data?.salesTeamPerformance) && data.salesTeamPerformance.length > 0 ? (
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
                          Qualification
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.salesTeamPerformance.map((row) => (
                        <tr key={`${row.salesPerson}-${row.leadsAssigned}`}>
                          <td className="px-3 py-2">{row.salesPerson}</td>
                          <td className="px-3 py-2">{row.leadsAssigned}</td>
                          <td className="px-3 py-2">{row.leadsContacted}</td>
                          <td className="px-3 py-2">{row.leadsConverted}</td>
                          <td className="px-3 py-2 font-semibold">{formatPercent(row.conversionRate)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mt-3 text-sm text-slate-500">No sales performance data available.</p>
              )}
            </section>
          </div>
        </>
      )}
    </section>
  );
}
