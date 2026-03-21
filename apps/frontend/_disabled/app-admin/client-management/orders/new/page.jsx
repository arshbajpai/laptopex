"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";

function normalizeText(value) {
  return String(value || "").trim();
}

function formatCurrency(value) {
  const amount = Number(value) || 0;
  return `INR ${amount.toLocaleString("en-IN")}`;
}

function normalizePhoneDigits(value) {
  return normalizeText(value).replace(/\D+/g, "");
}

function getErrorMessage(payload, fallback) {
  return normalizeText(payload?.message) || fallback;
}

function buildVariationLabel(variation, index) {
  const combinationKey = normalizeText(variation?.combinationKey);
  const sku = normalizeText(variation?.sku);
  const ram = normalizeText(variation?.ram);
  const storage = normalizeText(variation?.storage);
  const optionLabel = Array.isArray(variation?.options)
    ? variation.options
        .map((item) => {
          const name = normalizeText(item?.name) || normalizeText(item?.code);
          const value = normalizeText(item?.value);
          if (!name || !value) {
            return "";
          }
          return `${name}: ${value}`;
        })
        .filter(Boolean)
        .join(", ")
    : "";

  const parts = [combinationKey, sku, ram && storage ? `${ram} / ${storage}` : ram || storage, optionLabel].filter(Boolean);
  const title = parts.length > 0 ? parts.join(" | ") : `Variation ${index + 1}`;
  const keyCandidate =
    normalizeText(variation?.combinationKey) ||
    normalizeText(variation?.sku) ||
    `variation-${index + 1}`;
  const uniqueKey = `${keyCandidate}__${index}`;

  return {
    key: uniqueKey,
    label: title,
    payload: {
      combinationKey: normalizeText(variation?.combinationKey),
      sku: normalizeText(variation?.sku),
      ram: normalizeText(variation?.ram),
      storage: normalizeText(variation?.storage),
      options: Array.isArray(variation?.options)
        ? variation.options
            .map((option) => ({
              code: normalizeText(option?.code),
              name: normalizeText(option?.name),
              value: normalizeText(option?.value),
            }))
            .filter((option) => option.code && option.value)
        : [],
    },
    price: Number(variation?.price) || 0,
  };
}

function getInStockVariations(product) {
  if (!Array.isArray(product?.variations)) {
    return [];
  }
  return product.variations
    .filter((variation) => {
      const stockStatus = normalizeText(variation?.stockStatus).toLowerCase();
      if (stockStatus === "in_stock") {
        return true;
      }
      if (stockStatus === "out_of_stock") {
        return false;
      }
      return Number(variation?.stock) > 0;
    })
    .map((variation, index) => buildVariationLabel(variation, index));
}

function getUnitPrice(selectedItem) {
  if (selectedItem?.selectedVariation && Number.isFinite(Number(selectedItem.selectedVariation.price))) {
    return Number(selectedItem.selectedVariation.price);
  }
  return Number(selectedItem?.basePrice) || 0;
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeText(value).toLowerCase());
}

