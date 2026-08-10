"use client";

import { useEffect, useState } from "react";

/**
 * Blocking prompt for the one field the conversion value depends on.
 *
 * clientType decides whether an offline conversion reports Rs 2,000/5,000 or
 * Rs 500/1,000. 224 of 562 leads (40%) were sitting on the "not_specified"
 * placeholder, which means every corporate lead among them would have been
 * reported to Google as an ordinary one and the corporate signal lost.
 *
 * "not_specified" is deliberately filtered out of the choices here: it is a
 * valid stored value but never a valid answer to this question.
 */
const PLACEHOLDER_CLIENT_TYPE = "not_specified";

export default function ClientTypeRequiredDialog({
  open,
  options = [],
  actionLabel = "Continue",
  busy = false,
  error = "",
  onCancel,
  onConfirm,
}) {
  const selectable = (Array.isArray(options) ? options : []).filter(
    (option) => option?.key && option.key !== PLACEHOLDER_CLIENT_TYPE,
  );
  const [selected, setSelected] = useState("");

  // Reopening for a different lead must not inherit the previous answer.
  useEffect(() => {
    if (open) {
      setSelected("");
    }
  }, [open]);

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
        <h2 className="text-base font-semibold text-slate-900">Client type is required</h2>
        <p className="mt-2 text-sm text-slate-600">
          This decides the value reported to Google Ads. Corporate leads are worth several times
          more, so it has to be answered before this lead can be marked.
        </p>

        <div className="mt-4 space-y-2">
          {selectable.map((option) => (
            <label
              key={option.key}
              className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm transition ${
                selected === option.key
                  ? "border-slate-900 bg-slate-50 font-semibold text-slate-900"
                  : "border-slate-300 text-slate-700 hover:border-slate-400"
              }`}
            >
              <input
                type="radio"
                name="crm-client-type"
                value={option.key}
                checked={selected === option.key}
                onChange={() => setSelected(option.key)}
                className="h-4 w-4"
              />
              <span>{option.label || option.key}</span>
            </label>
          ))}
          {selectable.length === 0 ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              No client types are enabled in CRM settings. Enable Individual, Corporate or Reseller
              before marking leads.
            </p>
          ) : null}
        </div>

        {error ? (
          <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        ) : null}

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(selected)}
            disabled={busy || !selected}
            className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {busy ? "Saving..." : actionLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
