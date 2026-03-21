"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

const STATUS_OPTIONS = [
  { value: "all", label: "All Status" },
  { value: "new", label: "New" },
  { value: "open", label: "Open" },
  { value: "pending_customer", label: "Pending Customer" },
  { value: "pending_agent", label: "Pending Agent" },
  { value: "resolved", label: "Resolved" },
  { value: "closed", label: "Closed" },
];

const PRIORITY_OPTIONS = [
  { value: "all", label: "All Priority" },
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

function normalizeText(value) {
  return String(value || "").trim();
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
  search: "",
};

const DEFAULT_EDIT_FORM = {
  status: "",
  priority: "",
  issueCategory: "",
  assignedUserId: "",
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
  const [pagination, setPagination] = useState({
    page: 1,
    totalPages: 0,
    totalCount: 0,
  });

  const [searchInput, setSearchInput] = useState("");
  const [filters, setFilters] = useState(DEFAULT_FILTERS);

  const [activeTicket, setActiveTicket] = useState(null);
  const [panelLoading, setPanelLoading] = useState(false);
  const [editForm, setEditForm] = useState(DEFAULT_EDIT_FORM);
  const [replyMessage, setReplyMessage] = useState("");
  const [replyStatus, setReplyStatus] = useState("");
  const [replyAttachments, setReplyAttachments] = useState([]);

  const canGoPrev = pagination.page > 1;
  const canGoNext = pagination.totalPages > 0 && pagination.page < pagination.totalPages;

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
    if (filters.search) {
      params.set("search", filters.search);
    }

    return params.toString();
  }, [filters]);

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
    });
  }

  async function openTicket(ticketId) {
    if (!ticketId) {
      return;
    }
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
      syncEditForm(payload?.ticket || {});
      setReplyMessage("");
      setReplyStatus("");
      setReplyAttachments([]);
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

      setActiveTicket(null);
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
        <div className="grid gap-3 xl:grid-cols-[180px_180px_180px_220px_minmax(0,1fr)_auto]">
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

          <input
            type="text"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search ticket number, subject, email..."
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

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Ticket</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Assigned</th>
                <th className="px-4 py-3">Last Reply</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td className="px-4 py-5 text-slate-500" colSpan={6}>
                    Loading support tickets...
                  </td>
                </tr>
              ) : tickets.length === 0 ? (
                <tr>
                  <td className="px-4 py-5 text-slate-500" colSpan={6}>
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
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!canGoPrev}
                onClick={() => setFilters((previous) => ({ ...previous, page: previous.page - 1 }))}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={!canGoNext}
                onClick={() => setFilters((previous) => ({ ...previous, page: previous.page + 1 }))}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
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
                <button
                  type="button"
                  onClick={deleteTicket}
                  disabled={submitting}
                  className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                >
                  Delete
                </button>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
                <p className="font-semibold text-slate-900">Customer</p>
                <p className="mt-1 text-slate-700">{activeTicket.customer?.name || "-"}</p>
                <p className="text-slate-600">{activeTicket.customer?.email || "-"}</p>
                <p className="text-slate-600">{activeTicket.customer?.mobile || "-"}</p>
                {activeTicket.customer?.company ? <p className="text-slate-600">{activeTicket.customer.company}</p> : null}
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
                      {STATUS_OPTIONS.filter((item) => item.value !== "all").map((item) => (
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
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-[#ead585] px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-[#dbc56f] disabled:opacity-60"
                >
                  {submitting ? "Saving..." : "Save Ticket"}
                </button>
              </form>

              <div className="max-h-[280px] space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-sm font-semibold text-slate-900">Conversation</p>
                {Array.isArray(activeTicket.replies) && activeTicket.replies.length > 0 ? (
                  activeTicket.replies.map((reply) => (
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
                  <p className="text-sm text-slate-600">No replies yet.</p>
                )}
              </div>

              <form onSubmit={submitReply} className="space-y-3 rounded-xl border border-slate-200 p-3">
                <p className="text-sm font-semibold text-slate-900">Add Agent Reply</p>
                <textarea
                  rows={4}
                  value={replyMessage}
                  onChange={(event) => setReplyMessage(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder="Write support update for customer"
                  required
                />

                <div className="grid gap-2 sm:grid-cols-2">
                  <select
                    value={replyStatus}
                    onChange={(event) => setReplyStatus(event.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">Keep current status</option>
                    {STATUS_OPTIONS.filter((item) => item.value !== "all").map((item) => (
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
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
