"use client";

import { useMemo, useState } from "react";

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-3.5 w-3.5">
      <path
        d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zm17.71-10.04a1.003 1.003 0 0 0 0-1.42l-2.5-2.5a1.003 1.003 0 0 0-1.42 0l-1.96 1.96 3.75 3.75 2.13-1.79z"
        fill="currentColor"
      />
    </svg>
  );
}

function formatDefaultDisplayValue(value) {
  if (value === null || value === undefined || value === "") {
    return "Not set";
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  return String(value);
}

export default function InlineEditableField({
  label,
  value,
  onChange,
  placeholder = "",
  type = "text",
  multiline = false,
  rows = 4,
  options = [],
  description = "",
  doneLabel = "Done",
  formatDisplay,
}) {
  const [editing, setEditing] = useState(false);

  const displayValue = useMemo(() => {
    if (typeof formatDisplay === "function") {
      return formatDisplay(value);
    }

    return formatDefaultDisplayValue(value);
  }, [formatDisplay, value]);

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
          {description ? <p className="mt-1 text-xs text-slate-500">{description}</p> : null}
        </div>

        {!editing ? (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <PencilIcon />
            Edit
          </button>
        ) : null}
      </div>

      {!editing ? (
        <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">{displayValue}</p>
      ) : null}

      {editing ? (
        <div className="mt-3 space-y-3">
          {multiline ? (
            <textarea
              rows={rows}
              value={value ?? ""}
              onChange={(event) => onChange(event.target.value)}
              placeholder={placeholder}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
            />
          ) : type === "select" ? (
            <select
              value={value ?? ""}
              onChange={(event) => onChange(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
            >
              {options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          ) : (
            <input
              type={type}
              value={value ?? ""}
              onChange={(event) => onChange(event.target.value)}
              placeholder={placeholder}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
            />
          )}

          <button
            type="button"
            onClick={() => setEditing(false)}
            className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            {doneLabel}
          </button>
        </div>
      ) : null}
    </article>
  );
}
