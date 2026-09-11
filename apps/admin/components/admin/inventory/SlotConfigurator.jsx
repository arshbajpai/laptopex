"use client";

import { INVENTORY_SLOT_FIELDS, INVENTORY_SLOT_GROUPS } from "@/utils/inventoryConstants";

const SLOT_STATES = [
  { value: "unavailable", label: "No slot", hint: "This unit does not have this slot" },
  { value: "empty", label: "Empty", hint: "Slot is free and can take a component" },
  { value: "fitted", label: "Fitted", hint: "A component came with the laptop" },
];

export function buildEmptySlotState() {
  return INVENTORY_SLOT_FIELDS.reduce((accumulator, slot) => {
    accumulator[slot.key] = { state: "empty", partId: "", soldered: false };
    return accumulator;
  }, {});
}

/** Turns the form's slot state into the `slots` payload the intake API expects. */
export function toSlotPayload(slotState) {
  return INVENTORY_SLOT_FIELDS.reduce((accumulator, slot) => {
    const value = slotState?.[slot.key] || {};
    accumulator[slot.key] = {
      available: value.state !== "unavailable",
      partId: value.state === "fitted" ? value.partId || "" : "",
      soldered: value.state === "fitted" ? Boolean(value.soldered) : false,
    };
    return accumulator;
  }, {});
}

/** Flags slots left on "Fitted" without picking a component. */
export function findIncompleteSlot(slotState) {
  return INVENTORY_SLOT_FIELDS.find((slot) => {
    const value = slotState?.[slot.key] || {};
    return value.state === "fitted" && !value.partId;
  });
}

function SlotRow({ slot, value, partsForType, onChange }) {
  const state = value?.state || "empty";

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-medium text-slate-800">{slot.label}</div>
        <div className="inline-flex overflow-hidden rounded-lg border border-slate-300 bg-white">
          {SLOT_STATES.map((option) => (
            <button
              key={option.value}
              type="button"
              title={option.hint}
              onClick={() => onChange(slot.key, { ...value, state: option.value })}
              className={`px-3 py-1.5 text-xs font-semibold transition ${
                state === option.value
                  ? "bg-slate-900 text-white"
                  : "bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {state === "fitted" ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-center">
          <select
            value={value?.partId || ""}
            onChange={(event) => onChange(slot.key, { ...value, partId: event.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500"
          >
            <option value="">Select component that came with the laptop</option>
            {partsForType.map((part) => (
              <option key={part.id} value={part.id}>
                {part.label || part.name}
              </option>
            ))}
          </select>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600">
            <input
              type="checkbox"
              checked={Boolean(value?.soldered)}
              onChange={(event) => onChange(slot.key, { ...value, soldered: event.target.checked })}
            />
            Soldered / onboard
          </label>
        </div>
      ) : (
        <p className="mt-2 text-[11px] text-slate-400">
          {SLOT_STATES.find((option) => option.value === state)?.hint}
        </p>
      )}
    </div>
  );
}

/**
 * Captures the physical layout of one laptop at intake: how many RAM and storage slots
 * it actually has, whether a chip is soldered on, and which components arrived inside
 * the machine. Anything recorded here is priced inside the buying price, so no extra
 * cost is added for it.
 */
export default function SlotConfigurator({ parts, value, onChange, disabledNote }) {
  const partsByType = INVENTORY_SLOT_GROUPS.reduce((accumulator, group) => {
    accumulator[group.type] = parts.filter((part) => part.type === group.type && part.isActive !== false);
    return accumulator;
  }, {});

  function handleSlotChange(slotKey, nextValue) {
    onChange({ ...value, [slotKey]: nextValue });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {INVENTORY_SLOT_GROUPS.map((group) => (
        <div key={group.key} className="rounded-2xl border border-slate-200 p-3">
          <div className="mb-3 flex items-center justify-between">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {group.label}
            </div>
            {partsByType[group.type]?.length === 0 ? (
              <span className="text-[11px] text-amber-700">No {group.label} master added</span>
            ) : null}
          </div>
          <div className="grid gap-3">
            {group.slotKeys.map((slotKey) => {
              const slot = INVENTORY_SLOT_FIELDS.find((entry) => entry.key === slotKey);
              return (
                <SlotRow
                  key={slotKey}
                  slot={slot}
                  value={value?.[slotKey]}
                  partsForType={partsByType[group.type] || []}
                  onChange={handleSlotChange}
                />
              );
            })}
          </div>
        </div>
      ))}
      {disabledNote ? <p className="text-xs text-slate-500 lg:col-span-3">{disabledNote}</p> : null}
    </div>
  );
}
