"use client";

import { useEffect, useMemo, useState } from "react";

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
    fractions.push({
      userId,
      fraction: raw - floored,
    });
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

  const each = 100 / userIds.length;
  const raw = {};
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

export default function AdminFormSubmissionDistributionPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [form, setForm] = useState(DEFAULT_FORM);
  const [assignableUsers, setAssignableUsers] = useState([]);
  const [selectedUserIds, setSelectedUserIds] = useState([]);
  const [weightsByUserId, setWeightsByUserId] = useState({});
  const [analytics, setAnalytics] = useState([]);

  const selectedUsers = useMemo(() => {
    const selectedSet = new Set(selectedUserIds);
    return assignableUsers.filter((user) => selectedSet.has(user.userId));
  }, [assignableUsers, selectedUserIds]);

  const totalWeight = useMemo(
    () =>
      selectedUserIds.reduce(
        (sum, userId) => sum + (Number(weightsByUserId?.[userId]) || 0),
        0,
      ),
    [selectedUserIds, weightsByUserId],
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
      const nextUsers = Array.isArray(data?.assignableUsers) ? data.assignableUsers : [];
      const participantEntries = Array.isArray(nextConfig?.participants)
        ? nextConfig.participants
        : [];
      const nextSelectedIds = participantEntries
        .map((item) => normalizeText(item?.userId))
        .filter(Boolean);
      const nextWeights = {};
      participantEntries.forEach((item) => {
        const userId = normalizeText(item?.userId);
        if (!userId) {
          return;
        }
        nextWeights[userId] = Number(item?.weight) || 0;
      });

      setForm({
        method: nextConfig?.method || "weighted_round_robin",
        enabled: nextConfig?.enabled !== false,
        defaultAssigneeUserId: nextConfig?.defaultAssigneeUserId || "",
      });
      setAssignableUsers(nextUsers);
      setSelectedUserIds(nextSelectedIds);
      setWeightsByUserId(nextWeights);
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

  function toggleUser(userId, checked) {
    const nextSelected = checked
      ? Array.from(new Set([...selectedUserIds, userId]))
      : selectedUserIds.filter((id) => id !== userId);
    setSelectedUserIds(nextSelected);

    if (nextSelected.length === 0) {
      setWeightsByUserId({});
      setForm((previous) => ({ ...previous, defaultAssigneeUserId: "" }));
      return;
    }

    const nextWeights = buildEqualWeights(nextSelected);
    setWeightsByUserId(nextWeights);
    if (!nextSelected.includes(form.defaultAssigneeUserId)) {
      setForm((previous) => ({
        ...previous,
        defaultAssigneeUserId: nextSelected[0] || "",
      }));
    }
  }

  function handleWeightChange(userId, nextWeight) {
    const nextWeights = rebalanceAfterWeightChange(
      selectedUserIds,
      weightsByUserId,
      userId,
      nextWeight,
    );
    setWeightsByUserId(nextWeights);
  }

  function resetEqual() {
    if (selectedUserIds.length === 0) {
      return;
    }
    setWeightsByUserId(buildEqualWeights(selectedUserIds));
  }

  async function saveSettings() {
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const participants = selectedUserIds.map((userId) => ({
        userId,
        weight: Number(weightsByUserId?.[userId]) || 0,
      }));

      const response = await fetch("/api/admin/modules/form-submission-distribution", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method: "weighted_round_robin",
          enabled: form.enabled,
          defaultAssigneeUserId: form.defaultAssigneeUserId,
          participants,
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
          Configure Weighted Round Robin mapping for website form lead assignment.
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
              Weighted Round Robin
            </label>
            <p className="mt-1 text-xs text-slate-500">
              Distribute leads using custom percentage per selected user.
            </p>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      enabled: event.target.checked,
                    }))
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
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">User Mapping</h2>
              <button
                type="button"
                onClick={resetEqual}
                disabled={selectedUserIds.length === 0}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Reset Equal
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Eligible roles: Sales, Marketing Manager, Manager.
            </p>

            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {assignableUsers.map((user) => {
                const checked = selectedUserIds.includes(user.userId);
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
                  totalWeight === 100
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-amber-100 text-amber-700"
                }`}
              >
                Total: {totalWeight}%
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">Total weight must always equal 100%.</p>

            {selectedUsers.length === 0 ? (
              <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
                Select users from mapping to assign weights.
              </p>
            ) : (
              <div className="mt-4 space-y-4">
                {selectedUsers.map((user) => {
                  const weight = Number(weightsByUserId?.[user.userId]) || 0;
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
                        Phone
                      </th>
                      <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Leads
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {analytics.map((row, index) => (
                      <tr key={`${row.userId || row.name}-${index}`}>
                        <td className="px-3 py-2 text-slate-900">{row.name}</td>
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
            disabled={saving || (selectedUserIds.length > 0 && totalWeight !== 100)}
            className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Form Distribution"}
          </button>
        </div>
      )}
    </section>
  );
}
