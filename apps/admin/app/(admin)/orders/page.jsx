import Link from "next/link";
import { fetchAdminApi } from "@/utils/adminServerFetch";

const ORDER_STATUS_OPTIONS = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
];

const PAYMENT_STATUS_OPTIONS = ["pending", "paid", "failed", "refunded"];

const LIMIT = 20;

function getQueryValue(searchParams, key) {
  const value = searchParams?.[key];
  if (Array.isArray(value)) {
    return typeof value[0] === "string" ? value[0].trim() : "";
  }
  return typeof value === "string" ? value.trim() : "";
}

function formatOrderDate(value) {
  if (!value) {
    return { date: "-", time: "" };
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return { date: "-", time: "" };
  }
  return {
    date: parsed.toLocaleDateString("en-IN", { dateStyle: "medium" }),
    time: parsed.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
  };
}

function parsePositivePage(value) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return 1;
  }
  return parsed;
}

function buildOrdersQuery(filters, page) {
  const params = new URLSearchParams();
  params.set("limit", String(LIMIT));
  params.set("page", String(page));

  if (filters.status) {
    params.set("status", filters.status);
  }
  if (filters.paymentStatus) {
    params.set("paymentStatus", filters.paymentStatus);
  }
  if (filters.dateFrom) {
    params.set("dateFrom", filters.dateFrom);
  }
  if (filters.dateTo) {
    params.set("dateTo", filters.dateTo);
  }
  if (filters.search) {
    params.set("search", filters.search);
  }

  return params.toString();
}

function buildOrdersHref(filters, page) {
  const params = new URLSearchParams();

  if (filters.status) {
    params.set("status", filters.status);
  }
  if (filters.paymentStatus) {
    params.set("paymentStatus", filters.paymentStatus);
  }
  if (filters.dateFrom) {
    params.set("dateFrom", filters.dateFrom);
  }
  if (filters.dateTo) {
    params.set("dateTo", filters.dateTo);
  }
  if (filters.search) {
    params.set("search", filters.search);
  }
  if (page > 1) {
    params.set("page", String(page));
  }

  const query = params.toString();
  return query ? `/orders?${query}` : "/orders";
}

function buildPageItems(currentPage, totalPages) {
  if (totalPages <= 1) {
    return [1];
  }

  const items = [];
  const start = Math.max(1, currentPage - 1);
  const end = Math.min(totalPages, currentPage + 1);

  if (start > 1) {
    items.push(1);
  }
  if (start > 2) {
    items.push("ellipsis-left");
  }

  for (let page = start; page <= end; page += 1) {
    items.push(page);
  }

  if (end < totalPages - 1) {
    items.push("ellipsis-right");
  }
  if (end < totalPages) {
    items.push(totalPages);
  }

  return items;
}

