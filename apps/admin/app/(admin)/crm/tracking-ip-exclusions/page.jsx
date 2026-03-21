"use client";

import { useCallback, useEffect, useState } from "react";

function normalizeText(value) {
  return String(value || "").trim();
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  return date.toLocaleString("en-IN");
}

function StatsCell({ row }) {
  const sessionDeleted = Number(row?.cleanupStats?.sessionDeleted) || 0;
  const eventDeleted = Number(row?.cleanupStats?.eventDeleted) || 0;
  const trackingEventDeleted = Number(row?.cleanupStats?.trackingEventDeleted) || 0;
  return (
    <div className="text-xs leading-5 text-slate-700">
      <p>Sessions: {sessionDeleted}</p>
      <p>Events: {eventDeleted}</p>
      <p>Queue Events: {trackingEventDeleted}</p>
    </div>
  );
}

export default function CrmTrackingIpExclusionsPage() {
  const [rows, setRows] = useState([]);
  const [currentIp, setCurrentIp] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [ipInput, setIpInput] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadRows = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/crm/tracking-ip-exclusions", {
        method: "GET",
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to load excluded IPs.");
        return;
      }
      setRows(Array.isArray(payload?.rows) ? payload.rows : []);
      setCurrentIp(normalizeText(payload?.currentIp));
    } catch {
      setError("Failed to load excluded IPs.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRows();
  }, [loadRows]);

  async function addIp(ipAddress, note = "") {
    setSubmitting(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/crm/tracking-ip-exclusions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ipAddress: normalizeText(ipAddress),
          note: normalizeText(note),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to exclude IP.");
        return;
      }
      setRows(Array.isArray(payload?.rows) ? payload.rows : []);
      setMessage(normalizeText(payload?.message) || "IP excluded successfully.");
      setIpInput("");
      setNoteInput("");
      await loadRows();
    } catch {
      setError("Failed to exclude IP.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id) {
    const safeId = normalizeText(id);
    if (!safeId || deletingId) {
      return;
    }
    const confirmed = window.confirm("Remove this IP from exclusion list?");
    if (!confirmed) {
      return;
    }

    setDeletingId(safeId);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/admin/crm/tracking-ip-exclusions/${encodeURIComponent(safeId)}`, {
        method: "DELETE",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to remove excluded IP.");
        return;
      }
      setMessage(normalizeText(payload?.message) || "IP removed successfully.");
      await loadRows();
    } catch {
      setError("Failed to remove excluded IP.");
    } finally {
      setDeletingId("");
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Tracking IP Exclusions</h1>
          <p className="mt-1 text-sm text-slate-600">
            Exclude internal team IPs from visitor analytics and remove existing tracked records.
          </p>
        </div>
        <button
          type="button"
          onClick={() => addIp("", "Skipped from dashboard")}
          disabled={submitting}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {submitting ? "Applying..." : "Skip My IP"}
        </button>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-xs text-slate-500">Current detected IP</p>
        <p className="mt-1 text-sm font-semibold text-slate-900">{currentIp || "-"}</p>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">Add Manual IP</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-[1.2fr_1fr_auto]">
          <input
            value={ipInput}
            onChange={(event) => setIpInput(event.target.value)}
            placeholder="IP address (e.g. 103.120.44.18)"
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
          />
          <input
            value={noteInput}
            onChange={(event) => setNoteInput(event.target.value)}
            placeholder="Note (optional)"
            className="h-10 rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
          />
          <button
            type="button"
            onClick={() => addIp(ipInput, noteInput)}
            disabled={submitting || !normalizeText(ipInput)}
            className="h-10 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            Add IP
          </button>
        </div>
      </section>

      {error ? <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p> : null}
      {message ? <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{message}</p> : null}

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Excluded IP List</h2>
          <p className="text-xs text-slate-500">{rows.length} entries</p>
        </div>

        {loading ? (
          <p className="mt-3 text-sm text-slate-600">Loading IP list...</p>
        ) : rows.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No excluded IPs yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">IP</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Added By</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Cleanup</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Last Cleanup</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="px-3 py-2 font-medium text-slate-900">{row.ipAddress || "-"}</td>
                    <td className="px-3 py-2 text-xs text-slate-700">
                      <p>{normalizeText(row?.addedBy?.name) || "-"}</p>
                      <p className="text-slate-500">{normalizeText(row?.addedBy?.email) || "-"}</p>
                    </td>
                    <td className="px-3 py-2">
                      <StatsCell row={row} />
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-600">{formatDate(row.lastCleanupAt)}</td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => handleDelete(row.id)}
                        disabled={deletingId === row.id}
                        className="rounded-md border border-rose-300 px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                      >
                        {deletingId === row.id ? "Removing..." : "Remove"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  );
}

