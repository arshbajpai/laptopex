"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import AdminPaginationControls from "@/components/admin/AdminPaginationControls";
import ClientTypeRequiredDialog from "@/components/admin/crm/ClientTypeRequiredDialog";
import { isSuperAdminRole } from "@/config/user-access";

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

const SOURCE_LABELS = {
  form: "Form",
  whatsapp: "WhatsApp",
  order: "Order",
  phone_call: "Phone Call",
  walk_in: "Walk In",
  manual: "Manual",
};

const MANUAL_SOURCE_LABELS = {
  phone_call: "Phone Call Lead",
  walk_in: "Walk-in Lead",
  whatsapp_manual: "WhatsApp Manual Lead",
};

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

function formatDateOnly(value) {
  const text = normalizeText(value);
  if (!text) {
    return "-";
  }
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  return date.toLocaleDateString("en-IN");
}

function formatTimeWithSeconds(value) {
  const text = normalizeText(value);
  if (!text) {
    return "-";
  }
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  return date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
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

function formatManualLeadSourceLabel(value) {
  const key = normalizeText(value).toLowerCase();
  if (!key) {
    return "-";
  }
  return MANUAL_SOURCE_LABELS[key] || key;
}

/**
 * Google sends exactly one click identifier, and which one tells you where the
 * click came from: gclid on web, gbraid/wbraid on iOS and app inventory. They
 * are labelled by their real name rather than all being called "Gclid", because
 * an operator checking why a conversion did not upload needs to know which.
 */
function resolveLeadClickId(lead) {
  const candidates = [
    { label: "Gclid", value: lead?.attribution?.gclid },
    { label: "Gbraid", value: lead?.attribution?.gbraid },
    { label: "Wbraid", value: lead?.attribution?.wbraid },
    { label: "Msclkid", value: lead?.attribution?.msclkid },
  ];
  const hit = candidates.find((item) => normalizeText(item.value));
  return hit ? { label: hit.label, value: normalizeText(hit.value) } : null;
}

/** City is the useful part; state is appended only when it adds something. */
function formatLeadLocation(location = {}) {
  const city = normalizeText(location?.city);
  const state = normalizeText(location?.state);
  if (!city && !state) {
    return "unknown";
  }
  if (city && state && city.toLowerCase() !== state.toLowerCase()) {
    return `${city}, ${state}`;
  }
  return city || state;
}

function formatLeadSourceLabel(source, manualLeadSource = "") {
  const sourceKey = normalizeText(source).toLowerCase();
  const manualSourceKey = normalizeText(manualLeadSource).toLowerCase();
  if (sourceKey === "manual" && manualSourceKey) {
    if (manualSourceKey === "phone_call") return SOURCE_LABELS.phone_call;
    if (manualSourceKey === "walk_in") return SOURCE_LABELS.walk_in;
    if (manualSourceKey === "whatsapp_manual") return SOURCE_LABELS.whatsapp;
  }
  return SOURCE_LABELS[sourceKey] || sourceKey || "-";
}

export default function CrmLeadsPage({
  title = "All Leads",
  description = "Manage all CRM leads.",
  defaultSource = "",
  allowManualEntry = false,
  manualLeadSource = "",
}) {
  const isWhatsappLeadsPage = normalizeText(defaultSource).toLowerCase() === "whatsapp";
  const resolvedManualLeadSource = normalizeText(manualLeadSource).toLowerCase();
  const isManualSourceLocked = Boolean(resolvedManualLeadSource);
  const [activeView, setActiveView] = useState("leads");
  const isClicksView = isWhatsappLeadsPage && activeView === "clicks";
  const [filters, setFilters] = useState({
    search: "",
    source: defaultSource,
    status: "",
    quality: "",
    city: "",
    campaign: "",
    sales: "",
    // Both are stored on the lead as arrays, so the server matches a single
    // selected key against the array. Param names match buildLeadQuery().
    shortNote: "",
    clientBudget: "",
    dateFrom: "",
    dateTo: "",
    // Provisional = WhatsApp click captured before the customer shared a
    // number. Hidden by default so the sales queue stays workable.
    provisional: "",
  });
  const [leads, setLeads] = useState([]);
  const [whatsappClicks, setWhatsappClicks] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, totalCount: 0, limit: 20 });
  const [clickPagination, setClickPagination] = useState({
    page: 1,
    totalPages: 1,
    totalCount: 0,
    limit: 20,
  });
  const [options, setOptions] = useState({
    assignableUsers: [],
    sources: [],
    statuses: FALLBACK_STATUS_OPTIONS,
    qualities: FALLBACK_QUALITY_OPTIONS,
    defaults: { status: "new", quality: "warm" },
  });
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [bulkSaving, setBulkSaving] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [selectedLeadIds, setSelectedLeadIds] = useState(() => new Set());
  const [bulkAssignedUserId, setBulkAssignedUserId] = useState("");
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
    leadStatus: "",
    leadQuality: "",
    // Required before a manual lead can be created straight at Sales Qualified.
    clientType: "",
    // Defaults to "unknown" deliberately. A phone lead has agreed to nothing
    // until the agent says it did.
    adConsent: "unknown",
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

  const clientTypeOptions = useMemo(() => {
    const raw = Array.isArray(options.clientTypeOptions) ? options.clientTypeOptions : [];
    return raw.map((item) => ({
      key: normalizeText(item?.key),
      label: normalizeText(item?.label) || normalizeText(item?.key),
    }));
  }, [options.clientTypeOptions]);

  // Short notes and budgets are configured in CRM Settings, so the filter is
  // driven by whatever is active there rather than a hardcoded list.
  const shortNoteOptions = useMemo(() => {
    const raw = Array.isArray(options.shortNoteOptions) ? options.shortNoteOptions : [];
    return raw.map((item) => ({
      key: normalizeText(item?.key),
      label: normalizeText(item?.label) || normalizeText(item?.key),
    }));
  }, [options.shortNoteOptions]);

  const clientBudgetOptions = useMemo(() => {
    const raw = Array.isArray(options.clientBudgetOptions) ? options.clientBudgetOptions : [];
    return raw.map((item) => ({
      key: normalizeText(item?.key),
      label: normalizeText(item?.label) || normalizeText(item?.key),
    }));
  }, [options.clientBudgetOptions]);

  // Both conversion-bearing actions in this table ask for the client type
  // first: it is what separates a Rs 5,000 conversion from a Rs 1,000 one.
  const [clientTypeDialog, setClientTypeDialog] = useState({
    open: false,
    intent: "",
    leadId: "",
    busy: false,
    error: "",
  });
  const [markingPotentialId, setMarkingPotentialId] = useState("");
  // Marking a Potential Lead fires a paid conversion to Google Ads, so the
  // action is restricted to super admins. Starts false so the button never
  // flashes into view for an ordinary user while the profile is still loading.
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  const statusLabelMap = useMemo(
    () => new Map(statusOptions.map((item) => [item.key, item.label])),
    [statusOptions],
  );

  const qualityLabelMap = useMemo(
    () => new Map(qualityOptions.map((item) => [item.key, item.label])),
    [qualityOptions],
  );

  const defaultStatusKey = useMemo(
    () => normalizeText(options?.defaults?.status) || statusOptions[0]?.key || "new",
    [options?.defaults?.status, statusOptions],
  );

  const defaultQualityKey = useMemo(
    () => normalizeText(options?.defaults?.quality) || qualityOptions[0]?.key || "warm",
    [options?.defaults?.quality, qualityOptions],
  );

  const sourceOptions = useMemo(() => {
    if (defaultSource) {
      return [];
    }

    const dynamic = Array.isArray(options.sources)
      ? options.sources
      : ["form", "whatsapp", "order", "phone_call", "walk_in", "manual"];
    return [
      { value: "", label: "All Sources" },
      ...dynamic.map((item) => ({
        value: item,
        label: SOURCE_LABELS[normalizeText(item).toLowerCase()] || item,
      })),
    ];
  }, [defaultSource, options.sources]);

  const assignableUsers = useMemo(
    () => (Array.isArray(options.assignableUsers) ? options.assignableUsers : []),
    [options.assignableUsers],
  );

  const selectedLeadCount = selectedLeadIds.size;
  const visibleLeadIds = useMemo(() => leads.map((lead) => lead.id).filter(Boolean), [leads]);
  const allVisibleSelected = visibleLeadIds.length > 0 && visibleLeadIds.every((id) => selectedLeadIds.has(id));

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
        setSelectedLeadIds(new Set());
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

  const loadWhatsappClicks = useCallback(
    async (nextPage = 1) => {
      setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams({ page: String(nextPage), limit: "20" });
        const clickFilters = {
          search: filters.search,
          city: filters.city,
          campaign: filters.campaign,
          sales: filters.sales,
          dateFrom: filters.dateFrom,
          dateTo: filters.dateTo,
        };
        Object.entries(clickFilters).forEach(([key, value]) => {
          if (normalizeText(value)) {
            params.set(key, normalizeText(value));
          }
        });

        const response = await fetch(`/api/admin/crm/whatsapp-clicks?${params.toString()}`, {
          method: "GET",
          cache: "no-store",
        });
        const payload = await response.json().catch(() => ({}));

        if (!response.ok || !payload?.success) {
          setError(normalizeText(payload?.message) || "Failed to load WhatsApp clicks.");
          return;
        }

        const nextClicks = Array.isArray(payload?.clicks) ? payload.clicks : [];
        setWhatsappClicks(nextClicks);
        setClickPagination({
          page: Number(payload?.pagination?.page) || 1,
          totalPages: Number(payload?.pagination?.totalPages) || 1,
          totalCount: Number(payload?.pagination?.totalCount) || 0,
          limit: Number(payload?.pagination?.limit) || 20,
        });
      } catch {
        setError("Failed to load WhatsApp clicks.");
      } finally {
        setLoading(false);
      }
    },
    [filters],
  );

  useEffect(() => {
    if (isClicksView) {
      loadWhatsappClicks(1);
      return;
    }
    loadLeads(1);
  }, [isClicksView, loadLeads, loadWhatsappClicks]);

  useEffect(() => {
    if (isClicksView && showManualForm) {
      setShowManualForm(false);
    }
  }, [isClicksView, showManualForm]);

  // Who is looking at this table? Only used to decide whether the Potential
  // control is offered. A failure leaves isSuperAdmin false, which hides the
  // action rather than exposing it.
  useEffect(() => {
    let ignore = false;
    (async () => {
      try {
        const response = await fetch("/api/admin/profile", { method: "GET", cache: "no-store" });
        const payload = await response.json().catch(() => ({}));
        if (ignore || !response.ok || !payload?.success) {
          return;
        }
        setIsSuperAdmin(isSuperAdminRole(payload?.profile?.role));
      } catch {
        // Leave it false - see above.
      }
    })();
    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    setManualForm((previous) => {
      const previousStatus = normalizeText(previous.leadStatus);
      const previousQuality = normalizeText(previous.leadQuality);
      const hasStatus = statusOptions.some((item) => item.key === previousStatus);
      const hasQuality = qualityOptions.some((item) => item.key === previousQuality);

      return {
        ...previous,
        leadSource: resolvedManualLeadSource || previous.leadSource || "phone_call",
        leadStatus: hasStatus ? previousStatus : defaultStatusKey,
        leadQuality: hasQuality ? previousQuality : defaultQualityKey,
      };
    });
  }, [
    defaultQualityKey,
    defaultStatusKey,
    qualityOptions,
    resolvedManualLeadSource,
    statusOptions,
  ]);

  function needsClientType(lead) {
    // Website orders qualify server-side with no agent present, so they are
    // exempt and report at the standard value.
    if (normalizeText(lead?.source).toLowerCase() === "order") {
      return false;
    }
    const key = normalizeText(lead?.clientType).toLowerCase();
    return !key || key === "not_specified";
  }

  async function handleQuickUpdate(lead, clientTypeOverride = "") {
    const effectiveClientType =
      normalizeText(clientTypeOverride).toLowerCase() || normalizeText(lead?.clientType).toLowerCase();
    // Saving this row into Sales Qualified fires the offline conversion, so
    // it answers the same question the detail page does.
    if (
      normalizeText(lead?.leadStatus).toLowerCase() === "sales_qualified" &&
      needsClientType({ ...lead, clientType: effectiveClientType })
    ) {
      setError("");
      setMessage("");
      setClientTypeDialog({ open: true, intent: "sales_qualified", leadId: lead.id, busy: false, error: "" });
      return;
    }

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
          assignedUserId: lead.assignedUser?.id || "",
          ...(effectiveClientType ? { clientType: effectiveClientType } : {}),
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

  function toggleLeadSelection(leadId) {
    setSelectedLeadIds((previous) => {
      const next = new Set(previous);
      if (next.has(leadId)) {
        next.delete(leadId);
      } else {
        next.add(leadId);
      }
      return next;
    });
  }

  function toggleAllVisibleLeads() {
    setSelectedLeadIds((previous) => {
      const next = new Set(previous);
      if (allVisibleSelected) {
        visibleLeadIds.forEach((id) => next.delete(id));
      } else {
        visibleLeadIds.forEach((id) => next.add(id));
      }
      return next;
    });
  }

  async function handleBulkAssignment() {
    if (selectedLeadIds.size === 0 || !bulkAssignedUserId) {
      return;
    }

    setBulkSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/admin/crm/leads/bulk", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadIds: Array.from(selectedLeadIds),
          assignedUserId: bulkAssignedUserId,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to bulk update leads.");
        return;
      }

      const updatedCount = Number(payload?.updatedCount) || 0;
      const skippedCount = Number(payload?.skippedCount) || 0;
      setMessage(
        skippedCount > 0
          ? `${updatedCount} leads reassigned. ${skippedCount} leads skipped.`
          : `${updatedCount} leads reassigned successfully.`,
      );
      setBulkAssignedUserId("");
      setSelectedLeadIds(new Set());
      await loadLeads(pagination.page);
    } catch {
      setError("Failed to bulk update leads.");
    } finally {
      setBulkSaving(false);
    }
  }

  async function handleExportCsv() {
    setExportingCsv(true);
    setError("");
    setMessage("");

    try {
      const params = new URLSearchParams({ export: "csv" });
      Object.entries({ ...filters, source: defaultSource || filters.source }).forEach(([key, value]) => {
        if (normalizeText(value)) {
          params.set(key, normalizeText(value));
        }
      });

      const response = await fetch(`/api/admin/crm/leads?${params.toString()}`, {
        method: "GET",
        cache: "no-store",
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        setError(normalizeText(payload?.message) || "Failed to export CSV.");
        return;
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `laptopex-leads-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.URL.revokeObjectURL(url);
      setMessage("CSV export downloaded.");
    } catch {
      setError("Failed to export CSV.");
    } finally {
      setExportingCsv(false);
    }
  }

  /**
   * PotentialLead_Offline. Separate conversion from Sales Qualified - a lead
   * marked here can still qualify later and both are reported. The server
   * refuses a second upload, so a double press is harmless.
   */
  async function markPotentialLead(lead, clientTypeOverride = "") {
    const effectiveClientType =
      normalizeText(clientTypeOverride).toLowerCase() || normalizeText(lead?.clientType).toLowerCase();
    if (needsClientType({ ...lead, clientType: effectiveClientType })) {
      setError("");
      setMessage("");
      setClientTypeDialog({ open: true, intent: "potential_lead", leadId: lead.id, busy: false, error: "" });
      return;
    }

    setMarkingPotentialId(lead.id);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/admin/crm/leads/${lead.id}/potential-lead`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(effectiveClientType ? { clientType: effectiveClientType } : {}),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to mark lead as potential.");
        return;
      }
      setMessage(normalizeText(payload?.message) || "Marked as potential lead.");
      await loadLeads(pagination.page);
    } catch {
      setError("Failed to mark lead as potential.");
    } finally {
      setMarkingPotentialId("");
    }
  }

  async function confirmClientType(selectedKey) {
    const chosen = normalizeText(selectedKey).toLowerCase();
    if (!chosen) {
      return;
    }
    const { intent, leadId } = clientTypeDialog;
    const target = leads.find((item) => item.id === leadId);
    setClientTypeDialog((previous) => ({ ...previous, busy: true, error: "" }));
    if (target) {
      if (intent === "potential_lead") {
        await markPotentialLead(target, chosen);
      } else {
        await handleQuickUpdate(target, chosen);
      }
    }
    setClientTypeDialog({ open: false, intent: "", leadId: "", busy: false, error: "" });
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
        leadStatus: defaultStatusKey,
        leadQuality: defaultQualityKey,
        clientType: "",
        // Reset to "unknown", never carried over: the next lead is a different
        // call and has not answered anything yet.
        adConsent: "unknown",
        assignedUserId: "",
      });
      await loadLeads(1);
    } catch {
      setError("Failed to create manual lead.");
    }
  }

  const activePagination = isClicksView ? clickPagination : pagination;
  const activeCountLabel = isClicksView ? "clicks" : "leads";

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
          <p className="mt-1 text-sm text-slate-600">{description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isWhatsappLeadsPage ? (
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
              <button
                type="button"
                onClick={() => setActiveView("leads")}
                className={`rounded-md px-3 py-1.5 text-sm font-semibold transition ${
                  !isClicksView ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                WhatsApp Leads
              </button>
              <button
                type="button"
                onClick={() => setActiveView("clicks")}
                className={`rounded-md px-3 py-1.5 text-sm font-semibold transition ${
                  isClicksView ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                WhatsApp Clicks
              </button>
            </div>
          ) : null}

          {allowManualEntry && !isClicksView ? (
            <button
              type="button"
              onClick={() =>
                setShowManualForm((previous) => {
                  const next = !previous;
                  if (next) {
                    setManualForm((formPrevious) => ({
                      ...formPrevious,
                      leadSource: resolvedManualLeadSource || formPrevious.leadSource || "phone_call",
                      leadStatus: defaultStatusKey,
                      leadQuality: defaultQualityKey,
                    }));
                  }
                  return next;
                })
              }
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              {showManualForm ? "Close Manual Entry" : "Add Manual Lead"}
            </button>
          ) : null}
        </div>
      </div>

      {error ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
      ) : null}

      {message ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{message}</p>
      ) : null}

      {!isClicksView && showManualForm ? (
        <form
          onSubmit={handleManualLeadSubmit}
          className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2"
        >
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600">Name</label>
            <input
              type="text"
              value={manualForm.name}
              onChange={(event) => setManualForm((previous) => ({ ...previous, name: event.target.value }))}
              placeholder="Enter name"
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              required
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600">Mobile Number</label>
            <input
              type="text"
              value={manualForm.mobile}
              onChange={(event) => setManualForm((previous) => ({ ...previous, mobile: event.target.value }))}
              placeholder="Enter mobile number"
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              required
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600">Email</label>
            <input
              type="email"
              value={manualForm.email}
              onChange={(event) => setManualForm((previous) => ({ ...previous, email: event.target.value }))}
              placeholder="Enter email"
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600">City</label>
            <input
              type="text"
              value={manualForm.city}
              onChange={(event) => setManualForm((previous) => ({ ...previous, city: event.target.value }))}
              placeholder="Enter city"
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600">Lead Source</label>
            {isManualSourceLocked ? (
              <input
                type="text"
                value={formatManualLeadSourceLabel(manualForm.leadSource)}
                readOnly
                className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm"
              />
            ) : (
              <select
                value={manualForm.leadSource}
                onChange={(event) => setManualForm((previous) => ({ ...previous, leadSource: event.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              >
                <option value="phone_call">Phone Call Lead</option>
                <option value="walk_in">Walk-in Lead</option>
                <option value="whatsapp_manual">WhatsApp Manual Lead</option>
              </select>
            )}
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600">RFID</label>
            <input
              type="text"
              value={manualForm.rfid}
              onChange={(event) => setManualForm((previous) => ({ ...previous, rfid: event.target.value }))}
              placeholder="RFID (optional)"
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600">Page URL</label>
            <input
              type="text"
              value={manualForm.pageUrl}
              onChange={(event) => setManualForm((previous) => ({ ...previous, pageUrl: event.target.value }))}
              placeholder="Page URL (optional)"
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600">Assign To</label>
            <select
              value={manualForm.assignedUserId}
              onChange={(event) => setManualForm((previous) => ({ ...previous, assignedUserId: event.target.value }))}
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
            >
              <option value="">Auto Assign</option>
              {assignableUsers.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600">Lead Status</label>
            <select
              value={manualForm.leadStatus}
              onChange={(event) => setManualForm((previous) => ({ ...previous, leadStatus: event.target.value }))}
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
            >
              {statusOptions.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600">Client Type</label>
            <select
              value={manualForm.clientType}
              onChange={(event) => setManualForm((previous) => ({ ...previous, clientType: event.target.value }))}
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
            >
              <option value="">Select client type</option>
              {clientTypeOptions
                .filter((option) => option.key !== "not_specified")
                .map((option) => (
                  <option key={option.key} value={option.key}>
                    {option.label}
                  </option>
                ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600">Lead Quality</label>
            <select
              value={manualForm.leadQuality}
              onChange={(event) => setManualForm((previous) => ({ ...previous, leadQuality: event.target.value }))}
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
            >
              {qualityOptions.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <label className="text-xs font-semibold text-slate-600">
              Ads consent (ask on the call)
            </label>
            <select
              value={manualForm.adConsent}
              onChange={(event) =>
                setManualForm((previous) => ({ ...previous, adConsent: event.target.value }))
              }
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
            >
              <option value="unknown">Not asked / customer did not say</option>
              <option value="granted">Yes - customer agreed</option>
              <option value="denied">No - customer refused</option>
            </select>
            <p className="text-[11px] leading-4 text-slate-500">
              Ask: &ldquo;Can we share your number with Google in a securely scrambled form, so we
              know which ad brought you to us?&rdquo; If the customer{" "}
              <strong>refuses, select No</strong> - that is the one answer that stops us, and it is
              recorded against this lead. Left on <strong>Not asked</strong>, the lead is measured
              under our privacy policy rather than under anything the customer said.
            </p>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <label className="text-xs font-semibold text-slate-600">Requirement</label>
            <textarea
              value={manualForm.requirement}
              onChange={(event) => setManualForm((previous) => ({ ...previous, requirement: event.target.value }))}
              placeholder="Enter requirement"
              rows={3}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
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
            placeholder={
              isClicksView
                ? "Search by RFID, assigned user, phone, campaign"
                : "Search by name, mobile, email, RFID"
            }
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm lg:col-span-2"
          />
          {!defaultSource && !isClicksView ? (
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
          {!isClicksView ? (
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
          ) : null}
          {!isClicksView ? (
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
          ) : null}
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
          {!isClicksView ? (
            <select
              value={filters.shortNote}
              onChange={(event) => setFilters((previous) => ({ ...previous, shortNote: event.target.value }))}
              className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
            >
              <option value="">All Short Notes</option>
              {shortNoteOptions.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </select>
          ) : null}
          {!isClicksView ? (
            <select
              value={filters.clientBudget}
              onChange={(event) => setFilters((previous) => ({ ...previous, clientBudget: event.target.value }))}
              className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
            >
              <option value="">All Budgets</option>
              {clientBudgetOptions.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </select>
          ) : null}
          {!isClicksView ? (
            <select
              value={filters.provisional}
              onChange={(event) =>
                setFilters((previous) => ({ ...previous, provisional: event.target.value }))
              }
              className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
              title="Provisional leads are WhatsApp clicks with no phone number yet"
            >
              <option value="">Workable Leads Only</option>
              <option value="include">Include Provisional</option>
              <option value="only">Provisional Only (awaiting number)</option>
              <option value="archived">Archived Provisional</option>
            </select>
          ) : null}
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
            onClick={() => {
              if (isClicksView) {
                loadWhatsappClicks(1);
                return;
              }
              loadLeads(1);
            }}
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
                shortNote: "",
                clientBudget: "",
                dateFrom: "",
                dateTo: "",
                provisional: "",
              });
              setTimeout(() => {
                if (isClicksView) {
                  loadWhatsappClicks(1);
                  return;
                }
                loadLeads(1);
              }, 0);
            }}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
          >
            Reset
          </button>
          {!isClicksView ? (
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={exportingCsv}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
            >
              {exportingCsv ? "Exporting..." : "Export CSV"}
            </button>
          ) : null}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">{activePagination.totalCount} {activeCountLabel} found</p>
          <p className="text-xs text-slate-500">
            Page {activePagination.page} of {activePagination.totalPages}
          </p>
        </div>

        {!isClicksView && leads.length > 0 ? (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <span className="text-xs font-semibold text-slate-700">
              {selectedLeadCount} selected
            </span>
            <select
              value={bulkAssignedUserId}
              onChange={(event) => setBulkAssignedUserId(event.target.value)}
              className="h-9 min-w-[220px] rounded-md border border-slate-300 bg-white px-2 text-xs"
            >
              <option value="">Select assigned user</option>
              {assignableUsers.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleBulkAssignment}
              disabled={bulkSaving || selectedLeadCount === 0 || !bulkAssignedUserId}
              className="rounded-md bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              {bulkSaving ? "Updating..." : "Bulk Update Assigned User"}
            </button>
          </div>
        ) : null}

        {loading ? (
          <p className="text-sm text-slate-500">
            {isClicksView ? "Loading WhatsApp clicks..." : "Loading leads..."}
          </p>
        ) : isClicksView ? (
          whatsappClicks.length === 0 ? (
            <p className="text-sm text-slate-500">No WhatsApp clicks found for selected filters.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[1400px] divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">RFID</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Date</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Time</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Assign User Name</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Location</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Campaign Name</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Paid/Unpaid</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Keyword</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Mapped</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Lead Status</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Lead Quality</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Customer Number</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {whatsappClicks.map((click) => (
                    <tr key={click.id}>
                      <td className="px-3 py-2 text-xs font-semibold text-slate-700">{click.rfid || "-"}</td>
                      <td className="px-3 py-2 text-xs text-slate-700">{formatDateOnly(click.clickedAt)}</td>
                      <td className="px-3 py-2 text-xs text-slate-700">{formatTimeWithSeconds(click.clickedAt)}</td>
                      <td className="px-3 py-2 text-xs text-slate-700">{click.assignedUserName || "Unassigned"}</td>
                      <td className="px-3 py-2 text-xs text-slate-700">{click.location || "-"}</td>
                      <td className="px-3 py-2 text-xs text-slate-700">{click.campaignName || "-"}</td>
                      <td className="px-3 py-2 text-xs">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 font-semibold ${
                            normalizeText(click.paidUnpaid).toLowerCase() === "paid"
                              ? "bg-indigo-100 text-indigo-700"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {normalizeText(click.paidUnpaid).toLowerCase() === "paid" ? "Paid" : "Unpaid"}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-700">{click.keyword || "-"}</td>
                      <td className="px-3 py-2 text-xs">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 font-semibold ${
                            click.mapped ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {click.mapped ? "Yes" : "No"}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-700">
                        {statusLabelMap.get(click.leadStatus) || click.leadStatus || "-"}
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-700">
                        {qualityLabelMap.get(click.leadQuality) || click.leadQuality || "-"}
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-700">{click.customerNumber || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : leads.length === 0 ? (
          <p className="text-sm text-slate-500">No leads found for selected filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[1350px] divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="w-10 px-3 py-2 text-left">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleAllVisibleLeads}
                      aria-label="Select all visible leads"
                      className="h-4 w-4 rounded border-slate-300"
                    />
                  </th>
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
                    <td className="px-3 py-2 align-top">
                      <input
                        type="checkbox"
                        checked={selectedLeadIds.has(lead.id)}
                        onChange={() => toggleLeadSelection(lead.id)}
                        aria-label={`Select lead ${lead.name || lead.mobile || lead.id}`}
                        className="h-4 w-4 rounded border-slate-300"
                      />
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-600">{formatDate(lead.createdAt)}</td>
                    <td className="px-3 py-2">
                      <p className="font-semibold text-slate-900">
                        {lead.name || "Anonymous"}
                        {lead.isProvisional ? (
                          <span
                            className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-700"
                            title="WhatsApp click captured - awaiting a phone number"
                          >
                            Provisional
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-slate-600">{lead.mobile || "-"}</p>
                      <p className="text-xs text-slate-600">{lead.email || "-"}</p>
                      <p className="text-xs text-slate-500">RFID: {lead.rfid || "-"}</p>
                    </td>
                    <td className="px-3 py-2">
                      <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700">
                        {formatLeadSourceLabel(lead.source, lead.manualLeadSource)}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-700">
                      {(() => {
                        // Auto-tagged Google traffic gives a bare numeric id.
                        // The name comes from the googleadscampaigns lookup, so
                        // it is appended rather than replacing the id - the id
                        // is what every Google Ads report and our own queries
                        // are keyed on.
                        const campaignId = normalizeText(
                          lead.attribution?.campaignId || lead.attribution?.utmCampaign,
                        );
                        const campaignName = normalizeText(lead.attribution?.campaignName);
                        if (!campaignId) {
                          return <p title="Campaign ID">-</p>;
                        }
                        return (
                          <p title={campaignName ? `${campaignId} - ${campaignName}` : "Campaign ID"}>
                            {campaignId}
                            {campaignName ? (
                              <span className="text-slate-600"> - {campaignName}</span>
                            ) : null}
                          </p>
                        );
                      })()}
                      <p title="Keyword">{lead.attribution?.utmTerm || "-"}</p>
                      {(() => {
                        // A gclid is not a campaign id. Google sends gbraid or
                        // wbraid instead on iOS and app inventory, so whichever
                        // arrived is labelled by its real name.
                        const click = resolveLeadClickId(lead);
                        return (
                          <p
                            className={`mt-1 ${click ? "break-all text-slate-600" : "text-slate-400"}`}
                            title={click ? click.value : "No Google click identifier on this lead"}
                          >
                            <span className="font-semibold">{click ? click.label : "Gclid"}:</span>{" "}
                            {click ? click.value : "none"}
                          </p>
                        );
                      })()}
                      <p className="text-slate-600">
                        <span className="font-semibold">Location:</span>{" "}
                        {formatLeadLocation(lead.location)}
                      </p>
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-700">
                      <select
                        value={lead.assignedUser?.id || ""}
                        onChange={(event) => {
                          const selected = assignableUsers.find((user) => user.id === event.target.value);
                          setLeads((previous) =>
                            previous.map((item) =>
                              item.id === lead.id
                                ? {
                                    ...item,
                                    assignedUser: {
                                      id: selected?.id || "",
                                      name: selected?.name || "",
                                      phone: selected?.phone || "",
                                    },
                                  }
                                : item,
                            ),
                          );
                        }}
                        className="h-8 max-w-[170px] rounded-md border border-slate-300 px-2 text-xs"
                      >
                        <option value="" disabled>
                          Select user
                        </option>
                        {assignableUsers.map((user) => (
                          <option key={user.id} value={user.id}>
                            {user.name}
                          </option>
                        ))}
                      </select>
                      <p className="mt-1">{lead.assignedUser?.phone || "-"}</p>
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
                      <p
                        className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${pillClass(lead.leadStatus)}`}
                      >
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
                      <p
                        className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${pillClass(lead.leadQuality, "quality")}`}
                      >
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
                        {lead.potentialLead?.marked ? (
                          <span
                            className={`rounded-md px-2 py-1.5 font-semibold ${
                              lead.potentialLead?.sent
                                ? "bg-emerald-50 text-emerald-700"
                                : lead.potentialLead?.skipReason
                                  ? "bg-rose-50 text-rose-700"
                                  : "bg-amber-50 text-amber-700"
                            }`}
                            title={
                              lead.potentialLead?.sent
                                ? "Uploaded to Google Ads"
                                : lead.potentialLead?.skipReason
                                  ? `Not sent: ${lead.potentialLead.skipReason}`
                                  : "Queued for upload"
                            }
                          >
                            Potential
                          </span>
                        ) : isSuperAdmin ? (
                          <button
                            type="button"
                            onClick={() => markPotentialLead(lead)}
                            disabled={markingPotentialId === lead.id}
                            className="rounded-md border border-indigo-300 bg-indigo-50 px-3 py-1.5 font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-60"
                          >
                            {markingPotentialId === lead.id ? "Marking..." : "Potential"}
                          </button>
                        ) : null}
                        <Link
                          href={`/crm/leads/${lead.id}`}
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

        <AdminPaginationControls
          currentPage={activePagination.page}
          totalPages={activePagination.totalPages}
          disabled={loading}
          size="xs"
          className="mt-4 justify-between"
          onPageChange={(nextPage) => {
            if (isClicksView) {
              loadWhatsappClicks(nextPage);
              return;
            }
            loadLeads(nextPage);
          }}
        />
      </div>

      <ClientTypeRequiredDialog
        open={clientTypeDialog.open}
        options={clientTypeOptions}
        busy={clientTypeDialog.busy}
        error={clientTypeDialog.error}
        actionLabel={
          clientTypeDialog.intent === "potential_lead"
            ? "Save & Mark Potential"
            : "Save & Mark Qualified"
        }
        onCancel={() =>
          setClientTypeDialog({ open: false, intent: "", leadId: "", busy: false, error: "" })
        }
        onConfirm={confirmClientType}
      />
    </section>
  );
}
