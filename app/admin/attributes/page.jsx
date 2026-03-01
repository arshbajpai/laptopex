"use client";

import { useEffect, useMemo, useState } from "react";
import slugify from "@/utils/slugify";

const PRODUCT_ATTRIBUTE_KEYS = [
  { value: "custom", label: "Custom" },
  { value: "processor", label: "Processor" },
  { value: "ram", label: "RAM" },
  { value: "storage", label: "Storage" },
  { value: "screenSize", label: "Screen Size" },
  { value: "generation", label: "Generation" },
];

const INITIAL_FORM = {
  name: "",
  slug: "",
  description: "",
  productAttributeKey: "custom",
  wpTaxonomy: "",
  useInFilter: false,
  isActive: true,
  terms: [],
};

function createFormFromAttribute(attribute) {
  return {
    name: attribute?.name || "",
    slug: attribute?.slug || "",
    description: attribute?.description || "",
    productAttributeKey: attribute?.productAttributeKey || "custom",
    wpTaxonomy: attribute?.source?.wpTaxonomy || "",
    useInFilter: Boolean(attribute?.useInFilter),
    isActive: attribute?.isActive !== false,
    terms: Array.isArray(attribute?.terms)
      ? attribute.terms.map((term) => ({
          name: term?.name || "",
          slug: term?.slug || "",
          source: term?.source?.wpTermId ? { wpTermId: term.source.wpTermId } : undefined,
        }))
      : [],
  };
}

function statusBadge(attribute) {
  if (attribute.isDeleted) {
    return "border border-rose-200 bg-rose-100 text-rose-700";
  }

  if (attribute.isActive === false) {
    return "border border-slate-200 bg-slate-100 text-slate-700";
  }

  return "border border-emerald-200 bg-emerald-100 text-emerald-700";
}

