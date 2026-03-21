"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

const STATUS_OPTIONS = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];

function toDateText(value) {
  if (!value) {
    return "-";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  return date.toLocaleString("en-IN");
}

function getStatusBadgeClass(status) {
  const normalized = String(status || "").toLowerCase();
  if (normalized === "approved") {
    return "bg-emerald-100 text-emerald-700";
  }
  if (normalized === "rejected") {
    return "bg-rose-100 text-rose-700";
  }
  return "bg-amber-100 text-amber-700";
}

export default function AdminBlogCommentsPage() {
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [counts, setCounts] = useState({ pending: 0, approved: 0, rejected: 0 });
  const [pagination, setPagination] = useState({
    page: 1,
    totalPages: 0,
    totalCount: 0,
  });
  const [filters, setFilters] = useState({
    status: "pending",
    search: "",
  });
  const [searchInput, setSearchInput] = useState("");

  const canGoPrev = pagination.page > 1;
  const canGoNext = pagination.totalPages > 0 && pagination.page < pagination.totalPages;

  const activeStatusLabel = useMemo(() => {
    return STATUS_OPTIONS.find((item) => item.value === filters.status)?.label || "All";
  }, [filters.status]);

  const loadComments = useCallback(async (nextFilters = filters, nextPage = pagination.page) => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams();
      params.set("page", String(nextPage));
      params.set("limit", "20");
      if (nextFilters.status && nextFilters.status !== "all") {
        params.set("status", nextFilters.status);
      }
      if (nextFilters.search.trim()) {
        params.set("search", nextFilters.search.trim());
      }

      const response = await fetch(`/api/admin/blog-comments?${params.toString()}`, {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to load blog comments.");
        setComments([]);
        return;
      }

      setComments(Array.isArray(data.comments) ? data.comments : []);
      setCounts({
        pending: Number(data?.counts?.pending) || 0,
        approved: Number(data?.counts?.approved) || 0,
        rejected: Number(data?.counts?.rejected) || 0,
      });
      setPagination({
        page: Number(data?.currentPage) || 1,
        totalPages: Number(data?.totalPages) || 0,
        totalCount: Number(data?.totalCount) || 0,
      });
    } catch {
      setError("Failed to load blog comments.");
      setComments([]);
    } finally {
      setLoading(false);
    }
  }, [filters, pagination.page]);

  useEffect(() => {
    loadComments(filters, 1);
  }, [loadComments, filters]);

  async function updateStatus(commentId, status) {
    setSubmitting(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch(`/api/admin/blog-comments/${commentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to update comment.");
        return;
      }
      setSuccess(`Comment marked as ${status}.`);
      await loadComments(filters, pagination.page);
    } catch {
      setError("Failed to update comment.");
    } finally {
      setSubmitting(false);
    }
  }

  async function deleteComment(commentId) {
    if (!window.confirm("Delete this comment permanently?")) {
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch(`/api/admin/blog-comments/${commentId}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to delete comment.");
        return;
      }
      setSuccess("Comment deleted successfully.");
      const targetPage = comments.length === 1 && pagination.page > 1 ? pagination.page - 1 : pagination.page;
      await loadComments(filters, targetPage);
    } catch {
      setError("Failed to delete comment.");
    } finally {
      setSubmitting(false);
    }
  }

  function applySearch() {
    setFilters((previous) => ({ ...previous, search: searchInput.trim() }));
  }

  function resetFilters() {
    setSearchInput("");
    setFilters({
      status: "pending",
      search: "",
    });
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Blog Comments</h1>
        <p className="mt-1 text-sm text-slate-600">
          Moderate visitor comments before publishing on blog posts.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Pending</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{counts.pending}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Approved</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{counts.approved}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Rejected</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{counts.rejected}</p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 lg:grid-cols-[220px_minmax(0,1fr)_auto]">
          <label className="space-y-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Status</span>
            <select
              value={filters.status}
              onChange={(event) => setFilters((previous) => ({ ...previous, status: event.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {STATUS_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Search</span>
            <input
              type="text"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="Search name, email, comment..."
            />
          </label>

          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={applySearch}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
            >
              Search
            </button>
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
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

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 text-sm">
          <p className="text-slate-700">
            Showing <span className="font-semibold">{activeStatusLabel}</span> comments
          </p>
          <p className="text-slate-500">{pagination.totalCount} total</p>
        </div>

        {loading ? (
          <p className="p-6 text-sm text-slate-600">Loading comments...</p>
        ) : comments.length === 0 ? (
          <p className="p-6 text-sm text-slate-600">No comments found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Blog</th>
                  <th className="px-4 py-3">Comment</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Meta</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {comments.map((item) => (
                  <tr key={item._id} className="align-top">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{item.blogTitle || "-"}</p>
                      {item.blogSlug ? (
                        <a
                          href={`/${item.blogSlug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-block text-xs text-slate-600 hover:text-slate-900"
                        >
                          View Blog
                        </a>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{item.name}</p>
                      <p className="text-xs text-slate-600">{item.email}</p>
                      {item.website ? (
                        <a
                          href={item.website}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-slate-600 hover:text-slate-900"
                        >
                          {item.website}
                        </a>
                      ) : null}
                      <p className="mt-2 max-w-[580px] whitespace-pre-line text-sm text-slate-700">{item.comment}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusBadgeClass(item.status)}`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <p>{toDateText(item.createdAt)}</p>
                      <p className="mt-1">{item.ipAddress || "-"}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={submitting || item.status === "approved"}
                          onClick={() => updateStatus(item._id, "approved")}
                          className="rounded-md border border-emerald-300 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={submitting || item.status === "rejected"}
                          onClick={() => updateStatus(item._id, "rejected")}
                          className="rounded-md border border-amber-300 px-2.5 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-50 disabled:opacity-50"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => deleteComment(item._id)}
                          className="rounded-md border border-rose-300 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm">
          <p className="text-slate-600">
            Page {pagination.totalPages === 0 ? 0 : pagination.page} of {pagination.totalPages}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!canGoPrev || loading}
              onClick={() => loadComments(filters, pagination.page - 1)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={!canGoNext || loading}
              onClick={() => loadComments(filters, pagination.page + 1)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
