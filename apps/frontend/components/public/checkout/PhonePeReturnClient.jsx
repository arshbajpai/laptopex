"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

const PURCHASE_TRACKED_STORAGE_PREFIX = "lapx_order_tracked_";

export default function PhonePeReturnClient() {
  const searchParams = useSearchParams();
  const merchantTransactionId = searchParams.get("merchantTransactionId") || "";
  const fallbackOrderNumber = searchParams.get("orderNumber") || "";
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("pending");
  const [orderNumber, setOrderNumber] = useState(fallbackOrderNumber);
  const [totalAmount, setTotalAmount] = useState(0);
  const purchaseTrackedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    async function verifyPayment() {
      if (!merchantTransactionId) {
        setError("Missing payment transaction id.");
        setLoading(false);
        return;
      }

      try {
        const response = await fetch("/api/payments/phonepe/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ merchantTransactionId }),
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok || !data?.success) {
          if (!cancelled) {
            setError(data?.message || "Unable to verify payment.");
            setStatus("failed");
          }
          return;
        }

        if (!cancelled) {
          setStatus(data.paymentStatus || "pending");
          if (data.orderNumber) {
            setOrderNumber(data.orderNumber);
          }
          setTotalAmount(Number(data.totalAmount) || 0);
        }
      } catch {
        if (!cancelled) {
          setError("Unable to verify payment.");
          setStatus("failed");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    verifyPayment();
    return () => {
      cancelled = true;
    };
  }, [merchantTransactionId]);

  const isPaid = status === "paid";

  useEffect(() => {
    if (!isPaid || purchaseTrackedRef.current) {
      return;
    }

    const storageKey = merchantTransactionId
      ? `${PURCHASE_TRACKED_STORAGE_PREFIX}${merchantTransactionId}`
      : "";
    const alreadyTrackedInSession =
      storageKey && typeof window !== "undefined" && window.sessionStorage.getItem(storageKey) === "1";

    // Ref covers duplicate effect runs within this mount; sessionStorage covers
    // a real browser refresh of this page, which remounts the component and
    // resets the ref.
    purchaseTrackedRef.current = true;

    if (alreadyTrackedInSession) {
      return;
    }

    if (storageKey && typeof window !== "undefined") {
      window.sessionStorage.setItem(storageKey, "1");
    }

    if (typeof window.dataLayer !== "undefined") {
      window.dataLayer.push({
        event: "order_placed",
        transaction_id: orderNumber,
        value: totalAmount,
        currency: "INR",
        payment_method: "phonepe",
      });
    }
  }, [isPaid, orderNumber, totalAmount, merchantTransactionId]);

  return (
    <main className="mx-auto min-h-[60vh] w-full max-w-[920px] px-4 pb-12 pt-28">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
        <h1 className="text-2xl font-bold text-slate-900">PhonePe Payment Status</h1>
        {loading ? <p className="mt-4 text-sm text-slate-600">Verifying your payment...</p> : null}
        {!loading && error ? (
          <p className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {error}
          </p>
        ) : null}
        {!loading && !error ? (
          <p
            className={`mt-4 rounded-lg border px-3 py-2 text-sm ${
              isPaid
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-amber-200 bg-amber-50 text-amber-700"
            }`}
          >
            {isPaid
              ? "Payment successful. Your order is confirmed."
              : "Payment is pending. We will update your order status shortly."}
          </p>
        ) : null}
        {orderNumber ? (
          <p className="mt-4 text-sm text-slate-700">
            Order Number: <span className="font-semibold">{orderNumber}</span>
          </p>
        ) : null}

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/checkout"
            className="rounded-lg bg-[#ead585] px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-[#dbc56f]"
          >
            Back to Checkout
          </Link>
          <Link
            href="/store"
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Continue Shopping
          </Link>
        </div>
      </section>
    </main>
  );
}