function statusText(attribute) {
  if (attribute.isDeleted) {
    return "Deleted";
  }

  if (attribute.isActive === false) {
    return "Inactive";
  }

  return "Active";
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

export default function AdminAttributesPage() {
  const [attributes, setAttributes] = useState([]);
  const [form, setForm] = useState(INITIAL_FORM);
  const [editingId, setEditingId] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [termInput, setTermInput] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rowLoadingId, setRowLoadingId] = useState("");

  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [listError, setListError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const isEditMode = Boolean(editingId);
  const submitLabel = useMemo(
    () => (isEditMode ? "Update Attribute" : "Create Attribute"),
    [isEditMode],
  );

  async function loadAttributes(showLoader = false) {
    if (showLoader) {
      setLoading(true);
    }

    setListError("");
    try {
      const response = await fetch("/api/admin/attributes?includeDeleted=true", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setListError(data?.message || "Unable to load attributes.");
        return;
      }

      setAttributes(Array.isArray(data?.attributes) ? data.attributes : []);
    } catch {
      setListError("Unable to load attributes.");
    } finally {
      if (showLoader) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    loadAttributes(true);
  }, []);

  function resetForm() {
    setForm(INITIAL_FORM);
    setEditingId("");
    setSlugEdited(false);
    setTermInput("");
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

  function addTerm() {
    const normalizedName = termInput.trim();
    if (!normalizedName) {
      return;
    }

    const normalizedSlug = slugify(normalizedName);
    if (!normalizedSlug) {
      return;
    }

    const duplicate = form.terms.some((term) => term.slug === normalizedSlug);
    if (duplicate) {
      setErrors((previous) => ({ ...previous, terms: "Term already exists." }));
      return;
    }

    setErrors((previous) => ({ ...previous, terms: "" }));
    setForm((previous) => ({
      ...previous,
      terms: [...previous.terms, { name: normalizedName, slug: normalizedSlug }],
    }));
    setTermInput("");
  }

  function removeTerm(slug) {
    setForm((previous) => ({
      ...previous,
      terms: previous.terms.filter((term) => term.slug !== slug),
    }));
  }

  function validateForm() {
    const nextErrors = {};
    const normalizedSlug = slugify(form.slug || form.name);

    if (!form.name.trim()) {
      nextErrors.name = "Name is required.";
    }

    if (!normalizedSlug) {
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

    const payload = {
      name: form.name.trim(),
      slug: slugify(form.slug || form.name),
      description: form.description.trim(),
      productAttributeKey: form.productAttributeKey,
      source: {
        wpTaxonomy: form.wpTaxonomy.trim().toLowerCase(),
      },
      useInFilter: Boolean(form.useInFilter),
      isActive: Boolean(form.isActive),
      terms: form.terms.map((term) => ({
        name: term.name,
        slug: term.slug,
        ...(term.source?.wpTermId ? { source: { wpTermId: term.source.wpTermId } } : {}),
      })),
    };

    if (!payload.source.wpTaxonomy) {
      delete payload.source;
    }

    const endpoint = isEditMode ? `/api/admin/attributes/${editingId}` : "/api/admin/attributes";
    const method = isEditMode ? "PUT" : "POST";

    try {
      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setFormError(data?.message || "Failed to save attribute.");
        return;
      }

      setSuccessMessage(isEditMode ? "Attribute updated successfully." : "Attribute created successfully.");
      resetForm();
      await loadAttributes(false);
    } catch {
      setFormError("Failed to save attribute.");
    } finally {
      setSaving(false);
    }
  }

  function handleEdit(attribute) {
    setSuccessMessage("");
    setFormError("");
    setErrors({});
    setEditingId(attribute._id);
    setSlugEdited(false);
    setTermInput("");
    setForm(createFormFromAttribute(attribute));
  }

  async function handleDelete(attribute) {
    const confirmed = window.confirm("Are you sure you want to delete this attribute?");
    if (!confirmed) {
      return;
    }

    setRowLoadingId(attribute._id);
    setSuccessMessage("");
    setListError("");

    try {
      const response = await fetch(`/api/admin/attributes/${attribute._id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setListError(data?.message || "Failed to delete attribute.");
        return;
      }

      if (editingId === attribute._id) {
        resetForm();
      }

      setSuccessMessage("Attribute deleted successfully.");
      await loadAttributes(false);
    } catch {
      setListError("Failed to delete attribute.");
    } finally {
      setRowLoadingId("");
    }
  }

  async function handleRestore(attribute) {
    setRowLoadingId(attribute._id);
    setSuccessMessage("");
    setListError("");

    try {
      const response = await fetch(`/api/admin/attributes/${attribute._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDeleted: false }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setListError(data?.message || "Failed to restore attribute.");
        return;
      }

      setSuccessMessage("Attribute restored successfully.");
      await loadAttributes(false);
    } catch {
      setListError("Failed to restore attribute.");
    } finally {
      setRowLoadingId("");
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Attributes</h1>
        <p className="mt-1 text-sm text-slate-600">
          Create and manage product attributes for future product import mapping.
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

      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">
              {isEditMode ? "Edit Attribute" : "Create Attribute"}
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
              <label className="mb-1 block text-sm font-medium text-slate-700">Product Field Mapping</label>
              <select
                value={form.productAttributeKey}
                onChange={(event) => onFieldChange("productAttributeKey", event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              >
                {PRODUCT_ATTRIBUTE_KEYS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">WordPress Taxonomy</label>
              <input
                type="text"
                placeholder="pa_processor"
                value={form.wpTaxonomy}
                onChange={(event) => onFieldChange("wpTaxonomy", event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
              <p className="mt-1 text-xs text-slate-500">Used for future WordPress product import matching.</p>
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

            <div className="rounded-xl border border-slate-200 p-4">
              <label className="mb-2 block text-sm font-medium text-slate-700">Terms</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={termInput}
                  onChange={(event) => setTermInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addTerm();
                    }
                  }}
                  placeholder="Enter term name"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
                <button
                  type="button"
                  onClick={addTerm}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Add
                </button>
              </div>
              {errors.terms ? <p className="mt-1 text-xs text-rose-600">{errors.terms}</p> : null}

              {form.terms.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {form.terms.map((term) => (
                    <span
                      key={term.slug}
                      className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-700"
                    >
                      {term.name}
                      <button
                        type="button"
                        onClick={() => removeTerm(term.slug)}
                        className="text-slate-500 hover:text-rose-600"
                      >
                        x
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500">No terms added yet.</p>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <label className="mb-3 flex items-center justify-between">
                <span className="text-sm font-medium text-slate-700">Use In Product Filters</span>
                <button
                  type="button"
                  onClick={() => onFieldChange("useInFilter", !form.useInFilter)}
                  className={`relative h-6 w-11 rounded-full transition ${
                    form.useInFilter ? "bg-slate-900" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${
                      form.useInFilter ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </label>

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
          {loading ? <p className="p-6 text-sm text-slate-600">Loading attributes...</p> : null}

          {!loading ? (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Name
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Key
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Taxonomy
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Filter
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Terms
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
                  {attributes.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-6 text-sm text-slate-500">
                        No attributes found.
                      </td>
                    </tr>
                  ) : (
                    attributes.map((attribute) => (
                      <tr key={attribute._id} className="transition-colors hover:bg-slate-50">
                        <td className="px-4 py-3 font-medium text-slate-900">{attribute.name}</td>
                        <td className="px-4 py-3 text-slate-600">{attribute.productAttributeKey || "custom"}</td>
                        <td className="px-4 py-3 text-slate-600">{attribute?.source?.wpTaxonomy || "-"}</td>
                        <td className="px-4 py-3 text-slate-600">
                          {attribute.useInFilter ? (
                            <span className="rounded-full border border-emerald-200 bg-emerald-100 px-2 py-1 text-xs font-medium text-emerald-700">
                              Enabled
                            </span>
                          ) : (
                            <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">
                              Disabled
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{Array.isArray(attribute.terms) ? attribute.terms.length : 0}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2 py-1 text-xs font-medium ${statusBadge(attribute)}`}
                          >
                            {statusText(attribute)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{toDateText(attribute.createdAt)}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => handleEdit(attribute)}
                              className="text-xs font-semibold text-slate-900 hover:underline"
                            >
                              Edit
                            </button>
                            {!attribute.isDeleted ? (
                              <button
                                type="button"
                                onClick={() => handleDelete(attribute)}
                                disabled={rowLoadingId === attribute._id}
                                className="text-xs font-semibold text-rose-700 hover:underline disabled:opacity-60"
                              >
                                {rowLoadingId === attribute._id ? "Deleting..." : "Delete"}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleRestore(attribute)}
                                disabled={rowLoadingId === attribute._id}
                                className="text-xs font-semibold text-emerald-700 hover:underline disabled:opacity-60"
                              >
                                {rowLoadingId === attribute._id ? "Restoring..." : "Restore"}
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
