"use client";

import { useEffect, useMemo, useState } from "react";
import { DEFAULT_LEAD_REGION_KEY, LEAD_REGION_OPTIONS } from "@/utils/leadRegion";

const DEFAULT_FORM = {
  method: "weighted_round_robin",
  enabled: true,
  defaultAssigneeUserId: "",
};

function normalizeText(value) {
  return String(value || "").trim();
}

function distributeIntegerWeights(userIds, rawById) {
  if (!Array.isArray(userIds) || userIds.length === 0) {
    return {};
  }

  const base = {};
  const fractions = [];
  let used = 0;

  userIds.forEach((userId) => {
    const raw = Number(rawById?.[userId]) || 0;
    const floored = Math.max(0, Math.floor(raw));
    base[userId] = floored;
    used += floored;
    fractions.push({ userId, fraction: raw - floored });
  });

  let remaining = Math.max(0, 100 - used);
  fractions.sort((a, b) => b.fraction - a.fraction);
  let index = 0;
  while (remaining > 0 && fractions.length > 0) {
    const nextUser = fractions[index % fractions.length]?.userId;
    if (!nextUser) {
      break;
    }
    base[nextUser] += 1;
    remaining -= 1;
    index += 1;
  }

  return base;
}

function buildEqualWeights(userIds) {
  if (!Array.isArray(userIds) || userIds.length === 0) {
    return {};
  }

  const raw = {};
  const each = 100 / userIds.length;
  userIds.forEach((userId) => {
    raw[userId] = each;
  });
  return distributeIntegerWeights(userIds, raw);
}

function rebalanceAfterWeightChange(userIds, currentWeights, changedUserId, nextWeight) {
  if (!Array.isArray(userIds) || userIds.length === 0) {
    return {};
  }

  if (userIds.length === 1) {
    return { [userIds[0]]: 100 };
  }

  const clampedNext = Math.max(0, Math.min(100, Number(nextWeight) || 0));
  const otherIds = userIds.filter((userId) => userId !== changedUserId);
  const remaining = Math.max(0, 100 - clampedNext);
  const raw = { [changedUserId]: clampedNext };
  const currentOtherSum = otherIds.reduce(
    (sum, userId) => sum + Math.max(0, Number(currentWeights?.[userId]) || 0),
    0,
  );

  if (currentOtherSum <= 0) {
    const equalOther = otherIds.length > 0 ? remaining / otherIds.length : 0;
    otherIds.forEach((userId) => {
      raw[userId] = equalOther;
    });
  } else {
    otherIds.forEach((userId) => {
      const current = Math.max(0, Number(currentWeights?.[userId]) || 0);
      raw[userId] = (current / currentOtherSum) * remaining;
    });
  }

  return distributeIntegerWeights(userIds, raw);
}

function buildEmptyRegionState() {
  return LEAD_REGION_OPTIONS.reduce((accumulator, region) => {
    accumulator[region.key] = { selectedUserIds: [], weightsByUserId: {} };
    return accumulator;
  }, {});
}

function buildRegionStateFromConfig(config) {
  const nextState = buildEmptyRegionState();
  const regions = Array.isArray(config?.regions) ? config.regions : [];
  const sourceRegions =
    regions.length > 0
      ? regions
      : [{ key: DEFAULT_LEAD_REGION_KEY, participants: config?.participants || [] }];

  sourceRegions.forEach((region) => {
    const key = LEAD_REGION_OPTIONS.some((option) => option.key === region?.key)
      ? region.key
      : DEFAULT_LEAD_REGION_KEY;
    const participants = Array.isArray(region?.participants) ? region.participants : [];
    const selectedUserIds = participants
      .map((item) => normalizeText(item?.userId))
      .filter(Boolean);
    const weightsByUserId = {};
    participants.forEach((item) => {
      const userId = normalizeText(item?.userId);
      if (userId) {
        weightsByUserId[userId] = Number(item?.weight) || 0;
      }
    });
    nextState[key] = { selectedUserIds, weightsByUserId };
  });

  return nextState;
}

function getRegionTotal(regionState) {
  return (regionState?.selectedUserIds || []).reduce(
    (sum, userId) => sum + (Number(regionState?.weightsByUserId?.[userId]) || 0),
    0,
  );
}

export default function AdminFormSubmissionDistributionPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [form, setForm] = useState(DEFAULT_FORM);
  const [assignableUsers, setAssignableUsers] = useState([]);
  const [activeRegionKey, setActiveRegionKey] = useState(DEFAULT_LEAD_REGION_KEY);
  const [regionsByKey, setRegionsByKey] = useState(buildEmptyRegionState);
  const [analytics, setAnalytics] = useState([]);

  const activeRegion = useMemo(
    () =>
      regionsByKey[activeRegionKey] || {
        selectedUserIds: [],
        weightsByUserId: {},
      },
    [activeRegionKey, regionsByKey],
  );

  const selectedUsers = useMemo(() => {
    const selectedSet = new Set(activeRegion.selectedUserIds);
    return assignableUsers.filter((user) => selectedSet.has(user.userId));
  }, [assignableUsers, activeRegion.selectedUserIds]);

  const totalWeight = useMemo(() => getRegionTotal(activeRegion), [activeRegion]);

  const allRegionsValid = useMemo(
    () =>
      LEAD_REGION_OPTIONS.every((region) => {
        const state = regionsByKey[region.key];
        return !state?.selectedUserIds?.length || getRegionTotal(state) === 100;
      }),
    [regionsByKey],
  );

  async function loadData() {
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/admin/modules/form-submission-distribution", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success) {
        setError(normalizeText(data?.message) || "Failed to load settings.");
        return;
      }

      const nextConfig = data?.config || {};
      setForm({
        method: nextConfig?.method || "weighted_round_robin",
        enabled: nextConfig?.enabled !== false,
        defaultAssigneeUserId: nextConfig?.defaultAssigneeUserId || "",
      });
      setAssignableUsers(Array.isArray(data?.assignableUsers) ? data.assignableUsers : []);
      setRegionsByKey(buildRegionStateFromConfig(nextConfig));
      setAnalytics(Array.isArray(data?.analytics?.today) ? data.analytics.today : []);
    } catch {
      setError("Failed to load settings.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function updateActiveRegion(updater) {
    setRegionsByKey((previous) => ({
      ...previous,
      [activeRegionKey]: updater(
        previous[activeRegionKey] || { selectedUserIds: [], weightsByUserId: {} },
      ),
    }));
  }

  function toggleUser(userId, checked) {
    updateActiveRegion((current) => {
      const nextSelected = checked
        ? Array.from(new Set([...(current.selectedUserIds || []), userId]))
        : (current.selectedUserIds || []).filter((id) => id !== userId);

      if (!nextSelected.includes(form.defaultAssigneeUserId)) {
        setForm((previous) => ({
          ...previous,
          defaultAssigneeUserId: nextSelected[0] || previous.defaultAssigneeUserId || "",
        }));
      }

      return {
        selectedUserIds: nextSelected,
        weightsByUserId: nextSelected.length > 0 ? buildEqualWeights(nextSelected) : {},
      };
    });
  }

  function handleWeightChange(userId, nextWeight) {
    updateActiveRegion((current) => ({
      ...current,
      weightsByUserId: rebalanceAfterWeightChange(
        current.selectedUserIds,
        current.weightsByUserId,
        userId,
        nextWeight,
      ),
    }));
  }

  function resetEqual() {
    if (activeRegion.selectedUserIds.length === 0) {
      return;
    }
    updateActiveRegion((current) => ({
      ...current,
      weightsByUserId: buildEqualWeights(current.selectedUserIds),
    }));
  }

  async function saveSettings() {
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const regions = LEAD_REGION_OPTIONS.map((region) => {
        const state = regionsByKey[region.key] || { selectedUserIds: [], weightsByUserId: {} };
        return {
          key: region.key,
          participants: state.selectedUserIds.map((userId) => ({
            userId,
            weight: Number(state.weightsByUserId?.[userId]) || 0,
          })),
        };
      });

      const response = await fetch("/api/admin/modules/form-submission-distribution", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method: "weighted_round_robin",
          enabled: form.enabled,
          defaultAssigneeUserId: form.defaultAssigneeUserId,
          regions,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(normalizeText(data?.message) || "Failed to save settings.");
        return;
      }

      setSuccess(normalizeText(data?.message) || "Settings saved.");
      await loadData();
    } catch {
      setError("Failed to save settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">
          Module: Form Submission Distribution
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Configure location-first Weighted Round Robin mapping for website form lead assignment.
        </p>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          Loading form submission distribution settings...
        </div>
      ) : (
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">Distribution Method</h2>
            <label className="mt-3 inline-flex items-center gap-2 text-sm text-slate-700">
              <input type="radio" checked readOnly />
              Location First + Weighted Round Robin
            </label>
            <p className="mt-1 text-xs text-slate-500">
              Detect region from IP location first, then distribute inside that region.
            </p>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, enabled: event.target.checked }))
                  }
                />
                Enable distribution
              </label>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Default Assignee (Fail Safe)
                </label>
                <select
                  value={form.defaultAssigneeUserId}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      defaultAssigneeUserId: event.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                >
                  <option value="">Auto (first active mapped user)</option>
                  {assignableUsers.map((user) => (
                    <option key={user.userId} value={user.userId}>
                      {user.name} ({user.roleName || user.role})
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-slate-500">
                  Used when IP location, region mapping, or selected users are unavailable.
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">Location Buckets</h2>
            <p className="mt-1 text-xs text-slate-500">
              Empty North/South/West/East buckets fall back to Default / Unknown.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {LEAD_REGION_OPTIONS.map((region) => {
                const regionState = regionsByKey[region.key];
                const selectedCount = regionState?.selectedUserIds?.length || 0;
                const active = activeRegionKey === region.key;
                return (
                  <button
                    key={region.key}
                    type="button"
                    onClick={() => setActiveRegionKey(region.key)}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                      active
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {region.label} ({selectedCount})
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">User Mapping</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Active bucket:{" "}
                  {LEAD_REGION_OPTIONS.find((region) => region.key === activeRegionKey)?.label}
                </p>
              </div>
              <button
                type="button"
                onClick={resetEqual}
                disabled={activeRegion.selectedUserIds.length === 0}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Reset Equal
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">Eligible roles: Sales.</p>

            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {assignableUsers.map((user) => {
                const checked = activeRegion.selectedUserIds.includes(user.userId);
                return (
                  <label
                    key={user.userId}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(event) => toggleUser(user.userId, event.target.checked)}
                    />
                    <span className="font-medium text-slate-900">{user.name}</span>
                    <span className="text-xs text-slate-500">
                      {user.roleName || user.role} | {user.phone || "No number"}
                    </span>
                  </label>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Weighted Distribution (%)</h2>
              <span
                className={`rounded-full px-2 py-1 text-xs font-semibold ${
                  activeRegion.selectedUserIds.length === 0 || totalWeight === 100
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-amber-100 text-amber-700"
                }`}
              >
                Total: {totalWeight}%
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Each non-empty bucket must total 100%. Empty buckets use Default / Unknown.
            </p>

            {selectedUsers.length === 0 ? (
              <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
                Select users from mapping to assign weights for this bucket.
              </p>
            ) : (
              <div className="mt-4 space-y-4">
                {selectedUsers.map((user) => {
                  const weight = Number(activeRegion.weightsByUserId?.[user.userId]) || 0;
                  return (
                    <div key={user.userId} className="rounded-lg border border-slate-200 p-3">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900">{user.name}</p>
                        <span className="text-sm font-semibold text-slate-700">{weight}%</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={weight}
                        onChange={(event) => handleWeightChange(user.userId, event.target.value)}
                        className="w-full accent-slate-900"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">Today&apos;s Form Leads</h2>
            {analytics.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600">No form leads assigned today.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                        User
                      </th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Region
                      </th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Phone
                      </th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Leads
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {analytics.map((row, index) => (
                      <tr key={`${row.userId || row.name}-${row.regionKey || "default"}-${index}`}>
                        <td className="px-3 py-2 text-slate-900">{row.name}</td>
                        <td className="px-3 py-2 text-slate-700">
                          {row.regionLabel || "Default / Unknown"}
                        </td>
                        <td className="px-3 py-2 text-slate-700">{row.phone || "-"}</td>
                        <td className="px-3 py-2 font-semibold text-slate-900">{row.leads}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {error ? (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </p>
          ) : null}
          {success ? (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
              {success}
            </p>
          ) : null}

          <button
            type="button"
            onClick={saveSettings}
            disabled={saving || !allRegionsValid}
            className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Form Distribution"}
          </button>
        </div>
      )}
    </section>
  );
}
