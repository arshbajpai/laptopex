"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import AdminPaginationControls from "@/components/admin/AdminPaginationControls";

const VIEW_OPTIONS = [
  { value: "today", label: "Today Follow Ups" },
  { value: "overdue", label: "Overdue" },
  { value: "upcoming", label: "Upcoming" },
];
const FOLLOW_UP_STATUS_OPTIONS = [
  { value: "pending", label: "Pending" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "all", label: "All Status" },
];
const ASSIGNEE_FILTER_ALLOWED_BASE_ROLES = new Set(["sales", "manager", "super_admin", "admin"]);
const DEFAULT_LIMIT = 25;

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

function toDatetimeLocalValue(dateInput) {
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const tzOffset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - tzOffset).toISOString().slice(0, 16);
}

function getSuggestedFollowUpDateTime(status) {
  const key = normalizeText(status).toLowerCase();
  const now = new Date();
  const next = new Date(now);

  if (key === "negotiation") {
    next.setDate(next.getDate() + 2);
  } else if (key === "contacted") {
    next.setDate(next.getDate() + 1);
  } else if (key === "not_contacted") {
    next.setHours(next.getHours() + 2, next.getMinutes(), 0, 0);
  } else {
    next.setDate(next.getDate() + 1);
  }

  if (next.getTime() <= now.getTime()) {
    next.setMinutes(next.getMinutes() + 30);
  }

  return toDatetimeLocalValue(next);
}

