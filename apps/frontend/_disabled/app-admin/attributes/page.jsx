"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import slugify from "@/utils/slugify";

const ATTRIBUTE_TYPES = [
  { value: "product", label: "Product Attribute" },
  { value: "variant", label: "Variant Attribute" },
  { value: "specification", label: "Specification Attribute" },
];

const INPUT_TYPES = [
  { value: "dropdown", label: "Dropdown" },
  { value: "multiselect", label: "Multi Select" },
  { value: "text", label: "Text" },
  { value: "number", label: "Number" },
];

const INITIAL_FORM = {
  name: "",
  code: "",
  slug: "",
  description: "",
  attributeType: "product",
  inputType: "dropdown",
  useInFilter: false,
  sortOrder: 0,
  status: "active",
  terms: [],
};

function normalizeText(value) {
  return String(value || "").trim();
}

function createFormFromAttribute(attribute) {
  return {
    name: attribute?.name || "",
    code: attribute?.code || "",
    slug: attribute?.slug || "",
    description: attribute?.description || "",
    attributeType: attribute?.attributeType || "product",
    inputType: attribute?.inputType || "dropdown",
    useInFilter: Boolean(attribute?.useInFilter),
    sortOrder: Number(attribute?.sortOrder) || 0,
    status: attribute?.status || (attribute?.isActive === false ? "inactive" : "active"),
    terms: Array.isArray(attribute?.terms)
      ? attribute.terms
          .map((item) => ({
            name: normalizeText(item?.name),
            slug: normalizeText(item?.slug),
          }))
          .filter((item) => item.name && item.slug)
      : [],
  };
}

function statusBadgeClass(attribute) {
  if (attribute?.isDeleted) {
    return "border-rose-200 bg-rose-100 text-rose-700";
  }
  const status = attribute?.status || (attribute?.isActive === false ? "inactive" : "active");
  return status === "active"
    ? "border-emerald-200 bg-emerald-100 text-emerald-700"
    : "border-slate-200 bg-slate-100 text-slate-700";
}

function statusLabel(attribute) {
  if (attribute?.isDeleted) {
    return "Deleted";
  }
  const status = attribute?.status || (attribute?.isActive === false ? "inactive" : "active");
  return status === "active" ? "Active" : "Inactive";
}

