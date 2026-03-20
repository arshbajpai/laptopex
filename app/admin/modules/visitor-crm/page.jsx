"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

const RANGE_OPTIONS = [
  { value: "today", label: "Today" },
  { value: "7d", label: "7 Days" },
  { value: "30d", label: "30 Days" },
  { value: "90d", label: "90 Days" },
  { value: "custom", label: "Custom" },
];

const TRAFFIC_GROUP_OPTIONS = [
  { value: "all", label: "All" },
  { value: "paid", label: "Paid" },
  { value: "unpaid", label: "Unpaid" },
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

function toInputDateValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function ensureFilterOptions(options = [], selected = "") {
  const set = new Set(
    (Array.isArray(options) ? options : [])
      .map((item) => normalizeText(item))
      .filter(Boolean),
  );
  const selectedText = normalizeText(selected);
  if (selectedText) {
    set.add(selectedText);
  }
  return [...set].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
}

function SectionTrafficGroupControl({ value = "all", onChange = () => {} }) {
  return (
    <div className="mb-2 flex items-center justify-end">
      <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white p-1">
        {TRAFFIC_GROUP_OPTIONS.map((item) => (
          <button
            key={`traffic-${item.value}`}
            type="button"
            onClick={() => onChange(item.value)}
            className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
              value === item.value ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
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

function PaidVsUnpaidTrafficCard({ data = null }) {
  const totalVisitors = Math.max(0, Number(data?.totalVisitors) || 0);
  const paidCount = Math.max(0, Number(data?.paid?.count) || 0);
  const unpaidCount = Math.max(0, Number(data?.unpaid?.count) || 0);
  const paidPercentage = Math.max(0, Number(data?.paid?.percentage) || 0);
  const unpaidPercentage = Math.max(0, Number(data?.unpaid?.percentage) || 0);
  const insight = normalizeText(data?.insight);

  const barPaid = totalVisitors > 0 ? paidPercentage : 0;
  const barUnpaid = totalVisitors > 0 ? unpaidPercentage : 100;
  const breakdownRows = [
    { key: "organic", label: "Organic Search" },
    { key: "referral", label: "Referral" },
    { key: "direct", label: "Direct" },
    { key: "ai", label: "AI Traffic" },
  ].map((item) => {
    const count = Math.max(0, Number(data?.breakdown?.[item.key]?.count) || 0);
    const percentage = Math.max(0, Number(data?.breakdown?.[item.key]?.percentageOfUnpaid) || 0);
    return {
      ...item,
      count,
      percentage,
    };
  });

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">Paid vs Unpaid Traffic</h3>
        <p className="text-xs text-slate-500">Visitors</p>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-slate-900 px-3 py-2 text-white">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-200">Paid</p>
          <p className="mt-1 text-2xl font-bold">{paidCount}</p>
          <p className="text-xs text-slate-200">{formatPercent(paidPercentage)} of total</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-slate-900">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">Unpaid</p>
          <p className="mt-1 text-2xl font-bold">{unpaidCount}</p>
          <p className="text-xs text-slate-600">{formatPercent(unpaidPercentage)} of total</p>
        </div>
      </div>

      <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200">
        <div className="flex h-full w-full">
          <div className="h-full bg-slate-900" style={{ width: `${barPaid}%` }} />
          <div className="h-full bg-slate-300" style={{ width: `${barUnpaid}%` }} />
        </div>
      </div>

      <div className="mt-4 space-y-2">
        {breakdownRows.map((row) => (
          <div key={row.key}>
            <div className="mb-1 flex items-center justify-between text-xs text-slate-600">
              <span>{row.label}</span>
              <span>{row.count}</span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-100">
              <div className="h-1.5 rounded-full bg-slate-500" style={{ width: `${row.percentage}%` }} />
            </div>
          </div>
        ))}
      </div>

      {insight ? <p className="mt-3 text-xs font-medium text-slate-700">{insight}</p> : null}
    </section>
  );
}

function MiniBarChart({
  title,
  rows = [],
  labelKey = "label",
  valueKey = "value",
  containerClassName = "h-[360px]",
  contentClassName = "max-h-[300px]",
}) {
  const maxValue = rows.reduce((max, row) => Math.max(max, Number(row?.[valueKey]) || 0), 0);

  return (
    <section className={`${containerClassName} rounded-xl border border-slate-200 bg-white p-4 shadow-sm`}>
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">No data available.</p>
      ) : (
        <div className={`mt-3 ${contentClassName} space-y-3 overflow-y-auto pr-1`}>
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

function MiniSplitBarChart({
  title,
  rows = [],
  labelKey = "label",
  totalKey = "total",
  mappedKey = "mapped",
  containerClassName = "h-[360px]",
  contentClassName = "max-h-[300px]",
}) {
  const maxTotal = rows.reduce((max, row) => Math.max(max, Number(row?.[totalKey]) || 0), 0);

  return (
    <section className={`${containerClassName} rounded-xl border border-slate-200 bg-white p-4 shadow-sm`}>
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">No data available.</p>
      ) : (
        <div className={`mt-3 ${contentClassName} space-y-3 overflow-y-auto pr-1`}>
          {rows.map((row, index) => {
            const label = normalizeText(row?.[labelKey] || "Unknown");
            const total = Math.max(0, Number(row?.[totalKey]) || 0);
            const mapped = Math.max(0, Math.min(total, Number(row?.[mappedKey]) || 0));
            const unmapped = Math.max(0, total - mapped);
            const totalWidth = maxTotal > 0 && total > 0 ? Math.max(8, Math.round((total / maxTotal) * 100)) : 0;
            const mappedWidth = total > 0 ? (mapped / total) * 100 : 0;
            const unmappedWidth = total > 0 ? (unmapped / total) * 100 : 0;
            const showUnmappedText = unmapped > 0 && (unmappedWidth >= 20 || unmapped >= 10);
            const showMappedText = mapped > 0 && (mappedWidth >= 20 || mapped >= 10);

            return (
              <div key={`${label}-${index}`}>
                <div className="mb-1 flex items-center justify-between text-xs text-slate-600">
                  <span className="truncate pr-2">{label}</span>
                  <span className="font-semibold text-slate-900">{total}</span>
                </div>
                <div className="h-6 rounded bg-slate-100">
                  <div className="flex h-6 overflow-hidden rounded" style={{ width: `${totalWidth}%` }}>
                    {unmapped > 0 ? (
                      <div
                        className="flex h-6 items-center justify-center bg-slate-900 px-1 text-xs font-semibold text-white"
                        style={{ width: `${unmappedWidth}%`, minWidth: showUnmappedText ? "24px" : undefined }}
                      >
                        {showUnmappedText ? unmapped : ""}
                      </div>
                    ) : null}
                    {mapped > 0 ? (
                      <div
                        className="flex h-6 items-center justify-center bg-blue-600 px-1 text-xs font-semibold text-white"
                        style={{ width: `${mappedWidth}%`, minWidth: showMappedText ? "24px" : undefined }}
                      >
                        {showMappedText ? mapped : ""}
                      </div>
                    ) : null}
                  </div>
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
    <section className="h-[440px] rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">No data available.</p>
      ) : (
        <div className="mt-3 max-h-[370px] overflow-auto">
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

function FunnelChart({
  funnel,
  containerClassName = "h-[360px]",
  contentClassName = "max-h-[300px]",
}) {
  const stages = [
    { key: "visitors", label: "Visitors" },
    { key: "productView", label: "Product View" },
    {
      key: "whatsappClick",
      label: "WhatsApp Click/Mapped",
      split: true,
      mappedKey: "whatsappMapped",
      unmappedKey: "whatsappUnmapped",
    },
    { key: "lead", label: "Lead" },
    { key: "hotLead", label: "Hot Lead" },
    { key: "salesQualified", legacyKey: "order", label: "Sales Qualified" },
  ];

  const getStageValue = (stage) => Number(funnel?.[stage.key] ?? funnel?.[stage.legacyKey]) || 0;

  const max = stages.reduce((m, stage) => {
    if (stage.split) {
      const mapped = Number(funnel?.[stage.mappedKey]) || 0;
      const unmapped = Number(funnel?.[stage.unmappedKey]) || 0;
      return Math.max(m, mapped + unmapped);
    }
    return Math.max(m, getStageValue(stage));
  }, 0);

  return (
    <section className={`${containerClassName} rounded-xl border border-slate-200 bg-white p-4 shadow-sm`}>
      <h3 className="text-sm font-semibold text-slate-900">Conversion Funnel</h3>
      <div className={`mt-3 ${contentClassName} space-y-2 overflow-y-auto pr-1`}>
        {stages.map((stage) => {
          const value = getStageValue(stage);
          const width = max > 0 ? Math.max(8, Math.round((value / max) * 100)) : 8;
          if (stage.split) {
            const mapped = Math.max(0, Number(funnel?.[stage.mappedKey]) || 0);
            const unmapped = Math.max(0, Number(funnel?.[stage.unmappedKey]) || 0);
            const splitTotal = mapped + unmapped;
            const total = value > 0 ? value : splitTotal;
            const mappedWidth = splitTotal > 0 ? (mapped / splitTotal) * 100 : 0;
            const unmappedWidth = splitTotal > 0 ? (unmapped / splitTotal) * 100 : 0;
            const totalWidth = max > 0 ? Math.max(8, Math.round((total / max) * 100)) : 8;

            return (
              <div key={stage.key}>
                <div className="mb-1 flex items-center justify-between text-xs text-slate-600">
                  <span>{stage.label}</span>
                  <span className="font-semibold text-slate-900">{total}</span>
                </div>
                <div className="h-6 rounded bg-slate-100">
                  <div className="flex h-6 overflow-hidden rounded" style={{ width: `${totalWidth}%` }}>
                    {unmapped > 0 ? (
                      <div
                        className="flex h-6 items-center justify-center bg-slate-900 px-1 text-xs font-semibold text-white"
                        style={{ width: `${unmappedWidth}%`, minWidth: "24px" }}
                      >
                        {unmapped}
                      </div>
                    ) : null}
                    {mapped > 0 ? (
                      <div
                        className="flex h-6 items-center justify-center bg-blue-600 px-1 text-xs font-semibold text-white"
                        style={{ width: `${mappedWidth}%`, minWidth: "24px" }}
                      >
                        {mapped}
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          }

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
    trafficGroup: "all",
    source: "",
    campaign: "",
    keyword: "",
    location: "",
    device: "",
  });
  const [page, setPage] = useState(1);
  const [customDateFrom, setCustomDateFrom] = useState(() => toInputDateValue());
  const [customDateTo, setCustomDateTo] = useState(() => toInputDateValue());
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
      tzOffsetMinutes: String(-new Date().getTimezoneOffset()),
    });
    if (range === "custom" && normalizeText(customDateFrom) && normalizeText(customDateTo)) {
      params.set("from", customDateFrom);
      params.set("to", customDateTo);
    }
    Object.entries(filters).forEach(([key, value]) => {
      const text = normalizeText(value);
      if (text) {
        params.set(key, text);
      }
    });
    return params.toString();
  }, [customDateFrom, customDateTo, filters, page, range]);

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
  }, [range, filters.trafficGroup, filters.source, filters.campaign, filters.keyword, filters.location, filters.device]);

  const summary = analytics?.summary || {};
  const liveUsers = analytics?.liveUsers || {};
  const sessionExplorer = analytics?.sessionExplorer || {};
  const currentRows = Array.isArray(sessionExplorer?.rows) ? sessionExplorer.rows : [];
  const paidVsUnpaidTraffic = useMemo(() => analytics?.paidVsUnpaidTraffic || null, [analytics]);
  const maxDateValue = useMemo(() => toInputDateValue(), []);
  const filterOptions = analytics?.filterOptions || {};
  const sourceOptions = useMemo(
    () => ensureFilterOptions(filterOptions?.source, filters.source),
    [filterOptions?.source, filters.source],
  );
  const campaignOptions = useMemo(
    () => ensureFilterOptions(filterOptions?.campaign, filters.campaign),
    [filterOptions?.campaign, filters.campaign],
  );
  const keywordOptions = useMemo(
    () => ensureFilterOptions(filterOptions?.keyword, filters.keyword),
    [filterOptions?.keyword, filters.keyword],
  );
  const locationOptions = useMemo(
    () => ensureFilterOptions(filterOptions?.location, filters.location),
    [filterOptions?.location, filters.location],
  );
  const deviceOptions = useMemo(
    () => ensureFilterOptions(filterOptions?.device, filters.device),
    [filterOptions?.device, filters.device],
  );
  const leadStatusAttributionColumns = useMemo(() => {
    const statusColumns = (analytics?.leadStatusAttribution?.statuses || []).map((item) => ({
      key: item.key,
      label: item.label,
    }));
    return [
      { key: "source", label: "Source" },
      { key: "visitors", label: "Visitors" },
      { key: "leads", label: "Leads" },
      ...statusColumns,
    ];
  }, [analytics?.leadStatusAttribution?.statuses]);
  const locationAnalyticsRows = useMemo(
    () => (Array.isArray(analytics?.locationAnalytics?.rows) ? analytics.locationAnalytics.rows : []),
    [analytics?.locationAnalytics?.rows],
  );
  const topLocationByLeadsRows = useMemo(() => {
    if (Array.isArray(analytics?.charts?.locationPerformance) && analytics.charts.locationPerformance.length > 0) {
      return analytics.charts.locationPerformance.map((item) => ({
        label: item.location,
        value: Number(item.leads) || 0,
      }));
    }
    return [...locationAnalyticsRows]
      .sort((a, b) => (Number(b?.leads) || 0) - (Number(a?.leads) || 0))
      .map((item) => ({
        label: item.location,
        value: Number(item.leads) || 0,
      }));
  }, [analytics?.charts?.locationPerformance, locationAnalyticsRows]);
  const topLocationByVisitorsRows = useMemo(
    () =>
      [...locationAnalyticsRows]
        .sort((a, b) => (Number(b?.visitors) || 0) - (Number(a?.visitors) || 0))
        .map((item) => ({
          label: item.location,
          value: Number(item.visitors) || 0,
        })),
    [locationAnalyticsRows],
  );
  const topLocationByWhatsappRows = useMemo(
    () =>
      [...locationAnalyticsRows]
        .sort((a, b) => {
          const clickDiff = (Number(b?.whatsappClicks) || 0) - (Number(a?.whatsappClicks) || 0);
          if (clickDiff !== 0) {
            return clickDiff;
          }
          return (Number(b?.whatsappMapped) || 0) - (Number(a?.whatsappMapped) || 0);
        })
        .map((item) => ({
          label: item.location,
          total: Number(item.whatsappClicks) || 0,
          mapped: Number(item.whatsappMapped) || 0,
        })),
    [locationAnalyticsRows],
  );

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
        <div className="flex flex-col items-stretch gap-2 sm:items-end">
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
          <div className="min-h-[42px] w-full sm:w-[450px]">
            <div
              className={`grid h-[42px] grid-cols-[auto,minmax(0,1fr),auto,minmax(0,1fr)] items-center gap-2 rounded-md border border-slate-200 bg-white px-2 transition-opacity ${
                range === "custom" ? "opacity-100" : "pointer-events-none opacity-0"
              }`}
            >
              <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">From</label>
              <input
                type="date"
                value={customDateFrom}
                max={customDateTo || maxDateValue}
                onChange={(event) => {
                  const nextFrom = event.target.value;
                  setCustomDateFrom(nextFrom);
                  if (customDateTo && nextFrom && nextFrom > customDateTo) {
                    setCustomDateTo(nextFrom);
                  }
                }}
                className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700"
              />
              <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">To</label>
              <input
                type="date"
                value={customDateTo}
                min={customDateFrom}
                max={maxDateValue}
                onChange={(event) => {
                  const nextTo = event.target.value;
                  setCustomDateTo(nextTo);
                  if (customDateFrom && nextTo && nextTo < customDateFrom) {
                    setCustomDateFrom(nextTo);
                  }
                }}
                className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <SectionTrafficGroupControl
          value={filters.trafficGroup}
          onChange={(nextValue) => setFilters((previous) => ({ ...previous, trafficGroup: nextValue }))}
        />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <select
          value={filters.source}
          onChange={(event) => setFilters((previous) => ({ ...previous, source: event.target.value }))}
          className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
        >
          <option value="">All Sources</option>
          {sourceOptions.map((item) => (
            <option key={`source-${item}`} value={item}>
              {item}
            </option>
          ))}
        </select>
        <select
          value={filters.campaign}
          onChange={(event) => setFilters((previous) => ({ ...previous, campaign: event.target.value }))}
          className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
        >
          <option value="">All Campaigns</option>
          {campaignOptions.map((item) => (
            <option key={`campaign-${item}`} value={item}>
              {item}
            </option>
          ))}
        </select>
        <select
          value={filters.keyword}
          onChange={(event) => setFilters((previous) => ({ ...previous, keyword: event.target.value }))}
          className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
        >
          <option value="">All Keywords</option>
          {keywordOptions.map((item) => (
            <option key={`keyword-${item}`} value={item}>
              {item}
            </option>
          ))}
        </select>
        <select
          value={filters.location}
          onChange={(event) => setFilters((previous) => ({ ...previous, location: event.target.value }))}
          className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
        >
          <option value="">All Locations</option>
          {locationOptions.map((item) => (
            <option key={`location-${item}`} value={item}>
              {item}
            </option>
          ))}
        </select>
        <select
          value={filters.device}
          onChange={(event) => setFilters((previous) => ({ ...previous, device: event.target.value }))}
          className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
        >
          <option value="">All Devices</option>
          {deviceOptions.map((item) => (
            <option key={`device-${item}`} value={item}>
              {item}
            </option>
          ))}
        </select>
        </div>
      </div>

      {error ? <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p> : null}
      {message ? <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{message}</p> : null}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">Loading analytics...</div>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7 xl:col-span-8 xl:grid-cols-3">
              <SummaryCard label="Visitors" value={summary.visitors || 0} />
              <SummaryCard label="Sessions" value={summary.sessions || 0} />
              <SummaryCard label="Live Users (15m)" value={summary.liveUsers || 0} />
              <SummaryCard label="Leads" value={summary.leads || 0} />
              <SummaryCard label="WhatsApp Clicks" value={summary.whatsappClicks || 0} />
              <SummaryCard label="WhatsApp Mapped" value={summary.whatsappMapped || 0} />
              <SummaryCard label="WhatsApp Unmapped" value={summary.whatsappUnmapped || 0} />
              <SummaryCard label="No Action Visitors" value={summary.noActionVisitors || 0} />
            </div>
            <div className="lg:col-span-5 xl:col-span-4">
              <PaidVsUnpaidTrafficCard data={paidVsUnpaidTraffic} />
            </div>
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
              { key: "whatsappMapped", label: "WhatsApp Mapped" },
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
                { key: "whatsappMapped", label: "WhatsApp Mapped" },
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
                { key: "whatsappMapped", label: "WhatsApp Mapped" },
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
                { key: "whatsappClicks", label: "WhatsApp Clicks" },
                { key: "whatsappMapped", label: "WhatsApp Mapped" },
                { key: "leads", label: "Leads" },
                { key: "hotLeads", label: "Hot Leads" },
                { key: "conversionRate", label: "Conversion %", render: (row) => formatPercent(row?.conversionRate) },
              ]}
              rows={analytics?.locationAnalytics?.rows || []}
            />
            <MiniBarChart
              title="Top Locations by Leads"
              rows={topLocationByLeadsRows}
              containerClassName="h-[440px]"
              contentClassName="max-h-[370px]"
            />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <MiniBarChart
              title="Top Locations by Visitors"
              rows={topLocationByVisitorsRows}
              containerClassName="h-[300px]"
              contentClassName="max-h-[230px]"
            />
            <MiniSplitBarChart
              title="Top Locations by WhatsApp Clicks/Mapped"
              rows={topLocationByWhatsappRows}
              containerClassName="h-[300px]"
              contentClassName="max-h-[230px]"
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
              title="Lead Attribution Analytics (Quality)"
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
            <FunnelChart
              funnel={analytics?.conversionFunnel || {}}
              containerClassName="h-[440px]"
              contentClassName="max-h-[370px]"
            />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <DataTable
              title="Lead Attribution Analytics (Status)"
              columns={leadStatusAttributionColumns}
              rows={analytics?.leadStatusAttribution?.rows || []}
            />
            <MiniBarChart
              title="Lead Status Distribution"
              rows={(analytics?.charts?.leadStatusDistribution || []).map((item) => ({
                label: item.label,
                value: item.value,
              }))}
              containerClassName="h-[440px]"
              contentClassName="max-h-[370px]"
            />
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
          <div className="grid gap-4 lg:grid-cols-3">
            <section className="h-[520px] rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">Session Explorer</h3>
                <p className="text-xs text-slate-500">Click any session to open journey timeline.</p>
              </div>
              {currentRows.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">No sessions found.</p>
              ) : (
                <div className="mt-3 max-h-[420px] overflow-auto">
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

            <section className="h-[520px] rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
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
                <div className="mt-3 max-h-[420px] space-y-2 overflow-y-auto pr-1">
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
          </div>
        </>
      )}
    </section>
  );
}
