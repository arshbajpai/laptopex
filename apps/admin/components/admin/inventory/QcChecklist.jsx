"use client";

import { useMemo, useState } from "react";
import { INVENTORY_QC_RESULT_LABELS } from "@/utils/inventoryConstants";
import { formatDateTime } from "@/utils/inventoryFormat";
import { inputClass } from "./InventoryUi";

const RESULT_CHOICES = [
  { value: "pass", label: "Pass", active: "bg-emerald-600 text-white", idle: "text-emerald-700" },
  { value: "fail", label: "Fail", active: "bg-rose-600 text-white", idle: "text-rose-700" },
  { value: "na", label: "N/A", active: "bg-slate-700 text-white", idle: "text-slate-600" },
];

export function buildQcDraft(qcPoints, qcResults) {
  const byPointId = new Map((qcResults || []).map((row) => [row.qcPointId, row]));
  return (qcPoints || []).reduce((accumulator, point) => {
    const row = byPointId.get(point.id);
    accumulator[point.id] = {
      result: row?.result || "pending",
      value: row?.value || "",
      remark: row?.remark || "",
    };
    return accumulator;
  }, {});
}

function QcRow({ point, draft, saved, disabled, onChange }) {
  const result = draft?.result || "pending";

  function toggle(nextResult) {
    // Tapping the active choice again clears the check back to "not checked".
    onChange(point.id, { ...draft, result: result === nextResult ? "pending" : nextResult });
  }

  return (
    <div
      className={`rounded-xl border p-3 ${
        result === "fail"
          ? "border-rose-200 bg-rose-50/60"
          : result === "pending"
            ? "border-dashed border-slate-300 bg-white"
            : "border-slate-200 bg-white"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-medium text-slate-900">{point.title}</span>
            {point.isMandatory ? (
              <span className="rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                MANDATORY
              </span>
            ) : null}
          </div>
          {point.description ? (
            <p className="mt-0.5 text-[11px] text-slate-500">{point.description}</p>
          ) : null}
        </div>

        <div className="inline-flex shrink-0 overflow-hidden rounded-lg border border-slate-300 bg-white">
          {RESULT_CHOICES.map((choice) => (
            <button
              key={choice.value}
              type="button"
              disabled={disabled}
              onClick={() => toggle(choice.value)}
              className={`px-3 py-1.5 text-xs font-semibold disabled:opacity-50 ${
                result === choice.value ? choice.active : `bg-white ${choice.idle} hover:bg-slate-50`
              }`}
            >
              {choice.label}
            </button>
          ))}
        </div>
      </div>

      {result !== "pending" ? (
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {point.expectsValue ? (
            <input
              value={draft?.value || ""}
              disabled={disabled}
              onChange={(event) => onChange(point.id, { ...draft, value: event.target.value })}
              placeholder={point.valueLabel || "Value"}
              className={inputClass}
            />
          ) : null}
          <input
            value={draft?.remark || ""}
            disabled={disabled}
            onChange={(event) => onChange(point.id, { ...draft, remark: event.target.value })}
            placeholder="Remark (optional)"
            className={`${inputClass} ${point.expectsValue ? "" : "sm:col-span-2"}`}
          />
        </div>
      ) : null}

      {saved?.checkedAt ? (
        <div className="mt-2 text-[11px] text-slate-400">
          {INVENTORY_QC_RESULT_LABELS[saved.result] || saved.result} by {saved.checkedBy?.name || "someone"} ·{" "}
          {formatDateTime(saved.checkedAt)}
        </div>
      ) : null}
    </div>
  );
}

/**
 * The quality testing sheet for one unit. Checks are grouped the way a technician works
 * through a machine, and the mandatory ones are called out because they decide whether
 * the unit can be listed for sale at all.
 */
export default function QcChecklist({
  qcPoints,
  qcResults,
  qcSummary,
  draft,
  onDraftChange,
  onSave,
  saving,
  disabled,
}) {
  const [openSections, setOpenSections] = useState({});

  const sections = useMemo(() => {
    const grouped = new Map();
    (qcPoints || []).forEach((point) => {
      const key = point.section || "General";
      if (!grouped.has(key)) {
        grouped.set(key, []);
      }
      grouped.get(key).push(point);
    });
    return Array.from(grouped.entries()).map(([name, points]) => ({ name, points }));
  }, [qcPoints]);

  const savedByPointId = useMemo(
    () => new Map((qcResults || []).map((row) => [row.qcPointId, row])),
    [qcResults],
  );

  const dirtyCount = useMemo(() => {
    return (qcPoints || []).reduce((total, point) => {
      const current = draft?.[point.id] || {};
      const saved = savedByPointId.get(point.id);
      const savedResult = saved?.result || "pending";
      const changed =
        (current.result || "pending") !== savedResult ||
        (current.value || "") !== (saved?.value || "") ||
        (current.remark || "") !== (saved?.remark || "");
      return changed ? total + 1 : total;
    }, 0);
  }, [qcPoints, draft, savedByPointId]);

  function sectionProgress(points) {
    const done = points.filter((point) => (draft?.[point.id]?.result || "pending") !== "pending").length;
    const failed = points.filter((point) => draft?.[point.id]?.result === "fail").length;
    return { done, total: points.length, failed };
  }

  if ((qcPoints || []).length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-500">
        No quality checkpoints defined yet. Add them under Masters &rarr; Quality Checks.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div
        className={`rounded-xl border px-4 py-3 ${
          qcSummary?.canMarkReady
            ? "border-emerald-200 bg-emerald-50"
            : qcSummary?.qcStatus === "failed"
              ? "border-rose-200 bg-rose-50"
              : "border-amber-200 bg-amber-50"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-semibold text-slate-900">{qcSummary?.qcStatusLabel || "QC not started"}</div>
          <div className="text-xs text-slate-600">
            {qcSummary?.mandatoryDone || 0} / {qcSummary?.mandatoryTotal || 0} mandatory ·{" "}
            {qcSummary?.checkedPoints || 0} / {qcSummary?.totalPoints || 0} total checked
          </div>
        </div>
        {qcSummary?.canMarkReady ? (
          <p className="mt-1 text-xs text-emerald-800">
            All mandatory checks are clear. This unit can be moved to Ready for Sale.
          </p>
        ) : (
          <p className="mt-1 text-xs text-slate-700">
            Blocking Ready for Sale:{" "}
            {(qcSummary?.blocking || []).length === 0
              ? "-"
              : qcSummary.blocking
                  .map((row) => `${row.title}${row.reason === "failed" ? " (failed)" : ""}`)
                  .join(", ")}
          </p>
        )}
      </div>

      {sections.map((section) => {
        const progress = sectionProgress(section.points);
        // Sections start shut so the sheet opens as a short overview, not 26 rows.
        const isOpen = openSections[section.name] === true;
        return (
          <div key={section.name} className="rounded-2xl border border-slate-200">
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() =>
                setOpenSections((previous) => ({ ...previous, [section.name]: !isOpen }))
              }
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50"
            >
              <span className="text-sm font-semibold text-slate-900">{section.name}</span>
              <span className="flex items-center gap-2 text-xs text-slate-500">
                {progress.failed > 0 ? (
                  <span className="rounded-full bg-rose-100 px-2 py-0.5 font-semibold text-rose-700">
                    {progress.failed} failed
                  </span>
                ) : null}
                <span>
                  {progress.done}/{progress.total}
                </span>
                <svg
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  aria-hidden="true"
                  className={`h-4 w-4 text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""}`}
                >
                  <path
                    fillRule="evenodd"
                    d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
                    clipRule="evenodd"
                  />
                </svg>
              </span>
            </button>
            {!isOpen ? null : (
              <div className="grid gap-2 px-4 pb-4">
                {section.points.map((point) => (
                  <QcRow
                    key={point.id}
                    point={point}
                    draft={draft?.[point.id]}
                    saved={savedByPointId.get(point.id)}
                    disabled={disabled}
                    onChange={onDraftChange}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onSave}
          disabled={saving || disabled || dirtyCount === 0}
          className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {saving ? "Saving..." : dirtyCount > 0 ? `Save ${dirtyCount} Change(s)` : "No Changes"}
        </button>
        {dirtyCount > 0 ? (
          <span className="text-xs text-amber-700">{dirtyCount} unsaved check(s)</span>
        ) : null}
      </div>
    </div>
  );
}
