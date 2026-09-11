"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, EmptyRow, Field, SectionCard, inputClass } from "@/components/admin/inventory/InventoryUi";
import {
  INVENTORY_LOCATION_TYPES,
  INVENTORY_LOCATION_TYPE_LABELS,
  INVENTORY_PART_TYPES,
  INVENTORY_PART_TYPE_LABELS,
  INVENTORY_QC_SECTIONS,
} from "@/utils/inventoryConstants";

const TABS = [
  {
    key: "vendors",
    label: "Vendors",
    description: "Who you buy laptops and components from.",
    emptyForm: { name: "", code: "", city: "", contactPerson: "", phone: "", email: "", address: "", notes: "", isActive: true },
    columns: ["Vendor", "Contact", "City"],
    primaryField: "name",
  },
  {
    key: "laptopModels",
    label: "Laptop Models",
    description: "The models you deal in, used when adding units.",
    emptyForm: { label: "", brand: "", webUrl: "", notes: "", isActive: true },
    columns: ["Model", "Brand", "Web URL"],
    primaryField: "label",
  },
  {
    key: "parts",
    label: "Components",
    description: "RAM, storage, batteries and accessories you fit or stock.",
    emptyForm: { type: "ram", name: "", label: "", notes: "", isStockTracked: true, isActive: true },
    columns: ["Component", "Type", "Stock tracked"],
    primaryField: "name",
  },
  {
    key: "expenseTypes",
    label: "Expense Types",
    description: "Repair and handling charges you post against units.",
    emptyForm: { title: "", description: "", isActive: true },
    columns: ["Expense", "Description", ""],
    primaryField: "title",
  },
  {
    key: "locations",
    label: "Locations",
    description:
      "Where a laptop can physically be - warehouses, stores, and the transit state while it moves between them.",
    emptyForm: {
      name: "",
      type: "store",
      city: "",
      address: "",
      notes: "",
      sortOrder: 0,
      isActive: true,
    },
    columns: ["Location", "Type", "City"],
    primaryField: "name",
    hasDefaults: true,
  },
  {
    key: "warrantyPlans",
    label: "Warranty",
    description: "Warranty packages offered to the customer when a procurement is raised.",
    emptyForm: { title: "", description: "", months: 12, sortOrder: 0, isActive: true },
    columns: ["Plan", "Covers", "Duration"],
    primaryField: "title",
    hasDefaults: true,
  },
  {
    key: "qcPoints",
    label: "Quality Checks",
    hasDefaults: true,
    description:
      "The testing checklist every unit is worked through. Mandatory points must be checked and clear before a unit can be marked Ready for Sale.",
    emptyForm: {
      section: INVENTORY_QC_SECTIONS[0],
      title: "",
      description: "",
      isMandatory: false,
      expectsValue: false,
      valueLabel: "",
      sortOrder: 0,
      isActive: true,
    },
    columns: ["Checkpoint", "Section", "Type"],
    primaryField: "title",
  },
];

