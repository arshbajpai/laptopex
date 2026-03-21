"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeStockStatus(status) {
  return status === "out_of_stock" ? "out_of_stock" : "in_stock";
}

function getStockBadgeClass(stockStatus) {
  return stockStatus === "out_of_stock"
    ? "bg-rose-100 text-rose-700"
    : "bg-emerald-100 text-emerald-700";
}

function getStockLabel(stockStatus) {
  return stockStatus === "out_of_stock" ? "Out of Stock" : "In Stock";
}

function resolveProductCategoryIds(product) {
  const fromList = Array.isArray(product?.categoryIds)
    ? product.categoryIds
        .map((item) => String(item || "").trim())
        .filter(Boolean)
    : [];
  if (fromList.length > 0) {
    return Array.from(new Set(fromList));
  }
  const fromSingle = String(product?.categoryId || "").trim();
  return fromSingle ? [fromSingle] : [];
}

function QuickToggle({ checked, onClick, disabled, onLabel = "On", offLabel = "Off" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex min-w-[84px] items-center justify-center rounded-full border px-3 py-1 text-xs font-semibold transition ${
        checked
          ? "border-emerald-200 bg-emerald-100 text-emerald-700"
          : "border-slate-200 bg-slate-100 text-slate-600"
      } disabled:cursor-not-allowed disabled:opacity-60`}
    >
      {checked ? onLabel : offLabel}
    </button>
  );
}

export default function ProductsTable({ initialProducts = [] }) {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [products, setProducts] = useState(
    initialProducts.map((product) => ({
      ...product,
      stockStatus: normalizeStockStatus(product.stockStatus),
    })),
  );
  const [filters, setFilters] = useState({
    search: "",
    categoryId: "",
    featured: "",
    isActive: "",
    stockStatus: "",
  });
  const [appliedFilters, setAppliedFilters] = useState({
    search: "",
    categoryId: "",
    featured: "",
    isActive: "",
    stockStatus: "",
  });
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkAction, setBulkAction] = useState("");
  const [bulkLoading, setBulkLoading] = useState(false);
  const [updatingKey, setUpdatingKey] = useState("");
  const [duplicatingId, setDuplicatingId] = useState("");
  const [deletingId, setDeletingId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const searchDebounceRef = useRef(null);

  const allSelected = products.length > 0 && selectedIds.length === products.length;
  const categoryNameMap = useMemo(() => {
    const map = new Map();
    for (const category of categories) {
      map.set(String(category._id), category.name);
    }
    return map;
  }, [categories]);

  function updateFilterField(key, value) {
    setFilters((previous) => ({ ...previous, [key]: value }));
  }

  function buildProductsQuery(nextFilters = appliedFilters) {
    const searchParams = new URLSearchParams();
    searchParams.set("limit", "500");

    if (nextFilters.search.trim()) {
      searchParams.set("search", nextFilters.search.trim());
    }
    if (nextFilters.categoryId) {
      searchParams.set("categoryId", nextFilters.categoryId);
    }
    if (nextFilters.featured) {
      searchParams.set("featured", nextFilters.featured);
    }
    if (nextFilters.isActive) {
      searchParams.set("isActive", nextFilters.isActive);
    }
    if (nextFilters.stockStatus) {
      searchParams.set("stockStatus", nextFilters.stockStatus);
    }

    return `/api/admin/products?${searchParams.toString()}`;
  }

  async function loadCategories() {
    try {
      const response = await fetch("/api/admin/categories", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        return;
      }

      const nextCategories = Array.isArray(data?.categories) ? data.categories : [];
      setCategories(nextCategories);
    } catch {
      // Keep silent fallback for filter dropdown.
    }
  }

  useEffect(() => {
    loadCategories();
  }, []);

  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) {
        clearTimeout(searchDebounceRef.current);
        searchDebounceRef.current = null;
      }
    };
  }, []);

  function toggleSelectProduct(productId) {
    setSelectedIds((previous) =>
      previous.includes(productId)
        ? previous.filter((id) => id !== productId)
        : [...previous, productId],
    );
  }

  function toggleSelectAll() {
    setSelectedIds(allSelected ? [] : products.map((product) => product._id));
  }

  async function refreshProducts(nextFilters = appliedFilters) {
    const response = await fetch(buildProductsQuery(nextFilters), {
      method: "GET",
      cache: "no-store",
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.message || "Failed to refresh products.");
    }

    const nextProducts = Array.isArray(data?.products) ? data.products : [];
    setProducts(
      nextProducts.map((product) => ({
        ...product,
        stockStatus: normalizeStockStatus(product.stockStatus),
      })),
    );
  }

  function handleSearchTyping(nextSearchValue) {
    updateFilterField("search", nextSearchValue);

    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
      searchDebounceRef.current = null;
    }

    searchDebounceRef.current = setTimeout(async () => {
      if (bulkLoading || Boolean(updatingKey) || Boolean(duplicatingId) || Boolean(deletingId)) {
        return;
      }

      const nextFilters = {
        ...appliedFilters,
        search: normalizeText(nextSearchValue),
      };

      setLoading(true);
      setError("");
      setSuccess("");
      try {
        await refreshProducts(nextFilters);
        setAppliedFilters(nextFilters);
        setSelectedIds([]);
      } catch (refreshError) {
        setError(refreshError.message || "Failed to search products.");
      } finally {
        setLoading(false);
      }
    }, 350);
  }

  async function updateProductField(product, field, nextValue) {
    if (!product?._id || updatingKey || bulkLoading) {
      return;
    }

    const key = `${product._id}:${field}`;
    setUpdatingKey(key);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(`/api/admin/products/${product._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [field]: nextValue }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.message || "Failed to update product field.");
        return;
      }

      setProducts((previous) =>
        previous.map((item) => {
          if (item._id !== product._id) {
            return item;
          }

          if (field === "stockStatus") {
            return {
              ...item,
              stockStatus: normalizeStockStatus(data?.product?.stockStatus || nextValue),
            };
          }

          return {
            ...item,
            [field]: data?.product?.[field] ?? nextValue,
          };
        }),
      );
    } catch {
      setError("Failed to update product field.");
    } finally {
      setUpdatingKey("");
    }
  }

  async function handleDuplicate(product) {
    if (!product?._id || duplicatingId || updatingKey || bulkLoading || deletingId) {
      return;
    }

    setDuplicatingId(product._id);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(`/api/admin/products/${product._id}/duplicate`, {
        method: "POST",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.message || "Failed to duplicate product.");
        return;
      }

      await refreshProducts();
      setSuccess(data?.message || "Product duplicated successfully.");
    } catch {
      setError("Failed to duplicate product.");
    } finally {
      setDuplicatingId("");
    }
  }

  async function handleDeleteProduct(product) {
    if (!product?._id || duplicatingId || updatingKey || bulkLoading || deletingId) {
      return;
    }

    const confirmed = window.confirm(
      `Delete "${product.title}"?\n\nThis will soft-delete the product.`,
    );
    if (!confirmed) {
      return;
    }

    let redirectConfig = null;
    const shouldCreateRedirect = window.confirm(
      "Do you want to create a redirect for this deleted product URL?",
    );
    if (shouldCreateRedirect) {
      const targetChoice = normalizeText(
        window.prompt(
          'Redirect type: enter "category", "product", "custom" or "410".',
          "category",
        ),
      ).toLowerCase();

      if (targetChoice === "410") {
        redirectConfig = {
          createRedirect: true,
          targetMode: "gone",
          redirectType: 410,
          newUrl: "",
        };
      } else {
        const suggestedUrl =
          targetChoice === "category" && product?.categorySlug
            ? `/${product.categorySlug}`
            : "/";
        const newUrl = normalizeText(
          window.prompt("Enter redirect target URL (without domain):", suggestedUrl),
        );
        if (!newUrl) {
          setError("Redirect target URL is required.");
          return;
        }

        const redirectType = Number.parseInt(
          normalizeText(window.prompt("Redirect status code: 301 or 302", "301")),
          10,
        );
        if (![301, 302].includes(redirectType)) {
          setError("Redirect type must be 301 or 302.");
          return;
        }

        redirectConfig = {
          createRedirect: true,
          targetMode: targetChoice || "custom",
          redirectType,
          newUrl,
        };
      }
    }

    setDeletingId(product._id);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(`/api/admin/products/${product._id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ redirectConfig }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to delete product.");
        return;
      }

      await refreshProducts();
      setSelectedIds((previous) => previous.filter((id) => id !== product._id));
      setSuccess(
        data?.redirectCreated
          ? "Product deleted and redirect created successfully."
          : data?.message || "Product deleted successfully.",
      );
    } catch {
      setError("Failed to delete product.");
    } finally {
      setDeletingId("");
    }
  }

  async function applyBulkAction() {
    if (!bulkAction || selectedIds.length === 0 || bulkLoading || updatingKey) {
      return;
    }

    setBulkLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/admin/products/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: bulkAction,
          productIds: selectedIds,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.message || "Failed to apply bulk action.");
        return;
      }

      await refreshProducts();
      setSelectedIds([]);
      setBulkAction("");
      setSuccess(data?.message || "Bulk action applied successfully.");
    } catch {
      setError("Failed to apply bulk action.");
    } finally {
      setBulkLoading(false);
    }
  }

  async function applyFilters() {
    if (loading || bulkLoading || updatingKey || duplicatingId || deletingId) {
      return;
    }

    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
      searchDebounceRef.current = null;
    }

    setLoading(true);
    setError("");
    setSuccess("");
    try {
      await refreshProducts(filters);
      setAppliedFilters(filters);
      setSelectedIds([]);
    } catch (refreshError) {
      setError(refreshError.message || "Failed to load filtered products.");
    } finally {
      setLoading(false);
    }
  }

  async function resetFilters() {
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
      searchDebounceRef.current = null;
    }

    const emptyFilters = {
      search: "",
      categoryId: "",
      featured: "",
      isActive: "",
      stockStatus: "",
    };

    setFilters(emptyFilters);
    setAppliedFilters(emptyFilters);
    setLoading(true);
    setError("");
    setSuccess("");
    try {
      await refreshProducts(emptyFilters);
      setSelectedIds([]);
    } catch (refreshError) {
      setError(refreshError.message || "Failed to reset filters.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="grid gap-3 border-b border-slate-200 bg-white px-4 py-3 md:grid-cols-2 xl:grid-cols-5">
        <input
          type="text"
          value={filters.search}
          onChange={(event) => handleSearchTyping(event.target.value)}
          placeholder="Search title, slug"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
        />

        <select
          value={filters.categoryId}
          onChange={(event) => updateFilterField("categoryId", event.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
        >
          <option value="">All Categories</option>
          {categories.map((category) => (
            <option key={category._id} value={category._id}>
              {category.name}
            </option>
          ))}
        </select>

        <select
          value={filters.featured}
          onChange={(event) => updateFilterField("featured", event.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
        >
          <option value="">Featured: All</option>
          <option value="true">Featured</option>
          <option value="false">Not Featured</option>
        </select>

        <select
          value={filters.isActive}
          onChange={(event) => updateFilterField("isActive", event.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
        >
          <option value="">Status: All</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>

        <select
          value={filters.stockStatus}
          onChange={(event) => updateFilterField("stockStatus", event.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
        >
          <option value="">Stock: All</option>
          <option value="in_stock">In Stock</option>
          <option value="out_of_stock">Out of Stock</option>
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-4 py-3">
        <button
          type="button"
          onClick={applyFilters}
          disabled={
            loading ||
            bulkLoading ||
            Boolean(updatingKey) ||
            Boolean(duplicatingId) ||
            Boolean(deletingId)
          }
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Filtering..." : "Apply Filters"}
        </button>
        <button
          type="button"
          onClick={resetFilters}
          disabled={
            loading ||
            bulkLoading ||
            Boolean(updatingKey) ||
            Boolean(duplicatingId) ||
            Boolean(deletingId)
          }
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Reset
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <label className="inline-flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={allSelected}
            onChange={toggleSelectAll}
            disabled={
              products.length === 0 ||
              bulkLoading ||
              Boolean(updatingKey) ||
              Boolean(duplicatingId) ||
              Boolean(deletingId)
            }
            className="h-4 w-4 rounded border-slate-300"
          />
          Select All
        </label>

        <select
          value={bulkAction}
          onChange={(event) => setBulkAction(event.target.value)}
          disabled={
            bulkLoading ||
            Boolean(updatingKey) ||
            Boolean(duplicatingId) ||
            Boolean(deletingId)
          }
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <option value="">Bulk Action</option>
          <option value="activate">Activate</option>
          <option value="deactivate">Deactivate</option>
          <option value="feature">Feature</option>
          <option value="unfeature">Unfeature</option>
          <option value="mark_in_stock">Mark In Stock</option>
          <option value="mark_out_of_stock">Mark Out of Stock</option>
          <option value="delete">Delete</option>
        </select>

        <button
          type="button"
          onClick={applyBulkAction}
          disabled={
            !bulkAction ||
            selectedIds.length === 0 ||
            bulkLoading ||
            Boolean(updatingKey) ||
            Boolean(duplicatingId) ||
            Boolean(deletingId)
          }
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {bulkLoading ? "Applying..." : "Apply"}
        </button>

        <span className="text-xs text-slate-500">{selectedIds.length} selected</span>
      </div>

      {error ? (
        <p className="m-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="m-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {success}
        </p>
      ) : null}

      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50">
          <tr>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleSelectAll}
                disabled={products.length === 0 || bulkLoading || Boolean(updatingKey) || Boolean(deletingId)}
                className="h-4 w-4 rounded border-slate-300"
              />
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              Title
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              Category
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              Price
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              Active
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              Featured
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              Best Seller
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              Stock Status
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              Action
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {products.length === 0 ? (
            <tr>
              <td className="px-4 py-6 text-slate-500" colSpan={9}>
                No products found.
              </td>
            </tr>
          ) : (
            products.map((product) => {
              const stockStatus = normalizeStockStatus(product.stockStatus);
              const productCategoryNames = resolveProductCategoryIds(product).map(
                (categoryId) => categoryNameMap.get(categoryId) || categoryId,
              );
              const activeKey = `${product._id}:isActive`;
              const featuredKey = `${product._id}:featured`;
              const bestSellerKey = `${product._id}:bestSeller`;
              const stockKey = `${product._id}:stockStatus`;

              return (
                <tr key={product._id} className="transition-colors hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(product._id)}
                      onChange={() => toggleSelectProduct(product._id)}
                      disabled={
                        bulkLoading || Boolean(updatingKey) || Boolean(duplicatingId) || Boolean(deletingId)
                      }
                      className="h-4 w-4 rounded border-slate-300"
                    />
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">{product.title}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {productCategoryNames.length > 0 ? productCategoryNames.join(", ") : "-"}
                  </td>
                  <td className="px-4 py-3 text-slate-600">INR {product.basePrice}</td>
                  <td className="px-4 py-3">
                    <QuickToggle
                      checked={Boolean(product.isActive)}
                      onClick={() => updateProductField(product, "isActive", !Boolean(product.isActive))}
                      disabled={updatingKey === activeKey}
                      onLabel="Active"
                      offLabel="Inactive"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <QuickToggle
                      checked={Boolean(product.featured)}
                      onClick={() => updateProductField(product, "featured", !Boolean(product.featured))}
                      disabled={updatingKey === featuredKey}
                      onLabel="Featured"
                      offLabel="Not Featured"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <QuickToggle
                      checked={Boolean(product.bestSeller)}
                      onClick={() =>
                        updateProductField(product, "bestSeller", !Boolean(product.bestSeller))
                      }
                      disabled={updatingKey === bestSellerKey}
                      onLabel="Best Seller"
                      offLabel="Normal"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() =>
                        updateProductField(
                          product,
                          "stockStatus",
                          stockStatus === "in_stock" ? "out_of_stock" : "in_stock",
                        )
                      }
                      disabled={updatingKey === stockKey}
                      className={`rounded-full px-2 py-1 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${getStockBadgeClass(
                        stockStatus,
                      )}`}
                    >
                      {getStockLabel(stockStatus)}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Link
                        href={`/admin/products/${product._id}`}
                        className="text-sm font-medium text-slate-700 hover:underline"
                      >
                        Edit
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleDuplicate(product)}
                        disabled={
                          duplicatingId === product._id ||
                          bulkLoading ||
                          Boolean(updatingKey) ||
                          Boolean(deletingId)
                        }
                        className="text-sm font-medium text-slate-700 hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {duplicatingId === product._id ? "Duplicating..." : "Duplicate"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(product)}
                        disabled={
                          deletingId === product._id ||
                          bulkLoading ||
                          Boolean(updatingKey) ||
                          Boolean(duplicatingId)
                        }
                        className="text-sm font-medium text-rose-700 hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {deletingId === product._id ? "Deleting..." : "Delete"}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
