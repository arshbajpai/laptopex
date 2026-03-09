"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

function normalizeText(value) {
  return String(value || "").trim();
}

export default function AdminSeo404ErrorsPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    totalCount: 0,
    totalPages: 0,
    currentPage: 1,
  });

  async function loadData(nextPage = page, nextSearch = search) {
    setLoading(true);
    setError("");

    try {
      const searchParams = new URLSearchParams();
      searchParams.set("page", String(nextPage));
      searchParams.set("limit", "25");
      if (normalizeText(nextSearch)) {
        searchParams.set("search", normalizeText(nextSearch));
      }

      const response = await fetch(`/api/admin/seo/404-logs?${searchParams.toString()}`, {
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to load 404 logs.");
        return;
      }

      setRows(Array.isArray(data?.logs) ? data.logs : []);
      setPagination({
        totalCount: Number(data?.totalCount) || 0,
        totalPages: Number(data?.totalPages) || 0,
        currentPage: Number(data?.currentPage) || 1,
      });
    } catch {
      setError("Failed to load 404 logs.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function convertToRedirect(row) {
    const newUrl = window.prompt(`Redirect ${row.url} to which URL?`, "/");
    if (newUrl === null) {
      return;
    }

    const typeValue = window.prompt("Redirect type: 301, 302 or 410", "301");
    if (typeValue === null) {
      return;
    }

    const redirectType = Number.parseInt(typeValue, 10);
    if (![301, 302, 410].includes(redirectType)) {
      setError("Redirect type must be 301, 302 or 410.");
      return;
    }

    setProcessingId(row.id);
    setError("");
    setSuccess("");
    try {
      const response = await fetch("/api/admin/seo/404-logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "convert_to_redirect",
          oldUrl: row.url,
          newUrl: redirectType === 410 ? "" : newUrl,
          redirectType,
          status: "active",
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to convert 404 URL.");
        return;
      }

      setSuccess("404 URL converted to redirect.");
      await loadData(page, search);
    } catch {
      setError("Failed to convert 404 URL.");
    } finally {
      setProcessingId("");
    }
  }

  async function deleteLog(row) {
    const confirmed = window.confirm(`Delete 404 log for ${row.url}?`);
    if (!confirmed) {
      return;
    }

    setProcessingId(row.id);
    setError("");
    setSuccess("");
    try {
      const response = await fetch(`/api/admin/seo/404-logs?id=${encodeURIComponent(row.id)}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to delete 404 log.");
        return;
      }

      setSuccess("404 log deleted.");
      await loadData(page, search);
    } catch {
      setError("Failed to delete 404 log.");
    } finally {
      setProcessingId("");
    }
  }

  async function clearAll() {
    const confirmed = window.confirm("Clear all 404 logs?");
    if (!confirmed) {
      return;
    }

    setProcessingId("all");
    setError("");
    setSuccess("");
    try {
      const response = await fetch("/api/admin/seo/404-logs", { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to clear 404 logs.");
        return;
      }

      setSuccess("All 404 logs cleared.");
      await loadData(1, search);
      setPage(1);
    } catch {
      setError("Failed to clear 404 logs.");
    } finally {
      setProcessingId("");
    }
  }

  async function applySearch(event) {
    event.preventDefault();
    setPage(1);
    await loadData(1, search);
  }

  async function changePage(nextPage) {
    setPage(nextPage);
    await loadData(nextPage, search);
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">404 Errors</h1>
          <p className="mt-1 text-sm text-slate-600">
            Monitor 404 URLs and convert them into SEO-safe redirects.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/seo"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            SEO Settings
          </Link>
          <Link
            href="/admin/seo/redirects"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Redirect Manager
          </Link>
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <form onSubmit={applySearch} className="grid gap-3 md:grid-cols-4">
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search URL"
            className="md:col-span-3 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Search
          </button>
        </form>
      </section>

      {error ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {success}
        </p>
      ) : null}

      <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                URL
              </th>
              <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Hits
              </th>
              <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Last Hit
              </th>
              <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-sm text-slate-600">
                  Loading 404 logs...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-sm text-slate-600">
                  No 404 logs found.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id}>
                  <td className="px-3 py-2 font-medium text-slate-900">{row.url}</td>
                  <td className="px-3 py-2 text-slate-700">{row.hits}</td>
                  <td className="px-3 py-2 text-slate-600">
                    {row.lastHit ? new Date(row.lastHit).toLocaleString() : "-"}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => convertToRedirect(row)}
                        disabled={processingId === row.id}
                        className="text-sm font-medium text-slate-700 hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Convert to Redirect
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteLog(row)}
                        disabled={processingId === row.id}
                        className="text-sm font-medium text-rose-700 hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3">
          <p className="text-xs text-slate-500">
            {pagination.totalCount} URLs | Page {pagination.currentPage} of{" "}
            {Math.max(1, pagination.totalPages)}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={clearAll}
              disabled={processingId === "all"}
              className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {processingId === "all" ? "Clearing..." : "Clear All"}
            </button>
            <button
              type="button"
              onClick={() => changePage(Math.max(1, pagination.currentPage - 1))}
              disabled={pagination.currentPage <= 1 || loading}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => changePage(pagination.currentPage + 1)}
              disabled={
                loading ||
                pagination.totalPages === 0 ||
                pagination.currentPage >= pagination.totalPages
              }
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </section>
  );
}
