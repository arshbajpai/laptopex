"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import AdminPaginationControls from "@/components/admin/AdminPaginationControls";
import {
  BarList,
  ChartEmpty,
  CompositionBar,
  DonutChart,
  Sparkline,
  StatCard,
  TrendChart,
} from "@/components/admin/charts/ReportCharts";
import {
  colorForKey,
  formatCurrencyFull,
  formatCurrencyShort,
  formatNumber,
  formatPercent,
  qualityColor,
  SERIES_COLORS,
  statusColor,
} from "@/components/admin/charts/chartTheme";

const RANGE_OPTIONS = [
  { value: "today", label: "Today" },
  { value: "7d", label: "7 Days" },
  { value: "30d", label: "30 Days" },
  { value: "90d", label: "90 Days" },
  { value: "custom", label: "Custom" },
];

const TRAFFIC_OPTIONS = [
  { value: "", label: "All Traffic" },
  { value: "paid", label: "Paid only" },
  { value: "unpaid", label: "Unpaid only" },
];

const TABS = [
  { value: "overview", label: "Overview" },
  { value: "campaigns", label: "Campaigns" },
  { value: "keywords", label: "Keywords" },
  { value: "sales", label: "Sales Team" },
  { value: "locations", label: "Locations" },
  { value: "landing", label: "Landing Pages" },
  { value: "journeys", label: "Repeat Customers" },
  { value: "waste", label: "Wasted Traffic" },
];

/** Both of the last two tabs read one endpoint, so opening either fetches it. */
const JOURNEY_TABS = new Set(["journeys", "waste"]);

const EMPTY_FILTERS = {
  trafficGroup: "",
  campaign: "",
  keyword: "",
  city: "",
  salesUser: "",
  status: "",
  quality: "",
  source: "",
};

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
  return Number.isNaN(parsed.getTime())
    ? "-"
    : parsed.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

/**
 * Client-side sorting. Every table here is at most 60 rows - the server already
 * ranked and capped them - so sorting in the browser keeps a column click
 * instant instead of costing a round trip.
 */
function useSortedRows(rows, initialKey, initialDirection = "desc") {
  const [sort, setSort] = useState({ key: initialKey, direction: initialDirection });

  const sorted = useMemo(() => {
    const list = [...(Array.isArray(rows) ? rows : [])];
    const { key, direction } = sort;
    list.sort((a, b) => {
      const left = a?.[key];
      const right = b?.[key];
      if (typeof left === "number" && typeof right === "number") {
        return direction === "asc" ? left - right : right - left;
      }
      const comparison = String(left ?? "").localeCompare(String(right ?? ""), "en", {
        sensitivity: "base",
      });
      return direction === "asc" ? comparison : -comparison;
    });
    return list;
  }, [rows, sort]);

  const toggle = useCallback((key) => {
    setSort((previous) =>
      previous.key === key
        ? { key, direction: previous.direction === "desc" ? "asc" : "desc" }
        : { key, direction: "desc" },
    );
  }, []);

  return [sorted, sort, toggle];
}

function SortHeader({ label, sortKey, sort, onSort, align = "right", title = "" }) {
  const active = sort.key === sortKey;
  // Written out rather than interpolated: Tailwind scans source text, so a
  // class built as `text-${align}` is never generated and the column silently
  // loses its alignment in the production build.
  const alignClass = align === "left" ? "text-left" : "text-right";
  return (
    <th
      className={`cursor-pointer select-none px-3 py-2 ${alignClass} text-[11px] font-semibold uppercase tracking-wide transition-colors ${
        active ? "text-slate-900" : "text-slate-500 hover:text-slate-700"
      }`}
      onClick={() => onSort(sortKey)}
      title={title || `Sort by ${label}`}
    >
      {label}
      <span className={`ml-1 ${active ? "text-slate-900" : "text-slate-300"}`}>
        {active ? (sort.direction === "desc" ? "↓" : "↑") : "⇅"}
      </span>
    </th>
  );
}

function Card({ title, subtitle = "", action = null, children, className = "" }) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white p-4 shadow-sm ${className}`}>
      {title ? (
        <header className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
          </div>
          {action}
        </header>
      ) : null}
      {children}
    </section>
  );
}

function Pill({ children, tone = "slate" }) {
  const tones = {
    slate: "bg-slate-100 text-slate-600",
    emerald: "bg-emerald-100 text-emerald-700",
    violet: "bg-violet-100 text-violet-700",
    sky: "bg-sky-100 text-sky-700",
    rose: "bg-rose-100 text-rose-700",
    amber: "bg-amber-100 text-amber-700",
  };
  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${tones[tone] || tones.slate}`}>
      {children}
    </span>
  );
}

/** Colour-codes a rate so a weak campaign is visible without reading the number. */
function RateCell({ value, benchmark = 0 }) {
  const rate = Number(value) || 0;
  const tone =
    rate >= Math.max(benchmark * 1.25, 0.1)
      ? "text-emerald-600"
      : rate >= benchmark * 0.75
        ? "text-slate-900"
        : "text-rose-600";
  return <span className={`font-semibold ${tone}`}>{formatPercent(rate)}</span>;
}

