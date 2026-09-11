"use client";

import { useState } from "react";
import { INVENTORY_STATUS_TONES } from "@/utils/inventoryFormat";

export function StatusPill({ status, label }) {
  const tone = INVENTORY_STATUS_TONES[status] || INVENTORY_STATUS_TONES.intake;
  return (
    <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${tone}`}>
      {label || status}
    </span>
  );
}

const QC_TONES = {
  passed: "border-emerald-200 bg-emerald-50 text-emerald-800",
  failed: "border-rose-200 bg-rose-50 text-rose-800",
  in_progress: "border-amber-200 bg-amber-50 text-amber-800",
  pending: "border-slate-200 bg-slate-50 text-slate-500",
};

export function QcPill({ qcStatus, label }) {
  return (
    <span
      className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
        QC_TONES[qcStatus] || QC_TONES.pending
      }`}
    >
      {label || qcStatus}
    </span>
  );
}

export function ExternalPill() {
  return (
    <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
      External
    </span>
  );
}

export function Alert({ tone = "error", children, onDismiss }) {
  if (!children) {
    return null;
  }
  const styles =
    tone === "success"
      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
      : tone === "info"
        ? "border-sky-200 bg-sky-50 text-sky-800"
        : "border-rose-200 bg-rose-50 text-rose-700";

  return (
    <div className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${styles}`}>
      <div>{children}</div>
      {onDismiss ? (
        <button type="button" onClick={onDismiss} className="shrink-0 text-lg leading-none opacity-60">
          &times;
        </button>
      ) : null}
    </div>
  );
}

export function StatCard({ label, value, hint, tone = "" }) {
  return (
    <div className={`rounded-2xl border border-slate-200 p-4 shadow-sm ${tone || "bg-white"}`}>
      <div className="text-xs font-medium uppercase tracking-wide opacity-70">{label}</div>
      <div className="mt-2 text-2xl font-semibold">{value}</div>
      {hint ? <div className="mt-1 text-xs opacity-70">{hint}</div> : null}
    </div>
  );
}

export function Field({ label, hint, children, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[11px] text-slate-400">{hint}</span> : null}
    </label>
  );
}

export const inputClass =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500";

export function SectionCard({ title, description, actions, children, className = "" }) {
  return (
    <section className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm ${className}`}>
      {title || actions ? (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title ? <h2 className="text-sm font-semibold text-slate-900">{title}</h2> : null}
            {description ? <p className="mt-1 text-xs text-slate-500">{description}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

function Chevron({ open }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
      className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
    >
      <path
        fillRule="evenodd"
        d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

/**
 * A section that stays shut until someone opens it, so a unit page opens quiet instead
 * of as a wall of panels.
 *
 * `locked` closes it off entirely - the body is never rendered, which is what keeps
 * cost figures away from roles that should not see them. The server withholds that data
 * as well; this only stops it being drawn.
 */
export function CollapsibleCard({
  title,
  description,
  summary,
  actions,
  children,
  defaultOpen = false,
  locked = false,
  lockedNote = "",
  className = "",
}) {
  const [open, setOpen] = useState(Boolean(defaultOpen) && !locked);
  const isOpen = open && !locked;

  return (
    <section className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`}>
      <button
        type="button"
        onClick={() => !locked && setOpen((previous) => !previous)}
        aria-expanded={isOpen}
        disabled={locked}
        className={`flex w-full items-start justify-between gap-3 px-5 py-4 text-left ${
          locked ? "cursor-not-allowed" : "hover:bg-slate-50"
        }`}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
            {locked ? (
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                RESTRICTED
              </span>
            ) : null}
          </div>
          {locked && lockedNote ? (
            <p className="mt-1 text-xs text-slate-500">{lockedNote}</p>
          ) : isOpen ? (
            description ? (
              <p className="mt-1 text-xs text-slate-500">{description}</p>
            ) : null
          ) : summary ? (
            <div className="mt-1 text-xs text-slate-500">{summary}</div>
          ) : description ? (
            <p className="mt-1 text-xs text-slate-500">{description}</p>
          ) : null}
        </div>
        {locked ? null : <Chevron open={isOpen} />}
      </button>

      {isOpen ? (
        <div className="border-t border-slate-100 px-5 pb-5 pt-4">
          {actions ? <div className="mb-4 flex flex-wrap gap-2">{actions}</div> : null}
          {children}
        </div>
      ) : null}
    </section>
  );
}

export function EmptyRow({ colSpan, children }) {
  return (
    <tr>
      <td className="px-3 py-8 text-center text-sm text-slate-500" colSpan={colSpan}>
        {children}
      </td>
    </tr>
  );
}
