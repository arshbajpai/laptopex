"use client";

import { useEffect, useMemo, useState } from "react";

const LOCKED_STATUS_KEY = "sales_qualified";

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeKey(value) {
  return normalizeText(value).toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");
}

function toTitle(value) {
  const text = normalizeText(value).replaceAll("_", " ");
  if (!text) {
    return "";
  }
  return text.replace(/\b\w/g, (char) => char.toUpperCase());
}

function ensureOneDefault(items) {
  const next = Array.isArray(items) ? [...items] : [];
  let defaultFound = false;
  next.forEach((item) => {
    if (item.isActive !== false && item.isDefault && !defaultFound) {
      defaultFound = true;
      return;
    }
    item.isDefault = false;
  });

  if (!defaultFound) {
    const firstActiveIndex = next.findIndex((item) => item.isActive !== false);
    if (firstActiveIndex >= 0) {
      next[firstActiveIndex] = { ...next[firstActiveIndex], isDefault: true };
    }
  }
  return next;
}

function normalizeOptions(list, fallbackPrefix, { requireDefault = true } = {}) {
  const source = Array.isArray(list) ? list : [];
  const output = source.map((item, index) => {
    const key = normalizeKey(item?.key) || `${fallbackPrefix}_${index + 1}`;
    return {
      key,
      label: normalizeText(item?.label) || toTitle(key),
      isActive: item?.isActive !== false,
      isDefault: Boolean(item?.isDefault),
      sortOrder: Number.isFinite(Number(item?.sortOrder)) ? Number(item.sortOrder) : index * 10,
    };
  });
  return requireDefault ? ensureOneDefault(output) : output;
}

function withSortOrder(items) {
  return items.map((item, index) => ({
    ...item,
    sortOrder: index * 10,
  }));
}

function listHasDuplicates(items) {
  const seen = new Set();
  for (const item of items) {
    const key = normalizeKey(item?.key);
    if (!key || seen.has(key)) {
      return true;
    }
    seen.add(key);
  }
  return false;
}

function ConfigListEditor({
  title,
  description,
  items,
  onChange,
  addLabel,
  fallbackPrefix,
  requireDefault = true,
  lockedKeys = [],
}) {
  function isLockedItem(item) {
    const key = normalizeKey(item?.key);
    return Array.isArray(lockedKeys) && lockedKeys.includes(key);
  }

  function normalizeList(next) {
    return requireDefault ? ensureOneDefault(next) : next;
  }

  function updateItem(index, patch) {
    onChange((previous) => {
      const existingItem = previous[index] || {};
      if (isLockedItem(existingItem)) {
        const nextPatch = { ...patch };
        if (Object.prototype.hasOwnProperty.call(nextPatch, "key")) {
          delete nextPatch.key;
        }
        if (Object.prototype.hasOwnProperty.call(nextPatch, "isActive")) {
          delete nextPatch.isActive;
        }
        return normalizeList(
          previous.map((item, itemIndex) =>
            itemIndex === index
              ? {
                  ...item,
                  ...nextPatch,
                }
              : item,
          ),
        );
      }
      return normalizeList(
        previous.map((item, itemIndex) =>
          itemIndex === index
            ? {
                ...item,
                ...patch,
              }
            : item,
        ),
      );
    });
  }

  function setDefault(index) {
    if (!requireDefault) {
      return;
    }
    onChange((previous) =>
      previous.map((item, itemIndex) => ({
        ...item,
        isDefault: itemIndex === index,
      })),
    );
  }

  function removeItem(index) {
    onChange((previous) => {
      if (isLockedItem(previous[index])) {
        return previous;
      }
      const next = previous.filter((_, itemIndex) => itemIndex !== index);
      if (next.length === 0) {
        return previous;
      }
      return normalizeList(next);
    });
  }

  function moveItem(index, direction) {
    onChange((previous) => {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= previous.length) {
        return previous;
      }
      const next = [...previous];
      [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
      return normalizeList(next);
    });
  }

  function addItem() {
    onChange((previous) => {
      const existing = new Set(previous.map((item) => normalizeKey(item.key)));
      let counter = previous.length + 1;
      let key = `${fallbackPrefix}_${counter}`;
      while (existing.has(key)) {
        counter += 1;
        key = `${fallbackPrefix}_${counter}`;
      }
      return [
        ...previous,
        {
          key,
          label: toTitle(key),
          isActive: true,
          isDefault: false,
          sortOrder: previous.length * 10,
        },
      ];
    });
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3">
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        <p className="mt-1 text-xs text-slate-600">{description}</p>
      </div>

      <div className="space-y-3">
        {items.map((item, index) => (
          <article key={`${item.key}-${index}`} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="grid gap-2 md:grid-cols-[1fr_1.2fr_auto_auto_auto] md:items-center">
              <input
                type="text"
                value={item.key}
                onChange={(event) =>
                  updateItem(index, {
                    key: normalizeKey(event.target.value),
                  })
                }
                placeholder="key_name"
                disabled={isLockedItem(item)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs disabled:cursor-not-allowed disabled:bg-slate-100"
              />
              <input
                type="text"
                value={item.label}
                onChange={(event) => updateItem(index, { label: event.target.value })}
                placeholder="Display label"
                className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm"
              />
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={item.isActive !== false}
                  onChange={(event) => updateItem(index, { isActive: event.target.checked })}
                  disabled={isLockedItem(item)}
                />
                Active
              </label>
              {requireDefault ? (
                <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="radio"
                    name={`${fallbackPrefix}-default`}
                    checked={Boolean(item.isDefault)}
                    onChange={() => setDefault(index)}
                  />
                  Default
                </label>
              ) : (
                <div />
              )}
              <button
                type="button"
                onClick={() => removeItem(index)}
                disabled={items.length <= 1 || isLockedItem(item)}
                className="h-9 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Remove
              </button>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => moveItem(index, -1)}
                disabled={index === 0}
                className="rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Up
              </button>
              <button
                type="button"
                onClick={() => moveItem(index, 1)}
                disabled={index >= items.length - 1}
                className="rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Down
              </button>
              {isLockedItem(item) ? (
                <span className="text-xs font-semibold text-indigo-700">Mandatory status</span>
              ) : null}
            </div>
          </article>
        ))}
      </div>

      <div className="mt-3">
        <button
          type="button"
          onClick={addItem}
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
        >
          {addLabel}
        </button>
      </div>
    </section>
  );
}