function capitalize(value) {
  if (!value) {
    return "";
  }
  return value.charAt(0).toUpperCase() + value.slice(1);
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

function getPaymentBadgeClass(status) {
  if (status === "pending") {
    return "border-amber-200 bg-amber-100 text-amber-700";
  }
  if (status === "paid") {
    return "border-emerald-200 bg-emerald-100 text-emerald-700";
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
    return "border-indigo-200 bg-indigo-100 text-indigo-700";
  }
  if (status === "delivered") {
    return "border-emerald-200 bg-emerald-100 text-emerald-700";
  }
  if (status === "cancelled") {
    return "border-rose-200 bg-rose-100 text-rose-700";
  }
  return "border-slate-200 bg-slate-100 text-slate-700";
}

export default async function AdminOrdersPage({ searchParams }) {
  const filters = {
    status: getQueryValue(searchParams, "status").toLowerCase(),
    paymentStatus: getQueryValue(searchParams, "paymentStatus").toLowerCase(),
    dateFrom: getQueryValue(searchParams, "dateFrom"),
    dateTo: getQueryValue(searchParams, "dateTo"),
    search: getQueryValue(searchParams, "search"),
  };

  const currentPage = parsePositivePage(getQueryValue(searchParams, "page"));
  const query = buildOrdersQuery(filters, currentPage);
  const data = await fetchAdminApi(`/api/admin/orders?${query}`);
  const orders = Array.isArray(data?.orders) ? data.orders : [];
  const totalCount = Number.isFinite(data?.totalCount) ? data.totalCount : 0;
  const totalPages = Number.isFinite(data?.totalPages) ? data.totalPages : 0;
  const safeCurrentPage = Number.isFinite(data?.currentPage) ? data.currentPage : currentPage;

  const previousPage = safeCurrentPage > 1 ? safeCurrentPage - 1 : null;
  const nextPage = safeCurrentPage < totalPages ? safeCurrentPage + 1 : null;
  const hasMultiplePages = totalPages > 1;
  const pageItems = buildPageItems(safeCurrentPage, Math.max(1, totalPages));

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold text-slate-900">Web Orders</h1>

      <form
        method="GET"
        action="/orders"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500">
              Order Status
            </label>
            <select
              name="status"
              defaultValue={filters.status}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
            >
              <option value="">All</option>
              {ORDER_STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {capitalize(status)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500">
              Payment Status
            </label>
            <select
              name="paymentStatus"
              defaultValue={filters.paymentStatus}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
            >
              <option value="">All</option>
              {PAYMENT_STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {capitalize(status)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500">
              Date From
            </label>
            <input
              type="date"
              name="dateFrom"
              defaultValue={filters.dateFrom}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500">
              Date To
            </label>
            <input
              type="date"
              name="dateTo"
              defaultValue={filters.dateTo}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500">
              Search
            </label>
            <input
              type="text"
              name="search"
              defaultValue={filters.search}
              placeholder="Order # or customer"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
            />
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Apply Filters
          </button>
          <Link
            href="/orders"
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Reset
          </Link>
          <span className="text-xs text-slate-500">{totalCount} results</span>
        </div>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Order Number
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Order Date
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Customer Name
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Total
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Payment Method
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Payment Status
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Order Status
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {orders.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-slate-500" colSpan={8}>
                  No orders found.
                </td>
              </tr>
            ) : (
              orders.map((order) => (
                <tr key={order._id} className="transition-colors hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">{order.orderNumber}</td>
                  <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                    {formatOrderDate(order.createdAt).date}
                    <span className="mt-0.5 block text-xs text-slate-400">
                      {formatOrderDate(order.createdAt).time}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{order.customerDetails?.name || "-"}</td>
                  <td className="px-4 py-3 text-slate-600">INR {order.totalAmount}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {formatPaymentMethod(order.paymentMethod)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full border px-2 py-1 text-xs font-medium ${getPaymentBadgeClass(
                        order.paymentStatus,
                      )}`}
                    >
                      {order.paymentStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full border px-2 py-1 text-xs font-medium ${getOrderBadgeClass(
                        order.orderStatus,
                      )}`}
                    >
                      {order.orderStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/orders/${order._id}`}
                      className="text-sm font-medium text-slate-900 hover:underline"
                    >
                      View
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <p className="text-sm text-slate-600">
          Page {totalPages === 0 ? 0 : safeCurrentPage} of {totalPages}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {hasMultiplePages ? (
            <Link
              href={buildOrdersHref(filters, 1)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              First
            </Link>
          ) : (
            <span className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-400">
              First
            </span>
          )}

          {previousPage ? (
            <Link
              href={buildOrdersHref(filters, previousPage)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Previous
            </Link>
          ) : (
            <span className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-400">
              Previous
            </span>
          )}

          {hasMultiplePages ? (
            <div className="flex flex-wrap items-center gap-1">
              {pageItems.map((item, index) =>
                typeof item === "number" ? (
                  item === safeCurrentPage ? (
                    <span
                      key={`active-page-${item}`}
                      className="rounded-lg border border-slate-900 bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white"
                    >
                      {item}
                    </span>
                  ) : (
                    <Link
                      key={`page-${item}`}
                      href={buildOrdersHref(filters, item)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {item}
                    </Link>
                  )
                ) : (
                  <span key={`${item}-${index}`} className="px-2 py-1.5 text-sm text-slate-500">
                    ...
                  </span>
                ),
              )}
            </div>
          ) : null}

          {nextPage ? (
            <Link
              href={buildOrdersHref(filters, nextPage)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Next
            </Link>
          ) : (
            <span className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-400">
              Next
            </span>
          )}

          {hasMultiplePages ? (
            <Link
              href={buildOrdersHref(filters, totalPages)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Last
            </Link>
          ) : (
            <span className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-400">
              Last
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
