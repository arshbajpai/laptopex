"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import ImageUploader from "@/components/admin/ImageUploader";
import RichTextEditor from "@/components/admin/RichTextEditor";
import slugify from "@/utils/slugify";
import { buildAbsoluteUrl } from "@/utils/seo";

const INITIAL_FORM = {
  title: "",
  slug: "",
  excerpt: "",
  content: "",
  author: "",
  categorySlugs: [],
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

function mapBlogToForm(blog) {
  const categorySlugs =
    Array.isArray(blog?.categorySlugs) && blog.categorySlugs.length > 0
      ? blog.categorySlugs
      : blog?.categorySlug
        ? [blog.categorySlug]
        : [];

  return {
    title: blog?.title || "",
    slug: blog?.slug || "",
    excerpt: blog?.excerpt || "",
    content: blog?.content || "",
    author: blog?.author || "",
    categorySlugs,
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

export default function BlogForm({ blogId = "" }) {
  const router = useRouter();
  const [form, setForm] = useState(INITIAL_FORM);
  const [slugEdited, setSlugEdited] = useState(false);
  const [categories, setCategories] = useState([]);

  const [loading, setLoading] = useState(Boolean(blogId));
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const isEditMode = Boolean(blogId);
  const submitLabel = isEditMode ? "Update Blog" : "Create Blog";

  const currentSlug = useMemo(
    () => slugify(form.slug || form.title),
    [form.slug, form.title],
  );
  const currentUrl = useMemo(
    () => buildAbsoluteUrl(currentSlug ? `/${currentSlug}` : "/blogs"),
    [currentSlug],
  );

  const categoryMap = useMemo(() => {
    const map = new Map();
    categories.forEach((category) => {
      map.set(String(category.slug || "").trim(), category);
    });
    return map;
  }, [categories]);

  useEffect(() => {
    (async () => {
      try {
        const response = await fetch("/api/admin/blog-categories?includeDeleted=true", {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));
        if (response.ok) {
          setCategories(Array.isArray(data?.categories) ? data.categories : []);
        }
      } catch {
        setCategories([]);
      }
    })();
  }, []);

  useEffect(() => {
    if (!blogId) {
      return;
    }

    (async () => {
      setLoading(true);
      try {
        const response = await fetch(`/api/admin/blogs/${blogId}`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          setFormError(data?.message || "Failed to load blog.");
          return;
        }

        setForm(mapBlogToForm(data.blog));
      } catch {
        setFormError("Failed to load blog.");
      } finally {
        setLoading(false);
      }
    })();
  }, [blogId]);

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

  function toggleCategory(slug) {
    setForm((previous) => {
      const current = Array.isArray(previous.categorySlugs) ? previous.categorySlugs : [];
      const exists = current.includes(slug);
      const next = exists ? current.filter((item) => item !== slug) : [...current, slug];
      return { ...previous, categorySlugs: next };
    });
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
      const normalizedCategorySlugs = Array.isArray(form.categorySlugs)
        ? form.categorySlugs.map((item) => slugify(item)).filter(Boolean)
        : [];
      const categoryNames = normalizedCategorySlugs.map((slug) => categoryMap.get(slug)?.name || slug);

      const payload = {
        title: form.title.trim(),
        slug: slugify(form.slug || form.title),
        excerpt: form.excerpt.trim(),
        content: form.content.trim(),
        author: form.author.trim(),
        categories: categoryNames,
        categorySlugs: normalizedCategorySlugs,
        category: categoryNames[0] || "",
        categorySlug: normalizedCategorySlugs[0] || "",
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

      const endpoint = isEditMode ? `/api/admin/blogs/${blogId}` : "/api/admin/blogs";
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

      if (!isEditMode && data?.blog?._id) {
        router.replace(`/admin/blogs/${data.blog._id}`);
        return;
      }
    } catch {
      setFormError("Failed to save blog.");
    } finally {
      setSaving(false);
    }
  }

  const sortedCategories = useMemo(() => {
    return [...categories]
      .filter((category) => !category?.isDeleted)
      .sort((a, b) => (a?.name || "").localeCompare(b?.name || ""));
  }, [categories]);

  if (loading) {
    return <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">Loading blog...</p>;
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            {isEditMode ? "Edit Blog" : "Create Blog"}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {isEditMode
              ? "Update content, categories, tags, and SEO settings for this blog post."
              : "Create a new blog post with categories, tags, and SEO settings."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/blogs"
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Back to Blogs
          </Link>
          <Link
            href="/admin/blogs/categories"
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Manage Blog Categories
          </Link>
        </div>
      </div>

      {successMessage ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {successMessage}
        </p>
      ) : null}

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md"
      >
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
            {currentSlug ? (
              <p className="mt-1 text-xs text-slate-500">URL: {currentUrl}</p>
            ) : null}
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
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Categories (select one or more)
              </label>
              <div className="max-h-40 space-y-2 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3">
                {sortedCategories.length === 0 ? (
                  <p className="text-xs text-slate-500">No categories available.</p>
                ) : (
                  sortedCategories.map((category) => {
                    const slug = String(category?.slug || "").trim();
                    const checked = form.categorySlugs.includes(slug);
                    return (
                      <label key={slug} className="flex items-center gap-2 text-sm text-slate-700">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCategory(slug)}
                          className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                        />
                        <span>{category?.name || slug}</span>
                        {category?.isActive === false ? (
                          <span className="rounded-full border border-slate-300 px-2 py-0.5 text-xs text-slate-500">
                            Inactive
                          </span>
                        ) : null}
                      </label>
                    );
                  })
                )}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Missing category? Create it from{" "}
                <Link href="/admin/blogs/categories" className="font-medium text-slate-700 hover:underline">
                  Blog Categories
                </Link>
                .
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Published At</label>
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
                  const nextValue = typeof updater === "function" ? updater(previous.imageAssets) : updater;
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

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h3 className="text-base font-semibold text-slate-900">SEO Settings</h3>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Meta Title</label>
                <input
                  type="text"
                  value={form.seo.metaTitle}
                  onChange={(event) => onSeoFieldChange("metaTitle", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Meta Description</label>
                <textarea
                  rows={3}
                  value={form.seo.metaDescription}
                  onChange={(event) => onSeoFieldChange("metaDescription", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">OG Title</label>
                <input
                  type="text"
                  value={form.seo.ogTitle}
                  onChange={(event) => onSeoFieldChange("ogTitle", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">OG Description</label>
                <textarea
                  rows={3}
                  value={form.seo.ogDescription}
                  onChange={(event) => onSeoFieldChange("ogDescription", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">OG Image</label>
                <input
                  type="text"
                  value={form.seo.ogImage}
                  onChange={(event) => onSeoFieldChange("ogImage", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Canonical URL</label>
                <input
                  type="text"
                  value={form.seo.canonical}
                  onChange={(event) => onSeoFieldChange("canonical", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
              </div>
              <div>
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
          </div>

          <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3">
            <span className="text-sm font-medium text-slate-700">Is Active</span>
            <button
              type="button"
              onClick={() => setForm((previous) => ({ ...previous, isActive: !previous.isActive }))}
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
            {saving ? "Saving..." : submitLabel}
          </button>
        </div>
      </form>
    </section>
  );
}
