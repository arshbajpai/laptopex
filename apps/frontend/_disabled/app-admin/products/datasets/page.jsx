"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

const EMPTY_FORM = { name: "", isActive: true, productItems: [] };
const EMPTY_FILTERS = { search: "", categoryId: "", isActive: "" };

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

function resolveProductCategoryIds(product) {
  const fromList = Array.isArray(product?.categoryIds)
    ? product.categoryIds.map((item) => String(item || "").trim()).filter(Boolean)
    : [];
  if (fromList.length > 0) return Array.from(new Set(fromList));
  const fromSingle = String(product?.categoryId || "").trim();
  return fromSingle ? [fromSingle] : [];
}

function mapDataSetToForm(dataSet) {
  return {
    name: dataSet?.name || "",
    isActive: dataSet?.isActive !== false,
    productItems: Array.isArray(dataSet?.products)
      ? dataSet.products.map((item) => ({
          productId: String(item.productId),
          priority: Number(item.priority) || 0,
          product: item.product || null,
        }))
      : [],
  };
}

export default function ProductDataSetsPage() {
  const [dataSets, setDataSets] = useState([]);
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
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
  const allSelected = products.length > 0 && selectedIds.length === products.length;
  const sortedItems = useMemo(
    () => [...form.productItems].sort((a, b) => a.priority - b.priority),
    [form.productItems],
  );
  const categoryNameMap = useMemo(() => {
    const map = new Map();
    categories.forEach((category) => map.set(String(category._id), category.name));
    return map;
  }, [categories]);

  const buildProductQuery = useCallback((nextFilters) => {
    const effectiveFilters = nextFilters || EMPTY_FILTERS;
    const params = new URLSearchParams();
    params.set("limit", "50");
    if (effectiveFilters.search.trim()) params.set("search", effectiveFilters.search.trim());
    if (effectiveFilters.categoryId) params.set("categoryId", effectiveFilters.categoryId);
    if (effectiveFilters.isActive) params.set("isActive", effectiveFilters.isActive);
    return `/api/admin/products?${params.toString()}`;
  }, []);

  async function loadDataSets(showLoader = false) {
    if (showLoader) setLoading(true);
    const response = await fetch("/api/admin/product-datasets?includeDeleted=true", {
      method: "GET",
      cache: "no-store",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.message || "Failed to load data sets.");
    const nextDataSets = Array.isArray(data?.dataSets) ? data.dataSets : [];
    setDataSets(
      nextDataSets.map((item) => ({
        ...item,
        isActive: item?.isActive !== false,
      })),
    );
    if (showLoader) setLoading(false);
  }

  async function loadCategories() {
    const response = await fetch("/api/admin/categories", { method: "GET", cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.message || "Failed to load categories.");
    setCategories(Array.isArray(data?.categories) ? data.categories : []);
  }

  const loadProducts = useCallback(async (nextFilters) => {
    const effectiveFilters = nextFilters || EMPTY_FILTERS;
    const response = await fetch(buildProductQuery(effectiveFilters), {
      method: "GET",
      cache: "no-store",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.message || "Failed to load products.");
    setProducts(Array.isArray(data?.products) ? data.products : []);
  }, [buildProductQuery]);

  useEffect(() => {
    async function init() {
      setError("");
      try {
        await Promise.all([loadDataSets(true), loadCategories(), loadProducts(EMPTY_FILTERS)]);
      } catch (initError) {
        setError(initError.message || "Failed to initialize.");
      }
    }
    init();
  }, [loadProducts]);

  function resetForm() {
    setForm(EMPTY_FORM);
    setEditingId("");
    setSelectedIds([]);
  }

  async function editDataSet(id) {
    setError("");
    const response = await fetch(`/api/admin/product-datasets/${id}`, { method: "GET", cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(data?.message || "Failed to load data set.");
      return;
    }
    setEditingId(id);
    const nextForm = mapDataSetToForm(data?.dataSet || {});
    setForm(nextForm);
    setSelectedIds(nextForm.productItems.map((item) => item.productId));
  }

  async function saveDataSet(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (!form.name.trim()) {
      setError("Data set name is required.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        isActive: Boolean(form.isActive),
        productItems: form.productItems.map((item) => ({
          productId: item.productId,
          priority: Number(item.priority) || 0,
        })),
      };
      const endpoint = isEditMode ? `/api/admin/product-datasets/${editingId}` : "/api/admin/product-datasets";
      const method = isEditMode ? "PUT" : "POST";
      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.message || "Failed to save data set.");

      setSuccess(data?.message || "Saved successfully.");
      await loadDataSets(false);
      const savedId = data?.dataSet?._id;
      if (savedId) await editDataSet(savedId);
    } catch (saveError) {
      setError(saveError.message || "Failed to save data set.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteDataSet(id) {
    if (!window.confirm("Delete this data set?")) return;
    setRowLoadingId(id);
    setError("");
    const response = await fetch(`/api/admin/product-datasets/${id}`, { method: "DELETE" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(data?.message || "Failed to delete data set.");
      setRowLoadingId("");
      return;
    }
    setSuccess(data?.message || "Data set deleted.");
    await loadDataSets(false);
    if (editingId === id) resetForm();
    setRowLoadingId("");
  }

  async function restoreDataSet(id) {
    setRowLoadingId(id);
    setError("");
    const response = await fetch(`/api/admin/product-datasets/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isDeleted: false }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(data?.message || "Failed to restore data set.");
      setRowLoadingId("");
      return;
    }
    setSuccess(data?.message || "Data set restored.");
    await loadDataSets(false);
    if (editingId === id) await editDataSet(id);
    setRowLoadingId("");
  }

  async function toggleDataSetActive(item) {
    setRowLoadingId(item._id);
    setError("");
    const nextActive = item.isActive === false;
    const response = await fetch(`/api/admin/product-datasets/${item._id}`, {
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
    await loadDataSets(false);
    if (editingId === item._id) {
      await editDataSet(item._id);
    }
    setRowLoadingId("");
  }

  async function permanentDeleteDataSet(id) {
    const confirmed = window.confirm("Permanent delete? This will remove dataset from database.");
    if (!confirmed) return;

    setRowLoadingId(id);
    setError("");
    const response = await fetch(`/api/admin/product-datasets/${id}?permanent=true`, {
      method: "DELETE",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(data?.message || "Failed to permanently delete data set.");
      setRowLoadingId("");
      return;
    }
    setSuccess(data?.message || "Data set permanently deleted.");
    await loadDataSets(false);
    if (editingId === id) {
      resetForm();
    }
    setRowLoadingId("");
  }

  function toggleSelectAll() {
    setSelectedIds(allSelected ? [] : products.map((product) => product._id));
  }

  function toggleSelectProduct(productId) {
    setSelectedIds((prev) => (prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]));
  }

  function addSelectedProducts() {
    if (selectedIds.length === 0) return;
    setForm((prev) => {
      const existing = new Set(prev.productItems.map((item) => item.productId));
      const next = [...prev.productItems];
      let nextPriority = next.reduce((acc, item) => Math.max(acc, Number(item.priority) || 0), -10);
      selectedIds.forEach((id) => {
        if (existing.has(id)) return;
        const product = products.find((item) => item._id === id);
        if (!product) return;
        nextPriority += 10;
        next.push({ productId: id, priority: nextPriority, product });
      });
      return { ...prev, productItems: next };
    });
    setSelectedIds([]);
  }

  function removeProduct(productId) {
    setForm((prev) => ({ ...prev, productItems: prev.productItems.filter((item) => item.productId !== productId) }));
  }

  function updatePriority(productId, value) {
    const nextPriority = Number(value);
    setForm((prev) => ({
      ...prev,
      productItems: prev.productItems.map((item) =>
        item.productId === productId
          ? { ...item, priority: Number.isFinite(nextPriority) && nextPriority >= 0 ? nextPriority : 0 }
          : item,
      ),
    }));
  }

  async function applyFilters() {
    setError("");
    try {
      await loadProducts(filters);
    } catch (filterError) {
      setError(filterError.message || "Failed to load filtered products.");
    }
  }

  async function resetFilters() {
    setFilters(EMPTY_FILTERS);
    setError("");
    try {
      await loadProducts(EMPTY_FILTERS);
    } catch (filterError) {
      setError(filterError.message || "Failed to reset filters.");
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Product Data Set</h1>
        <p className="mt-1 text-sm text-slate-600">Create dataset, add products with filters, and manage priority.</p>
      </div>

      {error ? <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p> : null}
      {success ? <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{success}</p> : null}

      <div className="grid gap-6 xl:grid-cols-2">
        <div className="space-y-6">
          <form onSubmit={saveDataSet} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">{isEditMode ? "Edit Data Set" : "Create Data Set"}</h2>
              {isEditMode ? <button type="button" onClick={resetForm} className="text-sm font-medium text-slate-600 hover:text-slate-900">New Data Set</button> : null}
            </div>
            <div className="mt-4 space-y-4">
              <input type="text" value={form.name} onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))} placeholder="Name of Data Set" className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20" />
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))}
                />
                Active
              </label>
              <button type="submit" disabled={saving} className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60">{saving ? "Saving..." : isEditMode ? "Update Data Set" : "Create Data Set"}</button>
            </div>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            {loading ? <p className="p-4 text-sm text-slate-600">Loading data sets...</p> : (
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50"><tr><th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Name</th><th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Products</th><th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Status</th><th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Actions</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {dataSets.length === 0 ? <tr><td colSpan={4} className="px-4 py-6 text-slate-500">No data sets found.</td></tr> : dataSets.map((item) => (
                    <tr key={item._id} className="transition-colors hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">{item.name}</td>
                      <td className="px-4 py-3 text-slate-600">{item.productsCount || 0}</td>
                      <td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs font-medium ${statusBadge(item)}`}>{statusText(item)}</span></td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => editDataSet(item._id)}
                            className="text-xs font-semibold text-slate-900 hover:underline"
                          >
                            Edit
                          </button>
                          {!item.isDeleted ? (
                            <button
                              type="button"
                              onClick={() => toggleDataSetActive(item)}
                              disabled={rowLoadingId === item._id}
                              className="text-xs font-semibold text-slate-700 hover:underline disabled:opacity-60"
                            >
                              {rowLoadingId === item._id
                                ? "Updating..."
                                : item.isActive === false
                                  ? "Activate"
                                  : "Deactivate"}
                            </button>
                          ) : null}
                          {!item.isDeleted ? (
                            <button
                              type="button"
                              onClick={() => deleteDataSet(item._id)}
                              disabled={rowLoadingId === item._id}
                              className="text-xs font-semibold text-rose-700 hover:underline disabled:opacity-60"
                            >
                              {rowLoadingId === item._id ? "Deleting..." : "Delete"}
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => restoreDataSet(item._id)}
                                disabled={rowLoadingId === item._id}
                                className="text-xs font-semibold text-emerald-700 hover:underline disabled:opacity-60"
                              >
                                {rowLoadingId === item._id ? "Restoring..." : "Restore"}
                              </button>
                              <button
                                type="button"
                                onClick={() => permanentDeleteDataSet(item._id)}
                                disabled={rowLoadingId === item._id}
                                className="text-xs font-semibold text-rose-700 hover:underline disabled:opacity-60"
                              >
                                {rowLoadingId === item._id ? "Deleting..." : "Permanent Delete"}
                              </button>
                            </>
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
              <input type="text" value={filters.search} onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))} placeholder="Search product" className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20" />
              <select value={filters.categoryId} onChange={(e) => setFilters((prev) => ({ ...prev, categoryId: e.target.value }))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"><option value="">All Categories</option>{categories.map((category) => <option key={category._id} value={category._id}>{category.name}</option>)}</select>
              <select value={filters.isActive} onChange={(e) => setFilters((prev) => ({ ...prev, isActive: e.target.value }))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"><option value="">Status: All</option><option value="true">Active</option><option value="false">Inactive</option></select>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" onClick={applyFilters} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800">Apply Filters</button>
              <button type="button" onClick={resetFilters} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">Reset</button>
              <button type="button" onClick={addSelectedProducts} disabled={selectedIds.length === 0} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60">Add Selected ({selectedIds.length})</button>
            </div>
            <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50"><tr><th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500"><input type="checkbox" checked={allSelected} onChange={toggleSelectAll} className="h-4 w-4 rounded border-slate-300" /></th><th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Product</th><th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Category</th><th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Price</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {products.length === 0 ? <tr><td colSpan={4} className="px-4 py-6 text-slate-500">No products found.</td></tr> : products.map((product) => (
                    <tr key={product._id} className="transition-colors hover:bg-slate-50">
                      <td className="px-4 py-3"><input type="checkbox" checked={selectedIds.includes(product._id)} onChange={() => toggleSelectProduct(product._id)} className="h-4 w-4 rounded border-slate-300" /></td>
                      <td className="px-4 py-3 text-slate-900">{product.title}</td>
                      <td className="px-4 py-3 text-slate-600">{(() => {
                        const names = resolveProductCategoryIds(product).map((categoryId) => categoryNameMap.get(String(categoryId)) || categoryId);
                        return names.length > 0 ? names.join(", ") : "-";
                      })()}</td>
                      <td className="px-4 py-3 text-slate-600">INR {product.basePrice}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="order-1 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-sm font-semibold text-slate-900">Selected Products In Data Set ({form.productItems.length})</h3>
            <p className="mt-1 text-xs text-slate-500">Lower priority means top ranking.</p>
            <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50"><tr><th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Product</th><th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Priority</th><th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Action</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedItems.length === 0 ? <tr><td colSpan={3} className="px-4 py-6 text-slate-500">No products added yet.</td></tr> : sortedItems.map((item) => (
                    <tr key={item.productId} className="transition-colors hover:bg-slate-50">
                      <td className="px-4 py-3 text-slate-900">{item.product?.title || item.productId}</td>
                      <td className="px-4 py-3"><input type="number" min={0} value={item.priority} onChange={(e) => updatePriority(item.productId, e.target.value)} className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20" /></td>
                      <td className="px-4 py-3"><button type="button" onClick={() => removeProduct(item.productId)} className="text-xs font-semibold text-rose-700 hover:underline">Remove</button></td>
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
