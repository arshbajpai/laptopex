"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import SlotCard from "@/components/admin/inventory/SlotCard";
import QcChecklist, { buildQcDraft } from "@/components/admin/inventory/QcChecklist";
import UnitNotes from "@/components/admin/inventory/UnitNotes";
import {
  Alert,
  CollapsibleCard,
  EmptyRow,
  Field,
  StatusPill,
  inputClass,
} from "@/components/admin/inventory/InventoryUi";
import { INVENTORY_ITEM_STATUSES, INVENTORY_SLOT_GROUPS, INVENTORY_STATUS_LABELS } from "@/utils/inventoryConstants";
import { formatDateTime, formatMoney, toDateInputValue } from "@/utils/inventoryFormat";

function CostRow({ label, value, tone = "", hint }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <div>
        <span className={`text-sm ${tone || "text-slate-600"}`}>{label}</span>
        {hint ? <div className="text-[11px] text-slate-400">{hint}</div> : null}
      </div>
      <span className={`text-sm font-semibold ${tone || "text-slate-900"}`}>{value}</span>
    </div>
  );
}

export default function InventoryItemDetailPage() {
  const params = useParams();
  const router = useRouter();
  const itemId = String(params?.id || "");

  const [loading, setLoading] = useState(true);
  const [savingGeneral, setSavingGeneral] = useState(false);
  const [savingExpense, setSavingExpense] = useState(false);
  const [slotBusy, setSlotBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [item, setItem] = useState(null);
  const [activities, setActivities] = useState([]);
  const [costEntries, setCostEntries] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [laptopModels, setLaptopModels] = useState([]);
  const [parts, setParts] = useState([]);
  const [expenseTypes, setExpenseTypes] = useState([]);
  const [locations, setLocations] = useState([]);
  const [partStock, setPartStock] = useState([]);
  const [generalForm, setGeneralForm] = useState(null);
  const [expenseForm, setExpenseForm] = useState({ expenseTypeId: "", amount: "", note: "" });

  const [qcPoints, setQcPoints] = useState([]);
  const [qcSummary, setQcSummary] = useState(null);
  const [qcDraft, setQcDraft] = useState({});
  const [savingQc, setSavingQc] = useState(false);

  const [notes, setNotes] = useState([]);
  const [savingNote, setSavingNote] = useState(false);
  const [mentionableUsers, setMentionableUsers] = useState([]);

  const [assignableUsers, setAssignableUsers] = useState([]);
  const [permissions, setPermissions] = useState({
    isSuperAdmin: false,
    canViewCosts: false,
    canEditComponents: false,
    canEditUnit: false,
    canDeleteUnit: false,
    canAssign: false,
  });
  const [assigneeId, setAssigneeId] = useState("");
  const [savingAssign, setSavingAssign] = useState(false);

  const loadPage = useCallback(async () => {
    if (!itemId) {
      return;
    }
    setLoading(true);
    try {
      const response = await fetch(`/api/admin/inventory/items/${itemId}`, {
        method: "GET",
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to load inventory unit.");
        return;
      }

      const currentItem = payload?.item || null;
      const activeOnly = (list) => (Array.isArray(list) ? list.filter((row) => row.isActive) : []);

      setItem(currentItem);
      setActivities(Array.isArray(payload?.activities) ? payload.activities : []);
      setCostEntries(Array.isArray(payload?.costEntries) ? payload.costEntries : []);
      setVendors(activeOnly(payload?.vendors));
      setLaptopModels(activeOnly(payload?.laptopModels));
      setParts(activeOnly(payload?.parts));
      setExpenseTypes(activeOnly(payload?.expenseTypes));
      setLocations(activeOnly(payload?.locations));
      setPartStock(Array.isArray(payload?.partStock) ? payload.partStock : []);

      const activeQcPoints = activeOnly(payload?.qcPoints);
      setQcPoints(activeQcPoints);
      setQcSummary(payload?.qcSummary || null);
      setQcDraft(buildQcDraft(activeQcPoints, currentItem?.qcResults));

      setNotes(Array.isArray(payload?.notes) ? payload.notes : []);
      setMentionableUsers(Array.isArray(payload?.mentionableUsers) ? payload.mentionableUsers : []);
      setAssignableUsers(Array.isArray(payload?.assignableUsers) ? payload.assignableUsers : []);
      setPermissions(
        payload?.permissions || {
          isSuperAdmin: false,
          canViewCosts: false,
          canEditComponents: false,
          canEditUnit: false,
          canDeleteUnit: false,
          canAssign: false,
        },
      );
      setAssigneeId(currentItem?.assignedTo?.userId || "");

      if (currentItem) {
        setGeneralForm({
          laptopModelId: currentItem.laptopModelId || "",
          vendorId: currentItem.vendorId || "",
          locationId: currentItem.locationId || "",
          purchaseDate: toDateInputValue(currentItem.purchaseDate),
          buyingPrice: String(currentItem.buyingPrice ?? ""),
          carryingPrice: String(currentItem.carryingPrice ?? ""),
          suggestedSellPrice: String(currentItem.suggestedSellPrice ?? ""),
          status: currentItem.status || "intake",
          notes: currentItem.notes || "",
        });
      }
    } catch {
      setError("Failed to load inventory unit.");
    } finally {
      setLoading(false);
    }
  }, [itemId]);

  useEffect(() => {
    void loadPage();
  }, [loadPage]);

  const isSold = item?.status === "sold";

  const activeCostEntries = useMemo(
    () => costEntries.filter((entry) => !entry.isReverted),
    [costEntries],
  );

  async function handleSaveGeneral() {
    if (!generalForm) {
      return;
    }
    setSavingGeneral(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch(`/api/admin/inventory/items/${itemId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(generalForm),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to update inventory unit.");
        return;
      }
      setSuccessMessage(payload?.message || "Inventory unit updated successfully.");
      await loadPage();
    } catch {
      setError("Failed to update inventory unit.");
    } finally {
      setSavingGeneral(false);
    }
  }

  async function handleSlotAction(slotKey, payload) {
    setSlotBusy(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch(`/api/admin/inventory/items/${itemId}/parts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slotKey, ...payload }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result?.success) {
        setError(result?.message || "Failed to update the slot.");
        return false;
      }
      setSuccessMessage(result?.message || "Slot updated successfully.");
      await loadPage();
      return true;
    } catch {
      setError("Failed to update the slot.");
      return false;
    } finally {
      setSlotBusy(false);
    }
  }

  async function handleSaveQc() {
    setSavingQc(true);
    setError("");
    setSuccessMessage("");
    try {
      const results = qcPoints.map((point) => ({
        qcPointId: point.id,
        result: qcDraft[point.id]?.result || "pending",
        value: qcDraft[point.id]?.value || "",
        remark: qcDraft[point.id]?.remark || "",
      }));

      const response = await fetch(`/api/admin/inventory/items/${itemId}/qc`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ results }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to save the quality checks.");
        return;
      }
      setSuccessMessage(payload?.message || "Quality checks saved.");
      await loadPage();
    } catch {
      setError("Failed to save the quality checks.");
    } finally {
      setSavingQc(false);
    }
  }

  async function handleAssign(nextUserId) {
    setSavingAssign(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch(`/api/admin/inventory/items/${itemId}/assign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: nextUserId }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to update the assignment.");
        return;
      }
      setSuccessMessage(payload?.message || "Assignment updated.");
      await loadPage();
    } catch {
      setError("Failed to update the assignment.");
    } finally {
      setSavingAssign(false);
    }
  }

  async function handleAddNote({ body, mentionUserIds }) {
    setSavingNote(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/inventory/items/${itemId}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body, mentionUserIds }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to add the note.");
        return false;
      }
      await loadPage();
      return true;
    } catch {
      setError("Failed to add the note.");
      return false;
    } finally {
      setSavingNote(false);
    }
  }

  async function handleToggleNoteResolved(note) {
    setError("");
    try {
      const response = await fetch(`/api/admin/inventory/items/${itemId}/notes`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ noteId: note.id, isResolved: !note.isResolved }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to update the note.");
        return;
      }
      setNotes((previous) =>
        previous.map((row) => (row.id === note.id ? payload.note || row : row)),
      );
    } catch {
      setError("Failed to update the note.");
    }
  }

  async function handleAddExpense() {
    setSavingExpense(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch(`/api/admin/inventory/items/${itemId}/expenses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(expenseForm),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to add expense.");
        return;
      }
      setExpenseForm({ expenseTypeId: "", amount: "", note: "" });
      setSuccessMessage(payload?.message || "Expense added successfully.");
      await loadPage();
    } catch {
      setError("Failed to add expense.");
    } finally {
      setSavingExpense(false);
    }
  }

  async function handleRevertEntry(entryId) {
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch(
        `/api/admin/inventory/items/${itemId}/expenses?entryId=${encodeURIComponent(entryId)}`,
        { method: "DELETE" },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to revert the entry.");
        return;
      }
      setSuccessMessage(payload?.message || "Entry reverted successfully.");
      await loadPage();
    } catch {
      setError("Failed to revert the entry.");
    }
  }

  async function handleDeleteUnit() {
    if (!window.confirm(`Delete ${item?.serialNumber}? Components fitted from stock go back to stock.`)) {
      return;
    }
    setDeleting(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/inventory/items/${itemId}`, { method: "DELETE" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to delete the unit.");
        return;
      }
      router.push("/inventory/items");
    } catch {
      setError("Failed to delete the unit.");
    } finally {
      setDeleting(false);
    }
  }

  if (!itemId) {
    return (
      <Alert tone="error">Inventory unit id is missing.</Alert>
    );
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <Link href="/inventory/items" className="text-sm font-medium text-slate-600 underline">
            &larr; Back to Laptops Inventory
          </Link>
          <h1 className="mt-2 text-2xl font-semibold text-slate-900">
            {loading && !item ? "Loading..." : item?.serialNumber || "Inventory Unit"}
          </h1>
          {item ? (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-600">
              <span>{item.laptopModelName || "No model"}</span>
              <span className="text-slate-300">|</span>
              <span>{item.vendorName || "Internal"}</span>
              <span className="text-slate-300">|</span>
              <span className={item.locationName ? "" : "text-slate-400"}>
                {item.locationName || "No location set"}
              </span>
              <StatusPill status={item.status} label={item.statusLabel} />
              <span
                className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${
                  item.qcStatus === "passed"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : item.qcStatus === "failed"
                      ? "border-rose-200 bg-rose-50 text-rose-800"
                      : item.qcStatus === "in_progress"
                        ? "border-amber-200 bg-amber-50 text-amber-800"
                        : "border-slate-200 bg-slate-50 text-slate-600"
                }`}
              >
                {item.qcStatusLabel}
              </span>
            </div>
          ) : null}
        </div>
        {item && permissions.canDeleteUnit ? (
          <button
            type="button"
            onClick={handleDeleteUnit}
            disabled={deleting || isSold}
            title={isSold ? "A sold unit cannot be deleted" : ""}
            className="rounded-lg border border-rose-300 px-4 py-2 text-sm font-semibold text-rose-700 disabled:opacity-50"
          >
            {deleting ? "Deleting..." : "Delete Unit"}
          </button>
        ) : null}
      </div>

      <Alert tone="error" onDismiss={() => setError("")}>
        {error}
      </Alert>
      <Alert tone="success" onDismiss={() => setSuccessMessage("")}>
        {successMessage}
      </Alert>
      {isSold ? (
        <Alert tone="info">
          This unit is marked as sold. Components and expenses are locked; change the status back to edit it.
        </Alert>
      ) : null}

      {item ? (
        <>
          {/* Assignment stays open at all times - who is holding the machine is the
              first thing anyone opening this page needs to see. */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3 shadow-sm">
            <div>
              <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Assigned to</div>
              <div className="mt-0.5 text-sm font-semibold text-slate-900">
                {item.assignedTo?.name || "Not assigned"}
              </div>
              {item.assignedTo?.assignedAt ? (
                <div className="mt-0.5 text-[11px] text-slate-400">
                  by {item.assignedTo.assignedBy?.name || "admin"} &middot;{" "}
                  {formatDateTime(item.assignedTo.assignedAt)}
                </div>
              ) : (
                <div className="mt-0.5 text-[11px] text-slate-400">
                  Operation team members can be given this unit to work on.
                </div>
              )}
            </div>

            {permissions.canAssign ? (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={assigneeId}
                  onChange={(event) => setAssigneeId(event.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Select operation team member</option>
                  {assignableUsers.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.name} {person.roleName ? `(${person.roleName})` : ""}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => handleAssign(assigneeId)}
                  disabled={savingAssign || !assigneeId || assigneeId === item.assignedTo?.userId}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {savingAssign ? "Saving..." : "Assign"}
                </button>
                {item.assignedTo?.userId ? (
                  <button
                    type="button"
                    onClick={() => handleAssign("")}
                    disabled={savingAssign}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"
                  >
                    Unassign
                  </button>
                ) : null}
                {assignableUsers.length === 0 ? (
                  <span className="text-xs text-amber-700">No active operation users found.</span>
                ) : null}
              </div>
            ) : (
              <span className="text-xs text-slate-500">Only Super Admin can change the assignment.</span>
            )}
          </div>

          {/* Two cards per row. `items-start` keeps a collapsed card from being
              stretched to match an expanded one beside it. */}
          <section className="grid items-start gap-5 xl:grid-cols-[1fr_1.4fr]">
          <CollapsibleCard
            title="Cost Breakdown"
            description="What this unit has cost so far."
            locked={!permissions.canViewCosts}
            lockedNote="Cost figures are visible to Super Admin only."
          >
            <div className="divide-y divide-slate-100">
                <CostRow label="Buying price" value={formatMoney(item.buyingPrice)} />
                <CostRow label="Carrying price" value={formatMoney(item.carryingPrice)} />
                <CostRow
                  label="External parts"
                  value={formatMoney(item.partsCost)}
                  hint="Components fitted from parts stock"
                />
                <CostRow label="Refurb expenses" value={formatMoney(item.totalExpense)} />
                {item.recoveredValue > 0 ? (
                  <CostRow
                    label="Less: parts recovered"
                    value={`- ${formatMoney(item.recoveredValue)}`}
                    tone="text-emerald-700"
                    hint="Value moved out of this unit into parts stock"
                  />
                ) : null}
              </div>
              <div className="mt-3 flex items-baseline justify-between rounded-xl bg-slate-900 px-4 py-3 text-white">
                <span className="text-sm font-medium">Final cost</span>
                <span className="text-xl font-semibold">{formatMoney(item.finalCost)}</span>
              </div>

              <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                <div className="rounded-lg bg-slate-50 px-3 py-2">
                  <div className="text-slate-500">Target sell price</div>
                  <div className="mt-0.5 text-sm font-semibold text-slate-900">
                    {formatMoney(item.suggestedSellPrice)}
                  </div>
                </div>
                <div className="rounded-lg bg-emerald-50 px-3 py-2">
                  <div className="text-emerald-700">Margin at target</div>
                  <div className="mt-0.5 text-sm font-semibold text-emerald-900">
                    {formatMoney(item.margin)}
                  </div>
                </div>
              </div>
          </CollapsibleCard>

          <CollapsibleCard
            title="Components"
            description={
              permissions.canEditComponents
                ? "What is physically inside this laptop right now. Install pulls from parts stock and adds cost; remove sends it back and takes the cost away."
                : "What is physically inside this laptop right now. Only Super Admin can install or remove components."
            }
            summary={
              item.slotSummary
                ? `RAM ${item.slotSummary.ram?.text || "-"} · Storage ${item.slotSummary.storage?.text || "-"}`
                : ""
            }
          >
            <div className="grid gap-4 md:grid-cols-3">
              {INVENTORY_SLOT_GROUPS.map((group) => (
                <div key={group.key} className="space-y-3">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {group.label}
                  </div>
                  {group.slotKeys.map((slotKey) => (
                    <SlotCard
                      key={slotKey}
                      slot={item.slots[slotKey]}
                      partStock={partStock}
                      parts={parts}
                      busy={slotBusy || isSold}
                      readOnly={!permissions.canEditComponents}
                      showCost={permissions.canViewCosts}
                      onAction={(payload) => handleSlotAction(slotKey, payload)}
                    />
                  ))}
                </div>
              ))}
            </div>
          </CollapsibleCard>
          </section>

          <section className="grid items-start gap-5 xl:grid-cols-2">
          <CollapsibleCard
            title="Quality & Testing"
            description="Work through the checks for this machine. Mandatory checks must be done and clear before it can be marked Ready for Sale."
            summary={
              qcSummary
                ? `${qcSummary.qcStatusLabel} · ${qcSummary.mandatoryDone}/${qcSummary.mandatoryTotal} mandatory done`
                : ""
            }
          >
            <QcChecklist
              qcPoints={qcPoints}
              qcResults={item.qcResults}
              qcSummary={qcSummary}
              draft={qcDraft}
              onDraftChange={(pointId, next) =>
                setQcDraft((previous) => ({ ...previous, [pointId]: next }))
              }
              onSave={handleSaveQc}
              saving={savingQc}
              disabled={isSold}
            />
          </CollapsibleCard>

          <CollapsibleCard
            title="Notes"
            description="Flag anything about this unit to the team. Type @ to mention someone."
            summary={`${notes.filter((note) => !note.isResolved).length} open note(s)`}
          >
            <UnitNotes
              notes={notes}
              people={mentionableUsers}
              saving={savingNote}
              onSubmit={handleAddNote}
              onToggleResolve={handleToggleNoteResolved}
            />
          </CollapsibleCard>
          </section>

          <section className="grid items-start gap-5 xl:grid-cols-2">
          <CollapsibleCard
            title="Unit Details"
            description="Model, vendor, purchase date, pricing and status."
            locked={!permissions.canEditUnit}
            lockedNote="Unit details are visible to Super Admin only."
            actions={
              <button
                type="button"
                onClick={handleSaveGeneral}
                disabled={savingGeneral || !generalForm}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {savingGeneral ? "Saving..." : "Save Changes"}
              </button>
            }
          >
              {generalForm ? (
                <div className="grid gap-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Laptop model">
                      <select
                        value={generalForm.laptopModelId}
                        onChange={(event) =>
                          setGeneralForm((prev) => ({ ...prev, laptopModelId: event.target.value }))
                        }
                        className={inputClass}
                      >
                        <option value="">Select model</option>
                        {laptopModels.map((row) => (
                          <option key={row.id} value={row.id}>
                            {row.label}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Vendor">
                      <select
                        value={generalForm.vendorId}
                        onChange={(event) =>
                          setGeneralForm((prev) => ({ ...prev, vendorId: event.target.value }))
                        }
                        className={inputClass}
                      >
                        <option value="">No vendor / internal</option>
                        {vendors.map((row) => (
                          <option key={row.id} value={row.id}>
                            {row.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Location" hint="Where this unit physically is right now">
                      <select
                        value={generalForm.locationId}
                        onChange={(event) =>
                          setGeneralForm((prev) => ({ ...prev, locationId: event.target.value }))
                        }
                        className={inputClass}
                      >
                        <option value="">No location set</option>
                        {locations.map((row) => (
                          <option key={row.id} value={row.id}>
                            {row.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Purchase date">
                      <input
                        type="date"
                        value={generalForm.purchaseDate}
                        onChange={(event) =>
                          setGeneralForm((prev) => ({ ...prev, purchaseDate: event.target.value }))
                        }
                        className={inputClass}
                      />
                    </Field>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field
                      label="Status"
                      hint={
                        qcSummary && !qcSummary.canMarkReady
                          ? `Ready for Sale is blocked by ${qcSummary.blocking.length} mandatory check(s)`
                          : ""
                      }
                    >
                      <select
                        value={generalForm.status}
                        onChange={(event) =>
                          setGeneralForm((prev) => ({ ...prev, status: event.target.value }))
                        }
                        className={inputClass}
                      >
                        {INVENTORY_ITEM_STATUSES.map((status) => (
                          <option
                            key={status}
                            value={status}
                            disabled={
                              status === "ready" &&
                              item.status !== "ready" &&
                              qcSummary &&
                              !qcSummary.canMarkReady
                            }
                          >
                            {INVENTORY_STATUS_LABELS[status] || status}
                            {status === "ready" && qcSummary && !qcSummary.canMarkReady
                              ? " - QC pending"
                              : ""}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  {permissions.canViewCosts ? (
                    <div className="grid gap-3 sm:grid-cols-3">
                      <Field label="Buying price">
                        <input
                          type="number"
                          min="0"
                          value={generalForm.buyingPrice}
                          onChange={(event) =>
                            setGeneralForm((prev) => ({ ...prev, buyingPrice: event.target.value }))
                          }
                          className={inputClass}
                        />
                      </Field>
                      <Field label="Carrying price">
                        <input
                          type="number"
                          min="0"
                          value={generalForm.carryingPrice}
                          onChange={(event) =>
                            setGeneralForm((prev) => ({ ...prev, carryingPrice: event.target.value }))
                          }
                          className={inputClass}
                        />
                      </Field>
                      <Field label="Target sell price">
                        <input
                          type="number"
                          min="0"
                          value={generalForm.suggestedSellPrice}
                          onChange={(event) =>
                            setGeneralForm((prev) => ({
                              ...prev,
                              suggestedSellPrice: event.target.value,
                            }))
                          }
                          className={inputClass}
                        />
                      </Field>
                    </div>
                  ) : null}

                  <Field label="Notes">
                    <textarea
                      rows={2}
                      value={generalForm.notes}
                      onChange={(event) => setGeneralForm((prev) => ({ ...prev, notes: event.target.value }))}
                      className={inputClass}
                    />
                  </Field>
                </div>
              ) : null}
          </CollapsibleCard>

          <CollapsibleCard
            title="Cost Ledger (Expenses)"
            description="Every charge and recovery on this unit. Reverting an expense removes it from the cost and keeps the record."
            locked={!permissions.canViewCosts}
            lockedNote="Cost figures are visible to Super Admin only."
          >
              <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
                <Field label="Expense type">
                  <select
                    value={expenseForm.expenseTypeId}
                    onChange={(event) =>
                      setExpenseForm((prev) => ({ ...prev, expenseTypeId: event.target.value }))
                    }
                    className={inputClass}
                  >
                    <option value="">Select type</option>
                    {expenseTypes.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.title}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Amount">
                  <input
                    type="number"
                    min="0"
                    value={expenseForm.amount}
                    onChange={(event) => setExpenseForm((prev) => ({ ...prev, amount: event.target.value }))}
                    placeholder="0"
                    className={`${inputClass} sm:w-28`}
                  />
                </Field>
                <button
                  type="button"
                  onClick={handleAddExpense}
                  disabled={savingExpense || isSold}
                  className="mb-[1px] rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {savingExpense ? "Adding..." : "Add"}
                </button>
              </div>
              <Field label="Note" className="mt-2">
                <input
                  value={expenseForm.note}
                  onChange={(event) => setExpenseForm((prev) => ({ ...prev, note: event.target.value }))}
                  placeholder="Optional detail"
                  className={inputClass}
                />
              </Field>

              <div className="mt-4 overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-3 py-2 text-left font-semibold text-slate-600">Entry</th>
                      <th className="px-3 py-2 text-right font-semibold text-slate-600">Amount</th>
                      <th className="px-3 py-2 text-left font-semibold text-slate-600" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {costEntries.length === 0 ? (
                      <EmptyRow colSpan={3}>No expenses or recoveries on this unit yet.</EmptyRow>
                    ) : (
                      costEntries.map((entry) => (
                        <tr key={entry.id} className={entry.isReverted ? "opacity-50" : ""}>
                          <td className="px-3 py-3">
                            <div className="font-medium text-slate-900">
                              {entry.title || entry.kindLabel}
                              {entry.isBulk ? (
                                <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                                  BULK
                                </span>
                              ) : null}
                              {entry.isReverted ? (
                                <span className="ml-2 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600">
                                  REVERTED
                                </span>
                              ) : null}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              {entry.note || entry.slotLabel || entry.kindLabel} &middot;{" "}
                              {formatDateTime(entry.createdAt)}
                              {entry.createdBy?.name ? ` · ${entry.createdBy.name}` : ""}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right font-semibold">
                            <span className={entry.kind === "recovery" ? "text-emerald-700" : "text-slate-900"}>
                              {entry.kind === "recovery" ? "-" : "+"} {formatMoney(entry.amount)}
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            {entry.kind === "expense" && !entry.isReverted && !isSold ? (
                              <button
                                type="button"
                                onClick={() => handleRevertEntry(entry.id)}
                                className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700"
                              >
                                Revert
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {activeCostEntries.length > 0 ? (
                <p className="mt-2 text-xs text-slate-500">
                  {activeCostEntries.length} active entry(s) contributing to the cost above.
                </p>
              ) : null}
          </CollapsibleCard>
          </section>

          <CollapsibleCard
            title="Activity"
            description="Everything that happened to this unit, newest first."
            summary={`${activities.length} event(s)`}
          >
            <ol className="space-y-3">
              {activities.length === 0 ? (
                <li className="text-sm text-slate-500">No activity recorded yet.</li>
              ) : (
                activities.map((activity) => (
                  <li key={activity.id} className="flex gap-3 border-l-2 border-slate-200 pl-3">
                    <div className="flex-1">
                      <div className="text-sm font-medium text-slate-900">
                        {activity.title || activity.type}
                        {activity.amount > 0 ? (
                          <span className="ml-2 text-xs font-semibold text-slate-500">
                            {formatMoney(activity.amount)}
                          </span>
                        ) : null}
                      </div>
                      {activity.description ? (
                        <div className="mt-0.5 text-xs text-slate-500">{activity.description}</div>
                      ) : null}
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {formatDateTime(activity.createdAt)}
                        {activity.actor?.name ? ` · ${activity.actor.name}` : ""}
                      </div>
                    </div>
                  </li>
                ))
              )}
            </ol>
          </CollapsibleCard>
        </>
      ) : loading ? null : (
        <Alert tone="error">Inventory unit not found.</Alert>
      )}
    </section>
  );
}
