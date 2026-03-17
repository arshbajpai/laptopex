"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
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

function normalizeMode(value) {
  return value === "edit" ? "edit" : "create";
}

export default function CategoryForm({ mode = "create", categoryId = "" }) {
  const router = useRouter();
  const effectiveMode = normalizeMode(mode);
  const isEditMode = effectiveMode === "edit";

  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState(INITIAL_FORM);
  const [slugEdited, setSlugEdited] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const submitLabel = useMemo(
    () => (isEditMode ? "Update Category" : "Create Category"),
    [isEditMode],
  );

  const currentCategorySlug = useMemo(
    () => slugify(form.slug || form.name),
    [form.slug, form.name],
  );

  const currentCategoryUrl = useMemo(
    () => buildAbsoluteUrl(currentCategorySlug ? `/${currentCategorySlug}` : "/"),
    [currentCategorySlug],
  );

  const parentCategoryOptions = useMemo(
    () =>
      categories.filter(
        (category) =>
          !category.isDeleted && (!isEditMode || String(category._id) !== String(categoryId)),
      ),
    [categories, isEditMode, categoryId],
  );

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      setLoading(true);
      setFormError("");

      try {
        const categoriesResponse = await fetch("/api/admin/categories?includeDeleted=true", {
          method: "GET",
          cache: "no-store",
        });
        const categoriesData = await categoriesResponse.json().catch(() => ({}));

        if (!categoriesResponse.ok) {
          if (!cancelled) {
            setFormError(categoriesData?.message || "Unable to load categories.");
            setCategories([]);
          }
          return;
        }

        if (!cancelled) {
          setCategories(Array.isArray(categoriesData?.categories) ? categoriesData.categories : []);
        }

        if (isEditMode) {
          if (!categoryId) {
            if (!cancelled) {
              setFormError("Invalid category id.");
            }
            return;
          }

          const categoryResponse = await fetch(`/api/admin/categories/${categoryId}`, {
            method: "GET",
            cache: "no-store",
          });
          const categoryData = await categoryResponse.json().catch(() => ({}));

          if (!categoryResponse.ok) {
            if (!cancelled) {
              setFormError(categoryData?.message || "Unable to load category.");
            }
            return;
          }

          if (!cancelled) {
            setForm(createFormFromCategory(categoryData?.category || {}));
            setSlugEdited(Boolean(categoryData?.category?.slug));
          }
        } else if (!cancelled) {
          setForm(INITIAL_FORM);
          setSlugEdited(false);
        }
      } catch {
        if (!cancelled) {
          setFormError("Unable to load category form.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadData();

    return () => {
      cancelled = true;
    };
  }, [isEditMode, categoryId]);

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
      seo: {
        ...previous.seo,
        [key]: value,
      },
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

    if (isEditMode && form.parentId && String(form.parentId) === String(categoryId)) {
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

    const endpoint = isEditMode ? `/api/admin/categories/${categoryId}` : "/api/admin/categories";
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

      if (isEditMode) {
        setSuccessMessage("Category updated successfully.");
      } else {
        router.push("/admin/categories");
        router.refresh();
      }
    } catch {
      setFormError("Failed to save category.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <section>
        <p className="text-sm text-slate-600">Loading category form...</p>
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            {isEditMode ? "Edit Category" : "Add Category"}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {isEditMode
              ? "Update category details, visibility, and SEO settings."
              : "Create a new category with slug, hierarchy, and SEO settings."}
          </p>
        </div>

        <Link
          href="/admin/categories"
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          Back To List
        </Link>
      </div>

      {successMessage ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {successMessage}
        </p>
      ) : null}

      {formError ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {formError}
        </p>
      ) : null}

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="space-y-4">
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

          <div className="flex items-center justify-end gap-3">
            <Link
              href="/admin/categories"
              className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Cancel
            </Link>

            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Saving..." : submitLabel}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
