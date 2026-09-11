"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AdminPaginationControls from "@/components/admin/AdminPaginationControls";

/**
 * Read-only visibility for the offline conversion upload queue.
 *
 * There is deliberately no retry, edit or delete control here. The drain
 * endpoint is the only thing allowed to move a row through its states; a
 * "retry" button would be a second author on that state machine.
 */

const STATUS_OPTIONS = [
  { key: "", label: "All Statuses" },
  { key: "pending", label: "Pending" },
  { key: "sent", label: "Sent" },
  { key: "failed", label: "Failed" },
  { key: "permanent_failed", label: "Permanent Failed" },
  { key: "skipped", label: "Skipped" },
];

/**
 * Every kind the uploader can enqueue (CONVERSION_KIND in
 * utils/googleAdsConversion.js). There is no "All Types" entry here because
 * this filter is multi-select: selecting nothing already means all.
 */
const KIND_OPTIONS = [
  { key: "potential_lead", label: "Potential Lead" },
  { key: "sales_qualified", label: "Sales Qualified" },
  { key: "whatsapp_mapped", label: "WhatsApp Mapped" },
];

/**
 * WhatsApp is the loudest kind by row count and carries no value, so it would
 * bury the two revenue-signal conversions in the default view. It stays
 * available in the dropdown, just not pre-selected.
 */
const DEFAULT_KINDS = ["potential_lead", "sales_qualified"];

const CLIENT_TYPE_OPTIONS = [
  { key: "", label: "All Client Types" },
  { key: "individual", label: "Individual" },
  { key: "corporate", label: "Corporate" },
  { key: "not_specified", label: "Not Specified" },
];

const CLICK_ID_OPTIONS = [
  { key: "", label: "All Click IDs" },
  { key: "gclid", label: "gclid" },
  { key: "gbraid", label: "gbraid" },
  { key: "wbraid", label: "wbraid" },
  { key: "none", label: "None" },
];

const PAGE_SIZE_OPTIONS = [25, 50, 100];

const STATUS_LABELS = {
  pending: "Pending",
  sent: "Sent",
  failed: "Failed",
  permanent_failed: "Permanent Failed",
  skipped: "Skipped",
};

const KIND_LABELS = {
  potential_lead: "Potential Lead",
  sales_qualified: "Sales Qualified",
  whatsapp_mapped: "WhatsApp Mapped",
};

const CLIENT_TYPE_LABELS = {
  individual: "Individual",
  corporate: "Corporate",
  not_specified: "Not Specified",
};

function normalizeText(value) {
  return String(value || "").trim();
}

/** Conversion times are judged in IST - that is the timezone the business runs in. */
function formatIst(value, { dateOnly = false } = {}) {
  const text = normalizeText(value);
  if (!text) {
    return "-";
  }
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "short",
    day: "2-digit",
    ...(dateOnly ? {} : { hour: "2-digit", minute: "2-digit", hour12: true }),
  });
}

function formatRupees(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return "-";
  }
  return `₹${amount.toLocaleString("en-IN")}`;
}

function statusPillClass(status) {
  const key = normalizeText(status).toLowerCase();
  if (key === "sent") return "bg-emerald-100 text-emerald-700";
  if (key === "pending") return "bg-amber-100 text-amber-700";
  if (key === "failed") return "bg-rose-100 text-rose-700";
  if (key === "permanent_failed") return "bg-red-200 text-red-900";
  if (key === "skipped") return "bg-slate-200 text-slate-600";
  return "bg-slate-100 text-slate-700";
}

function kindPillClass(kind) {
  const key = normalizeText(kind).toLowerCase();
  if (key === "sales_qualified") return "bg-violet-100 text-violet-700";
  if (key === "whatsapp_mapped") return "bg-emerald-100 text-emerald-700";
  return "bg-sky-100 text-sky-700";
}

/**
 * gbraid and wbraid are visually separated from gclid on purpose. They arrive
 * from iOS / app / PMax surfaces where gclid is absent, and no gbraid
 * conversion has ever been uploaded from production - so an operator needs to
 * spot one instantly rather than read the label.
 */
function clickIdPillClass(type) {
  const key = normalizeText(type).toLowerCase();
  if (key === "gclid") return "bg-blue-100 text-blue-700";
  if (key === "gbraid") return "bg-orange-100 text-orange-800 ring-1 ring-orange-400";
  if (key === "wbraid") return "bg-fuchsia-100 text-fuchsia-800 ring-1 ring-fuchsia-400";
  return "bg-slate-100 text-slate-500";
}

