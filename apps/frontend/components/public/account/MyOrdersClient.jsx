"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  dispatchCustomerAuthRequired,
  fetchCurrentCustomer,
} from "@/utils/customerAuthClient";

function formatCurrency(value) {
  const amount = Number(value) || 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(value) {
  if (!value) {
    return "-";
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "-";
  }

  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function MyOrdersClient() {
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadOrders() {
      setLoading(true);
      setError("");

      const session = await fetchCurrentCustomer();
      if (cancelled) {
        return;
      }

      if (!session.authenticated) {
        setAuthenticated(false);
        setOrders([]);
        setLoading(false);
        return;
      }

      setAuthenticated(true);

      try {
        const response = await fetch("/api/account/orders", {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data?.success) {
          setError(data?.message || "Unable to load orders.");
          setOrders([]);
          return;
        }
        setOrders(Array.isArray(data.orders) ? data.orders : []);
      } catch {
        setError("Unable to load orders.");
        setOrders([]);
      } finally {
        setLoading(false);
      }
    }

    loadOrders();
    return () => {
      cancelled = true;
    };
  }, []);

  const hasOrders = useMemo(() => orders.length > 0, [orders.length]);

  if (loading) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-sm text-slate-600">Loading your orders...</p>
      </section>
    );
  }

  if (!authenticated) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">My Orders</h1>
        <p className="mt-2 text-sm text-slate-600">Please login to view your orders.</p>
        <button
          type="button"
          onClick={() =>
            dispatchCustomerAuthRequired({
              mode: "login",
              intent: "my-orders",
            })
          }
          className="mt-4 rounded-lg bg-[#ead585] px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-[#dbc56f]"
        >
          Login
        </button>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h1 className="text-2xl font-bold text-slate-900">My Orders</h1>
      {error ? (
        <p className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {error}
        </p>
      ) : null}

      {!hasOrders ? (
        <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-sm text-slate-600">No orders found yet.</p>
          <Link
            href="/"
            className="mt-3 inline-flex rounded-lg bg-[#ead585] px-4 py-2 text-xs font-semibold text-slate-900 transition hover:bg-[#dbc56f]"
          >
            Start Shopping
          </Link>
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          {orders.map((order) => (
            <article
              key={order.id || order.orderNumber}
              className="rounded-xl border border-slate-200 bg-slate-50 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">#{order.orderNumber}</p>
                <p className="text-xs text-slate-600">{formatDate(order.createdAt)}</p>
              </div>
              <div className="mt-2 grid gap-2 text-xs text-slate-700 sm:grid-cols-4">
                <p>
                  Amount: <span className="font-semibold">{formatCurrency(order.totalAmount)}</span>
                </p>
                <p className="capitalize">
                  Payment: <span className="font-semibold">{order.paymentMethod || "-"}</span>
                </p>
                <p className="capitalize">
                  Payment Status: <span className="font-semibold">{order.paymentStatus || "-"}</span>
                </p>
                <p className="capitalize">
                  Order Status: <span className="font-semibold">{order.orderStatus || "-"}</span>
                </p>
              </div>
              <p className="mt-2 text-xs text-slate-600">Items: {order.itemCount || 0}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
