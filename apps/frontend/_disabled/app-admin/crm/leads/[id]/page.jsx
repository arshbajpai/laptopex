"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";

const FALLBACK_STATUS_OPTIONS = [
  { key: "new", label: "New Lead" },
  { key: "contacted", label: "Contacted" },
  { key: "interested", label: "Interested" },
  { key: "follow_up", label: "Follow Up" },
  { key: "negotiation", label: "Negotiation" },
  { key: "converted", label: "Converted" },
  { key: "not_interested", label: "Not Interested" },
  { key: "lost", label: "Lost" },
];

const FALLBACK_QUALITY_OPTIONS = [
  { key: "hot", label: "Hot Lead" },
  { key: "warm", label: "Warm Lead" },
  { key: "cold", label: "Cold Lead" },
  { key: "spam", label: "Spam" },
];

const FALLBACK_FOLLOW_UP_OPTIONS = [
  { value: "call", label: "Call" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "meeting", label: "Meeting" },
  { value: "demo", label: "Demo" },
  { value: "other", label: "Other" },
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

export default function AdminCrmLeadDetailPage() {
  const params = useParams();
  const leadId = normalizeText(params?.id);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [lead, setLead] = useState(null);
  const [behavior, setBehavior] = useState(null);
  const [options, setOptions] = useState({
    assignableUsers: [],
    statuses: FALLBACK_STATUS_OPTIONS,
    qualities: FALLBACK_QUALITY_OPTIONS,
    defaults: { status: "new", quality: "warm" },
    followUpTypes: FALLBACK_FOLLOW_UP_OPTIONS.map((item) => item.value),
  });
  const [form, setForm] = useState({
    leadStatus: "new",
    leadQuality: "warm",
    assignedUserId: "",
    requirement: "",
    notes: "",
    orderNumber: "",
    orderValue: "",
    productSold: "",
    timelineNote: "",
  });
  const [followUpForm, setFollowUpForm] = useState({
    followUpType: "call",
    nextFollowUpAt: "",
    note: "",
  });

  const loadLead = useCallback(async () => {
    if (!leadId) {
      return;
    }

    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/crm/leads/${leadId}`, {
        method: "GET",
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to load lead.");
        return;
      }

      const leadPayload = payload?.lead || null;
      const nextOptions = payload?.options || { assignableUsers: [] };
      const statusCandidates = Array.isArray(nextOptions?.statuses) ? nextOptions.statuses : [];
      const qualityCandidates = Array.isArray(nextOptions?.qualities) ? nextOptions.qualities : [];
      const defaultStatus =
        normalizeText(nextOptions?.defaults?.status) ||
        normalizeText(statusCandidates[0]?.key) ||
        "new";
      const defaultQuality =
        normalizeText(nextOptions?.defaults?.quality) ||
        normalizeText(qualityCandidates[0]?.key) ||
        "warm";

      setLead(leadPayload);
      setBehavior(payload?.visitorBehavior || null);
      setOptions(nextOptions);
      setForm({
        leadStatus: leadPayload?.leadStatus || defaultStatus,
        leadQuality: leadPayload?.leadQuality || defaultQuality,
        assignedUserId: leadPayload?.assignedUser?.id || "",
        requirement: leadPayload?.requirement || "",
        notes: leadPayload?.notes || "",
        orderNumber: leadPayload?.conversion?.orderNumber || "",
        orderValue:
          leadPayload?.conversion?.orderValue || leadPayload?.conversion?.orderValue === 0
            ? String(leadPayload.conversion.orderValue)
            : "",
        productSold: leadPayload?.productSold || "",
        timelineNote: "",
      });
    } catch {
      setError("Failed to load lead.");
    } finally {
      setLoading(false);
    }
  }, [leadId]);

  useEffect(() => {
    loadLead();
  }, [loadLead]);

  const pendingFollowUps = useMemo(
    () =>
      (Array.isArray(lead?.followUps) ? lead.followUps : []).filter((item) => item.status === "pending"),
    [lead?.followUps],
  );

  const statusOptions = useMemo(() => {
    const raw = Array.isArray(options?.statuses) ? options.statuses : [];
    if (raw.length === 0) {
      return FALLBACK_STATUS_OPTIONS;
    }
    return raw
      .map((item) => ({
        key: normalizeText(item?.key),
        label: normalizeText(item?.label) || normalizeText(item?.key),
      }))
      .filter((item) => item.key);
  }, [options?.statuses]);

  const qualityOptions = useMemo(() => {
    const raw = Array.isArray(options?.qualities) ? options.qualities : [];
    if (raw.length === 0) {
      return FALLBACK_QUALITY_OPTIONS;
    }
    return raw
      .map((item) => ({
        key: normalizeText(item?.key),
        label: normalizeText(item?.label) || normalizeText(item?.key),
      }))
      .filter((item) => item.key);
  }, [options?.qualities]);

  const followUpOptions = useMemo(() => {
    const raw = Array.isArray(options?.followUpTypes) ? options.followUpTypes : [];
    if (raw.length === 0) {
      return FALLBACK_FOLLOW_UP_OPTIONS;
    }
    return raw
      .map((value) => {
        const key = normalizeText(value).toLowerCase();
        return {
          value: key,
          label: key ? key.replaceAll("_", " ").replace(/\b\w/g, (char) => char.toUpperCase()) : "",
        };
      })
      .filter((item) => item.value);
  }, [options?.followUpTypes]);

  useEffect(() => {
    const defaultStatus = normalizeText(options?.defaults?.status) || statusOptions[0]?.key || "new";
    const defaultQuality = normalizeText(options?.defaults?.quality) || qualityOptions[0]?.key || "warm";
    const defaultFollowUpType = followUpOptions[0]?.value || "call";

    setForm((previous) => ({
      ...previous,
      leadStatus: statusOptions.some((item) => item.key === previous.leadStatus)
        ? previous.leadStatus
        : defaultStatus,
      leadQuality: qualityOptions.some((item) => item.key === previous.leadQuality)
        ? previous.leadQuality
        : defaultQuality,
    }));

    setFollowUpForm((previous) => ({
      ...previous,
      followUpType: followUpOptions.some((item) => item.value === previous.followUpType)
        ? previous.followUpType
        : defaultFollowUpType,
    }));
  }, [followUpOptions, options?.defaults?.quality, options?.defaults?.status, qualityOptions, statusOptions]);

  async function saveLead(event) {
    event?.preventDefault?.();
    if (!leadId) {
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/api/admin/crm/leads/${leadId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          leadStatus: form.leadStatus,
          leadQuality: form.leadQuality,
          assignedUserId: form.assignedUserId,
          requirement: form.requirement,
          notes: form.notes,
          orderNumber: form.orderNumber,
          orderValue: Number(form.orderValue) || 0,
          productSold: form.productSold,
          timelineNote: form.timelineNote,
        }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to update lead.");
        return;
      }

      setMessage("Lead updated successfully.");
      setForm((previous) => ({ ...previous, timelineNote: "" }));
      await loadLead();
    } catch {
      setError("Failed to update lead.");
    } finally {
      setSaving(false);
    }
  }

  async function scheduleFollowUp(event) {
    event.preventDefault();
    if (!leadId) {
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/api/admin/crm/leads/${leadId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          followUp: {
            followUpType: followUpForm.followUpType,
            nextFollowUpAt: followUpForm.nextFollowUpAt,
            note: followUpForm.note,
          },
        }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to schedule follow-up.");
        return;
      }

      setMessage("Follow-up scheduled successfully.");
      setFollowUpForm({
        followUpType: followUpOptions[0]?.value || "call",
        nextFollowUpAt: "",
        note: "",
      });
      await loadLead();
    } catch {
      setError("Failed to schedule follow-up.");
    } finally {
      setSaving(false);
    }
  }

  async function completeFollowUp(followUpId) {
    if (!leadId || !followUpId) {
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/api/admin/crm/leads/${leadId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ completeFollowUpId: followUpId }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to complete follow-up.");
        return;
      }

      setMessage("Follow-up completed.");
      await loadLead();
    } catch {
      setError("Failed to complete follow-up.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600 shadow-sm">
        Loading lead details...
      </section>
    );
  }

  if (!lead) {
    return (
      <section className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
        {error || "Lead not found."}
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Lead Details</h1>
        <p className="mt-1 text-sm text-slate-600">Manage lead profile, follow-ups and conversion updates.</p>
      </div>

      {error ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
      ) : null}
      {message ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{message}</p>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-3">
        <form onSubmit={saveLead} className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-2">
          <h2 className="text-sm font-semibold text-slate-900">Lead Information</h2>

          <div className="grid gap-3 sm:grid-cols-2">
            <input type="text" value={lead.name || ""} readOnly className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm" />
            <input type="text" value={lead.mobile || ""} readOnly className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm" />
            <input type="text" value={lead.email || ""} readOnly className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm" />
            <input type="text" value={lead.location?.city || ""} readOnly className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm" />
            <input type="text" value={lead.rfid || ""} readOnly className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm" />
            <input type="text" value={lead.attribution?.utmCampaign || ""} readOnly className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm" />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <select
              value={form.leadStatus}
              onChange={(event) => setForm((previous) => ({ ...previous, leadStatus: event.target.value }))}
              className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
            >
              {statusOptions.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </select>
            <select
              value={form.leadQuality}
              onChange={(event) => setForm((previous) => ({ ...previous, leadQuality: event.target.value }))}
              className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
            >
              {qualityOptions.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </select>
            <select
              value={form.assignedUserId}
              onChange={(event) => setForm((previous) => ({ ...previous, assignedUserId: event.target.value }))}
              className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
            >
              <option value="">Unassigned</option>
              {(Array.isArray(options.assignableUsers) ? options.assignableUsers : []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={form.productSold}
              onChange={(event) => setForm((previous) => ({ ...previous, productSold: event.target.value }))}
              placeholder="Product Sold"
              className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
            />
            <input
              type="text"
              value={form.orderNumber}
              onChange={(event) => setForm((previous) => ({ ...previous, orderNumber: event.target.value }))}
              placeholder="Order Number"
              className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
            />
            <input
              type="number"
              value={form.orderValue}
              onChange={(event) => setForm((previous) => ({ ...previous, orderValue: event.target.value }))}
              placeholder="Order Value"
              min="0"
              className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>

          <textarea
            rows={3}
            value={form.requirement}
            onChange={(event) => setForm((previous) => ({ ...previous, requirement: event.target.value }))}
            placeholder="Requirement"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <textarea
            rows={3}
            value={form.notes}
            onChange={(event) => setForm((previous) => ({ ...previous, notes: event.target.value }))}
            placeholder="Notes"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <textarea
            rows={2}
            value={form.timelineNote}
            onChange={(event) => setForm((previous) => ({ ...previous, timelineNote: event.target.value }))}
            placeholder="Add timeline note"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />

          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </form>

        <section className="space-y-4">
          <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">Visitor Behaviour</h2>
            <div className="mt-3 space-y-2 text-sm text-slate-700">
              <p>Pages Visited: {behavior?.pagesVisited?.length || 0}</p>
              <p>Products Viewed: {behavior?.productsViewed?.length || 0}</p>
              <p>Total Page Views: {behavior?.totalPageViews || 0}</p>
              <p>Time on Website: {Math.round((Number(behavior?.totalTimeMs) || 0) / 1000)} sec</p>
            </div>
          </article>

          <form onSubmit={scheduleFollowUp} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">Schedule Follow Up</h2>
            <div className="mt-3 space-y-2">
              <select
                value={followUpForm.followUpType}
                onChange={(event) =>
                  setFollowUpForm((previous) => ({ ...previous, followUpType: event.target.value }))
                }
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              >
                {followUpOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <input
                type="datetime-local"
                value={followUpForm.nextFollowUpAt}
                onChange={(event) =>
                  setFollowUpForm((previous) => ({ ...previous, nextFollowUpAt: event.target.value }))
                }
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                required
              />
              <textarea
                rows={2}
                value={followUpForm.note}
                onChange={(event) => setFollowUpForm((previous) => ({ ...previous, note: event.target.value }))}
                placeholder="Follow-up note"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
              >
                Schedule
              </button>
            </div>
          </form>
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Pending Follow Ups</h2>
          {pendingFollowUps.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No pending follow-ups.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {pendingFollowUps.map((item) => (
                <article key={item.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
                  <p className="font-semibold text-slate-900">{item.followUpType || "call"}</p>
                  <p className="text-xs text-slate-600">{formatDate(item.nextFollowUpAt)}</p>
                  <p className="mt-1 text-xs text-slate-700">{item.note || "-"}</p>
                  <button
                    type="button"
                    onClick={() => completeFollowUp(item.id)}
                    disabled={saving}
                    className="mt-2 rounded-md bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    Complete
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Timeline</h2>
          {Array.isArray(lead.timeline) && lead.timeline.length > 0 ? (
            <div className="mt-3 max-h-[440px] space-y-2 overflow-y-auto pr-1">
              {lead.timeline.map((item, index) => (
                <article key={`${item.createdAt}-${index}`} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
                  <p className="font-semibold text-slate-900">{item.title || item.actionType || "Activity"}</p>
                  <p className="mt-0.5 text-xs text-slate-600">{formatDate(item.createdAt)}</p>
                  <p className="mt-1 text-xs text-slate-700">{item.description || "-"}</p>
                </article>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-500">No timeline entries yet.</p>
          )}
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Pages Visited</h2>
          {Array.isArray(behavior?.pagesVisited) && behavior.pagesVisited.length > 0 ? (
            <div className="mt-3 space-y-2 text-sm">
              {behavior.pagesVisited.map((item) => (
                <div key={`${item.path}-${item.lastViewedAt}`} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <p className="font-medium text-slate-800">{item.path || "-"}</p>
                  <p className="text-xs text-slate-600">Views: {item.count}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-500">No page activity captured.</p>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Products Viewed</h2>
          {Array.isArray(behavior?.productsViewed) && behavior.productsViewed.length > 0 ? (
            <div className="mt-3 space-y-2 text-sm">
              {behavior.productsViewed.map((item) => (
                <div key={`${item.path}-${item.lastViewedAt}`} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <p className="font-medium text-slate-800">{item.path || "-"}</p>
                  <p className="text-xs text-slate-600">Views: {item.count}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-500">No product view activity captured.</p>
          )}
        </section>
      </div>
    </section>
  );
}
