"use client";

import { useMemo, useState } from "react";
import { formatMoney } from "@/utils/inventoryFormat";
import { ExternalPill, inputClass } from "./InventoryUi";

const STATE_STYLES = {
  unavailable: "border-dashed border-slate-200 bg-slate-50",
  empty: "border-dashed border-slate-300 bg-white",
  soldered: "border-indigo-200 bg-indigo-50/60",
  filled: "border-slate-200 bg-white",
};

function ActionButton({ children, onClick, tone = "default", disabled }) {
  const styles =
    tone === "primary"
      ? "bg-slate-900 text-white"
      : tone === "danger"
        ? "border border-rose-300 text-rose-700"
        : "border border-slate-300 text-slate-700";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50 ${styles}`}
    >
      {children}
    </button>
  );
}

/**
 * One slot on the unit workbench: what is physically in it right now, and the moves
 * available from that state. Installing pulls a piece out of a stock batch and adds
 * its cost here; removing sends it back and takes the cost away.
 */
export default function SlotCard({ slot, partStock, parts, busy, onAction, readOnly, showCost = true }) {
  const [panel, setPanel] = useState("");
  const [stockId, setStockId] = useState("");
  const [recoveryValue, setRecoveryValue] = useState("");
  const [configPartId, setConfigPartId] = useState("");
  const [configSoldered, setConfigSoldered] = useState(false);

  const availableStock = useMemo(
    () => partStock.filter((row) => row.partType === slot.type && row.quantityAvailable > 0),
    [partStock, slot.type],
  );
  const partOptions = useMemo(
    () => parts.filter((part) => part.type === slot.type && part.isActive !== false),
    [parts, slot.type],
  );

  function closePanel() {
    setPanel("");
    setStockId("");
    setRecoveryValue("");
    setConfigPartId("");
    setConfigSoldered(false);
  }

  async function run(payload) {
    const ok = await onAction(payload);
    if (ok) {
      closePanel();
    }
  }

  return (
    <div className={`rounded-xl border p-3 ${STATE_STYLES[slot.state] || STATE_STYLES.filled}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{slot.label}</div>
          <div className="mt-1 truncate text-sm font-semibold text-slate-900">
            {slot.state === "unavailable"
              ? "Slot not available"
              : slot.state === "empty"
                ? "Empty"
                : slot.partName || "Component"}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
            {slot.state === "soldered" ? <span className="font-medium">Onboard / soldered</span> : null}
            {slot.partId ? (
              slot.isExternal ? (
                <>
                  <ExternalPill />
                  {showCost ? <span>{formatMoney(slot.unitCost)} added to unit cost</span> : null}
                </>
              ) : (
                <span>Came with purchase - already inside buying price</span>
              )
            ) : null}
          </div>
        </div>
      </div>

      {readOnly ? null : (
      <div className="mt-3 flex flex-wrap gap-1.5">
        {slot.state === "unavailable" ? (
          <ActionButton onClick={() => run({ action: "configure", available: true })} disabled={busy}>
            Mark slot available
          </ActionButton>
        ) : null}

        {slot.state === "empty" ? (
          <>
            <ActionButton tone="primary" onClick={() => setPanel(panel === "install" ? "" : "install")}>
              Install from stock
            </ActionButton>
            <ActionButton onClick={() => setPanel(panel === "configure" ? "" : "configure")}>
              Record existing part
            </ActionButton>
            <ActionButton onClick={() => run({ action: "configure", available: false })} disabled={busy}>
              No slot
            </ActionButton>
          </>
        ) : null}

        {slot.state === "filled" ? (
          <>
            <ActionButton tone="danger" onClick={() => setPanel(panel === "remove" ? "" : "remove")}>
              Remove
            </ActionButton>
            {slot.isExternal ? null : (
              <ActionButton onClick={() => setPanel(panel === "configure" ? "" : "configure")}>
                Correct entry
              </ActionButton>
            )}
          </>
        ) : null}

        {slot.state === "soldered" ? (
          <ActionButton onClick={() => setPanel(panel === "configure" ? "" : "configure")}>
            Correct entry
          </ActionButton>
        ) : null}
      </div>
      )}

      {panel === "install" ? (
        <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
          {availableStock.length === 0 ? (
            <p className="text-xs text-slate-500">
              No {slot.type} in stock right now. Add a batch under Parts Stock first.
            </p>
          ) : (
            <>
              <select
                value={stockId}
                onChange={(event) => setStockId(event.target.value)}
                className={inputClass}
              >
                <option value="">Select a stock batch</option>
                {availableStock.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.partName} - {formatMoney(row.unitCost)} ({row.quantityAvailable} left
                    {row.vendorName ? `, ${row.vendorName}` : ""})
                  </option>
                ))}
              </select>
              <div className="mt-2 flex gap-2">
                <ActionButton
                  tone="primary"
                  disabled={busy || !stockId}
                  onClick={() => run({ action: "install", stockId })}
                >
                  {busy ? "Working..." : "Install"}
                </ActionButton>
                <ActionButton onClick={closePanel}>Cancel</ActionButton>
              </div>
            </>
          )}
        </div>
      ) : null}

      {panel === "remove" ? (
        <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3">
          {slot.isExternal ? (
            <p className="text-xs text-rose-800">
              This piece goes back to the stock batch it came from, and {formatMoney(slot.unitCost)} is taken
              off this unit&apos;s cost.
            </p>
          ) : (
            <>
              <p className="text-xs text-rose-800">
                This component came with the laptop, so its value sits inside the buying price. Enter what it
                is worth: that amount moves into parts stock and comes off this unit&apos;s cost.
              </p>
              <input
                type="number"
                min="0"
                value={recoveryValue}
                onChange={(event) => setRecoveryValue(event.target.value)}
                placeholder="Estimated value"
                className={`${inputClass} mt-2`}
              />
            </>
          )}
          <div className="mt-2 flex gap-2">
            <ActionButton
              tone="danger"
              disabled={busy || (!slot.isExternal && recoveryValue === "")}
              onClick={() => run({ action: "remove", recoveryValue })}
            >
              {busy ? "Working..." : "Confirm remove"}
            </ActionButton>
            <ActionButton onClick={closePanel}>Cancel</ActionButton>
          </div>
        </div>
      ) : null}

      {panel === "configure" ? (
        <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="text-xs text-slate-600">
            {slot.partId
              ? "Fix a wrong entry. This only changes the record - nothing moves in or out of parts stock, and the cost does not change."
              : "Record a component that came with the laptop. No cost is added, because the buying price already covers it."}
          </p>
          <select
            value={configPartId}
            onChange={(event) => setConfigPartId(event.target.value)}
            className={`${inputClass} mt-2`}
          >
            <option value="">Select component</option>
            {partOptions.map((part) => (
              <option key={part.id} value={part.id}>
                {part.label || part.name}
              </option>
            ))}
          </select>
          <label className="mt-2 flex items-center gap-2 text-xs font-medium text-slate-600">
            <input
              type="checkbox"
              checked={configSoldered}
              onChange={(event) => setConfigSoldered(event.target.checked)}
            />
            Soldered / onboard - cannot be removed
          </label>
          <div className="mt-2 flex gap-2">
            <ActionButton
              tone="primary"
              disabled={busy || !configPartId}
              onClick={() =>
                run({ action: "configure", available: true, partId: configPartId, soldered: configSoldered })
              }
            >
              {busy ? "Working..." : "Save"}
            </ActionButton>
            {slot.partId ? (
              <ActionButton
                disabled={busy}
                onClick={() => run({ action: "configure", available: true, partId: "" })}
              >
                Clear slot
              </ActionButton>
            ) : null}
            <ActionButton onClick={closePanel}>Cancel</ActionButton>
          </div>
        </div>
      ) : null}
    </div>
  );
}
