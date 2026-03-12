"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import ImageUploader from "@/components/admin/ImageUploader";
import RichTextEditor from "@/components/admin/RichTextEditor";
import slugify from "@/utils/slugify";
import { buildAbsoluteUrl } from "@/utils/seo";

const INITIAL_FILTERS = {
  search: "",
  categorySlug: "",
  isActive: "",
};

const INITIAL_FORM = {
  title: "",
  slug: "",
  excerpt: "",
  content: "",
  author: "",
  category: "",
  tags: "",
  publishedAt: "",
  isActive: true,
  imageAssets: [],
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

function toDateTimeInput(value) {
  if (!value) {
    return "";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const offset = date.getTimezoneOffset() * 60 * 1000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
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

function mapBlogToForm(blog) {
  return {
    title: blog?.title || "",
    slug: blog?.slug || "",
    excerpt: blog?.excerpt || "",
    content: blog?.content || "",
    author: blog?.author || "",
    category: blog?.category || "",
    tags: Array.isArray(blog?.tags) ? blog.tags.join(", ") : "",
    publishedAt: toDateTimeInput(blog?.publishedAt),
    isActive: blog?.isActive !== false,
    imageAssets: blog?.featuredImage ? [{ url: blog.featuredImage }] : [],
    seo: {
      metaTitle: blog?.seo?.metaTitle || "",
      metaDescription: blog?.seo?.metaDescription || "",
      ogTitle: blog?.seo?.ogTitle || "",
      ogDescription: blog?.seo?.ogDescription || "",
      ogImage: blog?.seo?.ogImage || "",
      canonical: blog?.seo?.canonical || "",
      index: blog?.seo?.index !== false,
    },
  };
}

function getStatusBadge(blog) {
  if (blog.isDeleted) {
    return "border border-rose-200 bg-rose-100 text-rose-700";
  }
  if (blog.isActive === false) {
    return "border border-slate-200 bg-slate-100 text-slate-700";
  }
  return "border border-emerald-200 bg-emerald-100 text-emerald-700";
}

function getStatusLabel(blog) {
  if (blog.isDeleted) {
    return "Deleted";
  }
  if (blog.isActive === false) {
    return "Inactive";
  }
  return "Active";
}

function AdminBlogsPageContent() {
  const searchParams = useSearchParams();
  const [blogs, setBlogs] = useState([]);
  const [categories, setCategories] = useState([]);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [editingId, setEditingId] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rowLoadingId, setRowLoadingId] = useState("");

  const [errors, setErrors] = useState({});
  const [listError, setListError] = useState("");
  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const isEditMode = Boolean(editingId);
  const submitLabel = isEditMode ? "Update Blog" : "Create Blog";

  const currentSlug = useMemo(
    () => slugify(form.slug || form.title),
    [form.slug, form.title],
  );
  const currentUrl = useMemo(
    () => buildAbsoluteUrl(currentSlug ? `/${currentSlug}` : "/blogs"),
    [currentSlug],
  );
  const editQueryId = useMemo(() => String(searchParams?.get("edit") || "").trim(), [searchParams]);
  const [hasAutoOpenedEdit, setHasAutoOpenedEdit] = useState(false);

  const loadBlogs = useCallback(async (showLoader = false, nextFilters = INITIAL_FILTERS) => {
    if (showLoader) {
      setLoading(true);
    }

    setListError("");

    try {
      const searchParams = new URLSearchParams();
      searchParams.set("includeDeleted", "true");
      searchParams.set("limit", "100");

      if (nextFilters.search.trim()) {
        searchParams.set("search", nextFilters.search.trim());
      }
      if (nextFilters.categorySlug) {
        searchParams.set("categorySlug", nextFilters.categorySlug);
      }
      if (nextFilters.isActive) {
        searchParams.set("isActive", nextFilters.isActive);
      }

      const response = await fetch(`/api/admin/blogs?${searchParams.toString()}`, {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setListError(data?.message || "Failed to fetch blogs.");
        return;
      }

      setBlogs(Array.isArray(data?.blogs) ? data.blogs : []);
      setCategories(Array.isArray(data?.categories) ? data.categories : []);
    } catch {
      setListError("Failed to fetch blogs.");
    } finally {
      if (showLoader) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadBlogs(true, INITIAL_FILTERS);
  }, [loadBlogs]);

  useEffect(() => {
    setHasAutoOpenedEdit(false);
  }, [editQueryId]);

  useEffect(() => {
    if (!editQueryId || hasAutoOpenedEdit || blogs.length === 0) {
      return;
    }

    const matchedBlog = blogs.find((item) => String(item?._id || "") === editQueryId);
    if (matchedBlog) {
      setSuccessMessage("");
      setListError("");
      setFormError("");
      setErrors({});
      setEditingId(matchedBlog._id);
      setSlugEdited(false);
      setForm(mapBlogToForm(matchedBlog));
      setHasAutoOpenedEdit(true);
    }
  }, [blogs, editQueryId, hasAutoOpenedEdit]);

  function resetForm() {
    setForm(INITIAL_FORM);
    setEditingId("");
    setSlugEdited(false);
    setErrors({});
    setFormError("");
  }

  function onFormFieldChange(key, value) {
    setForm((previous) => ({
      ...previous,
      [key]: value,
    }));
  }

  function onSeoFieldChange(key, value) {
    setForm((previous) => ({
      ...previous,
      seo: { ...previous.seo, [key]: value },
    }));
  }

  function onTitleChange(value) {
    setForm((previous) => ({
      ...previous,
      title: value,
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

  function validateForm() {
    const nextErrors = {};

    if (!form.title.trim()) {
      nextErrors.title = "Title is required.";
    }

    if (!slugify(form.slug || form.title)) {
      nextErrors.slug = "Slug is required.";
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
    try {
      const payload = {
        title: form.title.trim(),
        slug: slugify(form.slug || form.title),
        excerpt: form.excerpt.trim(),
        content: form.content.trim(),
        author: form.author.trim(),
        category: form.category.trim(),
        categorySlug: slugify(form.category),
        featuredImage: form.imageAssets[0]?.url || "",
        tags: form.tags
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
        publishedAt: form.publishedAt ? new Date(form.publishedAt).toISOString() : null,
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

      const endpoint = isEditMode ? `/api/admin/blogs/${editingId}` : "/api/admin/blogs";
      const method = isEditMode ? "PUT" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setFormError(data?.message || "Failed to save blog.");
        return;
      }

      setSuccessMessage(isEditMode ? "Blog updated successfully." : "Blog created successfully.");
      resetForm();
      await loadBlogs(false, filters);
    } catch {
      setFormError("Failed to save blog.");
    } finally {
      setSaving(false);
    }
  }

  function handleEdit(blog) {
    setSuccessMessage("");
    setListError("");
    setFormError("");
    setErrors({});
    setEditingId(blog._id);
    setSlugEdited(false);
    setForm(mapBlogToForm(blog));
  }

  async function handleDelete(blog) {
    const confirmed = window.confirm("Are you sure you want to delete this blog?");
    if (!confirmed) {
      return;
    }

    setRowLoadingId(blog._id);
    setSuccessMessage("");
    setListError("");

    try {
      const response = await fetch(`/api/admin/blogs/${blog._id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setListError(data?.message || "Failed to delete blog.");
        return;
      }

      if (editingId === blog._id) {
        resetForm();
      }

      setSuccessMessage("Blog deleted successfully.");
      await loadBlogs(false, filters);
    } catch {
      setListError("Failed to delete blog.");
    } finally {
      setRowLoadingId("");
    }
  }

  async function handleRestore(blog) {
    setRowLoadingId(blog._id);
    setSuccessMessage("");
    setListError("");

    try {
      const response = await fetch(`/api/admin/blogs/${blog._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDeleted: false }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setListError(data?.message || "Failed to restore blog.");
        return;
      }

      setSuccessMessage("Blog restored successfully.");
      await loadBlogs(false, filters);
    } catch {
      setListError("Failed to restore blog.");
    } finally {
      setRowLoadingId("");
    }
  }

  async function handleToggleActive(blog) {
    setRowLoadingId(blog._id);
    setSuccessMessage("");
    setListError("");

    try {
      const response = await fetch(`/api/admin/blogs/${blog._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: blog.isActive === false }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setListError(data?.message || "Failed to update blog status.");
        return;
      }

      setSuccessMessage("Blog status updated successfully.");
      await loadBlogs(false, filters);
    } catch {
      setListError("Failed to update blog status.");
    } finally {
      setRowLoadingId("");
    }
  }

  async function applyFilters(event) {
    event.preventDefault();
    setSuccessMessage("");
    await loadBlogs(false, filters);
  }

  async function resetFilters() {
    setFilters(INITIAL_FILTERS);
    setSuccessMessage("");
    await loadBlogs(false, INITIAL_FILTERS);
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Blogs</h1>
        <p className="mt-1 text-sm text-slate-600">
          Create, edit, and manage blog posts with SEO settings.
        </p>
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

      <div className="grid gap-6 xl:grid-cols-2">
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">
              {isEditMode ? "Edit Blog" : "Create Blog"}
            </h2>
            {isEditMode ? (
              <button
                type="button"
                onClick={resetForm}
                className="text-sm font-medium text-slate-600 hover:text-slate-900"
              >
                New Blog
              </button>
            ) : null}
          </div>

          <div className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Title</label>
              <input
                type="text"
                value={form.title}
                onChange={(event) => onTitleChange(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
              {errors.title ? <p className="mt-1 text-xs text-rose-600">{errors.title}</p> : null}
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Slug</label>
              <input
                type="text"
                value={form.slug}
                onChange={(event) => onSlugChange(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
              {errors.slug ? <p className="mt-1 text-xs text-rose-600">{errors.slug}</p> : null}
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Excerpt</label>
              <textarea
                rows={3}
                value={form.excerpt}
                onChange={(event) => onFormFieldChange("excerpt", event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Content</label>
              <RichTextEditor
                value={form.content}
                onChange={(nextHtml) => onFormFieldChange("content", nextHtml)}
                placeholder="Write blog content..."
                minHeightClass="min-h-[280px]"
                disabled={saving}
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Author</label>
                <input
                  type="text"
                  value={form.author}
                  onChange={(event) => onFormFieldChange("author", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Category</label>
                <input
                  type="text"
                  value={form.category}
                  onChange={(event) => onFormFieldChange("category", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Published At
                </label>
                <input
                  type="datetime-local"
                  value={form.publishedAt}
                  onChange={(event) => onFormFieldChange("publishedAt", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Tags (comma separated)
                </label>
                <input
                  type="text"
                  value={form.tags}
                  onChange={(event) => onFormFieldChange("tags", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">Featured Image</label>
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
                folder="blogs"
                multiple={false}
                title="Upload blog image"
                subtitle="One image recommended, up to 10MB"
                disabled={saving}
              />
            </div>

            <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3">
              <span className="text-sm font-medium text-slate-700">Is Active</span>
              <button
                type="button"
                onClick={() => onFormFieldChange("isActive", !form.isActive)}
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

            <div className="rounded-xl border border-slate-200 p-4">
              <p className="text-sm font-semibold text-slate-900">SEO</p>
              <div className="mt-3 space-y-3">
                <input
                  type="text"
                  placeholder="Meta title"
                  value={form.seo.metaTitle}
                  onChange={(event) => onSeoFieldChange("metaTitle", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
                <textarea
                  rows={2}
                  placeholder="Meta description"
                  value={form.seo.metaDescription}
                  onChange={(event) => onSeoFieldChange("metaDescription", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
                <input
                  type="text"
                  placeholder="OG title"
                  value={form.seo.ogTitle || ""}
                  onChange={(event) => onSeoFieldChange("ogTitle", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
                <textarea
                  rows={2}
                  placeholder="OG description"
                  value={form.seo.ogDescription || ""}
                  onChange={(event) => onSeoFieldChange("ogDescription", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
                <input
                  type="text"
                  placeholder="OG image URL"
                  value={form.seo.ogImage || ""}
                  onChange={(event) => onSeoFieldChange("ogImage", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
                <input
                  type="text"
                  placeholder="Canonical URL"
                  value={form.seo.canonical}
                  onChange={(event) => onSeoFieldChange("canonical", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
                <div className="space-y-1 text-xs text-slate-500">
                  <p>Current URL: {currentUrl}</p>
                  {form.seo.canonical.trim() ? (
                    <p>Custom Canonical: {form.seo.canonical.trim()}</p>
                  ) : null}
                </div>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.seo.index}
                    onChange={(event) => onSeoFieldChange("index", event.target.checked)}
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
          <form onSubmit={applyFilters} className="grid gap-3 border-b border-slate-200 p-4 md:grid-cols-4">
            <input
              type="text"
              value={filters.search}
              onChange={(event) =>
                setFilters((previous) => ({ ...previous, search: event.target.value }))
              }
              placeholder="Search title or slug"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
            />

            <select
              value={filters.categorySlug}
              onChange={(event) =>
                setFilters((previous) => ({ ...previous, categorySlug: event.target.value }))
              }
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
            >
              <option value="">All Categories</option>
              {categories.map((category) => (
                <option key={category.slug} value={category.slug}>
                  {category.name}
                </option>
              ))}
            </select>

            <select
              value={filters.isActive}
              onChange={(event) =>
                setFilters((previous) => ({ ...previous, isActive: event.target.value }))
              }
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
            >
              <option value="">Status: All</option>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </select>

            <div className="flex gap-2">
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
              >
                Filter
              </button>
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Reset
              </button>
            </div>
          </form>

          {loading ? <p className="p-6 text-sm text-slate-600">Loading blogs...</p> : null}

          {!loading ? (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Title
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Category
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Published
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Status
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {blogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-sm text-slate-500">
                        No blogs found.
                      </td>
                    </tr>
                  ) : (
                    blogs.map((blog) => (
                      <tr key={blog._id} className="transition-colors hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{blog.title}</p>
                          <p className="text-xs text-slate-500">{blog.slug}</p>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{blog.category || "-"}</td>
                        <td className="px-4 py-3 text-slate-600">{toDateText(blog.publishedAt)}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2 py-1 text-xs font-medium ${getStatusBadge(blog)}`}
                          >
                            {getStatusLabel(blog)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => handleEdit(blog)}
                              className="text-xs font-semibold text-slate-900 hover:underline"
                            >
                              Edit
                            </button>

                            {!blog.isDeleted ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleToggleActive(blog)}
                                  disabled={rowLoadingId === blog._id}
                                  className="text-xs font-semibold text-slate-700 hover:underline disabled:opacity-60"
                                >
                                  {rowLoadingId === blog._id
                                    ? "Updating..."
                                    : blog.isActive === false
                                      ? "Activate"
                                      : "Deactivate"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDelete(blog)}
                                  disabled={rowLoadingId === blog._id}
                                  className="text-xs font-semibold text-rose-700 hover:underline disabled:opacity-60"
                                >
                                  {rowLoadingId === blog._id ? "Deleting..." : "Delete"}
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleRestore(blog)}
                                disabled={rowLoadingId === blog._id}
                                className="text-xs font-semibold text-emerald-700 hover:underline disabled:opacity-60"
                              >
                                {rowLoadingId === blog._id ? "Restoring..." : "Restore"}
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

export default function AdminBlogsPage() {
  return (
    <Suspense
      fallback={
        <section className="space-y-5">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Blogs</h1>
            <p className="mt-1 text-sm text-slate-600">Loading blog manager...</p>
          </div>
        </section>
      }
    >
      <AdminBlogsPageContent />
    </Suspense>
  );
}
