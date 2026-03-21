"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

const EMPTY_FORM = { name: "", isActive: true, attributeItems: [] };
const EMPTY_FILTERS = { search: "", attributeType: "", status: "" };

const ATTRIBUTE_TYPE_LABEL = {
  product: "Product",
  variant: "Variant",
  specification: "Specification",
};

function statusText(item) {
  if (item.isDeleted) return "Deleted";
  if (item.isActive === false) return "Inactive";
  return "Active";
}

function statusBadge(item) {
  if (item.isDeleted) return "border border-rose-200 bg-rose-100 text-rose-700";
  if (item.isActive === false) return "border border-slate-200 bg-slate-100 text-slate-700";
  return "border border-emerald-200 bg-emerald-100 text-emerald-700";
}

function mapSetToForm(attributeSet) {
  return {
    name: attributeSet?.name || "",
    isActive: attributeSet?.isActive !== false,
    attributeItems: Array.isArray(attributeSet?.attributes)
      ? attributeSet.attributes.map((item) => ({
          attributeId: String(item.attributeId),
          sortOrder: Number(item.sortOrder) || 0,
          attribute: item.attribute || null,
        }))
      : [],
  };
}

export default function AttributeSetsPage() {
  const [attributeSets, setAttributeSets] = useState([]);
  const [attributes, setAttributes] = useState([]);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rowLoadingId, setRowLoadingId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const isEditMode = Boolean(editingId);
  const filteredAttributes = useMemo(() => {
    return attributes.filter((item) => {
      const search = filters.search.trim().toLowerCase();
      if (search) {
        const haystack = `${item.name || ""} ${item.code || ""}`.toLowerCase();
        if (!haystack.includes(search)) {
          return false;
        }
      }

      if (filters.attributeType && item.attributeType !== filters.attributeType) {
        return false;
      }

      if (filters.status === "active" && !(item.status === "active" && item.isActive !== false)) {
        return false;
      }
      if (filters.status === "inactive" && item.status !== "inactive") {
        return false;
      }

      return true;
    });
  }, [attributes, filters]);

  const allFilteredSelected =
    filteredAttributes.length > 0 &&
    filteredAttributes.every((item) => selectedIds.includes(String(item._id)));

  const sortedItems = useMemo(
    () => [...form.attributeItems].sort((a, b) => a.sortOrder - b.sortOrder),
    [form.attributeItems],
  );

  const loadAttributeSets = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true);
    const response = await fetch("/api/admin/attribute-sets?includeDeleted=true", {
      method: "GET",
      cache: "no-store",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.message || "Failed to load attribute sets.");
    setAttributeSets(Array.isArray(data?.attributeSets) ? data.attributeSets : []);
    if (showLoader) setLoading(false);
  }, []);

  const loadAttributes = useCallback(async () => {
    const response = await fetch("/api/admin/attributes?activeOnly=true", {
      method: "GET",
      cache: "no-store",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.message || "Failed to load attributes.");
    setAttributes(Array.isArray(data?.attributes) ? data.attributes : []);
  }, []);

  useEffect(() => {
    async function init() {
      setError("");
      try {
        await Promise.all([loadAttributeSets(true), loadAttributes()]);
      } catch (initError) {
        setError(initError.message || "Failed to initialize.");
      }
    }
    init();
  }, [loadAttributeSets, loadAttributes]);

  function resetForm() {
    setForm(EMPTY_FORM);
    setEditingId("");
    setSelectedIds([]);
  }

  async function editAttributeSet(id) {
    setError("");
    const response = await fetch(`/api/admin/attribute-sets/${id}`, { method: "GET", cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(data?.message || "Failed to load attribute set.");
      return;
    }
    setEditingId(id);
    const nextForm = mapSetToForm(data?.attributeSet || {});
    setForm(nextForm);
    setSelectedIds(nextForm.attributeItems.map((item) => item.attributeId));
  }

  async function saveAttributeSet(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (!form.name.trim()) {
      setError("Attribute set name is required.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        isActive: Boolean(form.isActive),
        attributeItems: form.attributeItems.map((item) => ({
          attributeId: item.attributeId,
          sortOrder: Number(item.sortOrder) || 0,
        })),
      };
      const endpoint = isEditMode ? `/api/admin/attribute-sets/${editingId}` : "/api/admin/attribute-sets";
      const method = isEditMode ? "PUT" : "POST";
      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.message || "Failed to save attribute set.");

      setSuccess(data?.message || "Saved successfully.");
      await loadAttributeSets(false);
      const savedId = data?.attributeSet?._id;
      if (savedId) await editAttributeSet(savedId);
    } catch (saveError) {
      setError(saveError.message || "Failed to save attribute set.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteAttributeSet(id) {
    if (!window.confirm("Delete this attribute set?")) return;
    setRowLoadingId(id);
    setError("");
    const response = await fetch(`/api/admin/attribute-sets/${id}`, { method: "DELETE" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(data?.message || "Failed to delete attribute set.");
      setRowLoadingId("");
      return;
    }
    setSuccess(data?.message || "Attribute set deleted.");
    await loadAttributeSets(false);
    if (editingId === id) resetForm();
    setRowLoadingId("");
  }

  async function restoreAttributeSet(id) {
    setRowLoadingId(id);
    setError("");
    const response = await fetch(`/api/admin/attribute-sets/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isDeleted: false }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(data?.message || "Failed to restore attribute set.");
      setRowLoadingId("");
      return;
    }
    setSuccess(data?.message || "Attribute set restored.");
    await loadAttributeSets(false);
    if (editingId === id) await editAttributeSet(id);
    setRowLoadingId("");
  }

  async function toggleAttributeSetActive(item) {
    setRowLoadingId(item._id);
    setError("");
    const nextActive = item.isActive === false;
    const response = await fetch(`/api/admin/attribute-sets/${item._id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: nextActive }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(data?.message || "Failed to update status.");
      setRowLoadingId("");
      return;
    }
    setSuccess(data?.message || "Status updated.");
    await loadAttributeSets(false);
    if (editingId === item._id) await editAttributeSet(item._id);
    setRowLoadingId("");
  }

  function toggleSelectAllFiltered() {
    if (allFilteredSelected) {
      setSelectedIds((prev) =>
        prev.filter((id) => !filteredAttributes.some((item) => String(item._id) === id)),
      );
      return;
    }
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filteredAttributes.forEach((item) => next.add(String(item._id)));
      return Array.from(next);
    });
  }

  function toggleSelectAttribute(attributeId) {
    setSelectedIds((prev) =>
      prev.includes(attributeId) ? prev.filter((id) => id !== attributeId) : [...prev, attributeId],
    );
  }

  function addSelectedAttributes() {
    if (selectedIds.length === 0) return;
    setForm((prev) => {
      const existing = new Set(prev.attributeItems.map((item) => item.attributeId));
      const next = [...prev.attributeItems];
      let nextSortOrder = next.reduce((acc, item) => Math.max(acc, Number(item.sortOrder) || 0), -10);
      selectedIds.forEach((id) => {
        if (existing.has(id)) return;
        const attribute = attributes.find((item) => String(item._id) === id);
        if (!attribute) return;
        nextSortOrder += 10;
        next.push({ attributeId: id, sortOrder: nextSortOrder, attribute });
      });
      return { ...prev, attributeItems: next };
    });
    setSelectedIds([]);
  }

  function removeAttribute(attributeId) {
    setForm((prev) => ({
      ...prev,
      attributeItems: prev.attributeItems.filter((item) => item.attributeId !== attributeId),
    }));
  }

  function updateSortOrder(attributeId, value) {
    const nextSortOrder = Number(value);
    setForm((prev) => ({
      ...prev,
      attributeItems: prev.attributeItems.map((item) =>
        item.attributeId === attributeId
          ? { ...item, sortOrder: Number.isFinite(nextSortOrder) && nextSortOrder >= 0 ? nextSortOrder : 0 }
          : item,
      ),
    }));
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Attribute Set</h1>
        <p className="mt-1 text-sm text-slate-600">
          Create multiple attribute sets and map selected attributes for product forms.
        </p>
      </div>

      {error ? <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p> : null}
      {success ? <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{success}</p> : null}

      <div className="grid gap-6 xl:grid-cols-2">
        <div className="space-y-6">
          <form onSubmit={saveAttributeSet} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">{isEditMode ? "Edit Attribute Set" : "Create Attribute Set"}</h2>
              {isEditMode ? <button type="button" onClick={resetForm} className="text-sm font-medium text-slate-600 hover:text-slate-900">New Attribute Set</button> : null}
            </div>
            <div className="mt-4 space-y-4">
              <input type="text" value={form.name} onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))} placeholder="Name of Attribute Set" className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20" />
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))}
                />
                Active
              </label>
              <button type="submit" disabled={saving} className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60">{saving ? "Saving..." : isEditMode ? "Update Attribute Set" : "Create Attribute Set"}</button>
            </div>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            {loading ? <p className="p-4 text-sm text-slate-600">Loading attribute sets...</p> : (
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50"><tr><th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Name</th><th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Attributes</th><th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Status</th><th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Actions</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {attributeSets.length === 0 ? <tr><td colSpan={4} className="px-4 py-6 text-slate-500">No attribute sets found.</td></tr> : attributeSets.map((item) => (
                    <tr key={item._id} className="transition-colors hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">{item.name}</td>
                      <td className="px-4 py-3 text-slate-600">{item.attributesCount || 0}</td>
                      <td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs font-medium ${statusBadge(item)}`}>{statusText(item)}</span></td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <button type="button" onClick={() => editAttributeSet(item._id)} className="text-xs font-semibold text-slate-900 hover:underline">Edit</button>
                          {!item.isDeleted ? (
                            <button type="button" onClick={() => toggleAttributeSetActive(item)} disabled={rowLoadingId === item._id} className="text-xs font-semibold text-slate-700 hover:underline disabled:opacity-60">
                              {rowLoadingId === item._id ? "Updating..." : item.isActive === false ? "Activate" : "Deactivate"}
                            </button>
                          ) : null}
                          {!item.isDeleted ? (
                            <button type="button" onClick={() => deleteAttributeSet(item._id)} disabled={rowLoadingId === item._id} className="text-xs font-semibold text-rose-700 hover:underline disabled:opacity-60">
                              {rowLoadingId === item._id ? "Deleting..." : "Delete"}
                            </button>
                          ) : (
                            <button type="button" onClick={() => restoreAttributeSet(item._id)} disabled={rowLoadingId === item._id} className="text-xs font-semibold text-emerald-700 hover:underline disabled:opacity-60">
                              {rowLoadingId === item._id ? "Restoring..." : "Restore"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-6">
          <div className="order-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="grid gap-3 md:grid-cols-3">
              <input type="text" value={filters.search} onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))} placeholder="Search attribute" className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20" />
              <select value={filters.attributeType} onChange={(e) => setFilters((prev) => ({ ...prev, attributeType: e.target.value }))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20">
                <option value="">All Types</option>
                <option value="product">Product</option>
                <option value="variant">Variant</option>
                <option value="specification">Specification</option>
              </select>
              <select value={filters.status} onChange={(e) => setFilters((prev) => ({ ...prev, status: e.target.value }))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20">
                <option value="">Status: All</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" onClick={addSelectedAttributes} disabled={selectedIds.length === 0} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60">Add Selected ({selectedIds.length})</button>
            </div>
            <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50"><tr><th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500"><input type="checkbox" checked={allFilteredSelected} onChange={toggleSelectAllFiltered} className="h-4 w-4 rounded border-slate-300" /></th><th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Attribute</th><th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Code</th><th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Type</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAttributes.length === 0 ? <tr><td colSpan={4} className="px-4 py-6 text-slate-500">No attributes found.</td></tr> : filteredAttributes.map((attribute) => {
                    const attributeId = String(attribute._id);
                    return (
                      <tr key={attributeId} className="transition-colors hover:bg-slate-50">
                        <td className="px-4 py-3"><input type="checkbox" checked={selectedIds.includes(attributeId)} onChange={() => toggleSelectAttribute(attributeId)} className="h-4 w-4 rounded border-slate-300" /></td>
                        <td className="px-4 py-3 text-slate-900">{attribute.name}</td>
                        <td className="px-4 py-3 text-slate-600">{attribute.code}</td>
                        <td className="px-4 py-3 text-slate-600">{ATTRIBUTE_TYPE_LABEL[attribute.attributeType] || attribute.attributeType}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="order-1 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-sm font-semibold text-slate-900">Selected Attributes ({form.attributeItems.length})</h3>
            <p className="mt-1 text-xs text-slate-500">Lower sort order appears first on product form.</p>
            <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50"><tr><th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Attribute</th><th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Type</th><th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Sort Order</th><th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Action</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedItems.length === 0 ? <tr><td colSpan={4} className="px-4 py-6 text-slate-500">No attributes added yet.</td></tr> : sortedItems.map((item) => (
                    <tr key={item.attributeId} className="transition-colors hover:bg-slate-50">
                      <td className="px-4 py-3 text-slate-900">{item.attribute?.name || item.attributeId}</td>
                      <td className="px-4 py-3 text-slate-600">{ATTRIBUTE_TYPE_LABEL[item.attribute?.attributeType] || item.attribute?.attributeType || "-"}</td>
                      <td className="px-4 py-3"><input type="number" min={0} value={item.sortOrder} onChange={(e) => updateSortOrder(item.attributeId, e.target.value)} className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20" /></td>
                      <td className="px-4 py-3"><button type="button" onClick={() => removeAttribute(item.attributeId)} className="text-xs font-semibold text-rose-700 hover:underline">Remove</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