function AdminClientOrderCreatePageContent() {
  const searchParams = useSearchParams();
  const clientId = normalizeText(searchParams.get("clientId"));

  const [loadingClient, setLoadingClient] = useState(true);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [createdOrder, setCreatedOrder] = useState(null);

  const [client, setClient] = useState(null);
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [productMeta, setProductMeta] = useState({
    totalCount: 0,
    totalPages: 0,
    currentPage: 1,
  });

  const [productSearchInput, setProductSearchInput] = useState("");
  const [productFilters, setProductFilters] = useState({
    page: 1,
    search: "",
    categoryId: "",
  });

  const [customerForm, setCustomerForm] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    pincode: "",
  });
  const [paymentMethod, setPaymentMethod] = useState("cod");
  const [internalNotes, setInternalNotes] = useState("");

  const [selectedItems, setSelectedItems] = useState([]);

  const productQuery = useMemo(() => {
    const params = new URLSearchParams();
    params.set("limit", "10");
    params.set("page", String(productFilters.page || 1));
    params.set("isActive", "true");
    params.set("stockStatus", "in_stock");
    if (productFilters.search) {
      params.set("search", productFilters.search);
    }
    if (productFilters.categoryId) {
      params.set("categoryId", productFilters.categoryId);
    }
    return params.toString();
  }, [productFilters.categoryId, productFilters.page, productFilters.search]);

  const subtotal = useMemo(() => {
    return selectedItems.reduce((sum, item) => {
      const unitPrice = getUnitPrice(item);
      return sum + unitPrice * (Number(item.quantity) || 0);
    }, 0);
  }, [selectedItems]);

  useEffect(() => {
    let active = true;

    async function loadClient() {
      setLoadingClient(true);
      setError("");

      if (!clientId) {
        setError("Client id missing. Please open this page from Client Management.");
        setLoadingClient(false);
        return;
      }

      try {
        const response = await fetch(`/api/admin/client-users/${encodeURIComponent(clientId)}`, {
          method: "GET",
          cache: "no-store",
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload?.success) {
          if (active) {
            setError(getErrorMessage(payload, "Failed to load client details."));
            setClient(null);
          }
          return;
        }

        if (active) {
          const clientPayload = payload.client || null;
          setClient(clientPayload);
          setCustomerForm((previous) => ({
            ...previous,
            name: clientPayload?.name || "",
            email: clientPayload?.email || "",
            phone: clientPayload?.mobileNumber || "",
          }));
        }
      } catch {
        if (active) {
          setError("Failed to load client details.");
          setClient(null);
        }
      } finally {
        if (active) {
          setLoadingClient(false);
        }
      }
    }

    loadClient();
    return () => {
      active = false;
    };
  }, [clientId]);

  useEffect(() => {
    let active = true;
    async function loadCategories() {
      try {
        const response = await fetch("/api/categories", {
          method: "GET",
          cache: "no-store",
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload?.success || !active) {
          return;
        }

        const categoryRows = Array.isArray(payload.categories) ? payload.categories : [];
        setCategories(
          categoryRows.map((category) => ({
            id: category?._id?.toString?.() || "",
            name: normalizeText(category?.name),
          })),
        );
      } catch {
        // Keep categories optional for this screen.
      }
    }
    loadCategories();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function loadProducts() {
      setLoadingProducts(true);
      setError("");

      try {
        const response = await fetch(`/api/admin/products?${productQuery}`, {
          method: "GET",
          cache: "no-store",
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload?.success) {
          if (active) {
            setError(getErrorMessage(payload, "Failed to load products."));
            setProducts([]);
          }
          return;
        }

        if (!active) {
          return;
        }

        setProducts(Array.isArray(payload.products) ? payload.products : []);
        setProductMeta({
          totalCount: Number(payload.totalCount) || 0,
          totalPages: Number(payload.totalPages) || 0,
          currentPage: Number(payload.currentPage) || 1,
        });
      } catch {
        if (active) {
          setError("Failed to load products.");
          setProducts([]);
        }
      } finally {
        if (active) {
          setLoadingProducts(false);
        }
      }
    }

    loadProducts();
    return () => {
      active = false;
    };
  }, [productQuery]);

  function addProduct(product) {
    if (!product?._id) {
      return;
    }

    const inStockVariations = getInStockVariations(product);
    setSelectedItems((previous) => {
      const existingIndex = previous.findIndex((item) => item.productId === String(product._id));
      if (existingIndex >= 0) {
        return previous.map((item, index) => {
          if (index !== existingIndex) {
            return item;
          }
          return {
            ...item,
            quantity: Math.max(1, Number(item.quantity) + 1),
          };
        });
      }

      const firstVariation = inStockVariations[0] || null;
      return [
        ...previous,
        {
          rowId: `${product._id}-${Date.now()}`,
          productId: String(product._id),
          title: normalizeText(product.title),
          basePrice: Number(product.basePrice) || 0,
          quantity: 1,
          selectedVariationKey: firstVariation?.key || "",
          selectedVariation: firstVariation || null,
          variations: inStockVariations,
          hasVariations: normalizeText(product.productType).toLowerCase() === "variable" && inStockVariations.length > 0,
        },
      ];
    });
  }

  function removeProduct(rowId) {
    setSelectedItems((previous) => previous.filter((item) => item.rowId !== rowId));
  }

  function updateItemQuantity(rowId, value) {
    const quantity = Number.parseInt(String(value || "1"), 10);
    setSelectedItems((previous) =>
      previous.map((item) => {
        if (item.rowId !== rowId) {
          return item;
        }
        return {
          ...item,
          quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1,
        };
      }),
    );
  }

  function updateItemVariation(rowId, variationKey) {
    setSelectedItems((previous) =>
      previous.map((item) => {
        if (item.rowId !== rowId) {
          return item;
        }
        const selectedVariation = (item.variations || []).find((variation) => variation.key === variationKey) || null;
        return {
          ...item,
          selectedVariationKey: variationKey,
          selectedVariation,
        };
      }),
    );
  }

  async function placeOrder(event) {
    event.preventDefault();
    if (submitting) {
      return;
    }

    if (!client?.id) {
      setError("Client details are not loaded.");
      return;
    }

    if (selectedItems.length === 0) {
      setError("Please add at least one product to place order.");
      return;
    }

    const phoneDigits = normalizePhoneDigits(customerForm.phone);
    if (phoneDigits.length < 10 || phoneDigits.length > 15) {
      setError("Please enter a valid customer phone number.");
      return;
    }

    if (!isValidEmail(customerForm.email)) {
      setError("Please enter a valid customer email.");
      return;
    }

    if (!normalizeText(customerForm.address) || !normalizeText(customerForm.city) || !normalizeText(customerForm.pincode)) {
      setError("Please complete customer address, city and pincode.");
      return;
    }

    const hasMissingVariation = selectedItems.some(
      (item) => item.hasVariations && !item.selectedVariation,
    );
    if (hasMissingVariation) {
      setError("Please select required product variations before placing order.");
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccess("");
    setCreatedOrder(null);

    try {
      const payload = {
        clientUserId: client.id,
        paymentMethod,
        internalNotes,
        customerDetails: {
          name: normalizeText(customerForm.name),
          email: normalizeText(customerForm.email),
          phone: normalizeText(customerForm.phone),
          address: normalizeText(customerForm.address),
          city: normalizeText(customerForm.city),
          pincode: normalizeText(customerForm.pincode),
        },
        products: selectedItems.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          selectedVariation: item.selectedVariation
            ? item.selectedVariation.payload
            : undefined,
        })),
      };

      const response = await fetch("/api/admin/client-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result?.success) {
        setError(getErrorMessage(result, "Failed to place order."));
        return;
      }

      setSuccess(result?.message || "Order placed successfully.");
      setCreatedOrder(result?.order || null);
      setSelectedItems([]);
      setInternalNotes("");
    } catch {
      setError("Failed to place order.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Create Client Order</h1>
          <p className="text-sm text-slate-600">
            Select products, confirm client details, and place order from admin panel.
          </p>
        </div>
        <Link
          href="/admin/client-management"
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          Back to Client Management
        </Link>
      </div>

      {error ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {success}
        </p>
      ) : null}
      {createdOrder?.id ? (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-700">
          Order created:{" "}
          <span className="font-semibold">{createdOrder.orderNumber}</span>.{" "}
          <Link href={`/admin/orders/${createdOrder.id}`} className="font-semibold underline">
            View Order
          </Link>
        </div>
      ) : null}

      <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Client Details</h2>
        {loadingClient ? (
          <p className="mt-2 text-sm text-slate-500">Loading client information...</p>
        ) : !client ? (
          <p className="mt-2 text-sm text-rose-600">Client not found.</p>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-[11px] uppercase tracking-wide text-slate-500">Name</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">{client.name || "-"}</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-[11px] uppercase tracking-wide text-slate-500">Email</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">{client.email || "-"}</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-[11px] uppercase tracking-wide text-slate-500">Mobile</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">{client.mobileNumber || "-"}</p>
            </div>
          </div>
        )}
      </article>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <article className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Product Selection</h2>
            <p className="text-xs text-slate-500">
              Filter products and add them to the order basket.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px_auto]">
            <input
              type="text"
              value={productSearchInput}
              onChange={(event) => setProductSearchInput(event.target.value)}
              placeholder="Search products by title or slug"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
            <select
              value={productFilters.categoryId}
              onChange={(event) =>
                setProductFilters((previous) => ({
                  ...previous,
                  categoryId: event.target.value,
                  page: 1,
                }))
              }
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            >
              <option value="">All Categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name || "-"}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() =>
                setProductFilters((previous) => ({
                  ...previous,
                  search: normalizeText(productSearchInput),
                  page: 1,
                }))
              }
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              Search
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Product
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Type
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Price
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loadingProducts ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-4 text-slate-500">
                      Loading products...
                    </td>
                  </tr>
                ) : products.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-4 text-slate-500">
                      No products found for selected filters.
                    </td>
                  </tr>
                ) : (
                  products.map((product) => (
                    <tr key={product._id} className="hover:bg-slate-50">
                      <td className="px-3 py-2">
                        <p className="font-medium text-slate-900">{product.title || "-"}</p>
                        <p className="text-xs text-slate-500">{product.slug || "-"}</p>
                      </td>
                      <td className="px-3 py-2 text-slate-700">{normalizeText(product.productType) || "simple"}</td>
                      <td className="px-3 py-2 text-slate-700">{formatCurrency(product.basePrice)}</td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => addProduct(product)}
                          className="rounded-lg border border-blue-300 px-2.5 py-1 text-xs font-semibold text-blue-700 transition hover:bg-blue-50"
                        >
                          Add
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">{productMeta.totalCount} products</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={productMeta.currentPage <= 1}
                onClick={() =>
                  setProductFilters((previous) => ({
                    ...previous,
                    page: Math.max(1, previous.page - 1),
                  }))
                }
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={productMeta.currentPage >= productMeta.totalPages}
                onClick={() =>
                  setProductFilters((previous) => ({
                    ...previous,
                    page: previous.page + 1,
                  }))
                }
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <h3 className="text-sm font-semibold text-slate-900">Selected Products</h3>
            {selectedItems.length === 0 ? (
              <p className="text-sm text-slate-500">No products added yet.</p>
            ) : (
              <div className="space-y-3">
                {selectedItems.map((item) => (
                  <div key={item.rowId} className="rounded-lg border border-slate-200 bg-white p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                        <p className="text-xs text-slate-500">{formatCurrency(getUnitPrice(item))} per unit</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeProduct(item.rowId)}
                        className="rounded-lg border border-rose-200 px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        Remove
                      </button>
                    </div>

                    <div className="mt-3 grid gap-2 sm:grid-cols-3">
                      <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Quantity
                        <input
                          type="number"
                          min="1"
                          value={item.quantity}
                          onChange={(event) => updateItemQuantity(item.rowId, event.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm font-normal text-slate-900"
                        />
                      </label>
                      <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500 sm:col-span-2">
                        Variation
                        <select
                          value={item.selectedVariationKey}
                          onChange={(event) => updateItemVariation(item.rowId, event.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm font-normal text-slate-900"
                          disabled={!item.hasVariations}
                        >
                          {!item.hasVariations ? (
                            <option value="">Base Product</option>
                          ) : null}
                          {item.hasVariations ? <option value="">Select variation</option> : null}
                          {(item.variations || []).map((variation) => (
                            <option key={variation.key} value={variation.key}>
                              {variation.label} ({formatCurrency(variation.price)})
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Customer & Order Details</h2>
          <form onSubmit={placeOrder} className="mt-3 space-y-3">
            <div className="grid gap-3">
              <input
                type="text"
                value={customerForm.name}
                onChange={(event) =>
                  setCustomerForm((previous) => ({ ...previous, name: event.target.value }))
                }
                placeholder="Customer name"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                required
              />
              <input
                type="email"
                value={customerForm.email}
                onChange={(event) =>
                  setCustomerForm((previous) => ({ ...previous, email: event.target.value }))
                }
                placeholder="Customer email"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                required
              />
              <input
                type="text"
                value={customerForm.phone}
                onChange={(event) =>
                  setCustomerForm((previous) => ({ ...previous, phone: event.target.value }))
                }
                placeholder="Customer phone"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                required
              />
              <textarea
                rows={3}
                value={customerForm.address}
                onChange={(event) =>
                  setCustomerForm((previous) => ({ ...previous, address: event.target.value }))
                }
                placeholder="Address"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                required
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={customerForm.city}
                  onChange={(event) =>
                    setCustomerForm((previous) => ({ ...previous, city: event.target.value }))
                  }
                  placeholder="City"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  required
                />
                <input
                  type="text"
                  value={customerForm.pincode}
                  onChange={(event) =>
                    setCustomerForm((previous) => ({ ...previous, pincode: event.target.value }))
                  }
                  placeholder="Pincode"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  required
                />
              </div>

              <select
                value={paymentMethod}
                onChange={(event) => setPaymentMethod(event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              >
                <option value="cod">Cash on Delivery</option>
                <option value="pay_after_delivery">Pay After Delivery</option>
              </select>

              <textarea
                rows={3}
                value={internalNotes}
                onChange={(event) => setInternalNotes(event.target.value)}
                placeholder="Internal notes (optional)"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
              <p className="flex items-center justify-between">
                <span>Order Subtotal</span>
                <span className="font-semibold text-slate-900">{formatCurrency(subtotal)}</span>
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting || loadingClient}
              className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              {submitting ? "Placing Order..." : "Place Order"}
            </button>
          </form>
        </article>
      </div>
    </section>
  );
}

export default function AdminClientOrderCreatePage() {
  return (
    <Suspense
      fallback={
        <section className="space-y-3">
          <h1 className="text-2xl font-semibold text-slate-900">Create Client Order</h1>
          <p className="text-sm text-slate-500">Loading client order form...</p>
        </section>
      }
    >
      <AdminClientOrderCreatePageContent />
    </Suspense>
  );
}
