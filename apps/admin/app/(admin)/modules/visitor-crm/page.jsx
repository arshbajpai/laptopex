"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import AdminPaginationControls from "@/components/admin/AdminPaginationControls";

const RANGE_OPTIONS = [
  { value: "today", label: "Today" },
  { value: "7d", label: "7 Days" },
  { value: "30d", label: "30 Days" },
  { value: "90d", label: "90 Days" },
  { value: "custom", label: "Custom" },
];

const TRAFFIC_OPTIONS = [
  { value: "all", label: "All Traffic" },
  { value: "paid", label: "Paid" },
  { value: "unpaid", label: "Unpaid" },
];

function normalizeText(value) {
  return String(value || "").trim();
}

function toInputDateValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDateTime(value) {
  if (!value) {
    return "-";
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "-";
  }
  return parsed.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatNumber(value) {
  return new Intl.NumberFormat("en-IN").format(Number(value) || 0);
}

function ensureFilterOptions(options = [], currentValue = "") {
  const values = new Set((Array.isArray(options) ? options : []).map(normalizeText).filter(Boolean));
  const current = normalizeText(currentValue);
  if (current) {
    values.add(current);
  }
  return [...values].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
}

function SummaryCard({ label, value, hint = "" }) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-slate-950">{value}</p>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </article>
  );
}

