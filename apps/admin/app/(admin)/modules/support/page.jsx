"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import AdminPaginationControls from "@/components/admin/AdminPaginationControls";
import {
  SUPPORT_CITIES_BY_STATE,
  SUPPORT_STATE_OPTIONS,
} from "@/config/support-location-options";

const STATUS_OPTIONS = [
  { value: "all", label: "All Status" },
  { value: "new", label: "New" },
  { value: "open", label: "Open" },
  { value: "pending_customer", label: "Pending Customer" },
  { value: "pending_agent", label: "Pending Agent" },
  { value: "resolved", label: "Resolved" },
  { value: "closed", label: "Closed" },
];
const STATUS_OPTIONS_BY_VALUE = STATUS_OPTIONS.reduce((acc, item) => {
  acc[item.value] = item;
  return acc;
}, {});

const PRIORITY_OPTIONS = [
  { value: "all", label: "All Priority" },
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

const INTERNAL_FOLLOW_UP_MODE_OPTIONS = [
  { value: "", label: "Select Follow-up Mode" },
  { value: "call", label: "Call" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "email", label: "Email" },
  { value: "meeting", label: "Meeting" },
  { value: "other", label: "Other" },
];

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizePincode(value) {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.length === 6 ? digits : "";
}

function uniqueOptions(values) {
  return [...new Set(values.map((item) => normalizeText(item)).filter(Boolean))];
}

async function fetchLocationFromPincode(pincode) {
  const normalizedPincode = normalizePincode(pincode);
  if (!normalizedPincode) {
    return null;
  }

  try {
    const response = await fetch(`/api/location/pincode?pincode=${encodeURIComponent(normalizedPincode)}`, {
      method: "GET",
      cache: "no-store",
    });
    if (!response.ok) {
      return null;
    }
    const payload = await response.json().catch(() => ({}));
    if (!payload?.success) {
      return null;
    }
    return {
      city: normalizeText(payload.city),
      state: normalizeText(payload.state),
    };
  } catch {
    return null;
  }
}

function formatDateTime(value) {
  if (!value) {
    return "-";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function toTitle(value) {
  const normalized = normalizeText(value).toLowerCase();
  if (!normalized) {
    return "-";
  }
  return normalized
    .split("_")
    .join(" ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function statusBadgeClass(status) {
  const normalized = normalizeText(status).toLowerCase();
  if (normalized === "closed") {
    return "bg-rose-100 text-rose-700 border-rose-200";
  }
  if (normalized === "resolved") {
    return "bg-emerald-100 text-emerald-700 border-emerald-200";
  }
  if (normalized === "pending_customer" || normalized === "pending_agent") {
    return "bg-amber-100 text-amber-700 border-amber-200";
  }
  if (normalized === "open") {
    return "bg-sky-100 text-sky-700 border-sky-200";
  }
  return "bg-slate-100 text-slate-700 border-slate-200";
}

function priorityBadgeClass(priority) {
  const normalized = normalizeText(priority).toLowerCase();
  if (normalized === "urgent") {
    return "bg-rose-100 text-rose-700 border-rose-200";
  }
  if (normalized === "high") {
    return "bg-orange-100 text-orange-700 border-orange-200";
  }
  if (normalized === "medium") {
    return "bg-amber-100 text-amber-700 border-amber-200";
  }
  return "bg-slate-100 text-slate-700 border-slate-200";
}

function getAllowedActionStatusValues(currentStatus) {
  const normalized = normalizeText(currentStatus).toLowerCase() || "new";
  if (normalized === "closed") {
    return ["closed"];
  }

  const base = ["open", "pending_customer", "pending_agent", "resolved", "closed"];
  if (normalized === "new") {
    return ["new", ...base];
  }
  return base;
}

const DEFAULT_COUNTS = {
  new: 0,
  open: 0,
  pending_customer: 0,
  pending_agent: 0,
  resolved: 0,
  closed: 0,
};

const DEFAULT_FILTERS = {
  page: 1,
  limit: 20,
  status: "all",
  priority: "all",
  assigned: "all",
  assigneeId: "",
  city: "",
  state: "",
  search: "",
};

const DEFAULT_EDIT_FORM = {
  status: "",
  priority: "",
  issueCategory: "",
  assignedUserId: "",
  city: "",
  state: "",
  pincode: "",
  address: "",
};

export default function AdminSupportTicketsPage() {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [replying, setReplying] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [tickets, setTickets] = useState([]);
  const [counts, setCounts] = useState(DEFAULT_COUNTS);
  const [assignees, setAssignees] = useState([]);
  const [issueCategories, setIssueCategories] = useState([]);
  const [cityOptions, setCityOptions] = useState([]);
  const [stateOptions, setStateOptions] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    totalPages: 0,
    totalCount: 0,
  });

  const [searchInput, setSearchInput] = useState("");
  const [filters, setFilters] = useState(DEFAULT_FILTERS);

  const [activeTicket, setActiveTicket] = useState(null);
  const [isTicketDrawerOpen, setIsTicketDrawerOpen] = useState(false);
  const [panelLoading, setPanelLoading] = useState(false);
  const [editForm, setEditForm] = useState(DEFAULT_EDIT_FORM);
  const [, setTicketPermissions] = useState({ canViewInternalConversation: false });
  const [replyMessage, setReplyMessage] = useState("");
  const [replyStatus, setReplyStatus] = useState("");
  const [replyAttachments, setReplyAttachments] = useState([]);
  const [internalReplying, setInternalReplying] = useState(false);
  const [internalMessage, setInternalMessage] = useState("");
  const [internalAddFollowUp, setInternalAddFollowUp] = useState(false);
  const [internalNextFollowUpAt, setInternalNextFollowUpAt] = useState("");
  const [internalNextFollowUpMode, setInternalNextFollowUpMode] = useState("");
  const [internalNextFollowUpAction, setInternalNextFollowUpAction] = useState("");
  const [editPincodeStatus, setEditPincodeStatus] = useState("");

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set("page", String(filters.page || 1));
    params.set("limit", String(filters.limit || 20));

    if (filters.status && filters.status !== "all") {
      params.set("status", filters.status);
    }
    if (filters.priority && filters.priority !== "all") {
      params.set("priority", filters.priority);
    }
    if (filters.assigned && filters.assigned !== "all") {
      params.set("assigned", filters.assigned);
    }
    if (filters.assigneeId) {
      params.set("assigneeId", filters.assigneeId);
    }
    if (filters.city) {
      params.set("city", filters.city);
    }
    if (filters.state) {
      params.set("state", filters.state);
    }
    if (filters.search) {
      params.set("search", filters.search);
    }

    return params.toString();
  }, [filters]);

  const clientConversation = useMemo(() => {
    if (!activeTicket) {
      return [];
    }
    if (Array.isArray(activeTicket?.clientReplies)) {
      return activeTicket.clientReplies;
    }
    if (!Array.isArray(activeTicket?.replies)) {
      return [];
    }
    return activeTicket.replies.filter(
      (reply) => normalizeText(reply?.conversationType || "client").toLowerCase() !== "internal",
    );
  }, [activeTicket]);

  const internalConversation = useMemo(() => {
    if (!Array.isArray(activeTicket?.internalReplies)) {
      return [];
    }
    return activeTicket.internalReplies;
  }, [activeTicket]);

  const actionStatusOptions = useMemo(() => {
    const allowedValues = getAllowedActionStatusValues(activeTicket?.status);
    return allowedValues
      .map((value) => STATUS_OPTIONS_BY_VALUE[value])
      .filter(Boolean);
  }, [activeTicket?.status]);

  const editCityOptions = useMemo(() => {
    return uniqueOptions([
      ...(SUPPORT_CITIES_BY_STATE[editForm.state] || []),
      editForm.city,
    ]);
  }, [editForm.city, editForm.state]);

  useEffect(() => {
    const normalizedPincode = normalizePincode(editForm.pincode);
    if (!isTicketDrawerOpen || !normalizedPincode) {
      setEditPincodeStatus("");
      return;
    }

    let cancelled = false;
    setEditPincodeStatus("Checking pincode...");
    const timeout = window.setTimeout(async () => {
      const location = await fetchLocationFromPincode(normalizedPincode);
      if (cancelled) {
        return;
      }
      if (!location?.city || !location?.state) {
        setEditPincodeStatus("Could not auto-fill city and state for this pincode.");
        return;
      }
      setEditForm((previous) => {
        if (normalizePincode(previous.pincode) !== normalizedPincode) {
          return previous;
        }
        return {
          ...previous,
          state: location.state,
          city: location.city,
        };
      });
      setEditPincodeStatus("City and state auto-filled from pincode.");
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [editForm.pincode, isTicketDrawerOpen]);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`/api/admin/support/tickets?${queryString}`, {
        method: "GET",
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to load support tickets.");
        setTickets([]);
        return;
      }

      setTickets(Array.isArray(payload?.tickets) ? payload.tickets : []);
      setCounts({ ...DEFAULT_COUNTS, ...(payload?.counts || {}) });
      setAssignees(Array.isArray(payload?.assignees) ? payload.assignees : []);
      setIssueCategories(Array.isArray(payload?.issueCategories) ? payload.issueCategories : []);
      setCityOptions(Array.isArray(payload?.cityOptions) ? payload.cityOptions : []);
      setStateOptions(Array.isArray(payload?.stateOptions) ? payload.stateOptions : []);
      setPagination({
        page: Number(payload?.currentPage) || 1,
        totalPages: Number(payload?.totalPages) || 0,
        totalCount: Number(payload?.totalCount) || 0,
      });
    } catch {
      setError("Failed to load support tickets.");
      setTickets([]);
    } finally {
      setLoading(false);
    }
  }, [queryString]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  function syncEditForm(ticket) {
    setEditForm({
      status: normalizeText(ticket?.status),
      priority: normalizeText(ticket?.priority),
      issueCategory: normalizeText(ticket?.issueCategory),
      assignedUserId: normalizeText(ticket?.assignedUserId),
      city: normalizeText(ticket?.customer?.city),
      state: normalizeText(ticket?.customer?.state),
      pincode: normalizeText(ticket?.customer?.pincode),
      address: normalizeText(ticket?.customer?.address),
    });
    setEditPincodeStatus("");
  }

  async function openTicket(ticketId) {
    if (!ticketId) {
      return;
    }
    setIsTicketDrawerOpen(true);
    setPanelLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(`/api/admin/support/tickets/${ticketId}`, {
        method: "GET",
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to fetch ticket details.");
        return;
      }

      setActiveTicket(payload?.ticket || null);
      setTicketPermissions(
        payload?.permissions ||
          payload?.ticket?.permissions || {
            canViewInternalConversation: false,
          },
      );
      syncEditForm(payload?.ticket || {});
      setReplyMessage("");
      setReplyStatus("");
      setReplyAttachments([]);
      setInternalMessage("");
      setInternalAddFollowUp(false);
      setInternalNextFollowUpAt("");
      setInternalNextFollowUpMode("");
      setInternalNextFollowUpAction("");
    } catch {
      setError("Failed to fetch ticket details.");
    } finally {
      setPanelLoading(false);
    }
  }

  function applySearch() {
    setFilters((previous) => ({
      ...previous,
      page: 1,
      search: normalizeText(searchInput),
    }));
  }

  function resetFilters() {
    setSearchInput("");
    setFilters(DEFAULT_FILTERS);
  }

  function closeTicketDrawer() {
    setIsTicketDrawerOpen(false);
    setActiveTicket(null);
    setPanelLoading(false);
  }

  async function submitTicketUpdate(event) {
    event.preventDefault();
    if (!activeTicket?.id || submitting) {
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(`/api/admin/support/tickets/${activeTicket.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: editForm.status,
          priority: editForm.priority,
          issueCategory: editForm.issueCategory,
          assignedUserId: editForm.assignedUserId,
          city: editForm.city,
          state: editForm.state,
          pincode: editForm.pincode,
          address: editForm.address,
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to update ticket.");
        return;
      }

      const ticket = payload?.ticket || null;
      setActiveTicket(ticket);
      if (ticket) {
        syncEditForm(ticket);
      }
      setTicketPermissions(
        payload?.permissions ||
          ticket?.permissions || {
            canViewInternalConversation: false,
          },
      );
      setSuccess(payload?.message || "Ticket updated successfully.");
      await loadTickets();
    } catch {
      setError("Failed to update ticket.");
    } finally {
      setSubmitting(false);
    }
  }

  async function submitReply(event) {
    event.preventDefault();
    if (!activeTicket?.id || replying) {
      return;
    }

    const message = normalizeText(replyMessage);
    if (!message) {
      setError("Reply message is required.");
      return;
    }

    setReplying(true);
    setError("");
    setSuccess("");

    try {
      const formData = new FormData();
      formData.append("message", message);
      if (replyStatus) {
        formData.append("status", replyStatus);
      }
      replyAttachments.forEach((file) => formData.append("attachments", file));

      const response = await fetch(`/api/admin/support/tickets/${activeTicket.id}/reply`, {
        method: "POST",
        body: formData,
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to add reply.");
        return;
      }

      const ticket = payload?.ticket || null;
      setActiveTicket(ticket);
      if (ticket) {
        syncEditForm(ticket);
      }
      setTicketPermissions(
        payload?.permissions ||
          ticket?.permissions || {
            canViewInternalConversation: false,
          },
      );
      setReplyMessage("");
      setReplyStatus("");
      setReplyAttachments([]);
      setSuccess(payload?.message || "Reply added successfully.");
      await loadTickets();
    } catch {
      setError("Failed to add reply.");
    } finally {
      setReplying(false);
    }
  }

  async function submitInternalReply(event) {
    event.preventDefault();
    if (!activeTicket?.id || internalReplying) {
      return;
    }

    const message = normalizeText(internalMessage);
    if (!message) {
      setError("Internal conversation message is required.");
      return;
    }

    setInternalReplying(true);
    setError("");
    setSuccess("");

    try {
      const formData = new FormData();
      formData.append("conversationType", "internal");
      formData.append("message", message);
      if (internalAddFollowUp && internalNextFollowUpAt) {
        const nextFollowUpDate = new Date(internalNextFollowUpAt);
        if (Number.isNaN(nextFollowUpDate.getTime())) {
          setError("Invalid next follow-up date and time.");
          return;
        }
        formData.append("nextFollowUpAt", nextFollowUpDate.toISOString());
      }
      if (internalAddFollowUp && internalNextFollowUpMode) {
        formData.append("nextFollowUpMode", internalNextFollowUpMode);
      }
      if (internalAddFollowUp && normalizeText(internalNextFollowUpAction)) {
        formData.append("nextFollowUpAction", internalNextFollowUpAction);
      }

      const response = await fetch(`/api/admin/support/tickets/${activeTicket.id}/reply`, {
        method: "POST",
        body: formData,
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to add internal conversation.");
        return;
      }

      const ticket = payload?.ticket || null;
      setActiveTicket(ticket);
      if (ticket) {
        syncEditForm(ticket);
      }
      setTicketPermissions(
        payload?.permissions ||
          ticket?.permissions || {
            canViewInternalConversation: false,
          },
      );
      setInternalMessage("");
      setInternalAddFollowUp(false);
      setInternalNextFollowUpAt("");
      setInternalNextFollowUpMode("");
      setInternalNextFollowUpAction("");
      setSuccess(payload?.message || "Internal conversation added successfully.");
      await loadTickets();
    } catch {
      setError("Failed to add internal conversation.");
    } finally {
      setInternalReplying(false);
    }
  }

  async function deleteTicket() {
    if (!activeTicket?.id) {
      return;
    }

    const confirmed = window.confirm(`Delete ticket ${activeTicket.ticketNumber}? This action cannot be undone.`);
    if (!confirmed) {
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch(`/api/admin/support/tickets/${activeTicket.id}`, {
        method: "DELETE",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to delete ticket.");
        return;
      }

      closeTicketDrawer();
      setTicketPermissions({ canViewInternalConversation: false });
      setSuccess(payload?.message || "Ticket deleted successfully.");
      await loadTickets();
    } catch {
      setError("Failed to delete ticket.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Module: Support Tickets</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage customer support tickets, assign team members, and respond from one professional desk.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        {Object.entries(counts).map(([key, value]) => (
          <div key={key} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{toTitle(key)}</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900">{Number(value) || 0}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 xl:grid-cols-[160px_160px_170px_210px_170px_170px_minmax(0,1fr)_auto]">
          <select
            value={filters.status}
            onChange={(event) => setFilters((previous) => ({ ...previous, page: 1, status: event.target.value }))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {STATUS_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>

          <select
            value={filters.priority}
            onChange={(event) => setFilters((previous) => ({ ...previous, page: 1, priority: event.target.value }))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {PRIORITY_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>

          <select
            value={filters.assigned}
            onChange={(event) =>
              setFilters((previous) => ({ ...previous, page: 1, assigned: event.target.value, assigneeId: "" }))
            }
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="all">All Assignment</option>
            <option value="assigned">Assigned</option>
            <option value="unassigned">Unassigned</option>
          </select>

          <select
            value={filters.assigneeId}
            onChange={(event) =>
              setFilters((previous) => ({ ...previous, page: 1, assigned: "all", assigneeId: event.target.value }))
            }
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">All Team Members</option>
            {assignees.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name || item.email}
              </option>
            ))}
          </select>

          <select
            value={filters.city}
            onChange={(event) => setFilters((previous) => ({ ...previous, page: 1, city: event.target.value }))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">All Cities</option>
            {cityOptions.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <select
            value={filters.state}
            onChange={(event) => setFilters((previous) => ({ ...previous, page: 1, state: event.target.value }))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">All States</option>
            {stateOptions.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search ticket number, subject, email, city..."
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />

          <div className="flex gap-2">
            <button
              type="button"
              onClick={applySearch}
              className="rounded-lg bg-[#ead585] px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-[#dbc56f]"
            >
              Search
            </button>
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      {error ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
      ) : null}
      {success ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {success}
        </p>
      ) : null}

      <div className="w-full">
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Ticket</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">City</th>
                <th className="px-4 py-3">State</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Assigned</th>
                <th className="px-4 py-3">Last Reply</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td className="px-4 py-5 text-slate-500" colSpan={8}>
                    Loading support tickets...
                  </td>
                </tr>
              ) : tickets.length === 0 ? (
                <tr>
                  <td className="px-4 py-5 text-slate-500" colSpan={8}>
                    No support tickets found.
                  </td>
                </tr>
              ) : (
                tickets.map((ticket) => (
                  <tr
                    key={ticket.id}
                    className={`cursor-pointer align-top transition hover:bg-slate-50 ${
                      activeTicket?.id === ticket.id ? "bg-amber-50/40" : ""
                    }`}
                    onClick={() => openTicket(ticket.id)}
                  >
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{ticket.ticketNumber}</p>
                      <p className="mt-1 max-w-[280px] truncate text-xs text-slate-600">{ticket.subject}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{ticket.customer?.name || "-"}</p>
                      <p className="text-xs text-slate-600">{ticket.customer?.email || "-"}</p>
                      <p className="text-xs text-slate-500">{ticket.customer?.mobile || "-"}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{ticket.customer?.city || "-"}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{ticket.customer?.state || "-"}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full border px-2 py-1 text-xs font-semibold ${statusBadgeClass(ticket.status)}`}>
                        {toTitle(ticket.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full border px-2 py-1 text-xs font-semibold ${priorityBadgeClass(ticket.priority)}`}>
                        {toTitle(ticket.priority)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{ticket.assignedUserName || "Unassigned"}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{formatDateTime(ticket.lastReplyAt || ticket.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm">
            <p className="text-slate-600">
              Page {pagination.totalPages === 0 ? 0 : pagination.page} of {pagination.totalPages}
              <span className="ml-2 text-slate-500">({pagination.totalCount} total)</span>
            </p>
            <AdminPaginationControls
              currentPage={pagination.page}
              totalPages={pagination.totalPages}
              onPageChange={(nextPage) =>
                setFilters((previous) => ({ ...previous, page: nextPage }))
              }
            />
          </div>
        </div>
      </div>

      {isTicketDrawerOpen ? (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
          <button
            type="button"
            aria-label="Close ticket details"
            className="absolute inset-0 cursor-default"
            onClick={closeTicketDrawer}
          />
          <div className="support-ticket-drawer relative h-full w-full max-w-[620px] overflow-y-auto bg-white p-4 pt-12 shadow-2xl sm:p-5 sm:pt-12">
          <button
            type="button"
            onClick={closeTicketDrawer}
            className="absolute right-4 top-4 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
          {panelLoading ? (
            <p className="text-sm text-slate-600">Loading ticket details...</p>
          ) : !activeTicket ? (
            <div className="space-y-2 text-sm text-slate-600">
              <p className="font-semibold text-slate-900">Select a ticket</p>
              <p>Choose any ticket from the table to open full conversation and update actions.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-base font-semibold text-slate-900">{activeTicket.ticketNumber}</p>
                  <p className="text-sm text-slate-700">{activeTicket.subject}</p>
                  <p className="mt-1 text-xs text-slate-500">Created: {formatDateTime(activeTicket.createdAt)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={deleteTicket}
                    disabled={submitting}
                    className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                  >
                    Delete
                  </button>
                  <button
                    type="button"
                    onClick={closeTicketDrawer}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Close
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
                <p className="font-semibold text-slate-900">Customer</p>
                <p className="mt-1 text-slate-700">{activeTicket.customer?.name || "-"}</p>
                <p className="text-slate-600">{activeTicket.customer?.email || "-"}</p>
                <p className="text-slate-600">{activeTicket.customer?.mobile || "-"}</p>
                {activeTicket.customer?.company ? <p className="text-slate-600">{activeTicket.customer.company}</p> : null}
                <div className="mt-3 border-t border-slate-200 pt-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Location</p>
                  <p className="mt-1 text-slate-700">
                    {[activeTicket.customer?.city, activeTicket.customer?.state].filter(Boolean).join(", ") || "-"}
                  </p>
                  {activeTicket.customer?.pincode ? (
                    <p className="text-slate-600">Pincode: {activeTicket.customer.pincode}</p>
                  ) : null}
                  <p className="whitespace-pre-line text-slate-600">{activeTicket.customer?.address || "-"}</p>
                </div>
              </div>

              <form onSubmit={submitTicketUpdate} className="space-y-3 rounded-xl border border-slate-200 p-3">
                <p className="text-sm font-semibold text-slate-900">Ticket Controls</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Status
                    <select
                      value={editForm.status}
                      onChange={(event) => setEditForm((previous) => ({ ...previous, status: event.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900"
                    >
                      {actionStatusOptions.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Priority
                    <select
                      value={editForm.priority}
                      onChange={(event) => setEditForm((previous) => ({ ...previous, priority: event.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900"
                    >
                      {PRIORITY_OPTIONS.filter((item) => item.value !== "all").map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500 sm:col-span-2">
                    Issue Category
                    <select
                      value={editForm.issueCategory}
                      onChange={(event) => setEditForm((previous) => ({ ...previous, issueCategory: event.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900"
                    >
                      {issueCategories.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500 sm:col-span-2">
                    Assign To
                    <select
                      value={editForm.assignedUserId}
                      onChange={(event) =>
                        setEditForm((previous) => ({
                          ...previous,
                          assignedUserId: event.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900"
                    >
                      <option value="">Unassigned</option>
                      {assignees.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name || item.email}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Pincode
                    <input
                      type="text"
                      inputMode="numeric"
                      value={editForm.pincode}
                      onChange={(event) =>
                        setEditForm((previous) => ({
                          ...previous,
                          pincode: event.target.value.replace(/\D/g, ""),
                        }))
                      }
                      maxLength={6}
                      placeholder="Optional"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900"
                    />
                    {editPincodeStatus ? (
                      <span className="block text-[11px] normal-case tracking-normal text-slate-500">
                        {editPincodeStatus}
                      </span>
                    ) : null}
                  </label>

                  <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    State
                    <select
                      value={editForm.state}
                      onChange={(event) =>
                        setEditForm((previous) => ({
                          ...previous,
                          state: event.target.value,
                          city: "",
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900"
                    >
                      <option value="">Select state</option>
                      {uniqueOptions([...SUPPORT_STATE_OPTIONS, editForm.state]).map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500 sm:col-span-2">
                    City
                    <select
                      value={editForm.city}
                      onChange={(event) => setEditForm((previous) => ({ ...previous, city: event.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900"
                      disabled={!editForm.state}
                    >
                      <option value="">{editForm.state ? "Select city" : "Select state first"}</option>
                      {editCityOptions.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500 sm:col-span-2">
                    Address
                    <textarea
                      rows={3}
                      value={editForm.address}
                      onChange={(event) =>
                        setEditForm((previous) => ({
                          ...previous,
                          address: event.target.value,
                        }))
                      }
                      placeholder="Optional"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-[#ead585] px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-[#dbc56f] disabled:opacity-60"
                >
                  {submitting ? "Saving..." : "Save Ticket"}
                </button>
              </form>

              <div className="max-h-[280px] space-y-2 overflow-y-auto rounded-xl border border-sky-200 bg-sky-50/60 p-3">
                <p className="text-sm font-semibold text-slate-900">Conversation With Client</p>
                {clientConversation.length > 0 ? (
                  clientConversation.map((reply) => (
                    <article
                      key={reply.id || `${reply.authorType}-${reply.createdAt}`}
                      className={`rounded-lg border px-3 py-2 ${
                        reply.authorType === "agent" ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-white"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                        <p className="font-semibold text-slate-800">
                          {reply.authorType === "agent" ? "Support Team" : reply.authorName || "Customer"}
                        </p>
                        <p>{formatDateTime(reply.createdAt)}</p>
                      </div>
                      <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{reply.message}</p>
                      {Array.isArray(reply.attachments) && reply.attachments.length > 0 ? (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {reply.attachments.map((file, index) => (
                            <a
                              key={`${file.url}-${index}`}
                              href={file.url}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
                            >
                              {file.fileName || "Attachment"}
                            </a>
                          ))}
                        </div>
                      ) : null}
                    </article>
                  ))
                ) : (
                  <p className="text-sm text-slate-600">No client conversation yet.</p>
                )}
              </div>

              {normalizeText(activeTicket.status).toLowerCase() !== "closed" ? (
                <form onSubmit={submitReply} className="space-y-3 rounded-xl border border-sky-200 bg-sky-50/40 p-3">
                  <p className="text-sm font-semibold text-slate-900">Add Reply To Client</p>
                  <textarea
                    rows={4}
                    value={replyMessage}
                    onChange={(event) => setReplyMessage(event.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    placeholder="Write support update for client"
                    required
                  />

                  <div className="grid gap-2 sm:grid-cols-2">
                    <select
                      value={replyStatus}
                      onChange={(event) => setReplyStatus(event.target.value)}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="">Keep current status</option>
                      {actionStatusOptions.map((item) => (
                        <option key={item.value} value={item.value}>
                          Set status: {item.label}
                        </option>
                      ))}
                    </select>

                    <input
                      type="file"
                      multiple
                      onChange={(event) => setReplyAttachments(Array.from(event.target.files || []))}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={replying}
                    className="rounded-lg bg-[#ead585] px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-[#dbc56f] disabled:opacity-60"
                  >
                    {replying ? "Sending..." : "Send Reply"}
                  </button>
                </form>
              ) : (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                  This ticket is closed. Client conversation is locked.
                </div>
              )}

              <div className="max-h-[280px] space-y-2 overflow-y-auto rounded-xl border border-violet-200 bg-violet-50/60 p-3">
                <p className="text-sm font-semibold text-slate-900">Conversation with Internal Team</p>
                {internalConversation.length > 0 ? (
                  internalConversation.map((reply) => {
                    const followUpDate = reply?.nextFollowUpAt ? new Date(reply.nextFollowUpAt) : null;
                    const isOverdue = Boolean(
                      followUpDate && !Number.isNaN(followUpDate.getTime()) && followUpDate.getTime() < Date.now(),
                    );
                    return (
                      <article
                        key={reply.id || `${reply.authorType}-${reply.createdAt}`}
                        className={`rounded-lg border px-3 py-2 ${
                          isOverdue ? "border-rose-300 bg-rose-50" : "border-slate-200 bg-white"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                          <p className="font-semibold text-slate-800">{reply.authorName || "Support Team"}</p>
                          <p>{formatDateTime(reply.createdAt)}</p>
                        </div>
                        <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{reply.message}</p>

                        {reply?.nextFollowUpAt ? (
                          <div
                            className={`mt-2 rounded-md border px-2 py-1 text-xs ${
                              isOverdue
                                ? "border-rose-300 bg-rose-100 text-rose-700"
                                : "border-sky-200 bg-sky-50 text-sky-700"
                            }`}
                          >
                            <p>
                              <span className="font-semibold">Next Follow-up:</span>{" "}
                              {formatDateTime(reply.nextFollowUpAt)}
                            </p>
                            {reply?.nextFollowUpMode ? (
                              <p>
                                <span className="font-semibold">Mode:</span> {toTitle(reply.nextFollowUpMode)}
                              </p>
                            ) : null}
                            {reply?.nextFollowUpAction ? (
                              <p className="whitespace-pre-line">
                                <span className="font-semibold">Action:</span> {reply.nextFollowUpAction}
                              </p>
                            ) : null}
                            {isOverdue ? <p className="font-semibold">Overdue Follow-up</p> : null}
                          </div>
                        ) : null}
                      </article>
                    );
                  })
                ) : (
                  <p className="text-sm text-slate-600">No internal conversation yet.</p>
                )}
              </div>

              <form
                onSubmit={submitInternalReply}
                className="space-y-3 rounded-xl border border-violet-200 bg-violet-50/40 p-3"
              >
                <p className="text-sm font-semibold text-slate-900">Add Internal Conversation</p>
                <textarea
                  rows={3}
                  value={internalMessage}
                  onChange={(event) => setInternalMessage(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder="Write internal update for team"
                  required
                />

                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={internalAddFollowUp}
                      onChange={(event) => {
                        const checked = event.target.checked;
                        setInternalAddFollowUp(checked);
                        if (!checked) {
                          setInternalNextFollowUpAt("");
                          setInternalNextFollowUpMode("");
                          setInternalNextFollowUpAction("");
                        }
                      }}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    <span>Add Followup</span>
                  </label>
                </div>

                {internalAddFollowUp ? (
                  <>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        type="datetime-local"
                        value={internalNextFollowUpAt}
                        onChange={(event) => setInternalNextFollowUpAt(event.target.value)}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                      <select
                        value={internalNextFollowUpMode}
                        onChange={(event) => setInternalNextFollowUpMode(event.target.value)}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      >
                        {INTERNAL_FOLLOW_UP_MODE_OPTIONS.map((item) => (
                          <option key={item.value || "default"} value={item.value}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <textarea
                      rows={2}
                      value={internalNextFollowUpAction}
                      onChange={(event) => setInternalNextFollowUpAction(event.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      placeholder="Next follow-up me kya karna hai"
                    />
                  </>
                ) : null}

                <button
                  type="submit"
                  disabled={internalReplying}
                  className="block w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 sm:w-auto"
                >
                  {internalReplying ? "Saving..." : "Save Internal Note"}
                </button>
              </form>
            </div>
          )}
        </div>
        </div>
      ) : null}
    </section>
  );
}