export default function AdminCrmFollowUpsPage() {
  const [view, setView] = useState("today");
  const [followUpStatus, setFollowUpStatus] = useState("pending");
  const [assignedUserId, setAssignedUserId] = useState("");
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [adminUsers, setAdminUsers] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: DEFAULT_LIMIT,
    totalCount: 0,
    totalPages: 1,
  });
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({ today: 0, overdue: 0, upcoming: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [completingId, setCompletingId] = useState("");
  const [expandedRowId, setExpandedRowId] = useState("");
  const [completeForms, setCompleteForms] = useState({});
  const [hasManualViewSelection, setHasManualViewSelection] = useState(false);

  const loadFollowUps = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const query = new URLSearchParams();
      query.set("view", view);
      query.set("status", followUpStatus);
      query.set("page", String(page));
      query.set("limit", String(DEFAULT_LIMIT));
      if (isSuperAdmin && assignedUserId) {
        query.set("assignedUserId", assignedUserId);
      }

      const response = await fetch(`/api/admin/crm/follow-ups?${query.toString()}`, {
        method: "GET",
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to load follow-ups.");
        return;
      }

      const nextSummary = payload?.summary || { today: 0, overdue: 0, upcoming: 0 };
      setSummary(nextSummary);
      if (!hasManualViewSelection && Number(nextSummary.overdue || 0) > 0 && view !== "overdue") {
        setPage(1);
        setView("overdue");
        return;
      }
      const nextPagination = payload?.pagination || {};
      const nextTotalPages = Number(nextPagination.totalPages) > 0 ? Number(nextPagination.totalPages) : 1;
      const nextPage = Number(nextPagination.page) > 0 ? Number(nextPagination.page) : 1;
      if (nextPage > nextTotalPages) {
        setPage(nextTotalPages);
        return;
      }
      setPagination({
        page: nextPage,
        limit: Number(nextPagination.limit) > 0 ? Number(nextPagination.limit) : DEFAULT_LIMIT,
        totalCount: Number(nextPagination.totalCount) || 0,
        totalPages: nextTotalPages,
      });
      setRows(Array.isArray(payload?.followUps) ? payload.followUps : []);
    } catch {
      setError("Failed to load follow-ups.");
    } finally {
      setLoading(false);
    }
  }, [view, followUpStatus, assignedUserId, isSuperAdmin, hasManualViewSelection, page]);

  useEffect(() => {
    loadFollowUps();
  }, [loadFollowUps]);

  useEffect(() => {
    let ignore = false;
    async function loadAdminUsers() {
      try {
        const response = await fetch("/api/admin/users?userType=admin&status=active&page=1&limit=100", {
          method: "GET",
          cache: "no-store",
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload?.success || ignore) {
          return;
        }
        const superAdmin = Boolean(payload?.currentAdmin?.isSuperAdmin);
        if (!ignore) {
          setIsSuperAdmin(superAdmin);
          setAdminUsers(
            Array.isArray(payload?.users)
              ? payload.users
                  .filter((user) =>
                    ASSIGNEE_FILTER_ALLOWED_BASE_ROLES.has(
                      normalizeText(user?.baseRole || user?.role || user?.roleId).toLowerCase(),
                    ),
                  )
                  .map((user) => ({
                    id: normalizeText(user?.id),
                    name: normalizeText(user?.name),
                  }))
              : [],
          );
        }
      } catch {
        // Ignore user filter load failures.
      }
    }
    loadAdminUsers();
    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    if (!isSuperAdmin) {
      return;
    }
    if (!assignedUserId) {
      return;
    }
    const exists = adminUsers.some((user) => user.id === assignedUserId);
    if (!exists) {
      setPage(1);
      setAssignedUserId("");
    }
  }, [isSuperAdmin, assignedUserId, adminUsers]);

  function openCompleteForm(item) {
    if (!item?.followUpId || normalizeText(item?.followUpStatus).toLowerCase() !== "pending") {
      return;
    }
    setExpandedRowId(item.followUpId);
    setCompleteForms((previous) => {
      if (previous[item.followUpId]) {
        return previous;
      }
      return {
        ...previous,
        [item.followUpId]: {
          followUpType: normalizeText(item?.followUpType).toLowerCase() || "call",
          nextFollowUpAt: getSuggestedFollowUpDateTime(item?.leadStatus),
          note: "",
        },
      };
    });
  }

  function updateCompleteForm(followUpId, patch) {
    if (!followUpId) {
      return;
    }
    setCompleteForms((previous) => ({
      ...previous,
      [followUpId]: {
        ...(previous[followUpId] || {}),
        ...patch,
      },
    }));
  }

  async function completeWithNextFollowUp(item) {
    if (!item?.leadId || !item?.followUpId) {
      return;
    }
    const form = completeForms[item.followUpId] || {};
    const nextFollowUpAt = normalizeText(form.nextFollowUpAt);
    const note = normalizeText(form.note);
    if (!nextFollowUpAt) {
      setError("Next follow-up date/time is required.");
      return;
    }
    if (!note) {
      setError("Next follow-up note is required.");
      return;
    }

    setCompletingId(item.followUpId);
    setError("");
    try {
      const response = await fetch(`/api/admin/crm/leads/${item.leadId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          completeFollowUpId: item.followUpId,
          followUp: {
            followUpType: normalizeText(form.followUpType).toLowerCase() || "call",
            nextFollowUpAt,
            note,
          },
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to update follow-up.");
        return;
      }
      setExpandedRowId("");
      await loadFollowUps();
    } catch {
      setError("Failed to update follow-up.");
    } finally {
      setCompletingId("");
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Follow Ups</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track today reminders, overdue follow-ups and upcoming schedules.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
          {VIEW_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => {
                setHasManualViewSelection(true);
                setPage(1);
                setView(option.value);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                view === option.value
                  ? option.value === "overdue" && Number(summary?.overdue || 0) > 0
                    ? "bg-rose-700 text-white"
                    : "bg-slate-900 text-white"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 shadow-sm">
          <label htmlFor="crm-follow-up-status-filter" className="text-xs font-semibold text-slate-600">
            Status
          </label>
          <select
            id="crm-follow-up-status-filter"
            value={followUpStatus}
            onChange={(event) => {
              setPage(1);
              setFollowUpStatus(event.target.value);
            }}
            className="rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-700 outline-none focus:border-slate-500"
          >
            {FOLLOW_UP_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        {isSuperAdmin ? (
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 shadow-sm">
            <label htmlFor="crm-follow-up-admin-user" className="text-xs font-semibold text-slate-600">
              Admin User
            </label>
            <select
              id="crm-follow-up-admin-user"
              value={assignedUserId}
              onChange={(event) => {
                setPage(1);
                setAssignedUserId(event.target.value);
              }}
              className="rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-700 outline-none focus:border-slate-500"
            >
              <option value="">All Users</option>
              {adminUsers.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name || "Unnamed"}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>

      {error ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Today</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{summary.today || 0}</p>
        </article>
        <article className="rounded-xl border border-rose-200 bg-rose-50 p-4 shadow-sm">
          <p className="text-xs text-rose-700">Overdue</p>
          <p className="mt-1 text-2xl font-bold text-rose-700">{summary.overdue || 0}</p>
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Upcoming</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{summary.upcoming || 0}</p>
        </article>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        {loading ? (
          <p className="text-sm text-slate-500">Loading follow-ups...</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-slate-500">No follow-ups found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Date</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Lead</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Type</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Status</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Assigned</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Note</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((item) => {
                  const completeForm = completeForms[item.followUpId] || {
                    followUpType: normalizeText(item?.followUpType).toLowerCase() || "call",
                    nextFollowUpAt: getSuggestedFollowUpDateTime(item?.leadStatus),
                    note: "",
                  };
                  return (
                    <tr key={item.followUpId}>
                      <td className="px-3 py-2 text-xs text-slate-600">{formatDate(item.nextFollowUpAt)}</td>
                      <td className="px-3 py-2">
                        <p className="font-semibold text-slate-900">{item.name || "Anonymous"}</p>
                        <p className="text-xs text-slate-600">{item.mobile || "-"}</p>
                        <p className="text-xs text-slate-500">{item.source || "-"}</p>
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-700">{item.followUpType || "call"}</td>
                      <td className="px-3 py-2">
                        <div className="flex flex-col gap-1">
                          <span
                            className={`inline-flex w-fit rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              item.followUpStatus === "pending"
                                ? "bg-amber-100 text-amber-700"
                                : item.followUpStatus === "completed"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-slate-200 text-slate-700"
                            }`}
                          >
                            {item.followUpStatus || "pending"}
                          </span>
                          <span className="text-[11px] text-slate-500">Lead: {item.leadStatus || "new"}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-700">{item.assignedUserName || "Unassigned"}</td>
                      <td className="px-3 py-2 text-xs text-slate-700">{item.note || "-"}</td>
                      <td className="px-3 py-2">
                        <div className="flex flex-col gap-2">
                          {expandedRowId === item.followUpId &&
                          normalizeText(item?.followUpStatus).toLowerCase() === "pending" ? (
                            <div className="w-64 space-y-2 rounded-lg border border-indigo-200 bg-indigo-50 p-2">
                              <select
                                value={completeForm.followUpType}
                                onChange={(event) =>
                                  updateCompleteForm(item.followUpId, { followUpType: event.target.value })
                                }
                                className="h-9 w-full rounded-md border border-indigo-300 px-2 text-xs"
                              >
                                <option value="call">Call</option>
                                <option value="whatsapp">WhatsApp</option>
                                <option value="meeting">Meeting</option>
                                <option value="demo">Demo</option>
                                <option value="other">Other</option>
                              </select>
                              <input
                                type="datetime-local"
                                value={completeForm.nextFollowUpAt}
                                onChange={(event) =>
                                  updateCompleteForm(item.followUpId, { nextFollowUpAt: event.target.value })
                                }
                                className="h-9 w-full rounded-md border border-indigo-300 px-2 text-xs"
                              />
                              <textarea
                                rows={2}
                                value={completeForm.note}
                                onChange={(event) =>
                                  updateCompleteForm(item.followUpId, { note: event.target.value })
                                }
                                placeholder="Next follow-up note"
                                className="w-full rounded-md border border-indigo-300 px-2 py-1.5 text-xs"
                              />
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => completeWithNextFollowUp(item)}
                                  disabled={completingId === item.followUpId}
                                  className="rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                                >
                                  {completingId === item.followUpId ? "Saving..." : "Complete + Save"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setExpandedRowId("")}
                                  className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            normalizeText(item?.followUpStatus).toLowerCase() === "pending" ? (
                              <button
                                type="button"
                                onClick={() => openCompleteForm(item)}
                                className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
                              >
                                Complete + Next Follow-up
                              </button>
                            ) : (
                              <span className="inline-flex w-fit rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600">
                                {normalizeText(item?.followUpStatus) === "completed"
                                  ? "Completed"
                                  : normalizeText(item?.followUpStatus) === "cancelled"
                                    ? "Cancelled"
                                    : "No action"}
                              </span>
                            )
                          )}
                          <Link
                            href={`/crm/leads/${item.leadId}`}
                            className="inline-flex w-fit rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                          >
                            View Lead
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
          <p className="text-xs text-slate-500">
            {pagination.totalCount || 0} follow-ups | Page {pagination.page} of {pagination.totalPages}
          </p>
          <AdminPaginationControls
            currentPage={pagination.page}
            totalPages={pagination.totalPages}
            onPageChange={(nextPage) => setPage(nextPage)}
            disabled={loading}
            size="xs"
          />
        </div>
      </div>
    </section>
  );
}
