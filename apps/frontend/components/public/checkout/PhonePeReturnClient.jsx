"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

export default function PhonePeReturnClient() {
  const searchParams = useSearchParams();
  const merchantTransactionId = searchParams.get("merchantTransactionId") || "";
  const fallbackOrderNumber = searchParams.get("orderNumber") || "";
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("pending");
  const [orderNumber, setOrderNumber] = useState(fallbackOrderNumber);
  const [totalAmount, setTotalAmount] = useState(0);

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

  // The Order_Placement Google Ads conversion used to fire from here via an
  // "order_placed" dataLayer push. It was removed deliberately: CRM
  // sales_qualified is now the single confirmation point for every channel, and
  // all 12 confirmed/delivered website orders in the sample also became
  // sales_qualified, so this tag only ever duplicated that signal. The action
  // itself is kept as Secondary in Google Ads so its historical data survives.
  // Do not re-add a push here without removing the offline conversion first.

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
