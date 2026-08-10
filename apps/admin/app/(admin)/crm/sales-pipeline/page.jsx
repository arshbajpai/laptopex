"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import ClientTypeRequiredDialog from "@/components/admin/crm/ClientTypeRequiredDialog";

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
  return date.toLocaleDateString("en-IN");
}

export default function AdminCrmPipelinePage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [columns, setColumns] = useState({});
  const [statuses, setStatuses] = useState([]);
  const [statusMeta, setStatusMeta] = useState([]);
  const [draggingLeadId, setDraggingLeadId] = useState("");
  const [updatingLeadId, setUpdatingLeadId] = useState("");
  const [clientTypeOptions, setClientTypeOptions] = useState([]);
  // Dragging a card into Sales Qualified commits the same offline conversion
  // as saving the form, so it cannot be the cheap way around the question.
  const [clientTypeDialog, setClientTypeDialog] = useState({
    open: false,
    leadId: "",
    leadStatus: "",
    busy: false,
  });

  const statusLabelMap = useMemo(() => {
    const map = new Map();
    (Array.isArray(statusMeta) ? statusMeta : []).forEach((item) => {
      const key = normalizeText(item?.key).toLowerCase();
      if (!key) {
        return;
      }
      map.set(key, normalizeText(item?.label) || key.replaceAll("_", " "));
    });
    return map;
  }, [statusMeta]);

  const loadPipeline = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/crm/pipeline", {
        method: "GET",
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to load sales pipeline.");
        return;
      }

      setColumns(payload?.columns || {});
      setStatuses(Array.isArray(payload?.statuses) ? payload.statuses : []);
      setStatusMeta(Array.isArray(payload?.statusMeta) ? payload.statusMeta : []);
      setClientTypeOptions(Array.isArray(payload?.clientTypeOptions) ? payload.clientTypeOptions : []);
    } catch {
      setError("Failed to load sales pipeline.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPipeline();
  }, [loadPipeline]);

  function findLead(leadId) {
    return Object.values(columns || {})
      .flat()
      .find((item) => item?.id === leadId);
  }

  async function moveLeadToStatus(leadId, leadStatus, clientTypeOverride = "") {
    if (!leadId || !leadStatus) {
      return;
    }

    const lead = findLead(leadId);
    const effectiveClientType =
      normalizeText(clientTypeOverride).toLowerCase() || normalizeText(lead?.clientType).toLowerCase();
    // Website orders qualify server-side with no agent present, so exempt.
    const isOrderLead = normalizeText(lead?.source).toLowerCase() === "order";
    if (
      leadStatus === "sales_qualified" &&
      !isOrderLead &&
      (!effectiveClientType || effectiveClientType === "not_specified")
    ) {
      setError("");
      setClientTypeDialog({ open: true, leadId, leadStatus, busy: false });
      return;
    }

    setUpdatingLeadId(leadId);
    setError("");
    try {
      const response = await fetch("/api/admin/crm/pipeline", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          leadId,
          leadStatus,
          ...(effectiveClientType ? { clientType: effectiveClientType } : {}),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to move lead.");
        return;
      }
      await loadPipeline();
    } catch {
      setError("Failed to move lead.");
    } finally {
      setUpdatingLeadId("");
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Sales Pipeline</h1>
        <p className="mt-1 text-sm text-slate-600">
          Drag leads across stages to update progress from new lead to conversion.
        </p>
      </div>

      {error ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
      ) : null}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">Loading pipeline...</div>
      ) : (
        <div className="overflow-x-auto pb-2">
          <div className="flex min-w-[1100px] gap-4">
            {statuses.map((status) => {
              const items = Array.isArray(columns?.[status]) ? columns[status] : [];
              return (
                <div
                  key={status}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={async (event) => {
                    event.preventDefault();
                    const leadId = event.dataTransfer.getData("text/plain") || draggingLeadId;
                    await moveLeadToStatus(leadId, status);
                    setDraggingLeadId("");
                  }}
                  className="w-[300px] shrink-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
                >
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900">
                      {statusLabelMap.get(status) || status.replaceAll("_", " ")}
                    </h2>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                      {items.length}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {items.map((lead) => (
                      <article
                        key={lead.id}
                        draggable
                        onDragStart={(event) => {
                          event.dataTransfer.setData("text/plain", lead.id);
                          setDraggingLeadId(lead.id);
                        }}
                        className="cursor-move rounded-lg border border-slate-200 bg-slate-50 p-3"
                      >
                        <p className="text-sm font-semibold text-slate-900">{lead.name || "Anonymous"}</p>
                        <p className="text-xs text-slate-600">{lead.mobile || "-"}</p>
                        <p className="text-xs text-slate-500">{lead.assignedUserName || "Unassigned"}</p>
                        <p className="mt-1 text-xs text-slate-500">{lead.source || "-"}</p>
                        <p className="text-xs text-slate-500">Created: {formatDate(lead.createdAt)}</p>
                        {lead.nextFollowUpAt ? (
                          <p className="text-xs text-indigo-600">Follow-up: {formatDate(lead.nextFollowUpAt)}</p>
                        ) : null}

                        <div className="mt-2 flex items-center justify-between gap-2">
                          <Link
                            href={`/crm/leads/${lead.id}`}
                            className="rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-white"
                          >
                            Open
                          </Link>
                          <select
                            value={status}
                            onChange={(event) => moveLeadToStatus(lead.id, event.target.value)}
                            disabled={updatingLeadId === lead.id}
                            className="h-7 rounded-md border border-slate-300 px-2 text-xs"
                          >
                            {statuses.map((item) => (
                              <option key={item} value={item}>
                                {statusLabelMap.get(item) || item.replaceAll("_", " ")}
                              </option>
                            ))}
                          </select>
                        </div>
                      </article>
                    ))}

                    {items.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-4 text-center text-xs text-slate-500">
                        Drop leads here
                      </p>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <ClientTypeRequiredDialog
        open={clientTypeDialog.open}
        options={clientTypeOptions}
        busy={clientTypeDialog.busy}
        actionLabel="Save & Move to Qualified"
        onCancel={() =>
          setClientTypeDialog({ open: false, leadId: "", leadStatus: "", busy: false })
        }
        onConfirm={async (selectedKey) => {
          const chosen = normalizeText(selectedKey).toLowerCase();
          if (!chosen) {
            return;
          }
          const { leadId, leadStatus } = clientTypeDialog;
          setClientTypeDialog((previous) => ({ ...previous, busy: true }));
          await moveLeadToStatus(leadId, leadStatus, chosen);
          setClientTypeDialog({ open: false, leadId: "", leadStatus: "", busy: false });
        }}
      />
    </section>
  );
}