function FilterInput({ label, value, onChange, options = [], placeholder = "" }) {
  const listId = `visitor-crm-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <label className="space-y-1 text-xs font-semibold text-slate-600">
      <span>{label}</span>
      <input
        value={value}
        list={listId}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900 outline-none focus:border-slate-500"
      />
      <datalist id={listId}>
        {options.map((item) => (
          <option key={item} value={item} />
        ))}
      </datalist>
    </label>
  );
}

function TrafficTable({ rows = [] }) {
  if (rows.length === 0) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">Traffic Sources</h2>
        <p className="mt-3 text-sm text-slate-500">No source data found.</p>
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="text-sm font-semibold text-slate-900">Traffic Sources</h2>
      <div className="mt-3 overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Source</th>
              <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Keyword</th>
              <th className="px-3 py-2 text-right text-xs font-semibold uppercase text-slate-500">Landings</th>
              <th className="px-3 py-2 text-right text-xs font-semibold uppercase text-slate-500">Unique Visitors</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => (
              <tr key={`${row.source}:${row.keyword}`}>
                <td className="px-3 py-2 font-medium text-slate-900">{row.source || "direct"}</td>
                <td className="px-3 py-2 text-slate-700">{row.keyword || "-"}</td>
                <td className="px-3 py-2 text-right text-slate-700">{formatNumber(row.landingViews)}</td>
                <td className="px-3 py-2 text-right text-slate-700">{formatNumber(row.uniqueVisitors)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function VisitorCrmPage() {
  const [range, setRange] = useState("7d");
  const [page, setPage] = useState(1);
  const [customDateFrom, setCustomDateFrom] = useState(toInputDateValue(new Date()));
  const [customDateTo, setCustomDateTo] = useState(toInputDateValue(new Date()));
  const [filters, setFilters] = useState({
    source: "",
    campaign: "",
    keyword: "",
    location: "",
    device: "",
    trafficGroup: "all",
  });
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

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

  const loadAnalytics = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
        setError("");
      }

      try {
        const response = await fetch(`/api/admin/modules/visitor-crm?${queryString}`, {
          method: "GET",
          cache: "no-store",
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload?.success) {
          if (!silent) {
            setError(normalizeText(payload?.message) || "Failed to load landing analytics.");
          }
          return;
        }
        setAnalytics(payload);
      } catch {
        if (!silent) {
          setError("Failed to load landing analytics.");
        }
      } finally {
        if (silent) {
          setRefreshing(false);
        } else {
          setLoading(false);
        }
      }
    },
    [queryString],
  );

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    setPage(1);
  }, [range, filters.source, filters.campaign, filters.keyword, filters.location, filters.device, filters.trafficGroup]);

  const summary = analytics?.summary || {};
  const landingPages = analytics?.landingPages || {};
  const rows = Array.isArray(landingPages.rows) ? landingPages.rows : [];
  const filterOptions = analytics?.filterOptions || {};
  const sourceOptions = ensureFilterOptions(filterOptions.source, filters.source);
  const campaignOptions = ensureFilterOptions(filterOptions.campaign, filters.campaign);
  const keywordOptions = ensureFilterOptions(filterOptions.keyword, filters.keyword);
  const locationOptions = ensureFilterOptions(filterOptions.location, filters.location);
  const deviceOptions = ensureFilterOptions(filterOptions.device, filters.device);
  const trafficRows = Array.isArray(analytics?.trafficAttribution?.rows)
    ? analytics.trafficAttribution.rows
    : [];

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-950">Landing Page Analytics</h1>
          <p className="mt-1 text-sm text-slate-600">Landing entries grouped by page, source, campaign and device.</p>
        </div>
        <div className="flex items-center gap-2">
          {refreshing ? <span className="text-xs text-slate-400">Updating...</span> : null}
          <button
            type="button"
            onClick={() => loadAnalytics({ silent: true })}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Refresh
          </button>
        </div>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 lg:grid-cols-6">
          <label className="space-y-1 text-xs font-semibold text-slate-600">
            <span>Range</span>
            <select
              value={range}
              onChange={(event) => setRange(event.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900 outline-none focus:border-slate-500"
            >
              {RANGE_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          {range === "custom" ? (
            <>
              <label className="space-y-1 text-xs font-semibold text-slate-600">
                <span>From</span>
                <input
                  type="date"
                  value={customDateFrom}
                  onChange={(event) => setCustomDateFrom(event.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900 outline-none focus:border-slate-500"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-slate-600">
                <span>To</span>
                <input
                  type="date"
                  value={customDateTo}
                  onChange={(event) => setCustomDateTo(event.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900 outline-none focus:border-slate-500"
                />
              </label>
            </>
          ) : null}
          <label className="space-y-1 text-xs font-semibold text-slate-600">
            <span>Traffic</span>
            <select
              value={filters.trafficGroup}
              onChange={(event) => setFilters((previous) => ({ ...previous, trafficGroup: event.target.value }))}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900 outline-none focus:border-slate-500"
            >
              {TRAFFIC_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <FilterInput
            label="Source"
            value={filters.source}
            onChange={(value) => setFilters((previous) => ({ ...previous, source: value }))}
            options={sourceOptions}
            placeholder="All Sources"
          />
          <FilterInput
            label="Campaign"
            value={filters.campaign}
            onChange={(value) => setFilters((previous) => ({ ...previous, campaign: value }))}
            options={campaignOptions}
            placeholder="All Campaigns"
          />
          <FilterInput
            label="Keyword"
            value={filters.keyword}
            onChange={(value) => setFilters((previous) => ({ ...previous, keyword: value }))}
            options={keywordOptions}
            placeholder="All Keywords"
          />
          <FilterInput
            label="Location"
            value={filters.location}
            onChange={(value) => setFilters((previous) => ({ ...previous, location: value }))}
            options={locationOptions}
            placeholder="All Locations"
          />
          <FilterInput
            label="Device"
            value={filters.device}
            onChange={(value) => setFilters((previous) => ({ ...previous, device: value }))}
            options={deviceOptions}
            placeholder="All Devices"
          />
        </div>
      </section>

      {error ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
      ) : null}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          Loading landing analytics...
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <SummaryCard label="Landing Views" value={formatNumber(summary.landingViews)} />
            <SummaryCard label="Unique Visitors" value={formatNumber(summary.uniqueVisitors)} />
            <SummaryCard label="Landing Pages" value={formatNumber(summary.landingPages)} />
            <SummaryCard label="Paid Landings" value={formatNumber(summary.paidLandings)} />
            <SummaryCard label="Unpaid Landings" value={formatNumber(summary.unpaidLandings)} />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Landing Pages</h2>
                  <p className="mt-1 text-xs text-slate-500">One row per landing URL in the selected range.</p>
                </div>
                <span className="text-xs text-slate-500">
                  Page {landingPages.page || 1} / {landingPages.totalPages || 1}
                </span>
              </div>

              {rows.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">No landing page data found.</p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Landing Page</th>
                        <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Source</th>
                        <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Campaign</th>
                        <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Keyword</th>
                        <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Location</th>
                        <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Device</th>
                        <th className="px-3 py-2 text-right text-xs font-semibold uppercase text-slate-500">Views</th>
                        <th className="px-3 py-2 text-right text-xs font-semibold uppercase text-slate-500">Visitors</th>
                        <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Last Landed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rows.map((row) => (
                        <tr key={`${row.pagePath}:${row.pageUrl}`}>
                          <td className="max-w-[320px] px-3 py-2">
                            <p className="truncate font-medium text-slate-900" title={row.pageUrl || row.pagePath}>
                              {row.pagePath || row.pageUrl || "-"}
                            </p>
                            <p className="truncate text-xs text-slate-500" title={row.pageUrl}>
                              {row.pageUrl || "-"}
                            </p>
                          </td>
                          <td className="px-3 py-2 text-slate-700">{row.source || "direct"}</td>
                          <td className="px-3 py-2 text-slate-700">{row.campaign || "-"}</td>
                          <td className="px-3 py-2 text-slate-700">{row.keyword || "-"}</td>
                          <td className="px-3 py-2 text-slate-700">{row.location || "Unknown"}</td>
                          <td className="px-3 py-2 text-slate-700">{row.device || "unknown"}</td>
                          <td className="px-3 py-2 text-right text-slate-700">{formatNumber(row.landingViews)}</td>
                          <td className="px-3 py-2 text-right text-slate-700">{formatNumber(row.uniqueVisitors)}</td>
                          <td className="px-3 py-2 text-xs text-slate-600">{formatDateTime(row.lastLandedAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="mt-4 flex justify-end">
                <AdminPaginationControls
                  currentPage={landingPages.page || page}
                  totalPages={landingPages.totalPages || 1}
                  size="xs"
                  onPageChange={(nextPage) => setPage(nextPage)}
                />
              </div>
            </section>

            <TrafficTable rows={trafficRows} />
          </div>
        </>
      )}
    </section>
  );
}
