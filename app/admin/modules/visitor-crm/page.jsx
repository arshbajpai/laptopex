"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

const RANGE_OPTIONS = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
];

const SOURCE_OPTIONS = [
  { value: "", label: "All Sources" },
  { value: "form", label: "Form" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "order", label: "Order" },
];

const STATUS_OPTIONS = [
  { value: "", label: "All Status" },
  { value: "new", label: "New" },
  { value: "interested", label: "Interested" },
  { value: "follow_up", label: "Follow Up" },
  { value: "converted", label: "Converted" },
  { value: "not_interested", label: "Not Interested" },
];

function normalizeText(value) {
  return String(value || "").trim();
}

function formatPercent(value) {
  const safe = Number(value) || 0;
  return `${safe.toFixed(1)}%`;
}

function formatDate(value) {
  const text = normalizeText(value);
  if (!text) {
    return "-";
  }
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  return date.toLocaleString("en-IN");
}

function formatDuration(seconds) {
  const safe = Math.max(0, Number(seconds) || 0);
  const minutes = Math.floor(safe / 60);
  const remaining = safe % 60;
  if (minutes <= 0) {
    return `${remaining}s`;
  }
  return `${minutes}m ${remaining}s`;
}

function SummaryCard({ title, value, subValue = "" }) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</p>
      <p className="mt-2 text-3xl font-bold text-slate-900">{value}</p>
      {subValue ? <p className="mt-1 text-xs text-slate-500">{subValue}</p> : null}
    </article>
  );
}