function toDateInput(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function defaultFilters() {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 30);
  return {
    dateFrom: toDateInput(from),
    dateTo: toDateInput(to),
    status: "",
    conversionKind: [...DEFAULT_KINDS],
    clientType: "",
    clickIdType: "",
    search: "",
  };
}

/**
 * Checkbox dropdown for a multi-value filter.
 *
 * Selecting nothing means "no filter", which is the same thing the old single
 * select's empty option meant - so an operator who clears every box gets every
 * type back rather than an empty table they have to debug.
 */
function MultiSelectFilter({ options, selected, onChange, allLabel, title }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    function handlePointerDown(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function toggle(key) {
    onChange(
      selected.includes(key)
        ? selected.filter((item) => item !== key)
        : [...selected, key],
    );
  }

  const summary = useMemo(() => {
    if (selected.length === 0 || selected.length === options.length) {
      return allLabel;
    }
    if (selected.length === 1) {
      return options.find((item) => item.key === selected[0])?.label || allLabel;
    }
    return `${selected.length} selected`;
  }, [allLabel, options, selected]);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        title={title}
        onClick={() => setOpen((previous) => !previous)}
        className="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-slate-300 px-3 text-left text-sm text-slate-800"
      >
        <span className="truncate">{summary}</span>
        <span className="text-[10px] text-slate-400">▼</span>
      </button>

      {open ? (
        <div className="absolute left-0 right-0 z-20 mt-1 rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
          {options.map((item) => (
            <label
              key={item.key}
              className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
            >
              <input
                type="checkbox"
                checked={selected.includes(item.key)}
                onChange={() => toggle(item.key)}
                className="h-4 w-4 rounded border-slate-300"
              />
              <span>{item.label}</span>
            </label>
          ))}
          <div className="mt-1 flex items-center gap-2 border-t border-slate-100 px-2 py-1.5">
            <button
              type="button"
              onClick={() => onChange(options.map((item) => item.key))}
              className="text-[11px] font-semibold text-indigo-600 hover:underline"
            >
              Select all
            </button>
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-[11px] font-semibold text-slate-500 hover:underline"
            >
              Clear
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SummaryCard({ label, value, tone = "slate", hint = "" }) {
  const tones = {
    slate: "border-slate-200 bg-white text-slate-900",
    green: "border-emerald-200 bg-emerald-50 text-emerald-800",
    yellow: "border-amber-200 bg-amber-50 text-amber-800",
    red: "border-rose-200 bg-rose-50 text-rose-800",
    grey: "border-slate-200 bg-slate-50 text-slate-600",
    indigo: "border-indigo-200 bg-indigo-50 text-indigo-800",
  };
  return (
    <div className={`rounded-xl border p-4 shadow-sm ${tones[tone] || tones.slate}`}>
      <p className="text-xs font-semibold uppercase tracking-wide opacity-70">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
      {hint ? <p className="mt-0.5 text-[11px] opacity-70">{hint}</p> : null}
    </div>
  );
}

function SortableHeader({ label, field, sortBy, sortDir, onSort, className = "" }) {
  const active = sortBy === field;
  return (
    <th className={`px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500 ${className}`}>
      <button
        type="button"
        onClick={() => onSort(field)}
        className="inline-flex items-center gap-1 uppercase transition hover:text-slate-900"
      >
        {label}
        <span className={active ? "text-slate-900" : "text-slate-300"}>
          {active && sortDir === "asc" ? "▲" : "▼"}
        </span>
      </button>
    </th>
  );
}

function CopyableId({ value }) {
  const [copied, setCopied] = useState(false);
  if (!value) {
    return <span className="text-slate-400">-</span>;
  }
  return (
    <button
      type="button"
      title={value}
      onClick={() => {
        if (typeof navigator !== "undefined" && navigator.clipboard) {
          navigator.clipboard.writeText(value).then(
            () => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            },
            () => {},
          );
        }
      }}
      className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-600 transition hover:bg-slate-100"
    >
      {copied ? "Copied" : `${value.slice(0, 8)}…`}
    </button>
  );
}

export default function GoogleConversionsPage() {
  const [filters, setFilters] = useState(defaultFilters);
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({
    total: 0, sent: 0, pending: 0, failed: 0, permanentFailed: 0, skipped: 0, sentValue: 0,
  });
  const [pagination, setPagination] = useState({ page: 1, limit: 25, totalCount: 0, totalPages: 1 });
  const [sortBy, setSortBy] = useState("conversionAt");
  const [sortDir, setSortDir] = useState("desc");
  // Starts true: the first fetch is kicked off on mount, so a false here makes
  // the first paint claim "no conversions match" before anything was asked.
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const buildParams = useCallback(
    (page, limit) => {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        sortBy,
        sortDir,
      });
      Object.entries(filters).forEach(([key, value]) => {
        // Multi-value filters go over as a comma list; an empty one is omitted
        // entirely so the server reads it as "no filter" rather than "match
        // nothing".
        if (Array.isArray(value)) {
          if (value.length > 0) {
            params.set(key, value.join(","));
          }
          return;
        }
        const text = normalizeText(value);
        if (text) {
          params.set(key, text);
        }
      });
      return params;
    },
    [filters, sortBy, sortDir],
  );

  const load = useCallback(
    async (page = 1, limit = pagination.limit) => {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(
          `/api/admin/crm/conversion-queue?${buildParams(page, limit).toString()}`,
          { credentials: "include" },
        );
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload?.success) {
          throw new Error(payload?.message || "Failed to load conversion uploads.");
        }
        setRows(Array.isArray(payload.rows) ? payload.rows : []);
        setSummary(payload.summary || {});
        setPagination({
          page: Number(payload?.pagination?.page) || 1,
          limit: Number(payload?.pagination?.limit) || limit,
          totalCount: Number(payload?.pagination?.totalCount) || 0,
          totalPages: Number(payload?.pagination?.totalPages) || 1,
        });
      } catch (loadError) {
        setError(loadError?.message || "Failed to load conversion uploads.");
        setRows([]);
      } finally {
        setLoading(false);
      }
    },
    [buildParams, pagination.limit],
  );

  // Sorting re-queries the server - the page only ever holds one page of rows.
  useEffect(() => {
    load(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortBy, sortDir]);

  function handleSort(field) {
    if (sortBy === field) {
      setSortDir((previous) => (previous === "asc" ? "desc" : "asc"));
      return;
    }
    setSortBy(field);
    setSortDir("desc");
  }

  const failedTotal = useMemo(
    () => (Number(summary.failed) || 0) + (Number(summary.permanentFailed) || 0),
    [summary.failed, summary.permanentFailed],
  );

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Google Conversions</h1>
        <p className="text-sm text-slate-600">
          Offline conversion uploads sent to Google Ads. Read-only - the drain job owns every status change.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <SummaryCard label="Total" value={summary.total || 0} />
        <SummaryCard label="Sent" value={summary.sent || 0} tone="green" />
        <SummaryCard label="Pending" value={summary.pending || 0} tone="yellow" />
        <SummaryCard
          label="Failed"
          value={failedTotal}
          tone="red"
          hint={`${summary.permanentFailed || 0} permanent`}
        />
        <SummaryCard label="Skipped" value={summary.skipped || 0} tone="grey" />
        <SummaryCard
          label="Value Sent"
          value={formatRupees(summary.sentValue || 0)}
          tone="indigo"
          hint="sent rows only"
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="text"
            value={filters.search}
            onChange={(event) => setFilters((previous) => ({ ...previous, search: event.target.value }))}
            placeholder="Lead name or mobile"
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
          />
          <select
            value={filters.status}
            onChange={(event) => setFilters((previous) => ({ ...previous, status: event.target.value }))}
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
          >
            {STATUS_OPTIONS.map((item) => (
              <option key={item.key} value={item.key}>{item.label}</option>
            ))}
          </select>
          <MultiSelectFilter
            options={KIND_OPTIONS}
            selected={filters.conversionKind}
            onChange={(next) => setFilters((previous) => ({ ...previous, conversionKind: next }))}
            allLabel="All Types"
            title="Conversion type"
          />
          <select
            value={filters.clientType}
            onChange={(event) => setFilters((previous) => ({ ...previous, clientType: event.target.value }))}
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
          >
            {CLIENT_TYPE_OPTIONS.map((item) => (
              <option key={item.key} value={item.key}>{item.label}</option>
            ))}
          </select>
          <select
            value={filters.clickIdType}
            onChange={(event) => setFilters((previous) => ({ ...previous, clickIdType: event.target.value }))}
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
          >
            {CLICK_ID_OPTIONS.map((item) => (
              <option key={item.key} value={item.key}>{item.label}</option>
            ))}
          </select>
          <input
            type="date"
            value={filters.dateFrom}
            onChange={(event) => setFilters((previous) => ({ ...previous, dateFrom: event.target.value }))}
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
            title="Conversion date from"
          />
          <input
            type="date"
            value={filters.dateTo}
            onChange={(event) => setFilters((previous) => ({ ...previous, dateTo: event.target.value }))}
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
            title="Conversion date to"
          />
          <select
            value={pagination.limit}
            onChange={(event) => {
              const nextLimit = Number(event.target.value) || 25;
              setPagination((previous) => ({ ...previous, limit: nextLimit }));
              load(1, nextLimit);
            }}
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>{size} per page</option>
            ))}
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => load(1)}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
          >
            Apply Filters
          </button>
          <button
            type="button"
            onClick={() => {
              setFilters(defaultFilters());
              setTimeout(() => load(1), 0);
            }}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
          >
            Reset
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">{pagination.totalCount} conversions found</p>
          <p className="text-xs text-slate-500">
            Page {pagination.page} of {pagination.totalPages}
          </p>
        </div>

        {error ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>
        ) : null}

        {loading ? <p className="py-6 text-center text-sm text-slate-500">Loading...</p> : null}

        {!loading && !error && rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">No conversions match these filters.</p>
        ) : null}

        {!loading && rows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-[1600px] divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <SortableHeader label="Conversion Date" field="conversionAt" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Lead</th>
                  <SortableHeader label="Type" field="conversionKind" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Client Type</th>
                  <SortableHeader label="Value" field="value" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Click ID Type</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Click ID</th>
                  <SortableHeader label="Status" field="status" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Reason</th>
                  <SortableHeader label="Attempts" field="attemptCount" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                  <SortableHeader label="Enqueued At" field="createdAt" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                  <SortableHeader label="Sent At" field="sentAt" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Request ID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-700">
                      {formatIst(row.conversionAt)}
                    </td>
                    <td className="px-3 py-2 text-xs">
                      {row.leadId ? (
                        <Link
                          href={`/crm/leads/${row.leadId}`}
                          className="font-semibold text-indigo-600 hover:underline"
                        >
                          {row.leadName || "(no name)"}
                        </Link>
                      ) : (
                        <span className="text-slate-400">(lead missing)</span>
                      )}
                      <div className="text-slate-500">{row.leadMobile || "-"}</div>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${kindPillClass(row.conversionKind)}`}>
                        {KIND_LABELS[row.conversionKind] || row.conversionKind || "-"}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-700">
                      {CLIENT_TYPE_LABELS[row.clientType] || row.clientType || "-"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs font-semibold text-slate-800">
                      {formatRupees(row.value)}
                    </td>
                    <td className="px-3 py-2">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${clickIdPillClass(row.clickIdType)}`}>
                        {row.clickIdType || "none"}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-xs">
                      {row.clickIdValue ? (
                        <span
                          title={row.clickIdValue}
                          className="cursor-help font-mono text-[11px] text-slate-600"
                        >
                          {row.clickIdValue.slice(0, 12)}
                          {row.clickIdValue.length > 12 ? "…" : ""}
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusPillClass(row.status)}`}>
                        {STATUS_LABELS[row.status] || row.status || "-"}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-600">
                      {row.lastError ? (
                        <span title={row.lastError} className="cursor-help">
                          {row.lastError.length > 40 ? `${row.lastError.slice(0, 40)}…` : row.lastError}
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-700">{row.attemptCount}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-600">
                      {formatIst(row.enqueuedAt)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-600">
                      {formatIst(row.sentAt)}
                    </td>
                    <td className="px-3 py-2 text-xs">
                      <CopyableId value={row.requestId} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {pagination.totalPages > 1 ? (
          <div className="mt-4 flex justify-end">
            <AdminPaginationControls
              currentPage={pagination.page}
              totalPages={pagination.totalPages}
              disabled={loading}
              onPageChange={(nextPage) => load(nextPage)}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
