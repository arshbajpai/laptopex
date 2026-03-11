"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

const RANGE_OPTIONS = [
  { value: "today", label: "Today" },
  { value: "7d", label: "7 Days" },
  { value: "30d", label: "30 Days" },
  { value: "90d", label: "90 Days" },
];

function normalizeText(value) {
  return String(value || "").trim();
}

function formatPercent(value) {
  const safe = Number(value) || 0;
  return `${safe.toFixed(1)}%`;
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  return date.toLocaleString("en-IN");
}

function SummaryCard({ label, value, hint = "" }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-2 text-3xl font-bold text-slate-900">{value}</p>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

function MiniBarChart({ title, rows = [], labelKey = "label", valueKey = "value" }) {
  const maxValue = rows.reduce((max, row) => Math.max(max, Number(row?.[valueKey]) || 0), 0);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">No data available.</p>
      ) : (
        <div className="mt-3 space-y-3">
          {rows.map((row, index) => {
            const label = normalizeText(row?.[labelKey] || "Unknown");
            const value = Number(row?.[valueKey]) || 0;
            const width = maxValue > 0 ? Math.max(4, Math.round((value / maxValue) * 100)) : 4;
            return (
              <div key={`${label}-${index}`}>
                <div className="mb-1 flex items-center justify-between text-xs text-slate-600">
                  <span className="truncate pr-2">{label}</span>
                  <span>{value}</span>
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

function DataTable({ title, columns = [], rows = [] }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">No data available.</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50">
              <tr>
                {columns.map((column) => (
                  <th key={column.key} className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row, rowIndex) => (
                <tr key={`${title}-${rowIndex}`}>
                  {columns.map((column) => (
                    <td key={column.key} className="px-3 py-2 text-slate-800">
                      {typeof column.render === "function" ? column.render(row) : row?.[column.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function FunnelChart({ funnel }) {
  const stages = [
    { key: "visitors", label: "Visitors" },
    { key: "productView", label: "Product View" },
    { key: "whatsappClick", label: "WhatsApp Click" },
    { key: "lead", label: "Lead" },
    { key: "hotLead", label: "Hot Lead" },
    { key: "order", label: "Order" },
  ];

  const max = stages.reduce((m, stage) => Math.max(m, Number(funnel?.[stage.key]) || 0), 0);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="text-sm font-semibold text-slate-900">Conversion Funnel</h3>
      <div className="mt-3 space-y-2">
        {stages.map((stage) => {
          const value = Number(funnel?.[stage.key]) || 0;
          const width = max > 0 ? Math.max(8, Math.round((value / max) * 100)) : 8;
          return (
            <div key={stage.key}>
              <div className="mb-1 flex items-center justify-between text-xs text-slate-600">
                <span>{stage.label}</span>
                <span>{value}</span>
              </div>
              <div className="h-6 rounded bg-slate-100">
                <div
                  className="flex h-6 items-center rounded bg-slate-900 px-2 text-xs font-semibold text-white"
                  style={{ width: `${width}%` }}
                >
                  {value}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default function AdminVisitorCrmPage() {
  const [range, setRange] = useState("7d");
  const [filters, setFilters] = useState({
    source: "",
    campaign: "",
    keyword: "",
    location: "",
    device: "",
  });
  const [page, setPage] = useState(1);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [skipSubmitting, setSkipSubmitting] = useState(false);
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [sessionTimeline, setSessionTimeline] = useState(null);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [timelineError, setTimelineError] = useState("");

  const queryString = useMemo(() => {
    const params = new URLSearchParams({
      range,
      page: String(page),
      limit: "20",
    });
    Object.entries(filters).forEach(([key, value]) => {
      const text = normalizeText(value);
      if (text) {
        params.set(key, text);
      }
    });
    return params.toString();
  }, [filters, page, range]);

  const loadAnalytics = useCallback(async ({ silent = false } = {}) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
      setError("");
      setMessage("");
    }
    try {
      const response = await fetch(`/api/admin/modules/visitor-crm?${queryString}`, {
        method: "GET",
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        if (!silent) {
          setError(normalizeText(payload?.message) || "Failed to load visitor analytics.");
        }
        return;
      }
      setAnalytics(payload);
    } catch {
      if (!silent) {
        setError("Failed to load visitor analytics.");
      }
    } finally {
      if (silent) {
        setRefreshing(false);
      } else {
        setLoading(false);
      }
    }
  }, [queryString]);

  const loadSessionTimeline = useCallback(
    async (sessionId) => {
      const safeSessionId = normalizeText(sessionId).toUpperCase();
      if (!safeSessionId) {
        return;
      }
      setSelectedSessionId(safeSessionId);
      setTimelineLoading(true);
      setTimelineError("");
      try {
        const response = await fetch(
          `/api/admin/modules/visitor-crm/sessions/${encodeURIComponent(safeSessionId)}?range=${encodeURIComponent(range)}`,
          {
            method: "GET",
            cache: "no-store",
          },
        );
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload?.success) {
          setTimelineError(normalizeText(payload?.message) || "Failed to load session timeline.");
          return;
        }
        setSessionTimeline(payload);
      } catch {
        setTimelineError("Failed to load session timeline.");
      } finally {
        setTimelineLoading(false);
      }
    },
    [range],
  );

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  async function handleSkipMyIp() {
    setSkipSubmitting(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/crm/tracking-ip-exclusions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          note: "Skipped from Visitor CRM dashboard",
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to skip current IP.");
        return;
      }
      setMessage(normalizeText(payload?.message) || "Current IP excluded successfully.");
      await loadAnalytics();
    } catch {
      setError("Failed to skip current IP.");
    } finally {
      setSkipSubmitting(false);
    }
  }

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      loadAnalytics({ silent: true });
    }, 30_000);
    return () => window.clearInterval(intervalId);
  }, [loadAnalytics]);

  useEffect(() => {
    setPage(1);
  }, [range, filters.source, filters.campaign, filters.keyword, filters.location, filters.device]);

  const summary = analytics?.summary || {};
  const liveUsers = analytics?.liveUsers || {};
  const sessionExplorer = analytics?.sessionExplorer || {};
  const currentRows = Array.isArray(sessionExplorer?.rows) ? sessionExplorer.rows : [];

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Visitor Attribution + CRM Analytics</h1>
          <p className="mt-1 text-sm text-slate-600">
            RFID-based source, campaign, keyword, location and lead-quality analytics.
          </p>
          {refreshing ? <p className="mt-1 text-xs text-slate-400">Updating data...</p> : null}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleSkipMyIp}
            disabled={skipSubmitting}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            {skipSubmitting ? "Skipping..." : "Skip My IP"}
          </button>
          <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
            {RANGE_OPTIONS.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setRange(item.value)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                  range === item.value ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
        <input
          value={filters.source}
          onChange={(event) => setFilters((previous) => ({ ...previous, source: event.target.value }))}
          placeholder="Source"
          className="h-10 rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
        />
        <input
          value={filters.campaign}
          onChange={(event) => setFilters((previous) => ({ ...previous, campaign: event.target.value }))}
          placeholder="Campaign"
          className="h-10 rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
        />
        <input
          value={filters.keyword}
          onChange={(event) => setFilters((previous) => ({ ...previous, keyword: event.target.value }))}
          placeholder="Keyword"
          className="h-10 rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
        />
        <input
          value={filters.location}
          onChange={(event) => setFilters((previous) => ({ ...previous, location: event.target.value }))}
          placeholder="Location"
          className="h-10 rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
        />
        <input
          value={filters.device}
          onChange={(event) => setFilters((previous) => ({ ...previous, device: event.target.value }))}
          placeholder="Device"
          className="h-10 rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
        />
      </div>

      {error ? <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p> : null}
      {message ? <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{message}</p> : null}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">Loading analytics...</div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <SummaryCard label="Visitors" value={summary.visitors || 0} />
            <SummaryCard label="Sessions" value={summary.sessions || 0} />
            <SummaryCard label="Live Users (15m)" value={summary.liveUsers || 0} />
            <SummaryCard label="Leads" value={summary.leads || 0} />
            <SummaryCard label="Hot Leads" value={summary.hotLeads || 0} />
            <SummaryCard label="No Action Visitors" value={summary.noActionVisitors || 0} />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <SummaryCard
              label="Live Sessions"
              value={liveUsers.sessions || 0}
              hint={`Active in last ${liveUsers.windowMinutes || 15} mins`}
            />
            <MiniBarChart
              title="Live Users by Source"
              rows={(liveUsers.bySource || []).map((item) => ({
                label: item.source,
                value: item.count,
              }))}
            />
            <MiniBarChart
              title="Live Users by Location"
              rows={(liveUsers.byLocation || []).map((item) => ({
                label: item.location,
                value: item.count,
              }))}
            />
          </div>

          <DataTable
            title="Live Users (RFID / Source / Location)"
            columns={[
              { key: "rfid", label: "RFID" },
              { key: "source", label: "Source" },
              { key: "location", label: "Location" },
              { key: "device", label: "Device" },
              {
                key: "lastSeenAt",
                label: "Last Seen",
                render: (row) => formatDate(row?.lastSeenAt),
              },
            ]}
            rows={liveUsers?.rows || []}
          />

          <DataTable
            title="Traffic Attribution Analytics"
            columns={[
              { key: "source", label: "Source" },
              { key: "keyword", label: "Keyword" },
              { key: "visitors", label: "Visitors" },
              { key: "whatsappClick", label: "WhatsApp Click" },
              { key: "formSubmit", label: "Form Submit" },
              { key: "leads", label: "Leads" },
              { key: "hotLeads", label: "Hot Leads" },
            ]}
            rows={analytics?.trafficAttribution?.rows || []}
          />

          <div className="grid gap-4 lg:grid-cols-2">
            <DataTable
              title="Campaign Analytics"
              columns={[
                { key: "campaign", label: "Campaign" },
                { key: "visitors", label: "Visitors" },
                { key: "productViews", label: "Product Views" },
                { key: "whatsappClicks", label: "WhatsApp Clicks" },
                { key: "formSubmissions", label: "Form Submissions" },
                { key: "leads", label: "Leads" },
                { key: "hotLeads", label: "Hot Leads" },
                { key: "conversionRate", label: "Conversion %", render: (row) => formatPercent(row?.conversionRate) },
              ]}
              rows={analytics?.campaignAnalytics?.rows || []}
            />
            <MiniBarChart
              title="Campaign Performance (Leads)"
              rows={(analytics?.charts?.campaignPerformance || []).map((item) => ({
                label: item.campaign,
                value: item.leads,
              }))}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <DataTable
              title="Keyword Analytics"
              columns={[
                { key: "keyword", label: "Keyword" },
                { key: "visitors", label: "Visitors" },
                { key: "whatsappClicks", label: "WhatsApp Clicks" },
                { key: "formSubmissions", label: "Form Submissions" },
                { key: "leads", label: "Leads" },
                { key: "hotLeads", label: "Hot Leads" },
                { key: "conversionRate", label: "Conversion %", render: (row) => formatPercent(row?.conversionRate) },
              ]}
              rows={analytics?.keywordAnalytics?.rows || []}
            />
            <MiniBarChart
              title="Keyword Performance (Leads)"
              rows={(analytics?.charts?.keywordPerformance || []).map((item) => ({
                label: item.keyword,
                value: item.leads,
              }))}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <DataTable
              title="Location Analytics"
              columns={[
                { key: "location", label: "Location" },
                { key: "visitors", label: "Visitors" },
                { key: "leads", label: "Leads" },
                { key: "hotLeads", label: "Hot Leads" },
                { key: "conversionRate", label: "Conversion %", render: (row) => formatPercent(row?.conversionRate) },
              ]}
              rows={analytics?.locationAnalytics?.rows || []}
            />
            <MiniBarChart
              title="Top Locations by Leads"
              rows={(analytics?.charts?.locationPerformance || []).map((item) => ({
                label: item.location,
                value: item.leads,
              }))}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <DataTable
              title="Visitors With No Conversion"
              columns={[
                { key: "source", label: "Source" },
                { key: "keyword", label: "Keyword" },
                { key: "visitors", label: "Visitors" },
                { key: "noActionVisitors", label: "No Action Visitors" },
              ]}
              rows={analytics?.noConversionVisitors?.rows || []}
            />
            <MiniBarChart
              title="Action vs No Action"
              rows={(analytics?.charts?.actionDistribution || []).map((item) => ({
                label: item.label,
                value: item.value,
              }))}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <DataTable
              title="Lead Attribution Analytics"
              columns={[
                { key: "source", label: "Source" },
                { key: "visitors", label: "Visitors" },
                { key: "leads", label: "Leads" },
                { key: "hot", label: "Hot" },
                { key: "warm", label: "Warm" },
                { key: "cold", label: "Cold" },
                { key: "spam", label: "Spam" },
              ]}
              rows={analytics?.leadAttribution?.rows || []}
            />
            <FunnelChart funnel={analytics?.conversionFunnel || {}} />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <MiniBarChart
              title="Traffic Source Distribution"
              rows={(analytics?.charts?.trafficSourceDistribution || []).map((item) => ({
                label: item.source,
                value: item.visitors,
              }))}
            />
            <MiniBarChart
              title="Lead Quality Distribution"
              rows={(analytics?.charts?.leadQualityDistribution || []).map((item) => ({
                label: item.label,
                value: item.value,
              }))}
            />
            <MiniBarChart
              title="Campaign Conversion %"
              rows={(analytics?.charts?.campaignPerformance || []).map((item) => ({
                label: item.campaign,
                value: item.conversionRate,
              }))}
            />
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">Session Explorer</h3>
              <p className="text-xs text-slate-500">Click any session to open journey timeline.</p>
            </div>
            {currentRows.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No sessions found.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">RFID</th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Source</th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Keyword</th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Pages</th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Actions</th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Leads</th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Last Seen</th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Journey</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {currentRows.map((row) => (
                      <tr key={row.sessionId}>
                        <td className="px-3 py-2 text-xs text-slate-700">{row.rfid || "-"}</td>
                        <td className="px-3 py-2">{row.source}</td>
                        <td className="px-3 py-2">{row.keyword}</td>
                        <td className="px-3 py-2">{row.pagesViewed}</td>
                        <td className="px-3 py-2">{row.actions}</td>
                        <td className="px-3 py-2">{row.leads}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{formatDate(row.lastSeenAt)}</td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => loadSessionTimeline(row.sessionId)}
                              className="rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Open Timeline
                            </button>
                            {row.isLive ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                                Live
                              </span>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((previous) => Math.max(1, previous - 1))}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
              >
                Prev
              </button>
              <span className="text-xs text-slate-500">
                Page {sessionExplorer?.page || 1} / {sessionExplorer?.totalPages || 1}
              </span>
              <button
                type="button"
                disabled={(sessionExplorer?.page || 1) >= (sessionExplorer?.totalPages || 1)}
                onClick={() => setPage((previous) => previous + 1)}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-sm font-semibold text-slate-900">Session Journey Timeline</h3>
            {selectedSessionId ? (
              <p className="mt-1 text-xs text-slate-500">Session: {selectedSessionId}</p>
            ) : (
              <p className="mt-1 text-xs text-slate-500">Select a session from Session Explorer.</p>
            )}

            {timelineError ? (
              <p className="mt-3 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{timelineError}</p>
            ) : null}

            {timelineLoading ? (
              <p className="mt-3 text-sm text-slate-500">Loading timeline...</p>
            ) : Array.isArray(sessionTimeline?.timeline) && sessionTimeline.timeline.length > 0 ? (
              <div className="mt-3 space-y-2">
                {sessionTimeline.timeline.map((item, index) => (
                  <div key={`${item.at}-${index}`} className="rounded-lg border border-slate-200 px-3 py-2">
                    <p className="text-xs text-slate-500">{formatDate(item.at)}</p>
                    <p className="text-sm font-semibold text-slate-900">{item.label}</p>
                    <p className="text-xs text-slate-600">{item.pagePath || "-"}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-500">No timeline events found.</p>
            )}
          </section>
        </>
      )}
    </section>
  );
}
