"use client";

import { useEffect, useMemo, useState } from "react";
import ImageUploader from "@/components/admin/ImageUploader";
import slugify from "@/utils/slugify";
import { buildAbsoluteUrl } from "@/utils/seo";

const INITIAL_FORM = {
  name: "",
  slug: "",
  parentId: "",
  description: "",
  imageAssets: [],
  isActive: true,
  seo: {
    metaTitle: "",
    metaDescription: "",
    ogTitle: "",
    ogDescription: "",
    ogImage: "",
    canonical: "",
    index: true,
  },
};

function createFormFromCategory(category) {
  return {
    name: category?.name || "",
    slug: category?.slug || "",
    parentId: category?.parentId ? String(category.parentId) : "",
    description: category?.description || "",
    imageAssets: category?.image ? [{ url: category.image }] : [],
    isActive: category?.isActive !== false,
    seo: {
      metaTitle: category?.seo?.metaTitle || "",
      metaDescription: category?.seo?.metaDescription || "",
      ogTitle: category?.seo?.ogTitle || "",
      ogDescription: category?.seo?.ogDescription || "",
      ogImage: category?.seo?.ogImage || "",
      canonical: category?.seo?.canonical || "",
      index: category?.seo?.index !== false,
    },
  };
}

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
  const [form, setForm] = useState(INITIAL_FORM);
  const [editingId, setEditingId] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rowLoadingId, setRowLoadingId] = useState("");

  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [listError, setListError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const isEditMode = Boolean(editingId);
  const submitLabel = useMemo(
    () => (isEditMode ? "Update Category" : "Create Category"),
    [isEditMode],
  );
  const currentCategorySlug = useMemo(() => slugify(form.slug || form.name), [form.slug, form.name]);
  const currentCategoryUrl = useMemo(
    () => buildAbsoluteUrl(currentCategorySlug ? `/${currentCategorySlug}` : "/"),
    [currentCategorySlug],
  );
  const categoryNameMap = useMemo(() => {
    const map = new Map();
    for (const category of categories) {
      map.set(category._id, category.name);
    }
    return map;
  }, [categories]);
  const parentCategoryOptions = useMemo(
    () =>
      categories.filter(
        (category) => !category.isDeleted && (!editingId || category._id !== editingId),
      ),
    [categories, editingId],
  );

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

  function resetForm() {
    setForm(INITIAL_FORM);
    setEditingId("");
    setSlugEdited(false);
    setErrors({});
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
    setForm((previous) => ({ ...previous, slug: slugify(value) }));
  }

  function onFieldChange(key, value) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  function onSeoChange(key, value) {
    setForm((previous) => ({
      ...previous,
      seo: { ...previous.seo, [key]: value },
    }));
  }

  function validateForm() {
    const nextErrors = {};
    const trimmedName = form.name.trim();
    const normalizedSlug = slugify(form.slug || form.name);

    if (!trimmedName) {
      nextErrors.name = "Name is required.";
    }

    if (!normalizedSlug) {
      nextErrors.slug = "Slug is required.";
    }

    if (isEditMode && form.parentId && form.parentId === editingId) {
      nextErrors.parentId = "Category cannot be parent of itself.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSuccessMessage("");
    setFormError("");

    if (!validateForm()) {
      return;
    }

    setSaving(true);

    const payload = {
      name: form.name.trim(),
      slug: slugify(form.slug || form.name),
      parentId: form.parentId || null,
      description: form.description.trim(),
      image: form.imageAssets[0]?.url || "",
      isActive: Boolean(form.isActive),
      seo: {
        metaTitle: form.seo.metaTitle.trim(),
        metaDescription: form.seo.metaDescription.trim(),
        ogTitle: form.seo.ogTitle.trim(),
        ogDescription: form.seo.ogDescription.trim(),
        ogImage: form.seo.ogImage.trim(),
        canonical: form.seo.canonical.trim(),
        index: Boolean(form.seo.index),
      },
    };

    const endpoint = isEditMode ? `/api/admin/categories/${editingId}` : "/api/admin/categories";
    const method = isEditMode ? "PUT" : "POST";

    try {
      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setFormError(data?.message || "Failed to save category.");
        return;
      }

      setSuccessMessage(isEditMode ? "Category updated successfully." : "Category created successfully.");
      resetForm();
      await loadCategories(false);
    } catch {
      setFormError("Failed to save category.");
    } finally {
      setSaving(false);
    }
  }

  function handleEdit(category) {
    setSuccessMessage("");
    setFormError("");
    setErrors({});
    setEditingId(category._id);
    setSlugEdited(false);
    setForm(createFormFromCategory(category));
  }

  async function handleDelete(category) {
    const confirmed = window.confirm("Are you sure you want to delete this category?");
    if (!confirmed) {
      return;
    }

    setRowLoadingId(category._id);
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

      if (editingId === category._id) {
        resetForm();
      }

      setSuccessMessage("Category deleted successfully.");
      await loadCategories(false);
    } catch {
      setListError("Failed to delete category.");
    } finally {
      setRowLoadingId("");
    }
  }

  async function handleRestore(category) {
    setRowLoadingId(category._id);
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

      setSuccessMessage("Category restored successfully.");
      await loadCategories(false);
    } catch {
      setListError("Failed to restore category.");
    } finally {
      setRowLoadingId("");
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Categories</h1>
        <p className="mt-1 text-sm text-slate-600">Create, update, delete, and restore categories.</p>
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

      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">
              {isEditMode ? "Edit Category" : "Create Category"}
            </h2>
            {isEditMode ? (
              <button
                type="button"
                onClick={resetForm}
                className="text-sm font-medium text-slate-600 hover:text-slate-900"
              >
                Cancel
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
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
              {errors.name ? <p className="mt-1 text-xs text-rose-600">{errors.name}</p> : null}
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Slug</label>
              <input
                type="text"
                value={form.slug}
                onChange={(event) => onSlugChange(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
              {errors.slug ? <p className="mt-1 text-xs text-rose-600">{errors.slug}</p> : null}
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Parent Category</label>
              <select
                value={form.parentId}
                onChange={(event) => onFieldChange("parentId", event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              >
                <option value="">None (Top Level)</option>
                {parentCategoryOptions.map((category) => (
                  <option key={category._id} value={category._id}>
                    {category.name}
                  </option>
                ))}
              </select>
              {errors.parentId ? <p className="mt-1 text-xs text-rose-600">{errors.parentId}</p> : null}
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Description</label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(event) => onFieldChange("description", event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">Image</label>
              <ImageUploader
                images={form.imageAssets}
                onChange={(updater) => {
                  setForm((previous) => {
                    const nextValue =
                      typeof updater === "function" ? updater(previous.imageAssets) : updater;
                    return {
                      ...previous,
                      imageAssets: Array.isArray(nextValue) ? nextValue.slice(0, 1) : [],
                    };
                  });
                }}
                folder="categories"
                multiple={false}
                title="Upload category image"
                subtitle="One image recommended, up to 10MB"
                disabled={saving}
              />
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <label className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-700">Is Active</span>
                <button
                  type="button"
                  onClick={() => onFieldChange("isActive", !form.isActive)}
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
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <p className="text-sm font-semibold text-slate-900">SEO</p>
              <div className="mt-3 space-y-3">
                <input
                  type="text"
                  placeholder="Meta title"
                  value={form.seo.metaTitle}
                  onChange={(event) => onSeoChange("metaTitle", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
                <textarea
                  rows={2}
                  placeholder="Meta description"
                  value={form.seo.metaDescription}
                  onChange={(event) => onSeoChange("metaDescription", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
                <input
                  type="text"
                  placeholder="OG title"
                  value={form.seo.ogTitle || ""}
                  onChange={(event) => onSeoChange("ogTitle", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
                <textarea
                  rows={2}
                  placeholder="OG description"
                  value={form.seo.ogDescription || ""}
                  onChange={(event) => onSeoChange("ogDescription", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
                <input
                  type="text"
                  placeholder="OG image URL"
                  value={form.seo.ogImage || ""}
                  onChange={(event) => onSeoChange("ogImage", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
                <input
                  type="text"
                  placeholder="Canonical URL"
                  value={form.seo.canonical}
                  onChange={(event) => onSeoChange("canonical", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
                <div className="space-y-1 text-xs text-slate-500">
                  <p>Current URL: {currentCategoryUrl}</p>
                  {form.seo.canonical.trim() ? (
                    <p>Custom Canonical: {form.seo.canonical.trim()}</p>
                  ) : null}
                </div>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.seo.index}
                    onChange={(event) => onSeoChange("index", event.target.checked)}
                  />
                  Allow indexing
                </label>
              </div>
            </div>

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
              {saving ? "Saving..." : submitLabel}
            </button>
          </div>
        </form>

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
                    categories.map((category) => (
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
                                disabled={rowLoadingId === category._id}
                                className="text-xs font-semibold text-rose-700 hover:underline disabled:opacity-60"
                              >
                                {rowLoadingId === category._id ? "Deleting..." : "Delete"}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleRestore(category)}
                                disabled={rowLoadingId === category._id}
                                className="text-xs font-semibold text-emerald-700 hover:underline disabled:opacity-60"
                              >
                                {rowLoadingId === category._id ? "Restoring..." : "Restore"}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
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