export default function AdminCrmSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [updatedAt, setUpdatedAt] = useState("");
  const [statuses, setStatuses] = useState([]);
  const [qualities, setQualities] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [clientTypes, setClientTypes] = useState([]);
  const [shortNoteOptions, setShortNoteOptions] = useState([]);
  const [lostReasonOptions, setLostReasonOptions] = useState([]);

  useEffect(() => {
    let ignore = false;
    async function loadConfig() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch("/api/admin/crm/config", { method: "GET", cache: "no-store" });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload?.success) {
          if (!ignore) {
            setError(normalizeText(payload?.message) || "Failed to load CRM settings.");
          }
          return;
        }

        const config = payload?.config || {};
        if (!ignore) {
          setStatuses(normalizeOptions(config?.leadStatuses, "status"));
          setQualities(normalizeOptions(config?.leadQualities, "quality"));
          setBudgets(normalizeOptions(config?.leadBudgets, "budget"));
          setClientTypes(normalizeOptions(config?.clientTypes, "client_type"));
          setShortNoteOptions(
            normalizeOptions(config?.shortNoteOptions, "short_note", { requireDefault: false }),
          );
          setLostReasonOptions(
            normalizeOptions(config?.lostReasonOptions, "lost_reason", { requireDefault: false }),
          );
          setUpdatedAt(normalizeText(config?.updatedAt));
        }
      } catch {
        if (!ignore) {
          setError("Failed to load CRM settings.");
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadConfig();
    return () => {
      ignore = true;
    };
  }, []);

  const hasDuplicateStatus = useMemo(() => listHasDuplicates(statuses), [statuses]);
  const hasDuplicateQuality = useMemo(() => listHasDuplicates(qualities), [qualities]);
  const hasDuplicateBudget = useMemo(() => listHasDuplicates(budgets), [budgets]);
  const hasDuplicateClientType = useMemo(() => listHasDuplicates(clientTypes), [clientTypes]);
  const hasDuplicateShortNote = useMemo(() => listHasDuplicates(shortNoteOptions), [shortNoteOptions]);
  const hasDuplicateLostReason = useMemo(() => listHasDuplicates(lostReasonOptions), [lostReasonOptions]);
  const hasInvalidConfig =
    hasDuplicateStatus ||
    hasDuplicateQuality ||
    hasDuplicateBudget ||
    hasDuplicateClientType ||
    hasDuplicateShortNote ||
    hasDuplicateLostReason;

  async function saveConfig(event) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (hasInvalidConfig) {
      setError("Please fix duplicate or empty keys before saving.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/admin/crm/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadStatuses: withSortOrder(ensureOneDefault(statuses)),
          leadQualities: withSortOrder(ensureOneDefault(qualities)),
          leadBudgets: withSortOrder(ensureOneDefault(budgets)),
          clientTypes: withSortOrder(ensureOneDefault(clientTypes)),
          shortNoteOptions: withSortOrder(shortNoteOptions),
          lostReasonOptions: withSortOrder(lostReasonOptions),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to save CRM settings.");
        return;
      }

      const config = payload?.config || {};
      setStatuses(normalizeOptions(config?.leadStatuses, "status"));
      setQualities(normalizeOptions(config?.leadQualities, "quality"));
      setBudgets(normalizeOptions(config?.leadBudgets, "budget"));
      setClientTypes(normalizeOptions(config?.clientTypes, "client_type"));
      setShortNoteOptions(
        normalizeOptions(config?.shortNoteOptions, "short_note", { requireDefault: false }),
      );
      setLostReasonOptions(
        normalizeOptions(config?.lostReasonOptions, "lost_reason", { requireDefault: false }),
      );
      setUpdatedAt(normalizeText(config?.updatedAt));
      setMessage("CRM settings updated successfully.");
    } catch {
      setError("Failed to save CRM settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">CRM Settings</h1>
        <p className="mt-1 text-sm text-slate-600">
          Configure dynamic lead status and lead quality values with defaults for fresh leads.
        </p>
      </div>

      {error ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
      ) : null}
      {message ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{message}</p>
      ) : null}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">Loading CRM settings...</div>
      ) : (
        <form onSubmit={saveConfig} className="space-y-4">
          <ConfigListEditor
            title="Lead Status"
            description="Admin can add/remove statuses and set default status for new leads."
            items={statuses}
            onChange={(updater) => setStatuses((previous) => ensureOneDefault(updater(previous)))}
            addLabel="Add Status"
            fallbackPrefix="status"
            lockedKeys={[LOCKED_STATUS_KEY]}
          />

          <ConfigListEditor
            title="Lead Quality"
            description="Admin can add/remove quality labels and set default quality for new leads."
            items={qualities}
            onChange={(updater) => setQualities((previous) => ensureOneDefault(updater(previous)))}
            addLabel="Add Quality"
            fallbackPrefix="quality"
          />

          <ConfigListEditor
            title="Client Budget"
            description="Manage budget ranges for CRM lead tagging. Default should be Budget Not Specified."
            items={budgets}
            onChange={(updater) => setBudgets((previous) => ensureOneDefault(updater(previous)))}
            addLabel="Add Budget Range"
            fallbackPrefix="budget"
          />

          <ConfigListEditor
            title="Client Type"
            description="Manage client type options used in lead details. Keep Not Specified as default."
            items={clientTypes}
            onChange={(updater) => setClientTypes((previous) => ensureOneDefault(updater(previous)))}
            addLabel="Add Client Type"
            fallbackPrefix="client_type"
          />

          <ConfigListEditor
            title="Short Note Options"
            description="Common short notes shown to all sales users for quick tagging."
            items={shortNoteOptions}
            onChange={(updater) => setShortNoteOptions((previous) => updater(previous))}
            addLabel="Add Short Note Option"
            fallbackPrefix="short_note"
            requireDefault={false}
          />

          <ConfigListEditor
            title="Reason For Lost Options"
            description="Manage reusable lost reasons shown when status is changed to Lost."
            items={lostReasonOptions}
            onChange={(updater) => setLostReasonOptions((previous) => updater(previous))}
            addLabel="Add Lost Reason"
            fallbackPrefix="lost_reason"
            requireDefault={false}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs text-slate-500">
              Last Updated: {updatedAt ? new Date(updatedAt).toLocaleString("en-IN") : "-"}
            </p>
            <button
              type="submit"
              disabled={saving || hasInvalidConfig}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save CRM Settings"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
