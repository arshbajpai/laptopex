"use client";

import { useEffect, useState } from "react";
import {
  INVENTORY_PART_TYPE_LABELS,
  INVENTORY_PART_TYPES,
} from "@/utils/inventoryConstants";

const EMPTY_FORM_STATE = {
  vendors: {
    id: "",
    name: "",
    code: "",
    city: "",
    contactPerson: "",
    phone: "",
    email: "",
    address: "",
    notes: "",
    isActive: true,
  },
  laptopModels: {
    id: "",
    label: "",
    brand: "",
    webUrl: "",
    notes: "",
    isActive: true,
  },
  parts: {
    id: "",
    type: "ram",
    name: "",
    label: "",
    notes: "",
    isSlotPlaceholder: false,
    isStockTracked: true,
    isActive: true,
  },
  expenseTypes: {
    id: "",
    title: "",
    description: "",
    isActive: true,
  },
};

function getEmptyForm(entityKey) {
  return { ...EMPTY_FORM_STATE[entityKey] };
}

export default function InventoryMastersPage() {
  const [loading, setLoading] = useState(true);
  const [savingEntity, setSavingEntity] = useState("");
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [data, setData] = useState({
    vendors: [],
    laptopModels: [],
    parts: [],
    expenseTypes: [],
  });
  const [forms, setForms] = useState({
    vendors: getEmptyForm("vendors"),
    laptopModels: getEmptyForm("laptopModels"),
    parts: getEmptyForm("parts"),
    expenseTypes: getEmptyForm("expenseTypes"),
  });

  async function loadData() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/inventory/masters", {
        method: "GET",
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to load inventory masters.");
        return;
      }
      setData({
        vendors: Array.isArray(payload?.vendors) ? payload.vendors : [],
        laptopModels: Array.isArray(payload?.laptopModels) ? payload.laptopModels : [],
        parts: Array.isArray(payload?.parts) ? payload.parts : [],
        expenseTypes: Array.isArray(payload?.expenseTypes) ? payload.expenseTypes : [],
      });
    } catch {
      setError("Failed to load inventory masters.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function updateForm(entityKey, key, value) {
    setForms((previous) => ({
      ...previous,
      [entityKey]: {
        ...previous[entityKey],
        [key]: value,
      },
    }));
  }

  function beginEdit(entityKey, row) {
    setForms((previous) => ({
      ...previous,
      [entityKey]: {
        ...getEmptyForm(entityKey),
        ...row,
      },
    }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetEntity(entityKey) {
    setForms((previous) => ({
      ...previous,
      [entityKey]: getEmptyForm(entityKey),
    }));
  }

  async function handleSave(entityKey) {
    setSavingEntity(entityKey);
    setError("");
    setSuccessMessage("");
    try {
      const form = forms[entityKey];
      const response = await fetch("/api/admin/inventory/masters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: entityKey,
          id: form.id || "",
          payload: form,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to save inventory master.");
        return;
      }

      setData({
        vendors: Array.isArray(payload?.vendors) ? payload.vendors : [],
        laptopModels: Array.isArray(payload?.laptopModels) ? payload.laptopModels : [],
        parts: Array.isArray(payload?.parts) ? payload.parts : [],
        expenseTypes: Array.isArray(payload?.expenseTypes) ? payload.expenseTypes : [],
      });
      resetEntity(entityKey);
      setSuccessMessage(payload?.message || "Saved successfully.");
    } catch {
      setError("Failed to save inventory master.");
    } finally {
      setSavingEntity("");
    }
  }

  const sections = [
    {
      key: "vendors",
      title: "Vendor Directory",
      description: "Keep vendor contacts, city coverage, and basic supplier profile in one place.",
    },
    {
      key: "laptopModels",
      title: "Laptop Model Master",
      description: "Map intake units against business laptop model labels without mixing product catalogue data.",
    },
    {
      key: "parts",
      title: "Parts Master",
      description: "Create reusable part definitions for RAM, storage, battery, and accessory tracking.",
    },
    {
      key: "expenseTypes",
      title: "Refurb Expense Types",
      description: "Standardize recurring refurb and repair heads used in unit costing.",
    },
  ];

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Inventory Masters</h1>
        <p className="mt-1 text-sm text-slate-600">
          Clean replacements for the old mixed WordPress masters: vendors, laptop models, parts, and refurb expense heads.
        </p>
      </div>

      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      ) : null}
      {successMessage ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {successMessage}
        </div>
      ) : null}

      {sections.map((section) => {
        const entityKey = section.key;
        const rows = data[entityKey] || [];
        const form = forms[entityKey];

        return (
          <section key={entityKey} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{section.title}</h2>
                <p className="mt-1 text-sm text-slate-500">{section.description}</p>
              </div>
              <button
                type="button"
                onClick={() => resetEntity(entityKey)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
              >
                Reset Form
              </button>
            </div>

            <div className="mt-5 grid gap-5 xl:grid-cols-[0.95fr_1.05fr]">
              <div className="rounded-2xl bg-slate-50 p-4">
                <div className="mb-4 text-sm font-semibold text-slate-900">
                  {form.id ? "Edit Record" : "Add New Record"}
                </div>

                {entityKey === "vendors" ? (
                  <div className="grid gap-3">
                    <input
                      value={form.name}
                      onChange={(event) => updateForm(entityKey, "name", event.target.value)}
                      placeholder="Vendor name"
                      className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                    />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <input
                        value={form.code}
                        onChange={(event) => updateForm(entityKey, "code", event.target.value)}
                        placeholder="Code"
                        className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                      />
                      <input
                        value={form.city}
                        onChange={(event) => updateForm(entityKey, "city", event.target.value)}
                        placeholder="City"
                        className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                      />
                    </div>
                    <input
                      value={form.contactPerson}
                      onChange={(event) => updateForm(entityKey, "contactPerson", event.target.value)}
                      placeholder="Contact person"
                      className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                    />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <input
                        value={form.phone}
                        onChange={(event) => updateForm(entityKey, "phone", event.target.value)}
                        placeholder="Phone"
                        className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                      />
                      <input
                        value={form.email}
                        onChange={(event) => updateForm(entityKey, "email", event.target.value)}
                        placeholder="Email"
                        className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                      />
                    </div>
                    <textarea
                      rows={3}
                      value={form.address}
                      onChange={(event) => updateForm(entityKey, "address", event.target.value)}
                      placeholder="Address"
                      className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                    />
                    <textarea
                      rows={2}
                      value={form.notes}
                      onChange={(event) => updateForm(entityKey, "notes", event.target.value)}
                      placeholder="Notes"
                      className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                    />
                  </div>
                ) : null}

                {entityKey === "laptopModels" ? (
                  <div className="grid gap-3">
                    <input
                      value={form.label}
                      onChange={(event) => updateForm(entityKey, "label", event.target.value)}
                      placeholder="Model label"
                      className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                    />
                    <input
                      value={form.brand}
                      onChange={(event) => updateForm(entityKey, "brand", event.target.value)}
                      placeholder="Brand"
                      className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                    />
                    <input
                      value={form.webUrl}
                      onChange={(event) => updateForm(entityKey, "webUrl", event.target.value)}
                      placeholder="Reference URL"
                      className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                    />
                    <textarea
                      rows={3}
                      value={form.notes}
                      onChange={(event) => updateForm(entityKey, "notes", event.target.value)}
                      placeholder="Notes"
                      className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                    />
                  </div>
                ) : null}

                {entityKey === "parts" ? (
                  <div className="grid gap-3">
                    <select
                      value={form.type}
                      onChange={(event) => updateForm(entityKey, "type", event.target.value)}
                      className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                    >
                      {INVENTORY_PART_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {INVENTORY_PART_TYPE_LABELS[type] || type}
                        </option>
                      ))}
                    </select>
                    <input
                      value={form.name}
                      onChange={(event) => updateForm(entityKey, "name", event.target.value)}
                      placeholder="Part name"
                      className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                    />
                    <input
                      value={form.label}
                      onChange={(event) => updateForm(entityKey, "label", event.target.value)}
                      placeholder="Display label"
                      className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                    />
                    <textarea
                      rows={3}
                      value={form.notes}
                      onChange={(event) => updateForm(entityKey, "notes", event.target.value)}
                      placeholder="Notes"
                      className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                    />
                    <label className="flex items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={form.isSlotPlaceholder}
                        onChange={(event) => updateForm(entityKey, "isSlotPlaceholder", event.target.checked)}
                      />
                      Use this as placeholder like “No Battery” or “Slot Not Available”
                    </label>
                    <label className="flex items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={form.isStockTracked}
                        onChange={(event) => updateForm(entityKey, "isStockTracked", event.target.checked)}
                      />
                      Track this part in stock batches
                    </label>
                  </div>
                ) : null}

                {entityKey === "expenseTypes" ? (
                  <div className="grid gap-3">
                    <input
                      value={form.title}
                      onChange={(event) => updateForm(entityKey, "title", event.target.value)}
                      placeholder="Expense title"
                      className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                    />
                    <textarea
                      rows={4}
                      value={form.description}
                      onChange={(event) => updateForm(entityKey, "description", event.target.value)}
                      placeholder="Description"
                      className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                    />
                  </div>
                ) : null}

                <label className="mt-4 flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(event) => updateForm(entityKey, "isActive", event.target.checked)}
                  />
                  Keep this record active
                </label>

                <button
                  type="button"
                  onClick={() => handleSave(entityKey)}
                  disabled={savingEntity === entityKey}
                  className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {savingEntity === entityKey ? "Saving..." : form.id ? "Update" : "Save"}
                </button>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-3 py-3 text-left font-semibold text-slate-600">Name</th>
                      <th className="px-3 py-3 text-left font-semibold text-slate-600">Details</th>
                      <th className="px-3 py-3 text-left font-semibold text-slate-600">Status</th>
                      <th className="px-3 py-3 text-left font-semibold text-slate-600">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {loading ? (
                      <tr>
                        <td className="px-3 py-4 text-slate-500" colSpan={4}>
                          Loading...
                        </td>
                      </tr>
                    ) : rows.length === 0 ? (
                      <tr>
                        <td className="px-3 py-4 text-slate-500" colSpan={4}>
                          No records yet.
                        </td>
                      </tr>
                    ) : (
                      rows.map((row) => (
                        <tr key={row.id}>
                          <td className="px-3 py-4">
                            <div className="font-medium text-slate-900">
                              {row.name || row.label || row.title}
                            </div>
                            {row.typeLabel ? (
                              <div className="mt-1 text-xs text-slate-500">{row.typeLabel}</div>
                            ) : null}
                          </td>
                          <td className="px-3 py-4 text-xs text-slate-500">
                            {row.city || row.brand || row.description || row.notes || row.email || "-"}
                          </td>
                          <td className="px-3 py-4">
                            <span
                              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                                row.isActive
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {row.isActive ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td className="px-3 py-4">
                            <button
                              type="button"
                              onClick={() => beginEdit(entityKey, row)}
                              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
                            >
                              Edit
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        );
      })}
    </section>
  );
}
