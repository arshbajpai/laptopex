"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AdminPaginationControls from "@/components/admin/AdminPaginationControls";

const DEFAULT_FORM = {
  id: "",
  oldUrl: "",
  newUrl: "",
  redirectType: 301,
  status: "active",
};

function normalizeText(value) {
  return String(value || "").trim();
}

function toStatusBadgeClass(status) {
  return status === "active"
    ? "bg-emerald-100 text-emerald-700"
    : "bg-slate-200 text-slate-700";
}

function toTypeBadgeClass(type) {
  if (type === 301) {
    return "bg-sky-100 text-sky-700";
  }
  if (type === 302) {
    return "bg-amber-100 text-amber-700";
  }
  return "bg-rose-100 text-rose-700";
}

export default function AdminSeoRedirectsPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [warnings, setWarnings] = useState([]);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [selectedCsvFile, setSelectedCsvFile] = useState(null);
  const [filters, setFilters] = useState({
    search: "",
    status: "",
    type: "",
    page: 1,
  });
  const [pagination, setPagination] = useState({
    totalCount: 0,
    totalPages: 0,
    currentPage: 1,
  });

  async function loadData(nextFilters = filters) {
    setLoading(true);
    setError("");
    setWarnings([]);

    try {
      const searchParams = new URLSearchParams();
      searchParams.set("page", String(nextFilters.page || 1));
      searchParams.set("limit", "20");
      if (normalizeText(nextFilters.search)) {
        searchParams.set("search", normalizeText(nextFilters.search));
      }
      if (normalizeText(nextFilters.status)) {
        searchParams.set("status", normalizeText(nextFilters.status));
      }
      if (normalizeText(nextFilters.type)) {
        searchParams.set("type", normalizeText(nextFilters.type));
      }

      const response = await fetch(`/api/admin/seo/redirects?${searchParams.toString()}`, {
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to load redirects.");
        return;
      }

      setRows(Array.isArray(data?.redirects) ? data.redirects : []);
      setPagination({
        totalCount: Number(data?.totalCount) || 0,
        totalPages: Number(data?.totalPages) || 0,
        currentPage: Number(data?.currentPage) || 1,
      });
    } catch {
      setError("Failed to load redirects.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function resetForm() {
    setForm(DEFAULT_FORM);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    setWarnings([]);

    try {
      const isEdit = Boolean(form.id);
      const response = await fetch(
        isEdit ? `/api/admin/seo/redirects/${form.id}` : "/api/admin/seo/redirects",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            oldUrl: form.oldUrl,
            newUrl: form.redirectType === 410 ? "" : form.newUrl,
            redirectType: Number(form.redirectType) || 301,
            status: form.status,
          }),
        },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to save redirect.");
        if (Array.isArray(data?.warnings)) {
          setWarnings(data.warnings);
        }
        return;
      }

      setSuccess(data?.message || "Redirect saved.");
      setWarnings(Array.isArray(data?.warnings) ? data.warnings : []);
      resetForm();
      await loadData({ ...filters, page: 1 });
    } catch {
      setError("Failed to save redirect.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(row) {
    const nextStatus = row.status === "active" ? "inactive" : "active";
    setError("");
    setSuccess("");
    setWarnings([]);
    try {
      const response = await fetch(`/api/admin/seo/redirects/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to update status.");
        return;
      }
      setSuccess("Redirect status updated.");
      await loadData(filters);
    } catch {
      setError("Failed to update status.");
    }
  }

  async function deleteRedirect(row) {
    const confirmed = window.confirm(`Delete redirect for ${row.oldUrl}?`);
    if (!confirmed) {
      return;
    }

    setError("");
    setSuccess("");
    setWarnings([]);
    try {
      const response = await fetch(`/api/admin/seo/redirects/${row.id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to delete redirect.");
        return;
      }
      setSuccess("Redirect deleted.");
      await loadData(filters);
    } catch {
      setError("Failed to delete redirect.");
    }
  }

  async function uploadCsv() {
    if (!selectedCsvFile) {
      setError("Please choose a CSV file first.");
      return;
    }

    setUploading(true);
    setError("");
    setSuccess("");
    setWarnings([]);

    try {
      const csvContent = await selectedCsvFile.text();
      const response = await fetch("/api/admin/seo/redirects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "bulk_csv_upload",
          csvContent,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        const errors = Array.isArray(data?.errors) ? data.errors.join(" ") : "";
        setError(data?.message ? `${data.message} ${errors}`.trim() : "CSV upload failed.");
        setWarnings(Array.isArray(data?.warnings) ? data.warnings : []);
        return;
      }

      setSuccess(data?.message || "CSV uploaded successfully.");
      setWarnings(Array.isArray(data?.warnings) ? data.warnings : []);
      setSelectedCsvFile(null);
      await loadData({ ...filters, page: 1 });
    } catch {
      setError("CSV upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function applyFilters(event) {
    event.preventDefault();
    const nextFilters = { ...filters, page: 1 };
    setFilters(nextFilters);
    await loadData(nextFilters);
  }

  async function exportCsv() {
    setExporting(true);
    setError("");
    setSuccess("");
    setWarnings([]);

    try {
      const searchParams = new URLSearchParams();
      searchParams.set("export", "csv");
      if (normalizeText(filters.search)) {
        searchParams.set("search", normalizeText(filters.search));
      }
      if (normalizeText(filters.status)) {
        searchParams.set("status", normalizeText(filters.status));
      }
      if (normalizeText(filters.type)) {
        searchParams.set("type", normalizeText(filters.type));
      }

      const response = await fetch(`/api/admin/seo/redirects?${searchParams.toString()}`, {
        cache: "no-store",
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setError(data?.message || "Failed to export redirects.");
        return;
      }

      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      const today = new Date().toISOString().slice(0, 10);
      link.href = downloadUrl;
      link.download = `redirects-${today}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);
    } catch {
      setError("Failed to export redirects.");
    } finally {
      setExporting(false);
    }
  }

  async function changePage(nextPage) {
    const nextFilters = { ...filters, page: nextPage };
    setFilters(nextFilters);
    await loadData(nextFilters);
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Redirect Manager</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage 301, 302 and 410 redirects for migration and ongoing SEO updates.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/seo"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            SEO Settings
          </Link>
          <Link
            href="/seo/404-errors"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            404 Errors
          </Link>
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">
          {form.id ? "Edit Redirect" : "Add Redirect"}
        </h2>
        <form onSubmit={handleSubmit} className="mt-3 grid gap-3 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Old URL
            </label>
            <input
              type="text"
              value={form.oldUrl}
              onChange={(event) =>
                setForm((previous) => ({ ...previous, oldUrl: event.target.value }))
              }
              placeholder="/old-product-url"
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              New URL
            </label>
            <input
              type="text"
              value={form.newUrl}
              onChange={(event) =>
                setForm((previous) => ({ ...previous, newUrl: event.target.value }))
              }
              placeholder={form.redirectType === 410 ? "Not required for 410" : "/product/new-slug"}
              disabled={Number(form.redirectType) === 410}
              required={Number(form.redirectType) !== 410}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Redirect Type
            </label>
            <select
              value={form.redirectType}
              onChange={(event) =>
                setForm((previous) => ({
                  ...previous,
                  redirectType: Number(event.target.value),
                }))
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            >
              <option value={301}>301</option>
              <option value={302}>302</option>
              <option value={410}>410</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Status
            </label>
            <select
              value={form.status}
              onChange={(event) =>
                setForm((previous) => ({ ...previous, status: event.target.value }))
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
          <div className="md:col-span-2 flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Saving..." : form.id ? "Update Redirect" : "Create Redirect"}
            </button>
            {form.id ? (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Cancel Edit
              </button>
            ) : null}
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">Bulk CSV Upload</h2>
        <p className="mt-1 text-xs text-slate-500">
          CSV columns: old_url,new_url,redirect_type,status
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => setSelectedCsvFile(event.target.files?.[0] || null)}
            className="block text-sm text-slate-700"
          />
          <button
            type="button"
            onClick={uploadCsv}
            disabled={uploading || !selectedCsvFile}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {uploading ? "Uploading..." : "Upload CSV"}
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <form onSubmit={applyFilters} className="grid gap-3 md:grid-cols-5">
          <input
            type="text"
            value={filters.search}
            onChange={(event) =>
              setFilters((previous) => ({ ...previous, search: event.target.value }))
            }
            placeholder="Search old/new URL"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
          <select
            value={filters.status}
            onChange={(event) =>
              setFilters((previous) => ({ ...previous, status: event.target.value }))
            }
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          >
            <option value="">Status: All</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <select
            value={filters.type}
            onChange={(event) =>
              setFilters((previous) => ({ ...previous, type: event.target.value }))
            }
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          >
            <option value="">Type: All</option>
            <option value="301">301</option>
            <option value="302">302</option>
            <option value="410">410</option>
          </select>
          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Apply Filters
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={exporting}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {exporting ? "Exporting..." : "Export CSV"}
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
      {warnings.length > 0 ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {warnings.map((warning, index) => (
            <p key={`${warning}-${index}`}>{warning}</p>
          ))}
        </div>
      ) : null}

      <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Old URL
              </th>
              <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                New URL
              </th>
              <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Type
              </th>
              <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Hits
              </th>
              <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Status
              </th>
              <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Created
              </th>
              <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-sm text-slate-600">
                  Loading redirects...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-sm text-slate-600">
                  No redirects found.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id}>
                  <td className="px-3 py-2 font-medium text-slate-900">{row.oldUrl}</td>
                  <td className="px-3 py-2 text-slate-700">
                    {row.redirectType === 410 ? "-" : row.newUrl}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`rounded-full px-2 py-1 text-xs font-semibold ${toTypeBadgeClass(
                        row.redirectType,
                      )}`}
                    >
                      {row.redirectType}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-slate-700">{row.hitsCount}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`rounded-full px-2 py-1 text-xs font-semibold ${toStatusBadgeClass(
                        row.status,
                      )}`}
                    >
                      {row.status}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-slate-600">
                    {row.createdAt ? new Date(row.createdAt).toLocaleDateString() : "-"}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          setForm({
                            id: row.id,
                            oldUrl: row.oldUrl,
                            newUrl: row.newUrl,
                            redirectType: row.redirectType,
                            status: row.status,
                          })
                        }
                        className="text-sm font-medium text-slate-700 hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleStatus(row)}
                        className="text-sm font-medium text-slate-700 hover:underline"
                      >
                        {row.status === "active" ? "Disable" : "Activate"}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteRedirect(row)}
                        className="text-sm font-medium text-rose-700 hover:underline"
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

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3">
          <p className="text-xs text-slate-500">
            {pagination.totalCount} redirects | Page {pagination.currentPage} of{" "}
            {Math.max(1, pagination.totalPages)}
          </p>
          <AdminPaginationControls
            currentPage={pagination.currentPage}
            totalPages={pagination.totalPages}
            disabled={loading}
            size="xs"
            onPageChange={changePage}
          />
        </div>
      </section>
    </section>
  );
}
