"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

const FALLBACK_STATUS_OPTIONS = [
  { key: "new", label: "New Lead" },
  { key: "contacted", label: "Contacted" },
  { key: "interested", label: "Interested" },
  { key: "follow_up", label: "Follow Up" },
  { key: "negotiation", label: "Negotiation" },
  { key: "converted", label: "Converted" },
  { key: "not_interested", label: "Not Interested" },
  { key: "lost", label: "Lost" },
];

const FALLBACK_QUALITY_OPTIONS = [
  { key: "hot", label: "Hot" },
  { key: "warm", label: "Warm" },
  { key: "cold", label: "Cold" },
  { key: "spam", label: "Spam" },
];

function normalizeText(value) {
  return String(value || "").trim();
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

function pillClass(value, type = "status") {
  const key = normalizeText(value).toLowerCase();

  if (type === "quality") {
    if (key === "hot") return "bg-rose-100 text-rose-700";
    if (key === "warm") return "bg-amber-100 text-amber-700";
    if (key === "cold") return "bg-blue-100 text-blue-700";
    if (key === "spam") return "bg-slate-200 text-slate-700";
  }

  if (key === "converted") return "bg-emerald-100 text-emerald-700";
  if (key === "lost" || key === "not_interested") return "bg-rose-100 text-rose-700";
  if (key === "negotiation") return "bg-violet-100 text-violet-700";
  if (key === "follow_up") return "bg-sky-100 text-sky-700";
  if (key === "contacted") return "bg-indigo-100 text-indigo-700";
  if (key === "interested") return "bg-teal-100 text-teal-700";

  return "bg-slate-100 text-slate-700";
}

export default function CrmLeadsPage({
  title = "All Leads",
  description = "Manage all CRM leads.",
  defaultSource = "",
  allowManualEntry = false,
  manualLeadSource = "",
}) {
  const resolvedManualLeadSource = normalizeText(manualLeadSource).toLowerCase();
  const isManualSourceLocked = Boolean(resolvedManualLeadSource);
  const [filters, setFilters] = useState({
    search: "",
    source: defaultSource,
    status: "",
    quality: "",
    city: "",
    campaign: "",
    sales: "",
    dateFrom: "",
    dateTo: "",
  });
  const [leads, setLeads] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, totalCount: 0, limit: 20 });
  const [options, setOptions] = useState({
    assignableUsers: [],
    sources: [],
    statuses: FALLBACK_STATUS_OPTIONS,
    qualities: FALLBACK_QUALITY_OPTIONS,
    defaults: { status: "new", quality: "warm" },
  });
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualForm, setManualForm] = useState({
    name: "",
    mobile: "",
    email: "",
    city: "",
    requirement: "",
    rfid: "",
    pageUrl: "",
    leadSource: resolvedManualLeadSource || "phone_call",
    leadStatus: "new",
    leadQuality: "warm",
    assignedUserId: "",
  });

  const statusOptions = useMemo(() => {
    const raw = Array.isArray(options.statuses) ? options.statuses : [];
    if (raw.length === 0) {
      return FALLBACK_STATUS_OPTIONS;
    }
    return raw.map((item) => ({
      key: normalizeText(item?.key),
      label: normalizeText(item?.label) || normalizeText(item?.key),
    }));
  }, [options.statuses]);

  const qualityOptions = useMemo(() => {
    const raw = Array.isArray(options.qualities) ? options.qualities : [];
    if (raw.length === 0) {
      return FALLBACK_QUALITY_OPTIONS;
    }
    return raw.map((item) => ({
      key: normalizeText(item?.key),
      label: normalizeText(item?.label) || normalizeText(item?.key),
    }));
  }, [options.qualities]);

  const statusLabelMap = useMemo(
    () => new Map(statusOptions.map((item) => [item.key, item.label])),
    [statusOptions],
  );

  const qualityLabelMap = useMemo(
    () => new Map(qualityOptions.map((item) => [item.key, item.label])),
    [qualityOptions],
  );

  const sourceOptions = useMemo(() => {
    if (defaultSource) {
      return [];
    }

    const dynamic = Array.isArray(options.sources) ? options.sources : ["form", "whatsapp", "order", "manual"];
    return [
      { value: "", label: "All Sources" },
      ...dynamic.map((item) => ({ value: item, label: item.charAt(0).toUpperCase() + item.slice(1) })),
    ];
  }, [defaultSource, options.sources]);

  const loadLeads = useCallback(
    async (nextPage = 1) => {
      setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams({ page: String(nextPage), limit: "20" });
        Object.entries({ ...filters, source: defaultSource || filters.source }).forEach(([key, value]) => {
          if (normalizeText(value)) {
            params.set(key, normalizeText(value));
          }
        });

        const response = await fetch(`/api/admin/crm/leads?${params.toString()}`, {
          method: "GET",
          cache: "no-store",
        });
        const payload = await response.json().catch(() => ({}));

        if (!response.ok || !payload?.success) {
          setError(normalizeText(payload?.message) || "Failed to load leads.");
          return;
        }

        const nextLeads = Array.isArray(payload?.leads) ? payload.leads : [];
        setLeads(nextLeads);
        setPagination({
          page: Number(payload?.pagination?.page) || 1,
          totalPages: Number(payload?.pagination?.totalPages) || 1,
          totalCount: Number(payload?.pagination?.totalCount) || 0,
          limit: Number(payload?.pagination?.limit) || 20,
        });
        const nextOptions = payload?.filterOptions || {};
        setOptions((previous) => ({ ...previous, ...nextOptions }));
      } catch {
        setError("Failed to load leads.");
      } finally {
        setLoading(false);
      }
    },
    [defaultSource, filters],
  );

  useEffect(() => {
    loadLeads(1);
  }, [loadLeads]);

  useEffect(() => {
    const defaultStatus = normalizeText(options?.defaults?.status) || statusOptions[0]?.key || "new";
    const defaultQuality = normalizeText(options?.defaults?.quality) || qualityOptions[0]?.key || "warm";

    setManualForm((previous) => ({
      ...previous,
      leadSource: resolvedManualLeadSource || previous.leadSource || "phone_call",
      leadStatus: previous.leadStatus || defaultStatus,
      leadQuality: previous.leadQuality || defaultQuality,
    }));
  }, [
    options?.defaults?.quality,
    options?.defaults?.status,
    qualityOptions,
    resolvedManualLeadSource,
    statusOptions,
  ]);

  async function handleQuickUpdate(lead) {
    setSavingId(lead.id);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/api/admin/crm/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadStatus: lead.leadStatus,
          leadQuality: lead.leadQuality,
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body?.success) {
        setError(normalizeText(body?.message) || "Failed to update lead.");
        return;
      }
      setMessage("Lead updated successfully.");
      await loadLeads(pagination.page);
    } catch {
      setError("Failed to update lead.");
    } finally {
      setSavingId("");
    }
  }

  async function handleManualLeadSubmit(event) {
    event.preventDefault();
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/admin/crm/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(manualForm),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to create manual lead.");
        return;
      }
      setMessage("Manual lead created successfully.");
      setShowManualForm(false);
      setManualForm({
        name: "",
        mobile: "",
        email: "",
        city: "",
        requirement: "",
        rfid: "",
        pageUrl: "",
        leadSource: resolvedManualLeadSource || "phone_call",
        leadStatus: normalizeText(options?.defaults?.status) || statusOptions[0]?.key || "new",
        leadQuality: normalizeText(options?.defaults?.quality) || qualityOptions[0]?.key || "warm",
        assignedUserId: "",
      });
      await loadLeads(1);
    } catch {
      setError("Failed to create manual lead.");
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
          <p className="mt-1 text-sm text-slate-600">{description}</p>
        </div>

        {allowManualEntry ? (
          <button
            type="button"
            onClick={() => setShowManualForm((previous) => !previous)}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            {showManualForm ? "Close Manual Entry" : "Add Manual Lead"}
          </button>
        ) : null}
      </div>

      {error ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
      ) : null}

      {message ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{message}</p>
      ) : null}

      {showManualForm ? (
        <form
          onSubmit={handleManualLeadSubmit}
          className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2"
        >
          <input
            type="text"
            value={manualForm.name}
            onChange={(event) => setManualForm((previous) => ({ ...previous, name: event.target.value }))}
            placeholder="Name"
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
            required
          />
          <input
            type="text"
            value={manualForm.mobile}
            onChange={(event) => setManualForm((previous) => ({ ...previous, mobile: event.target.value }))}
            placeholder="Mobile Number"
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
            required
          />
          <input
            type="email"
            value={manualForm.email}
            onChange={(event) => setManualForm((previous) => ({ ...previous, email: event.target.value }))}
            placeholder="Email"
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
          />
          <input
            type="text"
            value={manualForm.city}
            onChange={(event) => setManualForm((previous) => ({ ...previous, city: event.target.value }))}
            placeholder="City"
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
          />
          {isManualSourceLocked ? (
            <input
              type="text"
              value={manualForm.leadSource === "whatsapp_manual" ? "WhatsApp Manual Lead" : manualForm.leadSource}
              readOnly
              className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm"
            />
          ) : (
            <select
              value={manualForm.leadSource}
              onChange={(event) => setManualForm((previous) => ({ ...previous, leadSource: event.target.value }))}
              className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
            >
              <option value="phone_call">Phone Call Lead</option>
              <option value="walk_in">Walk-in Lead</option>
              <option value="whatsapp_manual">WhatsApp Manual Lead</option>
            </select>
          )}
          <input
            type="text"
            value={manualForm.rfid}
            onChange={(event) => setManualForm((previous) => ({ ...previous, rfid: event.target.value }))}
            placeholder={
              manualForm.leadSource === "whatsapp_manual"
                ? "RFID from WhatsApp message (required)"
                : "RFID (optional)"
            }
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
            required={manualForm.leadSource === "whatsapp_manual"}
          />
          <input
            type="text"
            value={manualForm.pageUrl}
            onChange={(event) => setManualForm((previous) => ({ ...previous, pageUrl: event.target.value }))}
            placeholder="Page URL (optional)"
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
          />
          <select
            value={manualForm.assignedUserId}
            onChange={(event) => setManualForm((previous) => ({ ...previous, assignedUserId: event.target.value }))}
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
          >
            <option value="">Auto Assign</option>
            {(Array.isArray(options.assignableUsers) ? options.assignableUsers : []).map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </select>
          <select
            value={manualForm.leadStatus}
            onChange={(event) => setManualForm((previous) => ({ ...previous, leadStatus: event.target.value }))}
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
          >
            {statusOptions.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            value={manualForm.leadQuality}
            onChange={(event) => setManualForm((previous) => ({ ...previous, leadQuality: event.target.value }))}
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
          >
            {qualityOptions.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>
          <textarea
            value={manualForm.requirement}
            onChange={(event) => setManualForm((previous) => ({ ...previous, requirement: event.target.value }))}
            placeholder="Requirement"
            rows={3}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
          />
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              Save Lead
            </button>
          </div>
        </form>
      ) : null}

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <input
            type="text"
            value={filters.search}
            onChange={(event) => setFilters((previous) => ({ ...previous, search: event.target.value }))}
            placeholder="Search by name, mobile, email, RFID"
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm lg:col-span-2"
          />
          {!defaultSource ? (
            <select
              value={filters.source}
              onChange={(event) => setFilters((previous) => ({ ...previous, source: event.target.value }))}
              className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
            >
              {sourceOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          ) : null}
          <select
            value={filters.status}
            onChange={(event) => setFilters((previous) => ({ ...previous, status: event.target.value }))}
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
          >
            <option value="">All Status</option>
            {statusOptions.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            value={filters.quality}
            onChange={(event) => setFilters((previous) => ({ ...previous, quality: event.target.value }))}
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
          >
            <option value="">All Quality</option>
            {qualityOptions.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={filters.city}
            onChange={(event) => setFilters((previous) => ({ ...previous, city: event.target.value }))}
            placeholder="City"
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
          />
          <input
            type="text"
            value={filters.campaign}
            onChange={(event) => setFilters((previous) => ({ ...previous, campaign: event.target.value }))}
            placeholder="Campaign"
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
          />
          <input
            type="text"
            value={filters.sales}
            onChange={(event) => setFilters((previous) => ({ ...previous, sales: event.target.value }))}
            placeholder="Sales Person"
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
          />
          <input
            type="date"
            value={filters.dateFrom}
            onChange={(event) => setFilters((previous) => ({ ...previous, dateFrom: event.target.value }))}
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
          />
          <input
            type="date"
            value={filters.dateTo}
            onChange={(event) => setFilters((previous) => ({ ...previous, dateTo: event.target.value }))}
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadLeads(1)}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
          >
            Apply Filters
          </button>
          <button
            type="button"
            onClick={() => {
              setFilters({
                search: "",
                source: defaultSource,
                status: "",
                quality: "",
                city: "",
                campaign: "",
                sales: "",
                dateFrom: "",
                dateTo: "",
              });
              setTimeout(() => loadLeads(1), 0);
            }}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
          >
            Reset
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-sm text-slate-600">{pagination.totalCount} leads found</p>
          <p className="text-xs text-slate-500">
            Page {pagination.page} of {pagination.totalPages}
          </p>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">Loading leads...</p>
        ) : leads.length === 0 ? (
          <p className="text-sm text-slate-500">No leads found for selected filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[1200px] divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Date</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Lead</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Source</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Campaign</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Assigned</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Status</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Quality</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leads.map((lead) => (
                  <tr key={lead.id}>
                    <td className="px-3 py-2 text-xs text-slate-600">{formatDate(lead.createdAt)}</td>
                    <td className="px-3 py-2">
                      <p className="font-semibold text-slate-900">{lead.name || "Anonymous"}</p>
                      <p className="text-xs text-slate-600">{lead.mobile || "-"}</p>
                      <p className="text-xs text-slate-600">{lead.email || "-"}</p>
                      <p className="text-xs text-slate-500">RFID: {lead.rfid || "-"}</p>
                    </td>
                    <td className="px-3 py-2">
                      <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700">
                        {lead.source || "-"}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-700">
                      <p>{lead.attribution?.utmCampaign || "-"}</p>
                      <p>{lead.attribution?.utmTerm || "-"}</p>
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-700">
                      <p>{lead.assignedUser?.name || "Unassigned"}</p>
                      <p>{lead.assignedUser?.phone || "-"}</p>
                    </td>
                    <td className="px-3 py-2">
                      <select
                        value={lead.leadStatus || options?.defaults?.status || "new"}
                        onChange={(event) =>
                          setLeads((previous) =>
                            previous.map((item) =>
                              item.id === lead.id
                                ? {
                                    ...item,
                                    leadStatus: event.target.value,
                                  }
                                : item,
                            ),
                          )
                        }
                        className="h-8 rounded-md border border-slate-300 px-2 text-xs"
                      >
                        {statusOptions.map((option) => (
                          <option key={option.key} value={option.key}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                      <p className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${pillClass(lead.leadStatus)}`}>
                        {statusLabelMap.get(lead.leadStatus) || lead.leadStatus || "-"}
                      </p>
                    </td>
                    <td className="px-3 py-2">
                      <select
                        value={lead.leadQuality || options?.defaults?.quality || "warm"}
                        onChange={(event) =>
                          setLeads((previous) =>
                            previous.map((item) =>
                              item.id === lead.id
                                ? {
                                    ...item,
                                    leadQuality: event.target.value,
                                  }
                                : item,
                            ),
                          )
                        }
                        className="h-8 rounded-md border border-slate-300 px-2 text-xs"
                      >
                        {qualityOptions.map((option) => (
                          <option key={option.key} value={option.key}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                      <p className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${pillClass(lead.leadQuality, "quality")}`}>
                        {qualityLabelMap.get(lead.leadQuality) || lead.leadQuality || "-"}
                      </p>
                    </td>
                    <td className="px-3 py-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleQuickUpdate(lead)}
                          disabled={savingId === lead.id}
                          className="rounded-md bg-slate-900 px-3 py-1.5 font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                        >
                          {savingId === lead.id ? "Saving..." : "Save"}
                        </button>
                        <Link
                          href={`/admin/crm/leads/${lead.id}`}
                          className="rounded-md border border-slate-300 px-3 py-1.5 font-semibold text-slate-700 transition hover:bg-slate-50"
                        >
                          View
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between">
          <button
            type="button"
            onClick={() => loadLeads(Math.max(1, pagination.page - 1))}
            disabled={pagination.page <= 1 || loading}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-60"
          >
            Previous
          </button>
          <button
            type="button"
            onClick={() => loadLeads(Math.min(pagination.totalPages, pagination.page + 1))}
            disabled={pagination.page >= pagination.totalPages || loading}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-60"
          >
            Next
          </button>
        </div>
      </div>
    </section>
  );
}
