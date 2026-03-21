"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

function toDateText(value) {
  if (!value) {
    return "-";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return date.toLocaleDateString();
}

function statusBadge(category) {
  if (category.isDeleted) {
    return "border border-rose-200 bg-rose-100 text-rose-700";
  }

  if (category.isActive === false) {
    return "border border-slate-200 bg-slate-100 text-slate-700";
  }

  return "border border-emerald-200 bg-emerald-100 text-emerald-700";
}

function statusText(category) {
  if (category.isDeleted) {
    return "Deleted";
  }

  if (category.isActive === false) {
    return "Inactive";
  }

  return "Active";
}

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [rowLoading, setRowLoading] = useState({ id: "", action: "" });

  const [listError, setListError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const categoryNameMap = useMemo(() => {
    const map = new Map();
    for (const category of categories) {
      map.set(String(category._id), category.name);
    }
    return map;
  }, [categories]);

  async function loadCategories(showLoader = false) {
    if (showLoader) {
      setLoading(true);
    }

    setListError("");

    try {
      const response = await fetch("/api/admin/categories?includeDeleted=true", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setListError(data?.message || "Unable to load categories.");
        return;
      }

      setCategories(Array.isArray(data?.categories) ? data.categories : []);
    } catch {
      setListError("Unable to load categories.");
    } finally {
      if (showLoader) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    loadCategories(true);
  }, []);

  async function handleDelete(category) {
    const confirmed = window.confirm(
      `Delete "${category.name}"?\n\nYou can restore it later from this list.`,
    );
    if (!confirmed) {
      return;
    }

    setRowLoading({ id: category._id, action: "delete" });
    setSuccessMessage("");
    setListError("");

    try {
      const response = await fetch(`/api/admin/categories/${category._id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setListError(data?.message || "Failed to delete category.");
        return;
      }

      setSuccessMessage(data?.message || "Category deleted successfully.");
      await loadCategories(false);
    } catch {
      setListError("Failed to delete category.");
    } finally {
      setRowLoading({ id: "", action: "" });
    }
  }

  async function handleRestore(category) {
    setRowLoading({ id: category._id, action: "restore" });
    setSuccessMessage("");
    setListError("");

    try {
      const response = await fetch(`/api/admin/categories/${category._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDeleted: false }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setListError(data?.message || "Failed to restore category.");
        return;
      }

      setSuccessMessage(data?.message || "Category restored successfully.");
      await loadCategories(false);
    } catch {
      setListError("Failed to restore category.");
    } finally {
      setRowLoading({ id: "", action: "" });
    }
  }

  async function handlePermanentDelete(category) {
    const confirmed = window.confirm(
      `Permanently delete "${category.name}"?\n\nThis action cannot be undone.`,
    );
    if (!confirmed) {
      return;
    }

    setRowLoading({ id: category._id, action: "permanent_delete" });
    setSuccessMessage("");
    setListError("");

    try {
      const response = await fetch(`/api/admin/categories/${category._id}?permanent=true`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setListError(data?.message || "Failed to permanently delete category.");
        return;
      }

      setSuccessMessage(data?.message || "Category permanently deleted.");
      await loadCategories(false);
    } catch {
      setListError("Failed to permanently delete category.");
    } finally {
      setRowLoading({ id: "", action: "" });
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Categories</h1>
          <p className="mt-1 text-sm text-slate-600">
            Full-screen category listing with edit, delete, restore, and permanent delete actions.
          </p>
        </div>

        <Link
          href="/admin/categories/new"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
        >
          Add Category
        </Link>
      </div>

      {successMessage ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {successMessage}
        </p>
      ) : null}

      {listError ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {listError}
        </p>
      ) : null}

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? <p className="p-6 text-sm text-slate-600">Loading categories...</p> : null}

        {!loading ? (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Name
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Parent
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Slug
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Status
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Created
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {categories.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-sm text-slate-500">
                      No categories found.
                    </td>
                  </tr>
                ) : (
                  categories.map((category) => {
                    const isRowLoading = rowLoading.id === category._id;

                    return (
                      <tr key={category._id} className="transition-colors hover:bg-slate-50">
                        <td className="px-4 py-3 font-medium text-slate-900">{category.name}</td>
                        <td className="px-4 py-3 text-slate-600">
                          {category.parentId ? categoryNameMap.get(String(category.parentId)) || "-" : "-"}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{category.slug}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2 py-1 text-xs font-medium ${statusBadge(category)}`}
                          >
                            {statusText(category)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{toDateText(category.createdAt)}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <Link
                              href={`/admin/categories/${category._id}`}
                              className="text-xs font-semibold text-slate-900 hover:underline"
                            >
                              Edit
                            </Link>

                            {!category.isDeleted ? (
                              <button
                                type="button"
                                onClick={() => handleDelete(category)}
                                disabled={isRowLoading}
                                className="text-xs font-semibold text-rose-700 hover:underline disabled:opacity-60"
                              >
                                {isRowLoading && rowLoading.action === "delete" ? "Deleting..." : "Delete"}
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleRestore(category)}
                                  disabled={isRowLoading}
                                  className="text-xs font-semibold text-emerald-700 hover:underline disabled:opacity-60"
                                >
                                  {isRowLoading && rowLoading.action === "restore"
                                    ? "Restoring..."
                                    : "Restore"}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handlePermanentDelete(category)}
                                  disabled={isRowLoading}
                                  className="text-xs font-semibold text-rose-800 hover:underline disabled:opacity-60"
                                >
                                  {isRowLoading && rowLoading.action === "permanent_delete"
                                    ? "Deleting Permanently..."
                                    : "Permanent Delete"}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </section>
  );
}
