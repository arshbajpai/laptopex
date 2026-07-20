"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  dispatchCustomerAuthRequired,
  dispatchCustomerAuthUpdated,
  fetchCurrentCustomer,
} from "@/utils/customerAuthClient";
import {
  SUPPORT_CITIES_BY_STATE,
  SUPPORT_STATE_OPTIONS,
} from "@/config/support-location-options";

const TAB_ITEMS = [
  { key: "overview", label: "Overview" },
  { key: "orders", label: "Orders & Tracking" },
  { key: "support", label: "Support Tickets" },
  { key: "profile", label: "Profile" },
];

const FALLBACK_ISSUE_CATEGORIES = [
  { value: "hardware", label: "Hardware" },
  { value: "software", label: "Software" },
  { value: "battery", label: "Battery" },
  { value: "other-support", label: "Other Support" },
];

const PRIORITY_OPTIONS = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

const TRACKING_STEPS = ["pending", "confirmed", "processing", "shipped", "delivered"];

function normalizeTab(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return TAB_ITEMS.some((item) => item.key === normalized) ? normalized : "overview";
}

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizePincode(value) {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.length === 6 ? digits : "";
}

function uniqueOptions(values) {
  return [...new Set(values.map((item) => normalizeText(item)).filter(Boolean))];
}

async function fetchLocationFromPincode(pincode) {
  const normalizedPincode = normalizePincode(pincode);
  if (!normalizedPincode) {
    return null;
  }

  try {
    const response = await fetch(`/api/location/pincode?pincode=${encodeURIComponent(normalizedPincode)}`, {
      method: "GET",
      cache: "no-store",
    });
    if (!response.ok) {
      return null;
    }
    const payload = await response.json().catch(() => ({}));
    if (!payload?.success) {
      return null;
    }
    return {
      city: normalizeText(payload.city),
      state: normalizeText(payload.state),
    };
  } catch {
    return null;
  }
}

function toTitle(value) {
  const text = String(value || "").trim();
  if (!text) {
    return "-";
  }

  return text
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatCurrency(value) {
  const amount = Number(value) || 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(value, withTime = false) {
  if (!value) {
    return "-";
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "-";
  }

  return parsed.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime
      ? {
          hour: "2-digit",
          minute: "2-digit",
        }
      : {}),
  });
}

function getOrderStatusClass(status) {
  const key = String(status || "").toLowerCase();
  if (key === "delivered") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }
  if (key === "shipped" || key === "processing" || key === "confirmed") {
    return "border-blue-200 bg-blue-50 text-blue-700";
  }
  if (key === "cancelled") {
    return "border-rose-200 bg-rose-50 text-rose-700";
  }
  return "border-amber-200 bg-amber-50 text-amber-700";
}

function getTicketStatusClass(status) {
  const key = String(status || "").toLowerCase();
  if (key === "resolved" || key === "closed") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }
  if (key === "pending_customer" || key === "pending_agent") {
    return "border-blue-200 bg-blue-50 text-blue-700";
  }
  return "border-amber-200 bg-amber-50 text-amber-700";
}

function getPriorityClass(priority) {
  const key = String(priority || "").toLowerCase();
  if (key === "urgent") {
    return "border-rose-200 bg-rose-50 text-rose-700";
  }
  if (key === "high") {
    return "border-orange-200 bg-orange-50 text-orange-700";
  }
  if (key === "low") {
    return "border-slate-200 bg-slate-50 text-slate-700";
  }
  return "border-blue-200 bg-blue-50 text-blue-700";
}

function getOrderStepIndex(status) {
  const normalized = String(status || "").toLowerCase();
  const index = TRACKING_STEPS.indexOf(normalized);
  return index >= 0 ? index : 0;
}