function FilterSelect({ label, value, onChange, options, placeholder }) {
  return (
    <label className="space-y-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
      <span>{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm font-normal normal-case tracking-normal text-slate-900 outline-none focus:border-slate-500"
      >
        <option value="">{placeholder}</option>
        {options.map((item) => {
          const optionValue = typeof item === "string" ? item : item.value;
          const optionLabel = typeof item === "string" ? item : item.label;
          return (
            <option key={optionValue} value={optionValue}>
              {optionLabel}
            </option>
          );
        })}
      </select>
    </label>
  );
}

/** Builds a CSV from whatever the active tab is showing and hands it to the browser. */
function downloadCsv(fileName, columns, rows) {
  const escape = (value) => {
    const text = String(value ?? "");
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [
    columns.map((column) => escape(column.label)).join(","),
    ...rows.map((row) => columns.map((column) => escape(column.get(row))).join(",")),
  ];
  const blob = new Blob([`﻿${lines.join("\n")}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export default function VisitorCrmPage() {
  const [range, setRange] = useState("30d");
  const [customDateFrom, setCustomDateFrom] = useState(toInputDateValue(new Date()));
  const [customDateTo, setCustomDateTo] = useState(toInputDateValue(new Date()));
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [tab, setTab] = useState("overview");

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [landing, setLanding] = useState(null);
  const [landingPage, setLandingPage] = useState(1);
  const [landingLoading, setLandingLoading] = useState(false);

  const [journeys, setJourneys] = useState(null);
  const [journeysLoading, setJourneysLoading] = useState(false);
  const [journeysError, setJourneysError] = useState("");

  const [trendMode, setTrendMode] = useState("outcome");

  const queryString = useMemo(() => {
    const params = new URLSearchParams({
      range,
      tzOffsetMinutes: String(-new Date().getTimezoneOffset()),
    });
    if (range === "custom" && customDateFrom && customDateTo) {
      params.set("dateFrom", customDateFrom);
      params.set("dateTo", customDateTo);
    }
    Object.entries(filters).forEach(([key, value]) => {
      if (normalizeText(value)) {
        params.set(key, normalizeText(value));
      }
    });
    return params.toString();
  }, [customDateFrom, customDateTo, filters, range]);

  const loadReport = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
        setError("");
      }
      try {
        const response = await fetch(`/api/admin/modules/visitor-crm/performance?${queryString}`, {
          method: "GET",
          cache: "no-store",
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload?.success) {
          setError(normalizeText(payload?.message) || "Failed to load the CRM performance report.");
          return;
        }
        setReport(payload);
      } catch {
        setError("Failed to load the CRM performance report.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [queryString],
  );

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  // Landing analytics stay on their own endpoint and are only fetched when that
  // tab is opened - it is a separate, heavier query over visitor events.
  useEffect(() => {
    if (tab !== "landing") {
      return;
    }
    let ignore = false;
    async function load() {
      setLandingLoading(true);
      try {
        const params = new URLSearchParams({
          range,
          page: String(landingPage),
          limit: "20",
          tzOffsetMinutes: String(-new Date().getTimezoneOffset()),
        });
        if (range === "custom" && customDateFrom && customDateTo) {
          params.set("from", customDateFrom);
          params.set("to", customDateTo);
        }
        if (filters.trafficGroup) {
          params.set("trafficGroup", filters.trafficGroup);
        }
        if (filters.campaign) {
          params.set("campaign", filters.campaign);
        }
        if (filters.keyword) {
          params.set("keyword", filters.keyword);
        }
        if (filters.city) {
          params.set("location", filters.city);
        }
        const response = await fetch(`/api/admin/modules/visitor-crm?${params.toString()}`, {
          cache: "no-store",
        });
        const payload = await response.json().catch(() => ({}));
        if (!ignore && response.ok && payload?.success) {
          setLanding(payload);
        }
      } catch {
        // The rest of the report stays usable if only this tab fails.
      } finally {
        if (!ignore) {
          setLandingLoading(false);
        }
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, [customDateFrom, customDateTo, filters.campaign, filters.city, filters.keyword, filters.trafficGroup, landingPage, range, tab]);

  // Journeys are reconstructed from visitor events rather than leads, which is a
  // far bigger scan than the rest of the page. Same deal as landing analytics:
  // its own endpoint, fetched only when one of its tabs is open, and a failure
  // here leaves every other tab working.
  //
  // The page filters are deliberately NOT passed through. They filter leads, and
  // these tabs count visitors - most of whom never became a lead and so have no
  // status, quality or agent to filter on.
  useEffect(() => {
    if (!JOURNEY_TABS.has(tab)) {
      return;
    }
    let ignore = false;
    async function load() {
      setJourneysLoading(true);
      setJourneysError("");
      try {
        const params = new URLSearchParams({ range });
        if (range === "custom" && customDateFrom && customDateTo) {
          params.set("dateFrom", customDateFrom);
          params.set("dateTo", customDateTo);
        }
        const response = await fetch(
          `/api/admin/modules/visitor-crm/journeys?${params.toString()}`,
          { cache: "no-store" },
        );
        const payload = await response.json().catch(() => ({}));
        if (ignore) {
          return;
        }
        if (!response.ok || !payload?.success) {
          setJourneysError(normalizeText(payload?.message) || "Failed to load visitor journeys.");
          return;
        }
        setJourneys(payload);
      } catch {
        if (!ignore) {
          setJourneysError("Failed to load visitor journeys.");
        }
      } finally {
        if (!ignore) {
          setJourneysLoading(false);
        }
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, [customDateFrom, customDateTo, range, tab]);

  const summary = report?.summary || {};
  const options = report?.filterOptions || {};
  const trend = report?.trend || [];
  const qualityBreakdown = report?.qualityBreakdown || [];
  const benchmark = Number(summary.qualifiedRate) || 0;

  const statusLegend = useMemo(
    () => (report?.statusBreakdown || []).map((item) => ({ ...item, color: statusColor(item.key) })),
    [report?.statusBreakdown],
  );

  const [campaignRows, campaignSort, sortCampaigns] = useSortedRows(report?.campaigns, "qualified");
  const [keywordRows, keywordSort, sortKeywords] = useSortedRows(report?.keywords, "qualified");
  const [salesRows, salesSort, sortSales] = useSortedRows(report?.salesTeam, "qualified");
  const [locationRows, locationSort, sortLocations] = useSortedRows(report?.locations, "qualified");

  const trendSeries = useMemo(() => {
    if (trendMode === "traffic") {
      return [
        { key: "paid", label: "Paid leads", color: SERIES_COLORS.paid },
        { key: "unpaid", label: "Unpaid leads", color: SERIES_COLORS.unpaid },
      ];
    }
    return [
      { key: "leads", label: "Leads", color: SERIES_COLORS.leads },
      { key: "qualified", label: "Sales qualified", color: SERIES_COLORS.qualified },
    ];
  }, [trendMode]);

  const activeFilterCount = Object.values(filters).filter(Boolean).length;

  function updateFilter(key, value) {
    setFilters((previous) => ({ ...previous, [key]: value }));
    setLandingPage(1);
  }

  function exportActiveTab() {
    if (tab === "campaigns") {
      downloadCsv(
        "campaign-performance.csv",
        [
          { label: "Campaign", get: (row) => row.name },
          { label: "Type", get: (row) => (row.isPaid ? "Paid" : "Unpaid") },
          { label: "Channel", get: (row) => row.channelType },
          { label: "Leads", get: (row) => row.leads },
          { label: "Contacted", get: (row) => row.contacted },
          { label: "Sales Qualified", get: (row) => row.qualified },
          { label: "Qualified %", get: (row) => row.qualifiedRate },
          { label: "Hot", get: (row) => row.hot },
          { label: "Revenue", get: (row) => row.revenue },
        ],
        campaignRows,
      );
      return;
    }
    if (tab === "keywords") {
      downloadCsv(
        "keyword-performance.csv",
        [
          { label: "Keyword", get: (row) => row.keyword },
          { label: "Campaign", get: (row) => row.campaignName },
          { label: "Leads", get: (row) => row.leads },
          { label: "Sales Qualified", get: (row) => row.qualified },
          { label: "Qualified %", get: (row) => row.qualifiedRate },
          { label: "Hot", get: (row) => row.hot },
          { label: "Lost", get: (row) => row.lost },
          { label: "Revenue", get: (row) => row.revenue },
        ],
        keywordRows,
      );
      return;
    }
    if (tab === "sales") {
      downloadCsv(
        "sales-team-performance.csv",
        [
          { label: "Sales Member", get: (row) => row.name },
          { label: "Leads", get: (row) => row.leads },
          { label: "Contacted", get: (row) => row.contacted },
          { label: "Contacted %", get: (row) => row.contactedRate },
          { label: "Sales Qualified", get: (row) => row.qualified },
          { label: "Qualified %", get: (row) => row.qualifiedRate },
          { label: "Revenue", get: (row) => row.revenue },
          { label: "Avg Order Value", get: (row) => row.avgOrderValue },
        ],
        salesRows,
      );
      return;
    }
    if (tab === "locations") {
      downloadCsv(
        "location-performance.csv",
        [
          { label: "City", get: (row) => row.city },
          { label: "Leads", get: (row) => row.leads },
          { label: "Paid Leads", get: (row) => row.paid },
          { label: "Sales Qualified", get: (row) => row.qualified },
          { label: "Qualified %", get: (row) => row.qualifiedRate },
          { label: "Revenue", get: (row) => row.revenue },
        ],
        locationRows,
      );
    }
  }

  const canExport = ["campaigns", "keywords", "sales", "locations"].includes(tab);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-950">CRM Performance Report</h1>
          <p className="mt-1 text-sm text-slate-600">
            Which campaigns, keywords, people and cities actually produce sales.
            {report?.restrictedToSelf ? " Showing your assigned leads only." : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
            {RANGE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setRange(option.value)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${
                  option.value === range ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          {canExport ? (
            <button
              type="button"
              onClick={exportActiveTab}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Export CSV
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => loadReport({ silent: true })}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            {refreshing ? "Updating..." : "Refresh"}
          </button>
        </div>
      </div>

      <Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
          {range === "custom" ? (
            <>
              <label className="space-y-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <span>From</span>
                <input
                  type="date"
                  value={customDateFrom}
                  onChange={(event) => setCustomDateFrom(event.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm font-normal text-slate-900 outline-none focus:border-slate-500"
                />
              </label>
              <label className="space-y-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <span>To</span>
                <input
                  type="date"
                  value={customDateTo}
                  onChange={(event) => setCustomDateTo(event.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm font-normal text-slate-900 outline-none focus:border-slate-500"
                />
              </label>
            </>
          ) : null}
          <FilterSelect
            label="Traffic"
            value={filters.trafficGroup}
            onChange={(value) => updateFilter("trafficGroup", value)}
            options={TRAFFIC_OPTIONS.filter((item) => item.value)}
            placeholder="All Traffic"
          />
          <FilterSelect
            label="Campaign"
            value={filters.campaign}
            onChange={(value) => updateFilter("campaign", value)}
            options={options.campaigns || []}
            placeholder="All Campaigns"
          />
          <FilterSelect
            label="Keyword"
            value={filters.keyword}
            onChange={(value) => updateFilter("keyword", value)}
            options={options.keywords || []}
            placeholder="All Keywords"
          />
          <FilterSelect
            label="City"
            value={filters.city}
            onChange={(value) => updateFilter("city", value)}
            options={options.cities || []}
            placeholder="All Cities"
          />
          <FilterSelect
            label="Sales Member"
            value={filters.salesUser}
            onChange={(value) => updateFilter("salesUser", value)}
            options={options.salesUsers || []}
            placeholder="Whole Team"
          />
          <FilterSelect
            label="Status"
            value={filters.status}
            onChange={(value) => updateFilter("status", value)}
            options={options.statuses || []}
            placeholder="All Statuses"
          />
          <FilterSelect
            label="Quality"
            value={filters.quality}
            onChange={(value) => updateFilter("quality", value)}
            options={options.qualities || []}
            placeholder="All Qualities"
          />
          <FilterSelect
            label="Lead Source"
            value={filters.source}
            onChange={(value) => updateFilter("source", value)}
            options={options.sources || []}
            placeholder="All Sources"
          />
        </div>
        {activeFilterCount > 0 ? (
          <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3">
            <span className="text-xs text-slate-500">
              {activeFilterCount} filter{activeFilterCount > 1 ? "s" : ""} applied
            </span>
            <button
              type="button"
              onClick={() => setFilters(EMPTY_FILTERS)}
              className="text-xs font-semibold text-slate-700 underline hover:text-slate-900"
            >
              Clear all
            </button>
          </div>
        ) : null}
      </Card>

      {error ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
      ) : null}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          Building the report...
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <StatCard
              label="Total Leads"
              value={formatNumber(summary.leads)}
              hint={`${formatNumber(summary.contacted)} worked (${formatPercent(summary.contactedRate)})`}
              trend={<Sparkline data={trend} valueKey="leads" color={SERIES_COLORS.leads} />}
            />
            <StatCard
              label="Sales Qualified"
              value={formatNumber(summary.qualified)}
              hint={`${formatPercent(summary.qualifiedRate)} of all leads`}
              accent="emerald"
              trend={<Sparkline data={trend} valueKey="qualified" color={SERIES_COLORS.qualified} />}
            />
            <StatCard
              label="Revenue"
              value={formatCurrencyShort(summary.revenue)}
              hint={`Avg ${formatCurrencyShort(summary.avgOrderValue)} per sale`}
              accent="indigo"
            />
            <StatCard
              label="Lost"
              value={formatNumber(summary.lost)}
              hint={`${formatPercent(summary.lostRate)} of all leads`}
              accent="rose"
            />
            <StatCard
              label="Paid Leads"
              value={formatNumber(summary.paidLeads)}
              hint={`${formatNumber(summary.paidQualified)} won · ${formatPercent(summary.paidQualifiedRate)}`}
              accent="violet"
            />
            <StatCard
              label="Unpaid Leads"
              value={formatNumber(summary.unpaidLeads)}
              hint={`${formatNumber(summary.unpaidQualified)} won · ${formatPercent(summary.unpaidQualifiedRate)}`}
              accent="amber"
            />
          </div>

          {/* Counted apart from every number above. A tapped WhatsApp button is
              not a lead until an agent maps it by RFID and a number arrives, so
              including these would inflate volume and depress every win rate. */}
          {summary.unmappedClicks > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
              <div className="flex items-center gap-3">
                <span className="text-xl font-bold text-amber-700">
                  {formatNumber(summary.unmappedClicks)}
                </span>
                <div>
                  <p className="text-sm font-semibold text-amber-900">
                    unmapped WhatsApp clicks in this range
                  </p>
                  <p className="text-xs text-amber-700">
                    Not counted as leads anywhere on this page. Each one carries ad attribution and
                    becomes a lead once sales maps it by RFID.
                  </p>
                </div>
              </div>
              <a
                href="/crm/whatsapp-leads"
                className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
              >
                Open WhatsApp leads
              </a>
            </div>
          ) : null}

          <Card
            title="Lead flow over time"
            subtitle="Daily leads against the sales that came out of them."
            action={
              <div className="inline-flex rounded-lg border border-slate-200 p-0.5">
                {[
                  { value: "outcome", label: "Leads vs Won" },
                  { value: "traffic", label: "Paid vs Unpaid" },
                ].map((mode) => (
                  <button
                    key={mode.value}
                    type="button"
                    onClick={() => setTrendMode(mode.value)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                      trendMode === mode.value ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            }
          >
            <TrendChart data={trend} series={trendSeries} />
          </Card>

          <div className="flex flex-wrap gap-1 border-b border-slate-200">
            {TABS.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setTab(item.value)}
                className={`-mb-px border-b-2 px-3.5 py-2 text-sm font-semibold transition ${
                  tab === item.value
                    ? "border-slate-900 text-slate-900"
                    : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {tab === "overview" ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <Card title="Lead status" subtitle="Where every lead in this range currently sits.">
                <DonutChart
                  data={statusLegend}
                  centerLabel="total leads"
                  centerValue={formatNumber(summary.leads)}
                />
              </Card>
              <Card title="Lead quality" subtitle="How the team rated these leads.">
                <DonutChart
                  data={qualityBreakdown.map((item) => ({ ...item, color: qualityColor(item.key) }))}
                  centerLabel="total leads"
                  centerValue={formatNumber(summary.leads)}
                />
              </Card>
              <Card
                title="Why leads are lost"
                subtitle="The reasons agents recorded on closed-lost leads."
              >
                <BarList
                  rows={lostReasonRows(report)}
                  valueKey="count"
                  overlayKey=""
                  limit={10}
                />
              </Card>
              <Card title="Lead source" subtitle="Channel the lead first reached us through.">
                <BarList rows={sourceRows(report)} valueKey="count" overlayKey="qualified" limit={8} />
              </Card>
              <Card
                title="Paid vs unpaid"
                subtitle="Volume is not the question - which side converts is."
                className="lg:col-span-2"
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  {[
                    {
                      label: "Paid traffic",
                      leads: summary.paidLeads,
                      qualified: summary.paidQualified,
                      rate: summary.paidQualifiedRate,
                      revenue: summary.paidRevenue,
                      color: SERIES_COLORS.paid,
                    },
                    {
                      label: "Unpaid traffic",
                      leads: summary.unpaidLeads,
                      qualified: summary.unpaidQualified,
                      rate: summary.unpaidQualifiedRate,
                      revenue: summary.unpaidRevenue,
                      color: SERIES_COLORS.unpaid,
                    },
                  ].map((block) => (
                    <div key={block.label} className="rounded-lg border border-slate-200 p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-sm"
                            style={{ backgroundColor: block.color }}
                          />
                          {block.label}
                        </span>
                        <span className="text-lg font-bold text-slate-900">
                          {formatPercent(block.rate)}
                        </span>
                      </div>
                      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                        {[
                          ["Leads", formatNumber(block.leads)],
                          ["Won", formatNumber(block.qualified)],
                          ["Revenue", formatCurrencyShort(block.revenue)],
                        ].map(([label, value]) => (
                          <div key={label} className="rounded-md bg-slate-50 py-2">
                            <dt className="text-[10px] font-semibold uppercase text-slate-500">{label}</dt>
                            <dd className="mt-0.5 text-sm font-bold text-slate-900">{value}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          ) : null}

          {tab === "campaigns" ? (
            <div className="space-y-4">
              <div className="grid gap-4 lg:grid-cols-2">
                <Card title="Top campaigns by sales" subtitle="Bar is total leads, solid fill is what converted.">
                  <BarList
                    rows={campaignRows.map((row) => ({
                      key: row.key,
                      label: row.name,
                      leads: row.leads,
                      qualified: row.qualified,
                      color: row.isPaid ? SERIES_COLORS.paid : SERIES_COLORS.unpaid,
                    }))}
                    limit={8}
                  />
                </Card>
                <Card title="Status mix legend" subtitle="Used by the composition bar in the table below.">
                  <ul className="flex flex-wrap gap-x-4 gap-y-2">
                    {statusLegend.map((item) => (
                      <li key={item.key} className="flex items-center gap-1.5 text-xs text-slate-700">
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-sm"
                          style={{ backgroundColor: item.color }}
                        />
                        {item.label}
                        <span className="text-slate-400">{formatNumber(item.count)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                    Qualified % is coloured against the {formatPercent(benchmark)} account average:
                    green is beating it, red is falling behind. A campaign with many leads and a red
                    rate is where budget is leaking.
                  </p>
                </Card>
              </div>

              <Card title="Campaign performance" subtitle={`${campaignRows.length} campaigns in this range.`}>
                {campaignRows.length === 0 ? (
                  <ChartEmpty message="No campaign data in this range." />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50">
                        <tr>
                          <SortHeader label="Campaign" sortKey="name" sort={campaignSort} onSort={sortCampaigns} align="left" />
                          <SortHeader label="Leads" sortKey="leads" sort={campaignSort} onSort={sortCampaigns} />
                          <SortHeader label="Worked" sortKey="contacted" sort={campaignSort} onSort={sortCampaigns} />
                          <SortHeader label="Won" sortKey="qualified" sort={campaignSort} onSort={sortCampaigns} />
                          <SortHeader label="Win %" sortKey="qualifiedRate" sort={campaignSort} onSort={sortCampaigns} />
                          <SortHeader label="Hot" sortKey="hot" sort={campaignSort} onSort={sortCampaigns} />
                          <SortHeader label="Revenue" sortKey="revenue" sort={campaignSort} onSort={sortCampaigns} />
                          <th className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            Status mix
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {campaignRows.map((row) => (
                          <tr key={row.key} className="hover:bg-slate-50/70">
                            <td className="max-w-[280px] px-3 py-2.5">
                              <p className="truncate font-medium text-slate-900" title={row.name}>
                                {row.name}
                              </p>
                              <p className="mt-0.5 flex flex-wrap items-center gap-1">
                                <Pill tone={row.isPaid ? "violet" : "sky"}>{row.isPaid ? "Paid" : "Unpaid"}</Pill>
                                {row.channelType ? <Pill>{row.channelType}</Pill> : null}
                                {row.campaignStatus && row.campaignStatus !== "ENABLED" ? (
                                  <Pill tone="amber">{row.campaignStatus}</Pill>
                                ) : null}
                              </p>
                            </td>
                            <td className="px-3 py-2.5 text-right text-slate-700">{formatNumber(row.leads)}</td>
                            <td className="px-3 py-2.5 text-right text-slate-700">{formatNumber(row.contacted)}</td>
                            <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">
                              {formatNumber(row.qualified)}
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <RateCell value={row.qualifiedRate} benchmark={benchmark} />
                            </td>
                            <td className="px-3 py-2.5 text-right text-slate-700">{formatNumber(row.hot)}</td>
                            <td className="px-3 py-2.5 text-right font-medium text-slate-900">
                              {formatCurrencyShort(row.revenue)}
                            </td>
                            <td className="w-44 px-3 py-2.5">
                              <CompositionBar
                                total={row.leads}
                                parts={statusLegend.map((item) => ({
                                  key: item.key,
                                  label: item.label,
                                  color: item.color,
                                  count: row.statuses?.[item.key] || 0,
                                }))}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>
          ) : null}

          {tab === "keywords" ? (
            <Card
              title="Keyword performance"
              subtitle="Search terms recorded on the lead, ranked by sales produced."
            >
              {keywordRows.length === 0 ? (
                <ChartEmpty message="No keyword data in this range." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50">
                      <tr>
                        <SortHeader label="Keyword" sortKey="keyword" sort={keywordSort} onSort={sortKeywords} align="left" />
                        <SortHeader label="Campaign" sortKey="campaignName" sort={keywordSort} onSort={sortKeywords} align="left" />
                        <SortHeader label="Leads" sortKey="leads" sort={keywordSort} onSort={sortKeywords} />
                        <SortHeader label="Won" sortKey="qualified" sort={keywordSort} onSort={sortKeywords} />
                        <SortHeader label="Win %" sortKey="qualifiedRate" sort={keywordSort} onSort={sortKeywords} />
                        <SortHeader label="Hot" sortKey="hot" sort={keywordSort} onSort={sortKeywords} />
                        <SortHeader label="Lost" sortKey="lost" sort={keywordSort} onSort={sortKeywords} />
                        <SortHeader label="Revenue" sortKey="revenue" sort={keywordSort} onSort={sortKeywords} />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {keywordRows.map((row) => (
                        <tr key={`${row.keyword}:${row.campaignName}`} className="hover:bg-slate-50/70">
                          <td className="max-w-[260px] px-3 py-2.5 font-medium text-slate-900">
                            <span className="block truncate" title={row.keyword}>
                              {row.keyword}
                            </span>
                          </td>
                          <td className="max-w-[220px] px-3 py-2.5 text-slate-600">
                            <span className="block truncate" title={row.campaignName}>
                              {row.campaignName}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right text-slate-700">{formatNumber(row.leads)}</td>
                          <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">
                            {formatNumber(row.qualified)}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <RateCell value={row.qualifiedRate} benchmark={benchmark} />
                          </td>
                          <td className="px-3 py-2.5 text-right text-slate-700">{formatNumber(row.hot)}</td>
                          <td className="px-3 py-2.5 text-right text-rose-600">{formatNumber(row.lost)}</td>
                          <td className="px-3 py-2.5 text-right font-medium text-slate-900">
                            {formatCurrencyShort(row.revenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          ) : null}

          {tab === "sales" ? (
            <div className="space-y-4">
              <div className="grid gap-4 lg:grid-cols-2">
                <Card title="Sales won by member" subtitle="Bar is leads handled, solid fill is what they closed.">
                  <BarList
                    rows={salesRows.map((row) => ({
                      key: row.name,
                      label: row.name,
                      leads: row.leads,
                      qualified: row.qualified,
                      color: colorForKey(row.name),
                    }))}
                    limit={10}
                  />
                </Card>
                <Card title="Quality mix by member" subtitle="How each member is rating the leads they hold.">
                  <div className="space-y-3">
                    {salesRows.slice(0, 10).map((row) => (
                      <div key={row.name}>
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-700">{row.name}</span>
                          <span className="text-slate-500">{formatNumber(row.leads)} leads</span>
                        </div>
                        <CompositionBar
                          total={row.leads}
                          parts={qualityBreakdown.map((item) => ({
                            key: item.key,
                            label: item.label,
                            color: qualityColor(item.key),
                            count: row.qualities?.[item.key] || 0,
                          }))}
                        />
                      </div>
                    ))}
                  </div>
                </Card>
              </div>

              <Card title="Sales team performance" subtitle="Ranked by sales closed in this range.">
                {salesRows.length === 0 ? (
                  <ChartEmpty message="No assigned leads in this range." />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50">
                        <tr>
                          <SortHeader label="Sales Member" sortKey="name" sort={salesSort} onSort={sortSales} align="left" />
                          <SortHeader label="Leads" sortKey="leads" sort={salesSort} onSort={sortSales} />
                          <SortHeader label="Worked" sortKey="contacted" sort={salesSort} onSort={sortSales} />
                          <SortHeader label="Worked %" sortKey="contactedRate" sort={salesSort} onSort={sortSales} />
                          <SortHeader label="Won" sortKey="qualified" sort={salesSort} onSort={sortSales} />
                          <SortHeader label="Win %" sortKey="qualifiedRate" sort={salesSort} onSort={sortSales} />
                          <SortHeader label="Revenue" sortKey="revenue" sort={salesSort} onSort={sortSales} />
                          <SortHeader label="Avg Sale" sortKey="avgOrderValue" sort={salesSort} onSort={sortSales} />
                          <th className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            Status mix
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {salesRows.map((row) => (
                          <tr key={row.name} className="hover:bg-slate-50/70">
                            <td className="px-3 py-2.5 font-medium text-slate-900">{row.name}</td>
                            <td className="px-3 py-2.5 text-right text-slate-700">{formatNumber(row.leads)}</td>
                            <td className="px-3 py-2.5 text-right text-slate-700">{formatNumber(row.contacted)}</td>
                            <td className="px-3 py-2.5 text-right text-slate-600">
                              {formatPercent(row.contactedRate)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">
                              {formatNumber(row.qualified)}
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <RateCell value={row.qualifiedRate} benchmark={benchmark} />
                            </td>
                            <td className="px-3 py-2.5 text-right font-medium text-slate-900">
                              {formatCurrencyShort(row.revenue)}
                            </td>
                            <td className="px-3 py-2.5 text-right text-slate-600">
                              {formatCurrencyShort(row.avgOrderValue)}
                            </td>
                            <td className="w-44 px-3 py-2.5">
                              <CompositionBar
                                total={row.leads}
                                parts={statusLegend.map((item) => ({
                                  key: item.key,
                                  label: item.label,
                                  color: item.color,
                                  count: row.statuses?.[item.key] || 0,
                                }))}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>
          ) : null}

          {tab === "locations" ? (
            <div className="grid gap-4 lg:grid-cols-3">
              <Card title="Top cities by sales" subtitle="Spelling variants are folded into one city.">
                <BarList
                  rows={locationRows.map((row) => ({
                    key: row.city,
                    label: row.city,
                    leads: row.leads,
                    qualified: row.qualified,
                    color: colorForKey(row.city),
                  }))}
                  limit={10}
                />
              </Card>
              <Card title="Location performance" className="lg:col-span-2">
                {locationRows.length === 0 ? (
                  <ChartEmpty message="No location data in this range." />
                ) : (
                  <div className="max-h-[520px] overflow-auto">
                    <table className="min-w-full text-sm">
                      <thead className="sticky top-0 border-b border-slate-200 bg-slate-50">
                        <tr>
                          <SortHeader label="City" sortKey="city" sort={locationSort} onSort={sortLocations} align="left" />
                          <SortHeader label="Leads" sortKey="leads" sort={locationSort} onSort={sortLocations} />
                          <SortHeader label="Paid" sortKey="paid" sort={locationSort} onSort={sortLocations} />
                          <SortHeader label="Won" sortKey="qualified" sort={locationSort} onSort={sortLocations} />
                          <SortHeader label="Win %" sortKey="qualifiedRate" sort={locationSort} onSort={sortLocations} />
                          <SortHeader label="Revenue" sortKey="revenue" sort={locationSort} onSort={sortLocations} />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {locationRows.map((row) => (
                          <tr key={row.city} className="hover:bg-slate-50/70">
                            <td className="px-3 py-2.5 font-medium text-slate-900">{row.city}</td>
                            <td className="px-3 py-2.5 text-right text-slate-700">{formatNumber(row.leads)}</td>
                            <td className="px-3 py-2.5 text-right text-violet-700">{formatNumber(row.paid)}</td>
                            <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">
                              {formatNumber(row.qualified)}
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <RateCell value={row.qualifiedRate} benchmark={benchmark} />
                            </td>
                            <td className="px-3 py-2.5 text-right font-medium text-slate-900">
                              {formatCurrencyFull(row.revenue)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>
          ) : null}

          {tab === "landing" ? (
            <Card
              title="Landing pages"
              subtitle="Where visitors actually entered the site. Traffic data, not lead data."
              action={
                landing?.landingPages ? (
                  <span className="text-xs text-slate-500">
                    Page {landing.landingPages.page || 1} / {landing.landingPages.totalPages || 1}
                  </span>
                ) : null
              }
            >
              {landingLoading ? (
                <ChartEmpty message="Loading landing analytics..." />
              ) : (landing?.landingPages?.rows || []).length === 0 ? (
                <ChartEmpty message="No landing page data in this range." />
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    {[
                      ["Landing Views", landing.summary?.landingViews],
                      ["Unique Visitors", landing.summary?.uniqueVisitors],
                      ["Landing Pages", landing.summary?.landingPages],
                      ["Paid Landings", landing.summary?.paidLandings],
                      ["Unpaid Landings", landing.summary?.unpaidLandings],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-lg border border-slate-200 p-3">
                        <p className="text-[10px] font-semibold uppercase text-slate-500">{label}</p>
                        <p className="mt-1 text-lg font-bold text-slate-900">{formatNumber(value)}</p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 overflow-x-auto">
                    <table className="min-w-full text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50">
                        <tr>
                          {["Landing Page", "Source", "Campaign", "Keyword", "Location", "Device"].map((label) => (
                            <th
                              key={label}
                              className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                            >
                              {label}
                            </th>
                          ))}
                          {["Views", "Visitors"].map((label) => (
                            <th
                              key={label}
                              className="px-3 py-2 text-right text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                            >
                              {label}
                            </th>
                          ))}
                          <th className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            Last Landed
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {landing.landingPages.rows.map((row) => (
                          <tr key={`${row.pagePath}:${row.pageUrl}`} className="hover:bg-slate-50/70">
                            <td className="max-w-[300px] px-3 py-2.5">
                              <p className="truncate font-medium text-slate-900" title={row.pageUrl || row.pagePath}>
                                {row.pagePath || row.pageUrl || "-"}
                              </p>
                            </td>
                            <td className="px-3 py-2.5 text-slate-700">{row.source || "direct"}</td>
                            <td className="px-3 py-2.5 text-slate-700">{row.campaign || "-"}</td>
                            <td className="px-3 py-2.5 text-slate-700">{row.keyword || "-"}</td>
                            <td className="px-3 py-2.5 text-slate-700">{row.location || "Unknown"}</td>
                            <td className="px-3 py-2.5 text-slate-700">{row.device || "unknown"}</td>
                            <td className="px-3 py-2.5 text-right text-slate-700">{formatNumber(row.landingViews)}</td>
                            <td className="px-3 py-2.5 text-right text-slate-700">{formatNumber(row.uniqueVisitors)}</td>
                            <td className="px-3 py-2.5 text-xs text-slate-600">{formatDateTime(row.lastLandedAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="mt-4 flex justify-end">
                    <AdminPaginationControls
                      currentPage={landing.landingPages.page || landingPage}
                      totalPages={landing.landingPages.totalPages || 1}
                      size="xs"
                      onPageChange={(nextPage) => setLandingPage(nextPage)}
                    />
                  </div>
                </>
              )}
            </Card>
          ) : null}

          {tab === "journeys" ? (
            <JourneysTab data={journeys} loading={journeysLoading} error={journeysError} />
          ) : null}

          {tab === "waste" ? (
            <WasteTab data={journeys} loading={journeysLoading} error={journeysError} />
          ) : null}
        </>
      )}
    </section>
  );
}

/** Channel names are Google's enum; shown as-is but shortened where it is long. */
function channelLabel(value) {
  const key = normalizeText(value).toUpperCase();
  if (!key) return "Other";
  if (key === "PERFORMANCE_MAX") return "PMax";
  if (key === "DEMAND_GEN") return "Demand Gen";
  return key.charAt(0) + key.slice(1).toLowerCase();
}

function JourneyStep({ step, last }) {
  return (
    <>
      <span
        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5"
        title={`${step.name} (${step.id})`}
      >
        <span className="max-w-[190px] truncate font-medium text-slate-800">{step.name}</span>
        <span className="text-[10px] uppercase text-slate-500">{channelLabel(step.channel)}</span>
      </span>
      {last ? null : <span className="px-1 text-slate-400">&rarr;</span>}
    </>
  );
}

function JourneysTab({ data, loading, error }) {
  const summary = data?.summary || {};
  const cohorts = data?.cohorts || [];
  const conversions = data?.conversions || {};
  const transitions = data?.transitions || [];
  const channelTransitions = data?.channelTransitions || [];
  const samples = data?.journeySamples || [];

  if (loading) {
    return (
      <Card title="Repeat customers" subtitle="Rebuilding journeys from visitor events...">
        <ChartEmpty message="Loading visitor journeys..." />
      </Card>
    );
  }
  if (error) {
    return (
      <Card title="Repeat customers" subtitle="Journeys could not be loaded.">
        <ChartEmpty message={error} />
      </Card>
    );
  }
  if (!data) {
    return (
      <Card title="Repeat customers" subtitle="">
        <ChartEmpty message="No journey data in this range." />
      </Card>
    );
  }

  const best = cohorts.reduce((top, row) => (row.leadRate > (top?.leadRate ?? -1) ? row : top), null);

  return (
    <>
      <Card
        title="Repeat customers"
        subtitle="One row per visitor, not per lead. The rest of this report credits the last click only; this counts every campaign a person saw before they bought."
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            ["Visitors", summary.visitors],
            ["Came Back", summary.repeatVisitors],
            ["Saw a Paid Ad", summary.paidVisitors],
            ["Saw 2+ Campaigns", summary.multiCampaignVisitors],
            ["Became a Lead", summary.leadsMatched],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg border border-slate-200 p-3">
              <p className="text-[10px] font-semibold uppercase text-slate-500">{label}</p>
              <p className="mt-1 text-lg font-bold text-slate-900">{formatNumber(value)}</p>
            </div>
          ))}
        </div>

        {conversions.total > 0 ? (
          <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900">
            <strong>{formatNumber(conversions.repeat)}</strong> of{" "}
            <strong>{formatNumber(conversions.total)}</strong> sales-qualified customers
            {" "}({formatPercent(conversions.repeatShare)}) visited more than once before converting.
            {conversions.multiCampaign > 0 ? (
              <>
                {" "}
                {formatNumber(conversions.multiCampaign)} of them saw more than one campaign.
              </>
            ) : null}
          </p>
        ) : null}

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr>
                <th className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Visitor Group
                </th>
                {["Visitors", "Leads", "Lead Rate", "Sales", "Sale Rate"].map((label) => (
                  <th
                    key={label}
                    className="px-3 py-2 text-right text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cohorts.map((row) => (
                <tr
                  key={row.label}
                  className={`hover:bg-slate-50/70 ${row === best ? "bg-emerald-50/50" : ""}`}
                >
                  <td className="px-3 py-2.5">
                    <p className="font-medium text-slate-900">{row.label}</p>
                    {row.hint ? <p className="text-xs text-slate-500">{row.hint}</p> : null}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-700">{formatNumber(row.visitors)}</td>
                  <td className="px-3 py-2.5 text-right text-slate-700">{formatNumber(row.leads)}</td>
                  <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                    {formatPercent(row.leadRate)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-700">{formatNumber(row.qualified)}</td>
                  <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                    {formatPercent(row.qualifiedRate)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Channel hand-offs" subtitle="Where a visitor was last seen, and where they turned up next.">
          {channelTransitions.length === 0 ? (
            <ChartEmpty message="No visitor crossed between channels in this range." />
          ) : (
            <BarList
              rows={channelTransitions.map((row) => ({
                key: `${row.from}->${row.to}`,
                label: `${channelLabel(row.from)} → ${channelLabel(row.to)}`,
                count: row.count,
                color: colorForKey(row.from),
              }))}
              valueKey="count"
              overlayKey=""
              limit={10}
            />
          )}
        </Card>

        <Card title="Campaign hand-offs" subtitle="The same thing, campaign by campaign.">
          {transitions.length === 0 ? (
            <ChartEmpty message="No campaign-to-campaign movement in this range." />
          ) : (
            <div className="max-h-[320px] overflow-y-auto">
              <table className="min-w-full text-sm">
                <tbody className="divide-y divide-slate-100">
                  {transitions.map((row) => (
                    <tr key={`${row.from}:${row.to}`} className="hover:bg-slate-50/70">
                      <td className="px-2 py-2 text-xs">
                        <span className="text-slate-800" title={row.from}>
                          {row.fromName}
                        </span>
                        <span className="px-1.5 text-slate-400">&rarr;</span>
                        <span className="text-slate-800" title={row.to}>
                          {row.toName}
                        </span>
                      </td>
                      <td className="w-16 px-2 py-2 text-right font-semibold text-slate-900">
                        {formatNumber(row.count)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <Card
        className="mt-4"
        title="Journeys that ended in a sale"
        subtitle="Real paths, longest first. Every campaign here contributed to the sale; the report elsewhere credits only the last one."
      >
        {samples.length === 0 ? (
          <ChartEmpty message="No multi-campaign journey converted in this range." />
        ) : (
          <div className="space-y-2">
            {samples.map((row) => (
              <div
                key={row.rfid}
                className="flex flex-wrap items-center gap-y-1 rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                <span className="mr-3 font-mono text-[11px] text-slate-500">{row.rfid}</span>
                {row.steps.map((step, index) => (
                  <JourneyStep
                    key={`${step.id}-${index}`}
                    step={step}
                    last={index === row.steps.length - 1}
                  />
                ))}
                <span className="ml-3 text-slate-500">{formatNumber(row.sessions)} sessions</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <p className="mt-3 text-xs text-slate-500">
        A visitor is a browser, so the same person on a phone and a laptop counts twice and their
        journey is split. Every repeat number above is therefore a floor. Leads that converted after
        this date range closed are not counted
        {summary.leadsWithoutEvents ? (
          <>, and {formatNumber(summary.leadsWithoutEvents)} lead(s) in this range have no visitor
          events to build a journey from</>
        ) : null}
        .
      </p>
    </>
  );
}

function WasteTab({ data, loading, error }) {
  const [dimension, setDimension] = useState("keywords");

  if (loading) {
    return (
      <Card title="Wasted traffic" subtitle="Checking what arrived and never asked for anything...">
        <ChartEmpty message="Loading traffic analysis..." />
      </Card>
    );
  }
  if (error) {
    return (
      <Card title="Wasted traffic" subtitle="Traffic analysis could not be loaded.">
        <ChartEmpty message={error} />
      </Card>
    );
  }

  const waste = data?.waste || {};
  const rows = waste[dimension] || [];
  const dead = rows.filter((row) => row.leads === 0);
  const deadVisitors = dead.reduce((sum, row) => sum + Number(row.visitors || 0), 0);

  const DIMENSIONS = [
    { value: "keywords", label: "Keywords" },
    { value: "campaigns", label: "Campaigns" },
    { value: "landingPages", label: "Landing Pages" },
  ];

  return (
    <Card
      title="Wasted traffic"
      subtitle="Visitors who arrived and never became a lead. Sorted worst first - this table exists to find what to cut."
      action={
        <div className="flex rounded-lg border border-slate-200 p-0.5">
          {DIMENSIONS.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setDimension(item.value)}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                dimension === item.value
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      }
    >
      {rows.length === 0 ? (
        <ChartEmpty message="No traffic data in this range." />
      ) : (
        <>
          {dead.length > 0 ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
              <strong>{formatNumber(dead.length)}</strong>{" "}
              {dimension === "keywords" ? "keyword(s)" : dimension === "campaigns" ? "campaign(s)" : "page(s)"}{" "}
              brought <strong>{formatNumber(deadVisitors)}</strong> visitors and produced not one
              lead.
            </p>
          ) : null}

          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50">
                <tr>
                  <th className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    {dimension === "keywords" ? "Keyword" : dimension === "campaigns" ? "Campaign" : "Landing Page"}
                  </th>
                  {["Visitors", "Views", "Leads", "Lead Rate", "Sales"].map((label) => (
                    <th
                      key={label}
                      className="px-3 py-2 text-right text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr
                    key={row.key}
                    className={`hover:bg-slate-50/70 ${row.leads === 0 ? "bg-amber-50/40" : ""}`}
                  >
                    <td className="max-w-[380px] px-3 py-2.5">
                      <p className="truncate font-medium text-slate-900" title={row.key}>
                        {row.label || row.key}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-700">{formatNumber(row.visitors)}</td>
                    <td className="px-3 py-2.5 text-right text-slate-500">{formatNumber(row.events)}</td>
                    <td className="px-3 py-2.5 text-right text-slate-700">{formatNumber(row.leads)}</td>
                    <td
                      className={`px-3 py-2.5 text-right font-semibold ${
                        row.leads === 0 ? "text-amber-700" : "text-slate-900"
                      }`}
                    >
                      {formatPercent(row.leadRate)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-700">{formatNumber(row.qualified)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-3 text-xs text-slate-500">
            A visitor counts as a lead if any lead in this range carries their browser id. Somebody
            who called the shop instead of filling a form will look like waste here, so read a zero
            next to real volume as a question, not a verdict.
          </p>
        </>
      )}
    </Card>
  );
}

function lostReasonRows(report) {
  return (report?.lostReasons || []).map((item) => ({
    key: item.key,
    label: item.label,
    count: item.count,
    color: statusColor("lost"),
  }));
}

function sourceRows(report) {
  return (report?.sources || []).map((item) => ({
    key: item.key,
    label: item.label,
    count: item.count,
    qualified: item.qualified,
    color: colorForKey(item.key),
  }));
}
