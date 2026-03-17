"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import slugify from "@/utils/slugify";

const INITIAL_FORM = {
  name: "",
  slug: "",
  description: "",
  isActive: true,
};

function toDateText(value) {
  if (!value) {
    return "-";
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "-";
  }

  return parsed.toLocaleDateString();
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

function mapCategoryToForm(category) {
  return {
    name: category?.name || "",
    slug: category?.slug || "",
    description: category?.description || "",
    isActive: category?.isActive !== false,
  };
}

export default function AdminBlogCategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rowLoading, setRowLoading] = useState({ id: "", action: "" });

  const [editingId, setEditingId] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);

  const [search, setSearch] = useState("");
  const [listError, setListError] = useState("");
  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const isEditMode = Boolean(editingId);

  const filteredCategories = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword) {
      return categories;
    }

    return categories.filter((category) => {
      const haystack = `${category?.name || ""} ${category?.slug || ""} ${category?.description || ""}`
        .toLowerCase()
        .trim();
      return haystack.includes(keyword);
    });
  }, [categories, search]);

  async function loadCategories(showLoader = false) {
    if (showLoader) {
      setLoading(true);
    }

    setListError("");
    try {
      const response = await fetch("/api/admin/blog-categories?includeDeleted=true", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setListError(data?.message || "Unable to load blog categories.");
        return;
      }

      setCategories(Array.isArray(data?.categories) ? data.categories : []);
    } catch {
      setListError("Unable to load blog categories.");
    } finally {
      if (showLoader) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    loadCategories(true);
  }, []);

  function resetForm() {
    setForm(INITIAL_FORM);
    setEditingId("");
    setSlugEdited(false);
    setFormError("");
  }

  function onNameChange(value) {
    setForm((previous) => ({
      ...previous,
      name: value,
      slug: slugEdited ? previous.slug : slugify(value),
    }));
  }

  function onSlugChange(value) {
    setSlugEdited(true);
    setForm((previous) => ({
      ...previous,
      slug: slugify(value),
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setSuccessMessage("");

    if (!form.name.trim()) {
      setFormError("Category name is required.");
      return;
    }

    const payload = {
      name: form.name.trim(),
      slug: slugify(form.slug || form.name),
      description: form.description.trim(),
      isActive: Boolean(form.isActive),
    };

    setSaving(true);
    try {
      const endpoint = isEditMode
        ? `/api/admin/blog-categories/${editingId}`
        : "/api/admin/blog-categories";
      const method = isEditMode ? "PUT" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setFormError(data?.message || "Failed to save blog category.");
        return;
      }

      setSuccessMessage(
        isEditMode ? "Blog category updated successfully." : "Blog category created successfully.",
      );
      resetForm();
      await loadCategories(false);
    } catch {
      setFormError("Failed to save blog category.");
    } finally {
      setSaving(false);
    }
  }

  function handleEdit(category) {
    setEditingId(category._id);
    setSlugEdited(false);
    setForm(mapCategoryToForm(category));
    setFormError("");
    setSuccessMessage("");
    setListError("");
  }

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
      const response = await fetch(`/api/admin/blog-categories/${category._id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setListError(data?.message || "Failed to delete blog category.");
        return;
      }

      if (editingId === category._id) {
        resetForm();
      }

      setSuccessMessage(data?.message || "Blog category deleted successfully.");
      await loadCategories(false);
    } catch {
      setListError("Failed to delete blog category.");
    } finally {
      setRowLoading({ id: "", action: "" });
    }
  }

  async function handleRestore(category) {
    setRowLoading({ id: category._id, action: "restore" });
    setSuccessMessage("");
    setListError("");
    try {
      const response = await fetch(`/api/admin/blog-categories/${category._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDeleted: false }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setListError(data?.message || "Failed to restore blog category.");
        return;
      }

      setSuccessMessage(data?.message || "Blog category restored successfully.");
      await loadCategories(false);
    } catch {
      setListError("Failed to restore blog category.");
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
      const response = await fetch(`/api/admin/blog-categories/${category._id}?permanent=true`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setListError(data?.message || "Failed to permanently delete blog category.");
        return;
      }

      if (editingId === category._id) {
        resetForm();
      }

      setSuccessMessage(data?.message || "Blog category permanently deleted.");
      await loadCategories(false);
    } catch {
      setListError("Failed to permanently delete blog category.");
    } finally {
      setRowLoading({ id: "", action: "" });
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Blog Categories</h1>
          <p className="mt-1 text-sm text-slate-600">
            Create, edit, and manage blog categories with blog counts.
          </p>
        </div>
        <Link
          href="/admin/blogs"
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          Back to Blogs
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

      <div className="grid gap-6 xl:grid-cols-[380px_minmax(0,1fr)]">
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-slate-900">
              {isEditMode ? "Edit Category" : "Create Category"}
            </h2>
            {isEditMode ? (
              <button
                type="button"
                onClick={resetForm}
                className="text-sm font-medium text-slate-600 hover:text-slate-900"
              >
                New Category
              </button>
            ) : null}
          </div>

          <div className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Name</label>
              <input
                type="text"
                value={form.name}
                onChange={(event) => onNameChange(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Slug</label>
              <input
                type="text"
                value={form.slug}
                onChange={(event) => onSlugChange(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Description</label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, description: event.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </div>

            <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3">
              <span className="text-sm font-medium text-slate-700">Is Active</span>
              <button
                type="button"
                onClick={() =>
                  setForm((previous) => ({ ...previous, isActive: !previous.isActive }))
                }
                className={`relative h-6 w-11 rounded-full transition ${
                  form.isActive ? "bg-slate-900" : "bg-slate-300"
                }`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${
                    form.isActive ? "left-[22px]" : "left-0.5"
                  }`}
                />
              </button>
            </label>

            {formError ? (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {formError}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Saving..." : isEditMode ? "Update Category" : "Create Category"}
            </button>
          </div>
        </form>

        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-4">
            <p className="text-sm font-medium text-slate-700">
              Total Categories: {categories.length}
            </p>
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search category"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 sm:w-[260px]"
            />
          </div>

          {loading ? <p className="p-6 text-sm text-slate-600">Loading blog categories...</p> : null}

          {!loading ? (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Name
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Slug
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Blogs
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Status
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Updated
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCategories.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-sm text-slate-500">
                        No blog categories found.
                      </td>
                    </tr>
                  ) : (
                    filteredCategories.map((category) => {
                      const isRowLoading = rowLoading.id === category._id;
                      return (
                        <tr key={category._id} className="transition-colors hover:bg-slate-50">
                          <td className="px-4 py-3 font-medium text-slate-900">
                            <p>{category.name}</p>
                            {category.description ? (
                              <p className="mt-0.5 text-xs font-normal text-slate-500">
                                {category.description}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 text-slate-600">{category.slug}</td>
                          <td className="px-4 py-3 text-slate-700">{Number(category.blogCount || 0)}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2 py-1 text-xs font-medium ${statusBadge(category)}`}
                            >
                              {statusText(category)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {toDateText(category.updatedAt || category.createdAt)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => handleEdit(category)}
                                className="text-xs font-semibold text-slate-900 hover:underline"
                              >
                                Edit
                              </button>

                              {!category.isDeleted ? (
                                <button
                                  type="button"
                                  onClick={() => handleDelete(category)}
                                  disabled={isRowLoading}
                                  className="text-xs font-semibold text-rose-700 hover:underline disabled:opacity-60"
                                >
                                  {isRowLoading && rowLoading.action === "delete"
                                    ? "Deleting..."
                                    : "Delete"}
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
      </div>
    </section>
  );
}