export default function InventoryMastersPage() {
  const [activeTab, setActiveTab] = useState("vendors");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [data, setData] = useState({
    vendors: [],
    laptopModels: [],
    parts: [],
    expenseTypes: [],
    qcPoints: [],
    locations: [],
    warrantyPlans: [],
  });
  const [loadingDefaults, setLoadingDefaults] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [form, setForm] = useState(TABS[0].emptyForm);
  const [search, setSearch] = useState("");

  const tab = useMemo(() => TABS.find((entry) => entry.key === activeTab) || TABS[0], [activeTab]);

  const loadMasters = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/inventory/masters", { method: "GET", cache: "no-store" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to load inventory masters.");
        return;
      }
      setData({
        vendors: payload.vendors || [],
        laptopModels: payload.laptopModels || [],
        parts: payload.parts || [],
        expenseTypes: payload.expenseTypes || [],
        qcPoints: payload.qcPoints || [],
        locations: payload.locations || [],
        warrantyPlans: payload.warrantyPlans || [],
      });
    } catch {
      setError("Failed to load inventory masters.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMasters();
  }, [loadMasters]);

  const rows = useMemo(() => {
    const list = data[tab.key] || [];
    const term = search.trim().toLowerCase();
    if (!term) {
      return list;
    }
    return list.filter((row) =>
      String(row[tab.primaryField] || "")
        .toLowerCase()
        .includes(term),
    );
  }, [data, tab, search]);

  function switchTab(key) {
    const nextTab = TABS.find((entry) => entry.key === key) || TABS[0];
    setActiveTab(key);
    setForm(nextTab.emptyForm);
    setEditingId("");
    setSearch("");
    setError("");
    setSuccessMessage("");
  }

  function startEdit(row) {
    const next = { ...tab.emptyForm };
    Object.keys(next).forEach((key) => {
      next[key] = row[key] ?? next[key];
    });
    setForm(next);
    setEditingId(row.id);
  }

  function resetForm() {
    setForm(tab.emptyForm);
    setEditingId("");
  }

  async function handleSave() {
    if (!String(form[tab.primaryField] || "").trim()) {
      setError(`${tab.label} name is required.`);
      return;
    }

    setSaving(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch("/api/admin/inventory/masters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: tab.key, id: editingId, payload: form }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to save the record.");
        return;
      }
      setData({
        vendors: payload.vendors || [],
        laptopModels: payload.laptopModels || [],
        parts: payload.parts || [],
        expenseTypes: payload.expenseTypes || [],
        qcPoints: payload.qcPoints || [],
        locations: payload.locations || [],
        warrantyPlans: payload.warrantyPlans || [],
      });
      resetForm();
      setSuccessMessage(payload?.message || "Saved successfully.");
    } catch {
      setError("Failed to save the record.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(row) {
    if (!window.confirm(`Delete "${row[tab.primaryField]}"?`)) {
      return;
    }
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch(
        `/api/admin/inventory/masters?entity=${tab.key}&id=${encodeURIComponent(row.id)}`,
        { method: "DELETE" },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to delete the record.");
        return;
      }
      setData({
        vendors: payload.vendors || [],
        laptopModels: payload.laptopModels || [],
        parts: payload.parts || [],
        expenseTypes: payload.expenseTypes || [],
        qcPoints: payload.qcPoints || [],
        locations: payload.locations || [],
        warrantyPlans: payload.warrantyPlans || [],
      });
      if (editingId === row.id) {
        resetForm();
      }
      setSuccessMessage(payload?.message || "Deleted successfully.");
    } catch {
      setError("Failed to delete the record.");
    }
  }

  function renderFormFields() {
    if (tab.key === "vendors") {
      return (
        <>
          <Field label="Vendor name">
            <input
              value={form.name}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label="Vendor code">
            <input
              value={form.code}
              onChange={(event) => setForm((prev) => ({ ...prev, code: event.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label="Contact person">
            <input
              value={form.contactPerson}
              onChange={(event) => setForm((prev) => ({ ...prev, contactPerson: event.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label="Phone">
            <input
              value={form.phone}
              onChange={(event) => setForm((prev) => ({ ...prev, phone: event.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label="Email">
            <input
              value={form.email}
              onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label="City">
            <input
              value={form.city}
              onChange={(event) => setForm((prev) => ({ ...prev, city: event.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label="Address" className="md:col-span-2">
            <input
              value={form.address}
              onChange={(event) => setForm((prev) => ({ ...prev, address: event.target.value }))}
              className={inputClass}
            />
          </Field>
        </>
      );
    }

    if (tab.key === "laptopModels") {
      return (
        <>
          <Field label="Model name" className="md:col-span-2">
            <input
              value={form.label}
              onChange={(event) => setForm((prev) => ({ ...prev, label: event.target.value }))}
              placeholder="Lenovo ThinkPad T460"
              className={inputClass}
            />
          </Field>
          <Field label="Brand">
            <input
              value={form.brand}
              onChange={(event) => setForm((prev) => ({ ...prev, brand: event.target.value }))}
              placeholder="Lenovo"
              className={inputClass}
            />
          </Field>
          <Field label="Website URL">
            <input
              value={form.webUrl}
              onChange={(event) => setForm((prev) => ({ ...prev, webUrl: event.target.value }))}
              placeholder="Optional product page"
              className={inputClass}
            />
          </Field>
        </>
      );
    }

    if (tab.key === "parts") {
      return (
        <>
          <Field label="Component type">
            <select
              value={form.type}
              onChange={(event) => setForm((prev) => ({ ...prev, type: event.target.value }))}
              className={inputClass}
            >
              {INVENTORY_PART_TYPES.map((type) => (
                <option key={type} value={type}>
                  {INVENTORY_PART_TYPE_LABELS[type] || type}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Component name">
            <input
              value={form.name}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
              placeholder="8 GB DDR4 3200"
              className={inputClass}
            />
          </Field>
          <Field label="Display label" hint="Leave blank to reuse the name">
            <input
              value={form.label}
              onChange={(event) => setForm((prev) => ({ ...prev, label: event.target.value }))}
              className={inputClass}
            />
          </Field>
          <label className="flex items-end gap-2 pb-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.isStockTracked !== false}
              onChange={(event) => setForm((prev) => ({ ...prev, isStockTracked: event.target.checked }))}
            />
            Track stock quantity
          </label>
        </>
      );
    }

    if (tab.key === "warrantyPlans") {
      return (
        <>
          <Field label="Plan title">
            <input
              value={form.title}
              onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
              placeholder="1 Year Warranty"
              className={inputClass}
            />
          </Field>
          <Field label="Duration (months)">
            <input
              type="number"
              min="0"
              value={form.months}
              onChange={(event) => setForm((prev) => ({ ...prev, months: event.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label="Order" hint="Lower shows first">
            <input
              type="number"
              min="0"
              value={form.sortOrder}
              onChange={(event) => setForm((prev) => ({ ...prev, sortOrder: event.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label="What it covers" className="md:col-span-4" hint="This wording goes on the WhatsApp message">
            <textarea
              rows={2}
              value={form.description}
              onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
              placeholder="6 Month Part warranty + 6 Month doorstep service. 6-month warranty on battery & charger."
              className={inputClass}
            />
          </Field>
        </>
      );
    }

    if (tab.key === "locations") {
      return (
        <>
          <Field label="Location name">
            <input
              value={form.name}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
              placeholder="Noida Warehouse"
              className={inputClass}
            />
          </Field>
          <Field label="Type">
            <select
              value={form.type}
              onChange={(event) => setForm((prev) => ({ ...prev, type: event.target.value }))}
              className={inputClass}
            >
              {INVENTORY_LOCATION_TYPES.map((type) => (
                <option key={type} value={type}>
                  {INVENTORY_LOCATION_TYPE_LABELS[type] || type}
                </option>
              ))}
            </select>
          </Field>
          <Field label="City">
            <input
              value={form.city}
              onChange={(event) => setForm((prev) => ({ ...prev, city: event.target.value }))}
              placeholder="Noida"
              className={inputClass}
            />
          </Field>
          <Field label="Order" hint="Lower shows first">
            <input
              type="number"
              min="0"
              value={form.sortOrder}
              onChange={(event) => setForm((prev) => ({ ...prev, sortOrder: event.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label="Address" className="md:col-span-2">
            <input
              value={form.address}
              onChange={(event) => setForm((prev) => ({ ...prev, address: event.target.value }))}
              placeholder="Optional"
              className={inputClass}
            />
          </Field>
          <Field label="Notes" className="md:col-span-2">
            <input
              value={form.notes}
              onChange={(event) => setForm((prev) => ({ ...prev, notes: event.target.value }))}
              placeholder="Optional"
              className={inputClass}
            />
          </Field>
        </>
      );
    }

    if (tab.key === "qcPoints") {
      return (
        <>
          <Field label="Section">
            <input
              list="qc-sections"
              value={form.section}
              onChange={(event) => setForm((prev) => ({ ...prev, section: event.target.value }))}
              placeholder="Display"
              className={inputClass}
            />
            <datalist id="qc-sections">
              {INVENTORY_QC_SECTIONS.map((section) => (
                <option key={section} value={section} />
              ))}
            </datalist>
          </Field>
          <Field label="Checkpoint" className="md:col-span-2">
            <input
              value={form.title}
              onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
              placeholder="No dead pixels, spots or bleeding"
              className={inputClass}
            />
          </Field>
          <Field label="Order" hint="Lower shows first">
            <input
              type="number"
              min="0"
              value={form.sortOrder}
              onChange={(event) => setForm((prev) => ({ ...prev, sortOrder: event.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label="Help text" className="md:col-span-2">
            <input
              value={form.description}
              onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
              placeholder="Optional guidance for whoever tests this"
              className={inputClass}
            />
          </Field>
          <label className="flex items-end gap-2 pb-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={Boolean(form.isMandatory)}
              onChange={(event) => setForm((prev) => ({ ...prev, isMandatory: event.target.checked }))}
            />
            Mandatory for Ready for Sale
          </label>
          <label className="flex items-end gap-2 pb-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={Boolean(form.expectsValue)}
              onChange={(event) => setForm((prev) => ({ ...prev, expectsValue: event.target.checked }))}
            />
            Needs a reading
          </label>
          {form.expectsValue ? (
            <Field label="Reading label" className="md:col-span-2">
              <input
                value={form.valueLabel}
                onChange={(event) => setForm((prev) => ({ ...prev, valueLabel: event.target.value }))}
                placeholder="Health %"
                className={inputClass}
              />
            </Field>
          ) : null}
        </>
      );
    }

    return (
      <>
        <Field label="Expense title">
          <input
            value={form.title}
            onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
            placeholder="Display Repair"
            className={inputClass}
          />
        </Field>
        <Field label="Description" className="md:col-span-3">
          <input
            value={form.description}
            onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
            className={inputClass}
          />
        </Field>
      </>
    );
  }

  function renderRowCells(row) {
    if (tab.key === "vendors") {
      return (
        <>
          <td className="px-3 py-3">
            <div className="font-medium text-slate-900">{row.name}</div>
            {row.code ? <div className="text-[11px] text-slate-400">{row.code}</div> : null}
          </td>
          <td className="px-3 py-3 text-slate-600">
            <div>{row.contactPerson || "-"}</div>
            <div className="text-[11px] text-slate-400">{row.phone || row.email || ""}</div>
          </td>
          <td className="px-3 py-3 text-slate-600">{row.city || "-"}</td>
        </>
      );
    }
    if (tab.key === "laptopModels") {
      return (
        <>
          <td className="px-3 py-3 font-medium text-slate-900">{row.label}</td>
          <td className="px-3 py-3 text-slate-600">{row.brand || "-"}</td>
          <td className="px-3 py-3 truncate text-slate-500">{row.webUrl || "-"}</td>
        </>
      );
    }
    if (tab.key === "parts") {
      return (
        <>
          <td className="px-3 py-3 font-medium text-slate-900">{row.label || row.name}</td>
          <td className="px-3 py-3 text-slate-600">{row.typeLabel}</td>
          <td className="px-3 py-3 text-slate-600">{row.isStockTracked ? "Yes" : "No"}</td>
        </>
      );
    }
    if (tab.key === "warrantyPlans") {
      return (
        <>
          <td className="px-3 py-3 font-medium text-slate-900">{row.title}</td>
          <td className="px-3 py-3 max-w-md text-slate-600">{row.description || "-"}</td>
          <td className="px-3 py-3 text-slate-600">{row.months ? `${row.months} months` : "-"}</td>
        </>
      );
    }

    if (tab.key === "locations") {
      return (
        <>
          <td className="px-3 py-3">
            <div className="font-medium text-slate-900">{row.name}</div>
            {row.address ? <div className="mt-0.5 text-[11px] text-slate-500">{row.address}</div> : null}
          </td>
          <td className="px-3 py-3 text-slate-600">{row.typeLabel}</td>
          <td className="px-3 py-3 text-slate-600">{row.city || "-"}</td>
        </>
      );
    }

    if (tab.key === "qcPoints") {
      return (
        <>
          <td className="px-3 py-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-medium text-slate-900">{row.title}</span>
              {row.isMandatory ? (
                <span className="rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                  MANDATORY
                </span>
              ) : null}
            </div>
            {row.description ? (
              <div className="mt-0.5 text-[11px] text-slate-500">{row.description}</div>
            ) : null}
          </td>
          <td className="px-3 py-3 text-slate-600">{row.section}</td>
          <td className="px-3 py-3 text-slate-600">
            {row.expectsValue ? `Reading (${row.valueLabel || "value"})` : "Pass / Fail"}
          </td>
        </>
      );
    }

    return (
      <>
        <td className="px-3 py-3 font-medium text-slate-900">{row.title}</td>
        <td className="px-3 py-3 text-slate-600">{row.description || "-"}</td>
        <td className="px-3 py-3" />
      </>
    );
  }

  async function handleLoadDefaults() {
    setLoadingDefaults(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch("/api/admin/inventory/masters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: tab.key, action: "loadDefaults" }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to load the default list.");
        return;
      }
      setData({
        vendors: payload.vendors || [],
        laptopModels: payload.laptopModels || [],
        parts: payload.parts || [],
        expenseTypes: payload.expenseTypes || [],
        qcPoints: payload.qcPoints || [],
        locations: payload.locations || [],
        warrantyPlans: payload.warrantyPlans || [],
      });
      setSuccessMessage(payload?.message || "Defaults loaded.");
    } catch {
      setError("Failed to load the default list.");
    } finally {
      setLoadingDefaults(false);
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Inventory Masters</h1>
        <p className="mt-1 text-sm text-slate-600">
          The lists everything else picks from - vendors, models, components and expense types.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((entry) => (
          <button
            key={entry.key}
            type="button"
            onClick={() => switchTab(entry.key)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${
              activeTab === entry.key
                ? "bg-slate-900 text-white"
                : "border border-slate-300 bg-white text-slate-700"
            }`}
          >
            {entry.label}
            <span className="ml-2 text-xs opacity-70">{(data[entry.key] || []).length}</span>
          </button>
        ))}
      </div>

      <Alert tone="error" onDismiss={() => setError("")}>
        {error}
      </Alert>
      <Alert tone="success" onDismiss={() => setSuccessMessage("")}>
        {successMessage}
      </Alert>

      <SectionCard
        title={editingId ? `Edit ${tab.label}` : `Add ${tab.label}`}
        description={tab.description}
        actions={
          <>
            {tab.hasDefaults && (data[tab.key] || []).length === 0 ? (
              <button
                type="button"
                onClick={handleLoadDefaults}
                disabled={loadingDefaults}
                className="rounded-lg bg-[#ead585] px-4 py-2 text-sm font-semibold text-slate-900 disabled:opacity-60"
              >
                {loadingDefaults ? "Loading..." : `Load Default ${tab.label}`}
              </button>
            ) : null}
            {editingId ? (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
              >
                Cancel Edit
              </button>
            ) : null}
          </>
        }
      >
        <div className="grid gap-3 md:grid-cols-4">{renderFormFields()}</div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? "Saving..." : editingId ? "Update" : "Add"}
          </button>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.isActive !== false}
              onChange={(event) => setForm((prev) => ({ ...prev, isActive: event.target.checked }))}
            />
            Active
          </label>
        </div>
      </SectionCard>

      <SectionCard
        title={`${tab.label} (${rows.length})`}
        actions={
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={`Search ${tab.label.toLowerCase()}`}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        }
      >
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50">
              <tr>
                {tab.columns.map((column, index) => (
                  <th key={`${column}-${index}`} className="px-3 py-3 text-left font-semibold text-slate-600">
                    {column}
                  </th>
                ))}
                <th className="px-3 py-3 text-left font-semibold text-slate-600">Status</th>
                <th className="px-3 py-3 text-left font-semibold text-slate-600" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <EmptyRow colSpan={5}>Loading...</EmptyRow>
              ) : rows.length === 0 ? (
                <EmptyRow colSpan={5}>No {tab.label.toLowerCase()} yet.</EmptyRow>
              ) : (
                rows.map((row) => (
                  <tr key={row.id} className={row.isActive === false ? "opacity-50" : ""}>
                    {renderRowCells(row)}
                    <td className="px-3 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          row.isActive === false
                            ? "bg-slate-100 text-slate-500"
                            : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {row.isActive === false ? "Inactive" : "Active"}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEdit(row)}
                          className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(row)}
                          className="rounded-lg border border-rose-300 px-2.5 py-1 text-xs font-semibold text-rose-700"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </section>
  );
}
