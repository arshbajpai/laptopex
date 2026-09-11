"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Alert, SectionCard } from "@/components/admin/inventory/InventoryUi";
import { formatDateTime, formatMoney } from "@/utils/inventoryFormat";

function CustomerRow({ label, value }) {
  if (!value) {
    return null;
  }
  return (
    <div className="flex gap-3 py-1 text-sm">
      <span className="w-36 shrink-0 text-slate-500">{label}</span>
      <span className="text-slate-900">{value}</span>
    </div>
  );
}

export default function ProcurementDetailPage() {
  const params = useParams();
  const router = useRouter();
  const procurementId = String(params?.id || "");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [procurement, setProcurement] = useState(null);
  const [whatsappMessage, setWhatsappMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadPage = useCallback(async () => {
    if (!procurementId) {
      return;
    }
    setLoading(true);
    try {
      const response = await fetch(`/api/admin/inventory/procurements/${procurementId}`, {
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to load the procurement.");
        return;
      }
      setProcurement(payload.procurement || null);
      setWhatsappMessage(payload.whatsappMessage || "");
    } catch {
      setError("Failed to load the procurement.");
    } finally {
      setLoading(false);
    }
  }, [procurementId]);

  useEffect(() => {
    void loadPage();
  }, [loadPage]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(whatsappMessage);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Could not copy automatically. Select the text and copy it manually.");
    }
  }

  async function handleDelete() {
    if (!window.confirm(`Delete procurement ${procurement?.procurementNumber}?`)) {
      return;
    }
    setDeleting(true);
    try {
      const response = await fetch(`/api/admin/inventory/procurements/${procurementId}`, {
        method: "DELETE",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to delete the procurement.");
        return;
      }
      router.push("/inventory/procurements");
    } catch {
      setError("Failed to delete the procurement.");
    } finally {
      setDeleting(false);
    }
  }

  const whatsappShareUrl = procurement?.customer?.mobile
    ? `https://api.whatsapp.com/send?phone=${encodeURIComponent(
        procurement.customer.mobile.replace(/\D/g, ""),
      )}&text=${encodeURIComponent(whatsappMessage)}`
    : `https://api.whatsapp.com/send?text=${encodeURIComponent(whatsappMessage)}`;

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <Link href="/inventory/procurements" className="text-sm font-medium text-slate-600 underline">
            &larr; Back to Order Create
          </Link>
          <h1 className="mt-2 text-2xl font-semibold text-slate-900">
            {loading && !procurement ? "Loading..." : procurement?.procurementNumber || "Procurement"}
          </h1>
          {procurement ? (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-600">
              <span>{formatDateTime(procurement.createdAt)}</span>
              {procurement.createdBy?.name ? <span>by {procurement.createdBy.name}</span> : null}
              <span
                className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${
                  procurement.withGst
                    ? "border-teal-200 bg-teal-50 text-teal-800"
                    : "border-slate-200 bg-slate-50 text-slate-600"
                }`}
              >
                {procurement.withGst ? `With GST ${procurement.gstPercent}%` : "Without GST"}
              </span>
            </div>
          ) : null}
        </div>
        {procurement ? (
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            className="rounded-lg border border-rose-300 px-4 py-2 text-sm font-semibold text-rose-700 disabled:opacity-50"
          >
            {deleting ? "Deleting..." : "Delete"}
          </button>
        ) : null}
      </div>

      <Alert tone="error" onDismiss={() => setError("")}>
        {error}
      </Alert>
      <Alert tone="success" onDismiss={() => setSuccessMessage("")}>
        {successMessage}
      </Alert>

      {procurement ? (
        <>
          <section className="grid items-start gap-5 xl:grid-cols-2">
            <SectionCard title="Customer">
              <CustomerRow label="Type" value={procurement.customer.typeLabel} />
              <CustomerRow label="Company" value={procurement.customer.companyName} />
              <CustomerRow label="Name" value={procurement.customer.name} />
              <CustomerRow label="Mobile" value={procurement.customer.mobile} />
              <CustomerRow label="Email" value={procurement.customer.email} />
              <CustomerRow label="GST number" value={procurement.customer.gstNumber} />
              <CustomerRow label="Delivery address" value={procurement.customer.deliveryAddress} />
              <CustomerRow label="Billing address" value={procurement.customer.billingAddress} />
            </SectionCard>

            <SectionCard title="Amount">
              <div className="divide-y divide-slate-100">
                <div className="flex justify-between py-2 text-sm">
                  <span className="text-slate-600">Sub total</span>
                  <span className="font-medium text-slate-900">{formatMoney(procurement.subTotal)}</span>
                </div>
                {procurement.totalDiscount > 0 ? (
                  <div className="flex justify-between py-2 text-sm">
                    <span className="text-emerald-700">Discount</span>
                    <span className="font-medium text-emerald-700">
                      -{formatMoney(procurement.totalDiscount)}
                    </span>
                  </div>
                ) : null}
                <div className="flex justify-between py-2 text-sm">
                  <span className="text-slate-600">Amount after discount</span>
                  <span className="font-medium text-slate-900">
                    {formatMoney(procurement.taxableAmount)}
                  </span>
                </div>
                {procurement.withGst ? (
                  <div className="flex justify-between py-2 text-sm">
                    <span className="text-slate-600">GST ({procurement.gstPercent}%)</span>
                    <span className="font-medium text-slate-900">{formatMoney(procurement.gstAmount)}</span>
                  </div>
                ) : null}
              </div>
              <div className="mt-3 flex items-baseline justify-between rounded-xl bg-slate-900 px-4 py-3 text-white">
                <span className="text-sm font-medium">Final payable</span>
                <span className="text-xl font-semibold">{formatMoney(procurement.grandTotal)}</span>
              </div>
              <div className="mt-2 text-center text-xs text-slate-500">
                {procurement.totalQuantity} unit(s) across {procurement.lines.length} line(s)
              </div>
            </SectionCard>
          </section>

          <SectionCard title="Laptops">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-3 py-3 text-left font-semibold text-slate-600">Model / Config</th>
                    <th className="px-3 py-3 text-left font-semibold text-slate-600">Warranty</th>
                    <th className="px-3 py-3 text-right font-semibold text-slate-600">Qty</th>
                    <th className="px-3 py-3 text-right font-semibold text-slate-600">Unit price</th>
                    <th className="px-3 py-3 text-right font-semibold text-slate-600">Discount</th>
                    <th className="px-3 py-3 text-right font-semibold text-slate-600">Line total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {procurement.lines.map((line, index) => (
                    <tr key={`${line.modelName}-${index}`}>
                      <td className="px-3 py-3">
                        <div className="font-medium text-slate-900">{line.modelName}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          RAM {line.ram || "-"} &middot; Storage {line.storage || "-"}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {[
                            line.includesCharger ? "Charger" : "",
                            line.includesBag ? "Bag" : "",
                            line.includesMouse ? "Mouse" : "",
                          ]
                            .filter(Boolean)
                            .join(", ") || "No accessories"}
                        </div>
                        {line.notes ? (
                          <div className="mt-0.5 text-[11px] text-slate-500">{line.notes}</div>
                        ) : null}
                      </td>
                      <td className="px-3 py-3">
                        <div className="text-slate-700">{line.warrantyTitle || "-"}</div>
                        {line.warrantyDescription ? (
                          <div className="mt-0.5 max-w-xs text-[11px] text-slate-500">
                            {line.warrantyDescription}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 text-right text-slate-700">{line.quantity}</td>
                      <td className="px-3 py-3 text-right text-slate-700">
                        {formatMoney(line.unitPrice)}
                      </td>
                      <td className="px-3 py-3 text-right text-slate-700">
                        {line.lineDiscount > 0 ? `-${formatMoney(line.lineDiscount)}` : "-"}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-slate-900">
                        {formatMoney(line.lineTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {procurement.notes ? (
              <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
                {procurement.notes}
              </p>
            ) : null}
          </SectionCard>

          <SectionCard
            title="WhatsApp Message"
            description="Ready to send. Copy it, or open WhatsApp with the message already filled in."
            actions={
              <>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
                >
                  {copied ? "Copied" : "Copy Message"}
                </button>
                <a
                  href={whatsappShareUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
                >
                  Open in WhatsApp
                </a>
              </>
            }
          >
            <textarea
              readOnly
              rows={Math.min(30, Math.max(12, whatsappMessage.split("\n").length))}
              value={whatsappMessage}
              onFocus={(event) => event.target.select()}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs leading-relaxed text-slate-800"
            />
          </SectionCard>
        </>
      ) : loading ? null : (
        <Alert tone="error">Procurement not found.</Alert>
      )}
    </section>
  );
}