export default function AdminAttributesPage() {
  const [attributes, setAttributes] = useState([]);
  const [listSearch, setListSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkAction, setBulkAction] = useState("");
  const [bulkLoading, setBulkLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rowLoadingId, setRowLoadingId] = useState("");
  const [editingId, setEditingId] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [termInput, setTermInput] = useState("");
  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [listError, setListError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const isEditMode = Boolean(editingId);
  const filteredAttributes = useMemo(() => {
    const query = normalizeText(listSearch).toLowerCase();
    if (!query) {
      return attributes;
    }

    return attributes.filter((attribute) => {
      const status = statusLabel(attribute);
      const haystack = [
        attribute?.name,
        attribute?.code,
        attribute?.slug,
        attribute?.attributeType,
        attribute?.inputType,
        status,
      ]
        .map((value) => normalizeText(value).toLowerCase())
        .filter(Boolean);

      return haystack.some((value) => value.includes(query));
    });
  }, [attributes, listSearch]);
  const allSelected =
    filteredAttributes.length > 0 &&
    filteredAttributes.every((item) => selectedIds.includes(item?._id));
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
      const nextAttributes = Array.isArray(data?.attributes) ? data.attributes : [];
      setAttributes(nextAttributes);
      setSelectedIds((previous) => {
        const nextIdSet = new Set(nextAttributes.map((item) => item?._id).filter(Boolean));
        return previous.filter((id) => nextIdSet.has(id));
      });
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

  function setFormField(key, value) {
    setForm((previous) => {
      if (key === "attributeType") {
        const nextType = value;
        return {
          ...previous,
          attributeType: nextType,
          useInFilter:
            nextType === "specification" ? false : previous.useInFilter,
        };
      }
      return { ...previous, [key]: value };
    });
  }

  function handleNameChange(value) {
    const nextName = normalizeText(value);
    setForm((previous) => ({
      ...previous,
      name: value,
      slug: slugEdited ? previous.slug : slugify(nextName),
      code: slugEdited ? previous.code : slugify(nextName).replace(/-/g, "_"),
    }));
  }

  function handleSlugChange(value) {
    const normalized = slugify(value);
    setSlugEdited(true);
    setForm((previous) => ({
      ...previous,
      slug: normalized,
      code: previous.code || normalized.replace(/-/g, "_"),
    }));
  }

  function handleCodeChange(value) {
    setSlugEdited(true);
    setForm((previous) => ({
      ...previous,
      code: slugify(value).replace(/-/g, "_"),
    }));
  }

  function addTerm() {
    const termName = normalizeText(termInput);
    if (!termName) {
      return;
    }
    const termSlug = slugify(termName);
    if (!termSlug) {
      return;
    }
    if (form.terms.some((item) => item.slug === termSlug)) {
      setErrors((previous) => ({ ...previous, terms: "Term already exists." }));
      return;
    }

    setErrors((previous) => ({ ...previous, terms: "" }));
    setForm((previous) => ({
      ...previous,
      terms: [...previous.terms, { name: termName, slug: termSlug }],
    }));
    setTermInput("");
  }

  function removeTerm(slug) {
    setForm((previous) => ({
      ...previous,
      terms: previous.terms.filter((item) => item.slug !== slug),
    }));
  }

  function validateForm() {
    const nextErrors = {};
    if (!normalizeText(form.name)) {
      nextErrors.name = "Attribute name is required.";
    }
    if (!normalizeText(form.code)) {
      nextErrors.code = "Attribute code is required.";
    }
    if (!normalizeText(form.slug || form.name)) {
      nextErrors.slug = "Slug is required.";
    }
    if ((form.inputType === "dropdown" || form.inputType === "multiselect") && form.terms.length === 0) {
      nextErrors.terms = "At least one value is required for dropdown or multi select type.";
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

    const payload = {
      name: normalizeText(form.name),
      code: normalizeText(form.code),
      slug: slugify(form.slug || form.name),
      description: normalizeText(form.description),
      attributeType: form.attributeType,
      inputType: form.inputType,
      useInFilter: Boolean(form.useInFilter),
      sortOrder: Number(form.sortOrder) || 0,
      status: form.status === "inactive" ? "inactive" : "active",
      terms:
        form.inputType === "dropdown" || form.inputType === "multiselect"
          ? form.terms.map((item) => ({ name: item.name, slug: item.slug }))
          : [],
    };

    setSaving(true);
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
    setEditingId(attribute?._id || "");
    setSlugEdited(false);
    setTermInput("");
    setForm(createFormFromAttribute(attribute));
    setErrors({});
    setFormError("");
    setSuccessMessage("");
  }

  async function handleDelete(attribute) {
    if (!window.confirm("Are you sure you want to delete this attribute?")) {
      return;
    }
    setRowLoadingId(attribute._id);
    setListError("");
    setSuccessMessage("");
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
    setListError("");
    setSuccessMessage("");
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

  async function handlePermanentDelete(attribute) {
    if (
      !window.confirm(
        "Permanently delete this attribute?\n\nThis action cannot be undone and will remove attribute references from sets/products.",
      )
    ) {
      return;
    }

    setRowLoadingId(attribute._id);
    setListError("");
    setSuccessMessage("");
    try {
      const response = await fetch(`/api/admin/attributes/${attribute._id}?permanent=true`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setListError(data?.message || "Failed to permanently delete attribute.");
        return;
      }
      if (editingId === attribute._id) {
        resetForm();
      }
      setSelectedIds((previous) => previous.filter((id) => id !== attribute._id));
      setSuccessMessage("Attribute permanently deleted.");
      await loadAttributes(false);
    } catch {
      setListError("Failed to permanently delete attribute.");
    } finally {
      setRowLoadingId("");
    }
  }

  function toggleSelectAll(checked) {
    const visibleIds = filteredAttributes.map((item) => item?._id).filter(Boolean);
    const visibleIdSet = new Set(visibleIds);
    if (checked) {
      setSelectedIds((previous) => Array.from(new Set([...previous, ...visibleIds])));
      return;
    }
    setSelectedIds((previous) => previous.filter((id) => !visibleIdSet.has(id)));
  }

  function toggleSelectRow(attributeId, checked) {
    setSelectedIds((previous) => {
      if (checked) {
        return Array.from(new Set([...previous, attributeId]));
      }
      return previous.filter((id) => id !== attributeId);
    });
  }

  async function applyBulkAction() {
    if (!bulkAction || selectedIds.length === 0 || bulkLoading || rowLoadingId) {
      return;
    }

    if (bulkAction === "permanent_delete") {
      const confirmed = window.confirm(
        "Permanently delete selected attributes?\n\nThis action cannot be undone.",
      );
      if (!confirmed) {
        return;
      }
    }

    setBulkLoading(true);
    setListError("");
    setSuccessMessage("");

    try {
      const response = await fetch("/api/admin/attributes/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: bulkAction,
          attributeIds: selectedIds,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setListError(data?.message || "Failed to apply bulk action.");
        return;
      }

      setSuccessMessage(data?.message || "Bulk action applied successfully.");
      setSelectedIds([]);
      setBulkAction("");
      if (editingId && selectedIds.includes(editingId) && bulkAction === "permanent_delete") {
        resetForm();
      }
      await loadAttributes(false);
    } catch {
      setListError("Failed to apply bulk action.");
    } finally {
      setBulkLoading(false);
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-slate-900">Attributes</h1>
        <Link
          href="/admin/attributes/sets"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Manage Attribute Sets
        </Link>
      </div>
      <p className="mt-1 text-sm text-slate-600">
        Manage Product, Variant and Specification attributes for catalog and filters.
      </p>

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

      <div className="space-y-6">
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">{isEditMode ? "Edit Attribute" : "Create Attribute"}</h2>
            {isEditMode ? (
              <button type="button" onClick={resetForm} className="text-sm font-medium text-slate-600 hover:text-slate-900">
                Cancel
              </button>
            ) : null}
          </div>

          <div className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Attribute Name</label>
              <input
                type="text"
                value={form.name}
                onChange={(event) => handleNameChange(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
              {errors.name ? <p className="mt-1 text-xs text-rose-600">{errors.name}</p> : null}
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Attribute Code</label>
                <input
                  type="text"
                  value={form.code}
                  onChange={(event) => handleCodeChange(event.target.value)}
                  placeholder="display_size"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                />
                {errors.code ? <p className="mt-1 text-xs text-rose-600">{errors.code}</p> : null}
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Slug</label>
                <input
                  type="text"
                  value={form.slug}
                  onChange={(event) => handleSlugChange(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                />
                {errors.slug ? <p className="mt-1 text-xs text-rose-600">{errors.slug}</p> : null}
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Attribute Type</label>
                <select
                  value={form.attributeType}
                  onChange={(event) => setFormField("attributeType", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                >
                  {ATTRIBUTE_TYPES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Input Type</label>
                <select
                  value={form.inputType}
                  onChange={(event) => setFormField("inputType", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                >
                  {INPUT_TYPES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {form.inputType === "dropdown" || form.inputType === "multiselect" ? (
              <div className="rounded-xl border border-slate-200 p-4">
                <label className="mb-2 block text-sm font-medium text-slate-700">Attribute Values</label>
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
                    placeholder="Add value like 8GB"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                      <span key={term.slug} className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs">
                        {term.name}
                        <button type="button" onClick={() => removeTerm(term.slug)} className="text-slate-500 hover:text-rose-600">
                          x
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">No values added yet.</p>
                )}
              </div>
            ) : null}

            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Sort Order</label>
                <input
                  type="number"
                  value={form.sortOrder}
                  onChange={(event) => setFormField("sortOrder", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Status</label>
                <select
                  value={form.status}
                  onChange={(event) => setFormField("status", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Description</label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(event) => setFormField("description", event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <label className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-700">Enable Filter</span>
                <input
                  type="checkbox"
                  checked={form.useInFilter}
                  onChange={(event) => setFormField("useInFilter", event.target.checked)}
                  disabled={form.attributeType === "specification"}
                />
              </label>
              {form.attributeType === "specification" ? (
                <p className="mt-1 text-xs text-slate-500">
                  Specification attributes are for product details only, not filters.
                </p>
              ) : null}
            </div>

            {formError ? (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {formError}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              {saving ? "Saving..." : submitLabel}
            </button>
          </div>
        </form>

        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          {loading ? <p className="p-6 text-sm text-slate-600">Loading attributes...</p> : null}
          {!loading ? (
            <div>
              <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-4 py-3">
                <input
                  type="text"
                  value={listSearch}
                  onChange={(event) => setListSearch(event.target.value)}
                  placeholder="Search by name, code, type..."
                  className="min-w-[240px] flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
                <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={(event) => toggleSelectAll(event.target.checked)}
                    disabled={attributes.length === 0}
                  />
                  Select All
                </label>
                <select
                  value={bulkAction}
                  onChange={(event) => setBulkAction(event.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  disabled={attributes.length === 0}
                >
                  <option value="">Bulk Action</option>
                  <option value="delete">Delete</option>
                  <option value="restore">Restore</option>
                  <option value="permanent_delete">Permanent Delete</option>
                </select>
                <button
                  type="button"
                  onClick={applyBulkAction}
                  disabled={!bulkAction || selectedIds.length === 0 || bulkLoading || Boolean(rowLoadingId)}
                  className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {bulkLoading ? "Applying..." : "Apply"}
                </button>
                <span className="text-sm text-slate-500">{selectedIds.length} selected</span>
              </div>

              <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Select
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Name</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Code</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Type</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Input</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Filter</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Values</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Status</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAttributes.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-6 text-sm text-slate-500">
                        No attributes found.
                      </td>
                    </tr>
                  ) : (
                    filteredAttributes.map((attribute) => (
                      <tr key={attribute._id} className="transition-colors hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(attribute._id)}
                            onChange={(event) => toggleSelectRow(attribute._id, event.target.checked)}
                          />
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900">{attribute.name}</td>
                        <td className="px-4 py-3 text-slate-600">{attribute.code || "-"}</td>
                        <td className="px-4 py-3 text-slate-600">{attribute.attributeType || "product"}</td>
                        <td className="px-4 py-3 text-slate-600">{attribute.inputType || "dropdown"}</td>
                        <td className="px-4 py-3 text-slate-600">{attribute.useInFilter ? "Yes" : "No"}</td>
                        <td className="px-4 py-3 text-slate-600">{Array.isArray(attribute.terms) ? attribute.terms.length : 0}</td>
                        <td className="px-4 py-3">
                          <span className={`rounded-full border px-2 py-1 text-xs font-medium ${statusBadgeClass(attribute)}`}>
                            {statusLabel(attribute)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <button type="button" onClick={() => handleEdit(attribute)} className="text-xs font-semibold text-slate-900 hover:underline">
                              Edit
                            </button>
                            {!attribute.isDeleted ? (
                              <button
                                type="button"
                                onClick={() => handleDelete(attribute)}
                                disabled={rowLoadingId === attribute._id || bulkLoading}
                                className="text-xs font-semibold text-rose-700 hover:underline disabled:opacity-60"
                              >
                                {rowLoadingId === attribute._id ? "Deleting..." : "Delete"}
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleRestore(attribute)}
                                  disabled={rowLoadingId === attribute._id || bulkLoading}
                                  className="text-xs font-semibold text-emerald-700 hover:underline disabled:opacity-60"
                                >
                                  {rowLoadingId === attribute._id ? "Restoring..." : "Restore"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handlePermanentDelete(attribute)}
                                  disabled={rowLoadingId === attribute._id || bulkLoading}
                                  className="text-xs font-semibold text-rose-800 hover:underline disabled:opacity-60"
                                >
                                  {rowLoadingId === attribute._id ? "Deleting..." : "Permanent Delete"}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
