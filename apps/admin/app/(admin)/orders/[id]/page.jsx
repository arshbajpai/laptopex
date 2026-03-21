"use client";

import { useEffect, useMemo, useState } from "react";

const ORDER_STATUS_OPTIONS = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
];

const PAYMENT_STATUS_OPTIONS = ["pending", "paid", "failed", "refunded"];
const ORDER_TIMELINE_STEPS = ["pending", "confirmed", "processing", "shipped", "delivered"];

function formatCurrency(value) {
  const amount = Number(value);
  const safeValue = Number.isFinite(amount) ? amount : 0;
  return `INR ${safeValue.toLocaleString("en-IN")}`;
}

function formatDate(value) {
  if (!value) {
    return "-";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getPaymentBadgeClass(status) {
  if (status === "pending") {
    return "border-amber-200 bg-amber-100 text-amber-700";
  }
  if (status === "paid") {
    return "border-green-200 bg-green-100 text-green-700";
  }
  if (status === "failed") {
    return "border-rose-200 bg-rose-100 text-rose-700";
  }
  if (status === "refunded") {
    return "border-slate-200 bg-slate-100 text-slate-700";
  }
  return "border-slate-200 bg-slate-100 text-slate-700";
}

function getOrderBadgeClass(status) {
  if (status === "pending") {
    return "border-amber-200 bg-amber-100 text-amber-700";
  }
  if (status === "confirmed") {
    return "border-indigo-200 bg-indigo-100 text-indigo-700";
  }
  if (status === "processing") {
    return "border-blue-200 bg-blue-100 text-blue-700";
  }
  if (status === "shipped") {
    return "border-violet-200 bg-violet-100 text-violet-700";
  }
  if (status === "delivered") {
    return "border-emerald-200 bg-emerald-100 text-emerald-700";
  }
  if (status === "cancelled") {
    return "border-slate-200 bg-slate-100 text-slate-700";
  }
  return "border-slate-200 bg-slate-100 text-slate-700";
}

function getVariationText(variation) {
  if (!variation || typeof variation !== "object") {
    return "-";
  }

  const ram = typeof variation.ram === "string" ? variation.ram.trim() : "";
  const storage = typeof variation.storage === "string" ? variation.storage.trim() : "";

  if (!ram && !storage) {
    return "-";
  }

  return [ram, storage].filter(Boolean).join(" / ");
}

function getSku(variation) {
  if (!variation || typeof variation !== "object") {
    return "-";
  }

  const sku = typeof variation.sku === "string" ? variation.sku.trim() : "";
  return sku || "-";
}

function buildAddress(details) {
  const address = typeof details?.address === "string" ? details.address.trim() : "";
  const city = typeof details?.city === "string" ? details.city.trim() : "";
  const pincode = typeof details?.pincode === "string" ? details.pincode.trim() : "";

  return [address, city, pincode].filter(Boolean).join(", ") || "-";
}

function formatPaymentMethod(value) {
  if (value === "phonepe") {
    return "PhonePe";
  }
  if (value === "cod") {
    return "COD";
  }
  if (value === "pay_after_delivery") {
    return "Pay After Delivery";
  }
  return value || "-";
}

function OrderStatusTimeline({ status }) {
  const currentIndex = ORDER_TIMELINE_STEPS.indexOf(status);
  const progressPercent =
    currentIndex > 0 ? (currentIndex / (ORDER_TIMELINE_STEPS.length - 1)) * 100 : 0;
  const isCancelled = status === "cancelled";

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-700">Status Timeline</h2>
      <div className="relative mt-4">
        <div className="absolute left-0 right-0 top-3.5 h-1 rounded-full bg-slate-200" />
        <div
          className="absolute left-0 top-3.5 h-1 rounded-full bg-slate-900 transition-all duration-300"
          style={{ width: `${progressPercent}%` }}
        />

        <ol className="relative grid grid-cols-5 gap-2">
          {ORDER_TIMELINE_STEPS.map((step, index) => {
            const reached = !isCancelled && currentIndex >= index;
            const current = status === step;

            return (
              <li key={step} className="flex flex-col items-center text-center">
                <span
                  className={`z-10 h-7 w-7 rounded-full border text-[11px] font-semibold leading-6 ${
                    reached
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-300 bg-white text-slate-400"
                  } ${current ? "ring-4 ring-slate-900/10" : ""}`}
                >
                  {index + 1}
                </span>
                <span
                  className={`mt-2 text-[11px] font-medium uppercase tracking-wide ${
                    reached ? "text-slate-900" : "text-slate-500"
                  }`}
                >
                  {step}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      {isCancelled ? (
        <p className="mt-3 text-xs text-slate-500">
          This order is cancelled and no longer progresses in the timeline.
        </p>
      ) : null}
    </article>
  );
}

export default function AdminOrderDetailPage({ params }) {
  const orderId = typeof params?.id === "string" ? params.id : "";
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [form, setForm] = useState({
    orderStatus: "processing",
    paymentStatus: "pending",
    trackingId: "",
    courierName: "",
    internalNotes: "",
  });

  useEffect(() => {
    let cancelled = false;

    async function loadOrder() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(`/api/admin/orders/${orderId}`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok || !data?.order) {
          if (!cancelled) {
            setError(data?.message || "Failed to load order details.");
          }
          return;
        }

        if (!cancelled) {
          setOrder(data.order);
          setForm({
            orderStatus: data.order.orderStatus || "processing",
            paymentStatus: data.order.paymentStatus || "pending",
            trackingId: data.order.trackingId || "",
            courierName: data.order.courierName || "",
            internalNotes: data.order.internalNotes || "",
          });
        }
      } catch {
        if (!cancelled) {
          setError("Failed to load order details.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    if (orderId) {
      loadOrder();
    } else {
      setLoading(false);
      setError("Invalid order id.");
    }

    return () => {
      cancelled = true;
    };
  }, [orderId]);

  const shippingAmount = useMemo(() => {
    if (!order) {
      return 0;
    }

    const subtotal = Number(order.subtotal) || 0;
    const tax = Number(order.tax) || 0;
    const total = Number(order.totalAmount) || 0;
    return Math.max(total - subtotal - tax, 0);
  }, [order]);

  async function handleSave(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const payload = {
        orderStatus: form.orderStatus,
        paymentStatus: form.paymentStatus,
        trackingId: form.trackingId.trim(),
        courierName: form.courierName.trim(),
        internalNotes: form.internalNotes.trim(),
      };

      const response = await fetch(`/api/admin/orders/${orderId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.order) {
        setError(data?.message || "Failed to update order.");
        return;
      }

      setOrder(data.order);
      setForm({
        orderStatus: data.order.orderStatus || "processing",
        paymentStatus: data.order.paymentStatus || "pending",
        trackingId: data.order.trackingId || "",
        courierName: data.order.courierName || "",
        internalNotes: data.order.internalNotes || "",
      });
      setSuccess("Order updated successfully.");
    } catch {
      setError("Failed to update order.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-sm text-slate-600">Loading order details...</p>
      </section>
    );
  }

  if (!order) {
    return (
      <section className="rounded-2xl border border-rose-200 bg-rose-50 p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-rose-700">Order Details</h1>
        <p className="mt-2 text-sm text-rose-600">{error || "Order not found."}</p>
      </section>
    );
  }

  const customer = order.customerDetails || {};
  const billingAddress = buildAddress(customer);
  const shippingAddress = buildAddress(customer);

  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-semibold text-slate-900">Order Details</h1>

      {error ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {success}
        </p>
      ) : null}

      <OrderStatusTimeline status={order.orderStatus} />

      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Order Info</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">Order Number</p>
                <p className="mt-1 text-sm font-medium text-slate-900">{order.orderNumber || "-"}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">Created Date</p>
                <p className="mt-1 text-sm font-medium text-slate-900">{formatDate(order.createdAt)}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">Payment Method</p>
                <p className="mt-1 text-sm font-medium text-slate-900">
                  {formatPaymentMethod(order.paymentMethod)}
                </p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">Payment Status</p>
                <span
                  className={`mt-1 inline-flex rounded-full border px-2 py-1 text-xs font-medium capitalize ${getPaymentBadgeClass(order.paymentStatus)}`}
                >
                  {order.paymentStatus || "-"}
                </span>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">Order Status</p>
                <span
                  className={`mt-1 inline-flex rounded-full border px-2 py-1 text-xs font-medium capitalize ${getOrderBadgeClass(order.orderStatus)}`}
                >
                  {order.orderStatus || "-"}
                </span>
              </div>
            </div>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Customer Details</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">Name</p>
                <p className="mt-1 text-sm text-slate-900">{customer.name || "-"}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">Phone</p>
                <p className="mt-1 text-sm text-slate-900">{customer.phone || "-"}</p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs uppercase tracking-wide text-slate-500">Email</p>
                <p className="mt-1 text-sm text-slate-900">{customer.email || "-"}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">Billing Address</p>
                <p className="mt-1 text-sm text-slate-900">{billingAddress}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">Shipping Address</p>
                <p className="mt-1 text-sm text-slate-900">{shippingAddress}</p>
              </div>
            </div>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Products</h2>
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Product Title
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      SKU
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Variation
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Qty
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Price
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Total
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {Array.isArray(order.products) && order.products.length > 0 ? (
                    order.products.map((item, index) => {
                      const qty = Number(item.quantity) || 0;
                      const price = Number(item.price) || 0;
                      return (
                        <tr key={`${item.productId || item.title || "product"}-${index}`}>
                          <td className="px-3 py-3 text-slate-900">{item.title || "-"}</td>
                          <td className="px-3 py-3 text-slate-600">{getSku(item.variation)}</td>
                          <td className="px-3 py-3 text-slate-600">{getVariationText(item.variation)}</td>
                          <td className="px-3 py-3 text-slate-600">{qty}</td>
                          <td className="px-3 py-3 text-slate-600">{formatCurrency(price)}</td>
                          <td className="px-3 py-3 text-slate-900">{formatCurrency(qty * price)}</td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td className="px-3 py-6 text-slate-500" colSpan={6}>
                        No products found in this order.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </article>
        </div>

        <div className="space-y-6">
          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Order Summary</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-slate-600">Subtotal</dt>
                <dd className="font-medium text-slate-900">{formatCurrency(order.subtotal)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-600">GST</dt>
                <dd className="font-medium text-slate-900">{formatCurrency(order.tax)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-600">Shipping</dt>
                <dd className="font-medium text-slate-900">{formatCurrency(shippingAmount)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-600">COD Confirmation Fee</dt>
                <dd className="font-medium text-slate-900">
                  {formatCurrency(order.codConfirmationFee || 0)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-600">Payable Now</dt>
                <dd className="font-medium text-slate-900">
                  {formatCurrency(order.payableNow || 0)}
                </dd>
              </div>
              <div className="border-t border-slate-200 pt-3">
                <div className="flex items-center justify-between">
                  <dt className="text-base font-semibold text-slate-900">Total Amount</dt>
                  <dd className="text-base font-semibold text-slate-900">
                    {formatCurrency(order.totalAmount)}
                  </dd>
                </div>
              </div>
            </dl>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Admin Action Panel</h2>
            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Order Status</label>
                <select
                  value={form.orderStatus}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, orderStatus: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                >
                  {ORDER_STATUS_OPTIONS.map((status) => (
                    <option key={status} value={status}>
                      {status.charAt(0).toUpperCase() + status.slice(1)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Payment Status</label>
                <select
                  value={form.paymentStatus}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, paymentStatus: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                >
                  {PAYMENT_STATUS_OPTIONS.map((status) => (
                    <option key={status} value={status}>
                      {status.charAt(0).toUpperCase() + status.slice(1)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Tracking ID</label>
                <input
                  type="text"
                  value={form.trackingId}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, trackingId: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Courier Name</label>
                <input
                  type="text"
                  value={form.courierName}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, courierName: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Internal Notes</label>
                <textarea
                  rows={4}
                  value={form.internalNotes}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, internalNotes: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </form>
          </article>
        </div>
      </div>
    </section>
  );
}
