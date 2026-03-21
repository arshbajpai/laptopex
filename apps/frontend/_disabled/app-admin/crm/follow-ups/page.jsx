"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

const VIEW_OPTIONS = [
  { value: "today", label: "Today Follow Ups" },
  { value: "overdue", label: "Overdue" },
  { value: "upcoming", label: "Upcoming" },
];

function normalizeText(value) {
  return String(value || "").trim();
}

function formatDate(value) {
  const text = normalizeText(value);
  if (!text) {
    return "-";
  }

  const date = new Date(text);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return date.toLocaleString("en-IN");
}

export default function AdminCrmFollowUpsPage() {
  const [view, setView] = useState("today");
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({ today: 0, overdue: 0, upcoming: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [completingId, setCompletingId] = useState("");

  const loadFollowUps = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/crm/follow-ups?view=${encodeURIComponent(view)}`, {
        method: "GET",
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to load follow-ups.");
        return;
      }
      setRows(Array.isArray(payload?.followUps) ? payload.followUps : []);
      setSummary(payload?.summary || { today: 0, overdue: 0, upcoming: 0 });
    } catch {
      setError("Failed to load follow-ups.");
    } finally {
      setLoading(false);
    }
  }, [view]);

  useEffect(() => {
    loadFollowUps();
  }, [loadFollowUps]);

  async function markCompleted(item) {
    if (!item?.leadId || !item?.followUpId) {
      return;
    }

    setCompletingId(item.followUpId);
    setError("");
    try {
      const response = await fetch(`/api/admin/crm/leads/${item.leadId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ completeFollowUpId: item.followUpId }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to update follow-up.");
        return;
      }
      await loadFollowUps();
    } catch {
      setError("Failed to update follow-up.");
    } finally {
      setCompletingId("");
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Follow Ups</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track today reminders, overdue follow-ups and upcoming schedules.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
          {VIEW_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setView(option.value)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                view === option.value
                  ? "bg-slate-900 text-white"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Today</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{summary.today || 0}</p>
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Overdue</p>
          <p className="mt-1 text-2xl font-bold text-rose-600">{summary.overdue || 0}</p>
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Upcoming</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{summary.upcoming || 0}</p>
        </article>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        {loading ? (
          <p className="text-sm text-slate-500">Loading follow-ups...</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-slate-500">No follow-ups found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Date</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Lead</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Type</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Assigned</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Note</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((item) => (
                  <tr key={item.followUpId}>
                    <td className="px-3 py-2 text-xs text-slate-600">{formatDate(item.nextFollowUpAt)}</td>
                    <td className="px-3 py-2">
                      <p className="font-semibold text-slate-900">{item.name || "Anonymous"}</p>
                      <p className="text-xs text-slate-600">{item.mobile || "-"}</p>
                      <p className="text-xs text-slate-500">{item.source || "-"}</p>
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-700">{item.followUpType || "call"}</td>
                    <td className="px-3 py-2 text-xs text-slate-700">{item.assignedUserName || "Unassigned"}</td>
                    <td className="px-3 py-2 text-xs text-slate-700">{item.note || "-"}</td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => markCompleted(item)}
                          disabled={completingId === item.followUpId}
                          className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                        >
                          {completingId === item.followUpId ? "Saving..." : "Complete"}
                        </button>
                        <Link
                          href={`/admin/crm/leads/${item.leadId}`}
                          className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                        >
                          View Lead
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