function OrderTrackingTimeline({ orderStatus }) {
  const normalizedStatus = String(orderStatus || "").toLowerCase();
  if (normalizedStatus === "cancelled") {
    return (
      <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
        This order has been cancelled.
      </div>
    );
  }

  const activeIndex = getOrderStepIndex(normalizedStatus);
  return (
    <ol className="space-y-2">
      {TRACKING_STEPS.map((step, index) => {
        const isDone = index <= activeIndex;
        return (
          <li key={step} className="flex items-center gap-2">
            <span
              className={`inline-flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-bold ${
                isDone
                  ? "border-emerald-500 bg-emerald-500 text-white"
                  : "border-slate-300 bg-white text-slate-500"
              }`}
            >
              {index + 1}
            </span>
            <span className={`text-xs ${isDone ? "font-semibold text-slate-900" : "text-slate-500"}`}>
              {toTitle(step)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export default function CustomerDashboardClient() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [activeTab, setActiveTab] = useState(normalizeTab(searchParams.get("tab")));
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [orders, setOrders] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [issueCategories, setIssueCategories] = useState(FALLBACK_ISSUE_CATEGORIES);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [expandedOrderId, setExpandedOrderId] = useState("");
  const [expandedTicketId, setExpandedTicketId] = useState("");
  const [supportSubmitting, setSupportSubmitting] = useState(false);
  const [supportPincodeStatus, setSupportPincodeStatus] = useState("");
  const [replySubmittingId, setReplySubmittingId] = useState("");
  const [supportForm, setSupportForm] = useState({
    orderNumber: "",
    subject: "",
    description: "",
    city: "",
    state: "",
    pincode: "",
    address: "",
    issueCategory: "other-support",
    priority: "medium",
  });
  const [replyDraftByTicketId, setReplyDraftByTicketId] = useState({});

  useEffect(() => {
    const nextTab = normalizeTab(searchParams.get("tab"));
    setActiveTab(nextTab);
  }, [searchParams]);

  useEffect(() => {
    let cancelled = false;

    async function loadDashboardData() {
      setLoading(true);
      setError("");
      setSuccessMessage("");

      const session = await fetchCurrentCustomer();
      if (cancelled) {
        return;
      }

      if (!session.authenticated) {
        setAuthenticated(false);
        setUser(null);
        setProfile(null);
        setOrders([]);
        setTickets([]);
        setLoading(false);
        return;
      }

      setAuthenticated(true);
      setUser(session.user || null);

      try {
        const [ordersResponse, ticketsResponse, profileResponse, supportSettingsResponse] =
          await Promise.all([
            fetch("/api/account/orders", { method: "GET", cache: "no-store" }),
            fetch("/api/account/support-tickets?limit=50", { method: "GET", cache: "no-store" }),
            fetch("/api/account/checkout-profile", { method: "GET", cache: "no-store" }),
            fetch("/api/support/settings", { method: "GET", cache: "no-store" }),
          ]);

        const ordersPayload = await ordersResponse.json().catch(() => ({}));
        const ticketsPayload = await ticketsResponse.json().catch(() => ({}));
        const profilePayload = await profileResponse.json().catch(() => ({}));
        const supportSettingsPayload = await supportSettingsResponse.json().catch(() => ({}));

        if (!ordersResponse.ok || !ordersPayload?.success) {
          setError(ordersPayload?.message || "Failed to load dashboard.");
          setOrders([]);
        } else {
          setOrders(Array.isArray(ordersPayload.orders) ? ordersPayload.orders : []);
        }

        if (!ticketsResponse.ok || !ticketsPayload?.success) {
          setError((previous) => previous || ticketsPayload?.message || "Failed to load support tickets.");
          setTickets([]);
        } else {
          setTickets(Array.isArray(ticketsPayload.tickets) ? ticketsPayload.tickets : []);
        }

        if (profileResponse.ok && profilePayload?.success) {
          setProfile(profilePayload.profile || null);
        } else {
          setProfile(null);
        }

        const fetchedCategories = Array.isArray(supportSettingsPayload?.settings?.issueCategories)
          ? supportSettingsPayload.settings.issueCategories
              .map((item) => ({
                value: String(item?.value || "").trim().toLowerCase(),
                label: String(item?.label || "").trim(),
              }))
              .filter((item) => item.value && item.label)
          : [];

        if (fetchedCategories.length > 0) {
          setIssueCategories(fetchedCategories);
          setSupportForm((previous) => {
            const hasCurrent = fetchedCategories.some((item) => item.value === previous.issueCategory);
            return {
              ...previous,
              issueCategory: hasCurrent ? previous.issueCategory : fetchedCategories[0].value,
            };
          });
        } else {
          setIssueCategories(FALLBACK_ISSUE_CATEGORIES);
        }
      } catch {
        setError("Failed to load dashboard.");
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadDashboardData();
    return () => {
      cancelled = true;
    };
  }, []);

  const summary = useMemo(() => {
    const totalOrders = orders.length;
    const deliveredOrders = orders.filter((order) => String(order?.orderStatus || "").toLowerCase() === "delivered").length;
    const openTickets = tickets.filter((ticket) => {
      const status = String(ticket?.status || "").toLowerCase();
      return status !== "resolved" && status !== "closed";
    }).length;

    return {
      totalOrders,
      deliveredOrders,
      openTickets,
      totalSpend: orders.reduce((sum, item) => sum + (Number(item?.totalAmount) || 0), 0),
    };
  }, [orders, tickets]);

  const supportCityOptions = useMemo(() => {
    return uniqueOptions([
      ...(SUPPORT_CITIES_BY_STATE[supportForm.state] || []),
      supportForm.city,
    ]);
  }, [supportForm.city, supportForm.state]);

  useEffect(() => {
    const normalizedPincode = normalizePincode(supportForm.pincode);
    if (!normalizedPincode) {
      setSupportPincodeStatus("");
      return;
    }

    let cancelled = false;
    setSupportPincodeStatus("Checking pincode...");
    const timeout = window.setTimeout(async () => {
      const location = await fetchLocationFromPincode(normalizedPincode);
      if (cancelled) {
        return;
      }
      if (!location?.city || !location?.state) {
        setSupportPincodeStatus("Could not auto-fill city and state for this pincode.");
        return;
      }
      setSupportForm((previous) => {
        if (normalizePincode(previous.pincode) !== normalizedPincode) {
          return previous;
        }
        return {
          ...previous,
          state: location.state,
          city: location.city,
        };
      });
      setSupportPincodeStatus("City and state auto-filled from pincode.");
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [supportForm.pincode]);

  function setDashboardTab(nextTab) {
    const tab = normalizeTab(nextTab);
    setActiveTab(tab);

    const query = tab === "overview" ? "" : `?tab=${encodeURIComponent(tab)}`;
    router.replace(`${pathname}${query}`, { scroll: false });
  }

  async function handleLogout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Ignore network failures for logout.
    } finally {
      setAuthenticated(false);
      setUser(null);
      setOrders([]);
      setTickets([]);
      setProfile(null);
      dispatchCustomerAuthUpdated({
        authenticated: false,
        user: null,
      });
      setSuccessMessage("You have been logged out.");
    }
  }

  function handleRaiseTicketForOrder(orderNumber) {
    setSupportForm((previous) => ({
      ...previous,
      orderNumber: orderNumber || "",
      subject: orderNumber ? `Issue with order ${orderNumber}` : previous.subject,
    }));
    setDashboardTab("support");
  }

  async function handleCreateTicket(event) {
    event.preventDefault();
    setError("");
    setSuccessMessage("");

    if (
      !supportForm.subject.trim() ||
      !supportForm.description.trim() ||
      !supportForm.city.trim() ||
      !supportForm.state.trim() ||
      !normalizePincode(supportForm.pincode) ||
      !supportForm.address.trim()
    ) {
      setError("Subject, description, city, state, valid pincode, and address are required.");
      return;
    }

    setSupportSubmitting(true);
    try {
      const response = await fetch("/api/account/support-tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber: supportForm.orderNumber,
          subject: supportForm.subject,
          description: supportForm.description,
          city: supportForm.city,
          state: supportForm.state,
          pincode: supportForm.pincode,
          address: supportForm.address,
          issueCategory: supportForm.issueCategory,
          priority: supportForm.priority,
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to create support ticket.");
        return;
      }

      const createdTicket = payload.ticket || null;
      if (createdTicket) {
        setTickets((previous) => [createdTicket, ...previous]);
        setExpandedTicketId(createdTicket.id || "");
      }
      setSupportForm((previous) => ({
        ...previous,
        subject: "",
        description: "",
        city: "",
        state: "",
        pincode: "",
        address: "",
      }));
      setSupportPincodeStatus("");
      setSuccessMessage(
        createdTicket?.ticketNumber
          ? `Ticket ${createdTicket.ticketNumber} created successfully.`
          : "Support ticket created successfully.",
      );
    } catch {
      setError("Failed to create support ticket.");
    } finally {
      setSupportSubmitting(false);
    }
  }

  async function handleSendReply(ticketId) {
    const message = String(replyDraftByTicketId[ticketId] || "").trim();
    if (!message) {
      setError("Reply message is required.");
      return;
    }

    setError("");
    setSuccessMessage("");
    setReplySubmittingId(ticketId);

    try {
      const response = await fetch(`/api/account/support-tickets/${ticketId}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to send reply.");
        return;
      }

      const updatedTicket = payload.ticket || null;
      if (updatedTicket) {
        setTickets((previous) =>
          previous.map((ticket) => (ticket.id === updatedTicket.id ? updatedTicket : ticket)),
        );
      }

      setReplyDraftByTicketId((previous) => ({
        ...previous,
        [ticketId]: "",
      }));
      setSuccessMessage("Reply sent successfully.");
    } catch {
      setError("Failed to send reply.");
    } finally {
      setReplySubmittingId("");
    }
  }

  if (loading) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-sm text-slate-600">Loading your dashboard...</p>
      </section>
    );
  }

  if (!authenticated) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Customer Dashboard</h1>
        <p className="mt-2 text-sm text-slate-600">
          Login to access your orders, tracking updates, support tickets, and profile details.
        </p>
        <button
          type="button"
          onClick={() =>
            dispatchCustomerAuthRequired({
              mode: "login",
              intent: "customer-dashboard",
            })
          }
          className="mt-4 rounded-lg bg-[#ead585] px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-[#dbc56f]"
        >
          Login / Create Account
        </button>
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Customer Dashboard</h1>
            <p className="mt-1 text-sm text-slate-600">
              Welcome back{user?.name ? `, ${user.name}` : ""}. Manage orders, support, and account in one place.
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
          >
            Logout
          </button>
        </div>

        <nav className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {TAB_ITEMS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setDashboardTab(tab.key)}
              className={`rounded-lg border px-3 py-2 text-xs font-semibold transition sm:text-sm ${
                activeTab === tab.key
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </header>

      {error ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>
      ) : null}
      {successMessage ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
          {successMessage}
        </p>
      ) : null}

      {activeTab === "overview" ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs uppercase tracking-wide text-slate-500">Total Orders</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">{summary.totalOrders}</p>
            </article>
            <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs uppercase tracking-wide text-slate-500">Delivered Orders</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">{summary.deliveredOrders}</p>
            </article>
            <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs uppercase tracking-wide text-slate-500">Open Tickets</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">{summary.openTickets}</p>
            </article>
            <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs uppercase tracking-wide text-slate-500">Total Spend</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">{formatCurrency(summary.totalSpend)}</p>
            </article>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">Latest Order</h2>
                <button
                  type="button"
                  onClick={() => setDashboardTab("orders")}
                  className="text-xs font-semibold text-slate-700 underline underline-offset-2"
                >
                  View all
                </button>
              </div>
              {orders.length === 0 ? (
                <p className="mt-3 text-xs text-slate-600">
                  No orders yet. <Link href="/" className="font-semibold underline">Start shopping</Link>.
                </p>
              ) : (
                <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-sm font-semibold text-slate-900">#{orders[0].orderNumber}</p>
                  <p className="mt-1 text-xs text-slate-600">
                    {formatDate(orders[0].createdAt)} | {formatCurrency(orders[0].totalAmount)}
                  </p>
                  <span
                    className={`mt-2 inline-flex rounded-full border px-2 py-1 text-[11px] font-semibold ${getOrderStatusClass(
                      orders[0].orderStatus,
                    )}`}
                  >
                    {toTitle(orders[0].orderStatus)}
                  </span>
                </div>
              )}
            </article>

            <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">Latest Support Ticket</h2>
                <button
                  type="button"
                  onClick={() => setDashboardTab("support")}
                  className="text-xs font-semibold text-slate-700 underline underline-offset-2"
                >
                  Open support
                </button>
              </div>
              {tickets.length === 0 ? (
                <p className="mt-3 text-xs text-slate-600">No tickets raised yet.</p>
              ) : (
                <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-sm font-semibold text-slate-900">{tickets[0].ticketNumber}</p>
                  <p className="mt-1 text-xs text-slate-600 line-clamp-2">{tickets[0].subject}</p>
                  <span
                    className={`mt-2 inline-flex rounded-full border px-2 py-1 text-[11px] font-semibold ${getTicketStatusClass(
                      tickets[0].status,
                    )}`}
                  >
                    {toTitle(tickets[0].status)}
                  </span>
                </div>
              )}
            </article>
          </div>
        </div>
      ) : null}

      {activeTab === "orders" ? (
        <div className="space-y-3">
          {orders.length === 0 ? (
            <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-sm text-slate-600">No orders found yet.</p>
              <Link
                href="/"
                className="mt-3 inline-flex rounded-lg bg-[#ead585] px-4 py-2 text-xs font-semibold text-slate-900 transition hover:bg-[#dbc56f]"
              >
                Start Shopping
              </Link>
            </article>
          ) : (
            orders.map((order) => {
              const isExpanded = expandedOrderId === order.id;
              return (
                <article key={order.id || order.orderNumber} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900">#{order.orderNumber}</p>
                      <p className="mt-1 text-xs text-slate-600">
                        {formatDate(order.createdAt)} | {formatCurrency(order.totalAmount)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex rounded-full border px-2 py-1 text-[11px] font-semibold ${getOrderStatusClass(
                          order.orderStatus,
                        )}`}
                      >
                        {toTitle(order.orderStatus)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setExpandedOrderId((previous) => (previous === order.id ? "" : order.id))}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                      >
                        {isExpanded ? "Hide Tracking" : "Track Order"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRaiseTicketForOrder(order.orderNumber)}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                      >
                        Raise Ticket
                      </button>
                    </div>
                  </div>

                  <div className="mt-2 grid gap-2 text-xs text-slate-700 sm:grid-cols-4">
                    <p>
                      Payment: <span className="font-semibold">{toTitle(order.paymentMethod || "pending")}</span>
                    </p>
                    <p>
                      Payment Status: <span className="font-semibold">{toTitle(order.paymentStatus)}</span>
                    </p>
                    <p>
                      Items: <span className="font-semibold">{order.itemCount || 0}</span>
                    </p>
                    <p>
                      Courier: <span className="font-semibold">{order.courierName || "-"}</span>
                    </p>
                  </div>

                  {isExpanded ? (
                    <div className="mt-3 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 lg:grid-cols-2">
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">Tracking Progress</h3>
                        <div className="mt-2">
                          <OrderTrackingTimeline orderStatus={order.orderStatus} />
                        </div>
                        <p className="mt-3 text-xs text-slate-600">
                          Tracking ID: <span className="font-semibold text-slate-800">{order.trackingId || "-"}</span>
                        </p>
                      </div>
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">Order Items</h3>
                        {Array.isArray(order.products) && order.products.length > 0 ? (
                          <ul className="mt-2 space-y-2">
                            {order.products.map((item, index) => (
                              <li key={`${item.title}-${index}`} className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
                                <p className="font-semibold text-slate-900">{item.title}</p>
                                <p className="mt-1">
                                  Qty {item.quantity} | {formatCurrency(item.price)}
                                </p>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-2 text-xs text-slate-600">Item details not available.</p>
                        )}
                      </div>
                    </div>
                  ) : null}
                </article>
              );
            })
          )}
        </div>
      ) : null}

      {activeTab === "support" ? (
        <div className="space-y-4">
          <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Raise a Support Ticket</h2>
            <p className="mt-1 text-xs text-slate-600">
              Raise order-linked support requests. Tickets appear directly in our support backend for follow-up.
            </p>
            <form onSubmit={handleCreateTicket} className="mt-3 grid gap-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <select
                  value={supportForm.orderNumber}
                  onChange={(event) => setSupportForm((previous) => ({ ...previous, orderNumber: event.target.value }))}
                  className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-500"
                >
                  <option value="">Select order (optional)</option>
                  {orders.map((order) => (
                    <option key={order.id || order.orderNumber} value={order.orderNumber}>
                      {order.orderNumber}
                    </option>
                  ))}
                </select>
                <select
                  value={supportForm.priority}
                  onChange={(event) => setSupportForm((previous) => ({ ...previous, priority: event.target.value }))}
                  className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-500"
                >
                  {PRIORITY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      Priority: {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <select
                value={supportForm.issueCategory}
                onChange={(event) => setSupportForm((previous) => ({ ...previous, issueCategory: event.target.value }))}
                className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-500"
              >
                {issueCategories.map((category) => (
                  <option key={category.value} value={category.value}>
                    Category: {category.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={supportForm.subject}
                onChange={(event) => setSupportForm((previous) => ({ ...previous, subject: event.target.value }))}
                placeholder="Subject"
                className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-500"
                maxLength={220}
                required
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={supportForm.pincode}
                    onChange={(event) =>
                      setSupportForm((previous) => ({
                        ...previous,
                        pincode: event.target.value.replace(/\D/g, ""),
                      }))
                    }
                    placeholder="Pincode"
                    className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-500"
                    maxLength={6}
                    required
                  />
                  {supportPincodeStatus ? <p className="text-xs text-slate-500">{supportPincodeStatus}</p> : null}
                </label>
                <select
                  value={supportForm.state}
                  onChange={(event) =>
                    setSupportForm((previous) => ({ ...previous, state: event.target.value, city: "" }))
                  }
                  className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-500"
                  required
                >
                  <option value="">Select state</option>
                  {uniqueOptions([...SUPPORT_STATE_OPTIONS, supportForm.state]).map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>
              <select
                value={supportForm.city}
                onChange={(event) => setSupportForm((previous) => ({ ...previous, city: event.target.value }))}
                className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-500"
                disabled={!supportForm.state}
                required
              >
                <option value="">{supportForm.state ? "Select city" : "Select state first"}</option>
                {supportCityOptions.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <textarea
                value={supportForm.address}
                onChange={(event) => setSupportForm((previous) => ({ ...previous, address: event.target.value }))}
                rows={3}
                placeholder="Complete address"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-500"
                maxLength={500}
                required
              />
              <textarea
                value={supportForm.description}
                onChange={(event) => setSupportForm((previous) => ({ ...previous, description: event.target.value }))}
                rows={4}
                placeholder="Describe your issue"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-500"
                maxLength={5000}
                required
              />
              <button
                type="submit"
                disabled={supportSubmitting}
                className="inline-flex h-10 items-center justify-center rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                {supportSubmitting ? "Submitting..." : "Create Ticket"}
              </button>
            </form>
          </article>

          <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Your Tickets</h2>
            {tickets.length === 0 ? (
              <p className="mt-2 text-xs text-slate-600">No tickets raised yet.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {tickets.map((ticket) => {
                  const isExpanded = expandedTicketId === ticket.id;
                  return (
                    <div key={ticket.id || ticket.ticketNumber} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-slate-900">{ticket.ticketNumber}</p>
                          <p className="mt-1 text-xs text-slate-600">{ticket.subject}</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <span
                            className={`inline-flex rounded-full border px-2 py-1 text-[11px] font-semibold ${getTicketStatusClass(
                              ticket.status,
                            )}`}
                          >
                            {toTitle(ticket.status)}
                          </span>
                          <span
                            className={`inline-flex rounded-full border px-2 py-1 text-[11px] font-semibold ${getPriorityClass(
                              ticket.priority,
                            )}`}
                          >
                            {toTitle(ticket.priority)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setExpandedTicketId((previous) => (previous === ticket.id ? "" : ticket.id))}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-white"
                          >
                            {isExpanded ? "Hide" : "Open"}
                          </button>
                        </div>
                      </div>

                      <p className="mt-2 text-xs text-slate-600">
                        Order: <span className="font-semibold text-slate-800">{ticket.orderNumber || "-"}</span> | Raised{" "}
                        {formatDate(ticket.createdAt, true)}
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        Location: {[ticket.customer?.city, ticket.customer?.state].filter(Boolean).join(", ") || "-"}
                        {ticket.customer?.pincode ? ` - ${ticket.customer.pincode}` : ""}
                      </p>

                      {isExpanded ? (
                        <div className="mt-3 space-y-3">
                          <div className="space-y-2">
                            {(Array.isArray(ticket.replies) ? ticket.replies : []).map((reply) => (
                              <div key={reply.id || `${reply.authorType}-${reply.createdAt}`} className="rounded-md border border-slate-200 bg-white px-3 py-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="text-xs font-semibold text-slate-800">
                                    {reply.authorType === "agent" ? "Support Team" : "You"}
                                  </p>
                                  <p className="text-[11px] text-slate-500">{formatDate(reply.createdAt, true)}</p>
                                </div>
                                <p className="mt-1 whitespace-pre-wrap text-xs text-slate-700">{reply.message}</p>
                              </div>
                            ))}
                          </div>

                          <div className="rounded-md border border-slate-200 bg-white p-2">
                            <textarea
                              rows={3}
                              value={replyDraftByTicketId[ticket.id] || ""}
                              onChange={(event) =>
                                setReplyDraftByTicketId((previous) => ({
                                  ...previous,
                                  [ticket.id]: event.target.value,
                                }))
                              }
                              placeholder="Write a reply"
                              className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-500"
                              maxLength={5000}
                            />
                            <div className="mt-2 flex justify-end">
                              <button
                                type="button"
                                onClick={() => handleSendReply(ticket.id)}
                                disabled={replySubmittingId === ticket.id}
                                className="inline-flex h-8 items-center justify-center rounded-md bg-slate-900 px-3 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                              >
                                {replySubmittingId === ticket.id ? "Sending..." : "Send Reply"}
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </article>
        </div>
      ) : null}

      {activeTab === "profile" ? (
        <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Account Profile</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-[11px] uppercase tracking-wide text-slate-500">Name</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">{user?.name || "-"}</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-[11px] uppercase tracking-wide text-slate-500">Email</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">{user?.email || "-"}</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-[11px] uppercase tracking-wide text-slate-500">Phone</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">{user?.phone || "-"}</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-[11px] uppercase tracking-wide text-slate-500">Login Type</p>
              <p className="mt-1 text-sm font-semibold text-slate-900 capitalize">{user?.loginType || "password"}</p>
            </div>
          </div>

          <h3 className="mt-4 text-sm font-bold text-slate-900">Last Used Delivery Details</h3>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-[11px] uppercase tracking-wide text-slate-500">Address</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">{profile?.address || "-"}</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-[11px] uppercase tracking-wide text-slate-500">City</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">{profile?.city || "-"}</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-[11px] uppercase tracking-wide text-slate-500">Pincode</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">{profile?.pincode || "-"}</p>
            </div>
          </div>
        </article>
      ) : null}
    </section>
  );
}