function BarList({ title, rows = [], keyLabel = "label", valueLabel = "count" }) {
  const maxValue = rows.reduce((maximum, row) => {
    const value = Number(row?.[valueLabel] ?? row?.count ?? row?.leads ?? 0) || 0;
    return Math.max(maximum, value);
  }, 0);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">No data found.</p>
      ) : (
        <div className="mt-3 space-y-3">
          {rows.map((row, index) => {
            const label = normalizeText(row?.[keyLabel] || row?.label || row?.source || row?.city || row?.campaign || row?.path || "Unknown");
            const value = Number(row?.[valueLabel] ?? row?.count ?? row?.leads ?? 0) || 0;
            const percentage = Number(row?.percentage ?? 0) || (maxValue > 0 ? (value / maxValue) * 100 : 0);
            return (
              <div key={`${label}-${index}`}>
                <div className="mb-1 flex items-center justify-between text-xs text-slate-600">
                  <span className="truncate pr-2">{label}</span>
                  <span>{value}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100">
                  <div
                    className="h-2 rounded-full bg-slate-900"
                    style={{ width: `${Math.max(4, Math.min(100, percentage || value))}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default function AdminVisitorCrmPage() {
  const [range, setRange] = useState("7d");
  const [analytics, setAnalytics] = useState(null);
  const [leads, setLeads] = useState([]);
  const [loadingAnalytics, setLoadingAnalytics] = useState(true);
  const [loadingLeads, setLoadingLeads] = useState(true);
  const [error, setError] = useState("");
  const [leadError, setLeadError] = useState("");
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [draftByLeadId, setDraftByLeadId] = useState({});
  const [savingLeadId, setSavingLeadId] = useState("");

  const loadAnalytics = useCallback(async (nextRange = range) => {
    setLoadingAnalytics(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/modules/visitor-crm?range=${encodeURIComponent(nextRange)}`, {
        method: "GET",
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to load analytics.");
        return;
      }
      setAnalytics(payload);
    } catch {
      setError("Failed to load analytics.");
    } finally {
      setLoadingAnalytics(false);
    }
  }, [range]);

  const loadLeads = useCallback(async (nextPage = page) => {
    setLoadingLeads(true);
    setLeadError("");
    try {
      const params = new URLSearchParams({
        page: String(nextPage),
        limit: "20",
      });
      if (search.trim()) {
        params.set("search", search.trim());
      }
      if (sourceFilter) {
        params.set("source", sourceFilter);
      }
      if (statusFilter) {
        params.set("status", statusFilter);
      }
      const response = await fetch(`/api/admin/modules/visitor-crm/leads?${params.toString()}`, {
        method: "GET",
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setLeadError(normalizeText(payload?.message) || "Failed to load leads.");
        return;
      }
      const nextLeads = Array.isArray(payload?.leads) ? payload.leads : [];
      setLeads(nextLeads);
      setPage(Number(payload?.page) || 1);
      setTotalPages(Number(payload?.totalPages) || 1);
      setDraftByLeadId(
        nextLeads.reduce((accumulator, item) => {
          accumulator[item.id] = {
            leadStatus: item.leadStatus || "new",
            notes: item.notes || "",
            orderNumber: item?.conversion?.orderNumber || "",
            orderValue: item?.conversion?.orderValue || 0,
          };
          return accumulator;
        }, {}),
      );
    } catch {
      setLeadError("Failed to load leads.");
    } finally {
      setLoadingLeads(false);
    }
  }, [page, search, sourceFilter, statusFilter]);

  useEffect(() => {
    loadAnalytics(range);
  }, [loadAnalytics, range]);

  useEffect(() => {
    const intervalId = setInterval(() => {
      loadAnalytics(range);
    }, 30_000);
    return () => clearInterval(intervalId);
  }, [loadAnalytics, range]);

  useEffect(() => {
    loadLeads(1);
  }, [loadLeads, search, sourceFilter, statusFilter]);

  async function saveLead(leadId) {
    const draft = draftByLeadId[leadId];
    if (!draft) {
      return;
    }
    setSavingLeadId(leadId);
    setLeadError("");
    try {
      const response = await fetch(`/api/admin/modules/visitor-crm/leads/${leadId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadStatus: draft.leadStatus,
          notes: draft.notes,
          orderNumber: draft.orderNumber,
          orderValue: Number(draft.orderValue) || 0,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setLeadError(normalizeText(payload?.message) || "Failed to update lead.");
        return;
      }
      await loadLeads(page);
      await loadAnalytics(range);
    } catch {
      setLeadError("Failed to update lead.");
    } finally {
      setSavingLeadId("");
    }
  }

  const summary = analytics?.summary || {};
  const campaignRows = useMemo(
    () => (Array.isArray(analytics?.campaignPerformance) ? analytics.campaignPerformance : []),
    [analytics?.campaignPerformance],
  );
  const behaviorCounts = analytics?.behavior?.eventCounts || {};

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Module: Visitor CRM Analytics</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track visitor attribution, behavior, leads, conversion and CRM follow-up.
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
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </p>
      ) : null}

      {loadingAnalytics ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          Loading analytics...
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-7">
            <SummaryCard title="Sessions" value={summary.sessions || 0} />
            <SummaryCard title="Unique Visitors" value={summary.uniqueVisitors || 0} />
            <SummaryCard title="Live Visitors (15m)" value={summary.liveVisitors15m || 0} />
            <SummaryCard title="Repeat Visitors" value={summary.repeatVisitors || 0} />
            <SummaryCard title="Bounce Rate" value={formatPercent(summary.bounceRate || 0)} />
            <SummaryCard title="Avg Session Time" value={formatDuration(summary.avgSessionTimeSec || 0)} />
            <SummaryCard title="Total Time on Site" value={formatDuration(summary.totalSessionTimeSec || 0)} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <SummaryCard title="Organic Sessions" value={summary.organicSessions || 0} />
            <SummaryCard title="Campaign Sessions" value={summary.campaignSessions || 0} />
            <SummaryCard title="Total Leads" value={summary.totalLeads || 0} />
            <SummaryCard title="Conversions" value={summary.totalConversions || 0} />
            <SummaryCard title="Orders Placed" value={summary.totalOrders || 0} />
            <SummaryCard title="Lead Conversion Rate" value={formatPercent(summary.conversionRate || 0)} />
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">Campaign Behavior Snapshot</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-xs text-slate-500">Landing Page Views</p>
                <p className="text-lg font-bold text-slate-900">{behaviorCounts.landingPageViews || 0}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-xs text-slate-500">Exit Page Views</p>
                <p className="text-lg font-bold text-slate-900">{behaviorCounts.exitPageViews || 0}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-xs text-slate-500">WhatsApp Clicks</p>
                <p className="text-lg font-bold text-slate-900">{behaviorCounts.whatsappClick || 0}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-xs text-slate-500">Form Submit</p>
                <p className="text-lg font-bold text-slate-900">{behaviorCounts.formSubmit || 0}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-xs text-slate-500">Product Views</p>
                <p className="text-lg font-bold text-slate-900">{behaviorCounts.productViews || 0}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-xs text-slate-500">Add to Cart</p>
                <p className="text-lg font-bold text-slate-900">{behaviorCounts.addToCart || 0}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-xs text-slate-500">Buy Clicks</p>
                <p className="text-lg font-bold text-slate-900">{behaviorCounts.buyClick || 0}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-xs text-slate-500">Order Place</p>
                <p className="text-lg font-bold text-slate-900">{behaviorCounts.orderPlace || 0}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-xs text-slate-500">City Page Views</p>
                <p className="text-lg font-bold text-slate-900">{behaviorCounts.cityPageViews || 0}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-xs text-slate-500">Search Queries</p>
                <p className="text-lg font-bold text-slate-900">{behaviorCounts.searchQueries || 0}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-xs text-slate-500">Blog Reads</p>
                <p className="text-lg font-bold text-slate-900">{behaviorCounts.blogReads || 0}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-xs text-slate-500">Scroll Events</p>
                <p className="text-lg font-bold text-slate-900">{behaviorCounts.scrollEvents || 0}</p>
              </div>
            </div>
          </section>

          <div className="grid gap-4 lg:grid-cols-3">
            <BarList title="Traffic Source" rows={analytics?.trafficDistribution || []} keyLabel="label" />
            <BarList title="Lead Source" rows={analytics?.leads?.sourceDistribution || []} keyLabel="source" />
            <BarList title="Top Locations" rows={analytics?.locationDistribution || []} keyLabel="city" />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <BarList title="Top Keywords (UTM Term)" rows={analytics?.keywordDistribution || []} keyLabel="keyword" />
            <BarList title="Most Viewed Pages" rows={analytics?.behavior?.topPages || []} keyLabel="path" />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <BarList title="Landing Pages" rows={analytics?.behavior?.landingPages || []} keyLabel="path" />
            <BarList title="Exit Pages" rows={analytics?.behavior?.exitPages || []} keyLabel="path" />
            <BarList title="Top Search Queries" rows={analytics?.behavior?.topSearchQueries || []} keyLabel="query" />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <BarList title="Blog Reads" rows={analytics?.behavior?.topBlogReads || []} keyLabel="slug" />
            <BarList title="City Page Views" rows={analytics?.behavior?.topCityViews || []} keyLabel="path" />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <BarList title="Top Product Views" rows={analytics?.behavior?.topProducts || []} keyLabel="path" />
            <BarList title="Top Category Views" rows={analytics?.behavior?.topCategories || []} keyLabel="path" />
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">Top Time on Page</h2>
            {Array.isArray(analytics?.behavior?.topTimePages) && analytics.behavior.topTimePages.length > 0 ? (
              <div className="mt-3 overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">
                        Page
                      </th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">
                        Avg Time
                      </th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">
                        Samples
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {analytics.behavior.topTimePages.map((row) => (
                      <tr key={row.path}>
                        <td className="px-3 py-2 text-slate-900">{row.path}</td>
                        <td className="px-3 py-2 text-slate-700">
                          {Math.round((Number(row.avgTimeMs) || 0) / 1000)} sec
                        </td>
                        <td className="px-3 py-2 text-slate-700">{row.samples}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-500">No page duration data found.</p>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">Funnel Drop-Off Analysis</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-6">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-xs text-slate-500">Product Page</p>
                <p className="text-lg font-bold text-slate-900">
                  {analytics?.behavior?.funnel?.productViews || 0}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-xs text-slate-500">Add to Cart</p>
                <p className="text-lg font-bold text-slate-900">
                  {analytics?.behavior?.funnel?.addToCart || 0}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-xs text-slate-500">Cart</p>
                <p className="text-lg font-bold text-slate-900">
                  {analytics?.behavior?.funnel?.cartViews || 0}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-xs text-slate-500">Checkout</p>
                <p className="text-lg font-bold text-slate-900">
                  {analytics?.behavior?.funnel?.checkoutViews || 0}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-xs text-slate-500">Leads</p>
                <p className="text-lg font-bold text-slate-900">
                  {analytics?.behavior?.funnel?.leads || 0}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-xs text-slate-500">Conversions</p>
                <p className="text-lg font-bold text-slate-900">
                  {analytics?.behavior?.funnel?.conversions || 0}
                </p>
              </div>
            </div>
          </section>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">Campaign Performance</h2>
            {campaignRows.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No campaign data found.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">
                        Campaign
                      </th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">
                        Visitors
                      </th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">
                        Leads
                      </th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">
                        Conversions
                      </th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">
                        Conversion Rate
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {campaignRows.map((row) => (
                      <tr key={row.campaign}>
                        <td className="px-3 py-2 text-slate-900">{row.campaign}</td>
                        <td className="px-3 py-2">{row.visitors}</td>
                        <td className="px-3 py-2">{row.leads}</td>
                        <td className="px-3 py-2">{row.conversions}</td>
                        <td className="px-3 py-2 font-semibold">{formatPercent(row.conversionRate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">CRM Leads</h2>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name, mobile, RFID, campaign..."
              className="h-9 rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
            />
            <select
              value={sourceFilter}
              onChange={(event) => setSourceFilter(event.target.value)}
              className="h-9 rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
            >
              {SOURCE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="h-9 rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {leadError ? (
          <p className="mt-3 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {leadError}
          </p>
        ) : null}

        {loadingLeads ? (
          <p className="mt-3 text-sm text-slate-500">Loading leads...</p>
        ) : leads.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No leads found.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">
                    Date
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">
                    Source
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">
                    Visitor
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">
                    Campaign / Keyword
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">
                    Assigned
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">
                    Status
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">
                    Notes
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">
                    Save
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leads.map((lead) => {
                  const draft = draftByLeadId[lead.id] || {};
                  return (
                    <tr key={lead.id} className="align-top">
                      <td className="px-3 py-2 text-xs text-slate-600">{formatDate(lead.createdAt)}</td>
                      <td className="px-3 py-2">
                        <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700">
                          {lead.source}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <p className="font-semibold text-slate-900">{lead.name || "Anonymous"}</p>
                        <p className="text-xs text-slate-600">{lead.mobile || "-"}</p>
                        <p className="text-xs text-slate-600">{lead.rfid || "-"}</p>
                        <p className="text-xs text-slate-600">
                          {lead.location?.city || "-"} {lead.location?.pincode ? `- ${lead.location.pincode}` : ""}
                        </p>
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-700">
                        <p>{lead.attribution?.utmCampaign || "-"}</p>
                        <p>{lead.attribution?.utmTerm || "-"}</p>
                        <p className="text-slate-500">{lead.attribution?.trafficSource || "direct"}</p>
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-700">
                        <p>{lead.assignedUser?.name || "Unassigned"}</p>
                        <p>{lead.assignedUser?.phone || "-"}</p>
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={draft.leadStatus || lead.leadStatus || "new"}
                          onChange={(event) =>
                            setDraftByLeadId((previous) => ({
                              ...previous,
                              [lead.id]: {
                                ...previous[lead.id],
                                leadStatus: event.target.value,
                              },
                            }))
                          }
                          className="h-8 rounded-md border border-slate-300 px-2 text-xs"
                        >
                          {STATUS_OPTIONS.filter((item) => item.value).map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <textarea
                          value={draft.notes || ""}
                          rows={2}
                          onChange={(event) =>
                            setDraftByLeadId((previous) => ({
                              ...previous,
                              [lead.id]: {
                                ...previous[lead.id],
                                notes: event.target.value,
                              },
                            }))
                          }
                          className="w-[210px] rounded-md border border-slate-300 px-2 py-1 text-xs"
                          placeholder="Follow up notes..."
                        />
                      </td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => saveLead(lead.id)}
                          disabled={savingLeadId === lead.id}
                          className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                        >
                          {savingLeadId === lead.id ? "Saving..." : "Save"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between">
          <p className="text-xs text-slate-500">
            Page {page} of {totalPages}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadLeads(Math.max(1, page - 1))}
              disabled={page <= 1 || loadingLeads}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-60"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => loadLeads(Math.min(totalPages, page + 1))}
              disabled={page >= totalPages || loadingLeads}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-60"
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </section>
  );
}
