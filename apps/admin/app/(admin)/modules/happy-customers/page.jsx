"use client";

import { useEffect, useMemo, useState } from "react";

const INITIAL_FORM = {
  customerName: "",
  city: "",
  laptopModel: "",
  caption: "",
  instagramUrl: "",
  altText: "",
  displayOrder: "",
  status: "active",
};

const INITIAL_SETTINGS = {
  happyCustomersTitle: "#HappyCustomers",
  happyCustomersProfileUrl: "https://www.instagram.com/laptopexprime/",
};

function normalizeText(value) {
  return String(value || "").trim();
}

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function reorderByIds(items, sourceId, targetId) {
  const sourceIndex = items.findIndex((item) => item.id === sourceId);
  const targetIndex = items.findIndex((item) => item.id === targetId);
  if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) {
    return items;
  }

  const next = [...items];
  const [moved] = next.splice(sourceIndex, 1);
  next.splice(targetIndex, 0, moved);
  return next;
}

export default function AdminHappyCustomersPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [reorderSaving, setReorderSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [feeds, setFeeds] = useState([]);
  const [editingId, setEditingId] = useState("");
  const [form, setForm] = useState(INITIAL_FORM);
  const [imageFile, setImageFile] = useState(null);
  const [draggingId, setDraggingId] = useState("");
  const [settingsForm, setSettingsForm] = useState(INITIAL_SETTINGS);

  const isEditing = Boolean(editingId);

  const sortedFeeds = useMemo(
    () => [...feeds].sort((a, b) => toNumber(a.displayOrder) - toNumber(b.displayOrder)),
    [feeds],
  );

  async function loadFeeds({ query = "", status = "all" } = {}) {
    setLoading(true);
    setError("");
    setSuccessMessage("");
    try {
      const params = new URLSearchParams();
      params.set("limit", "500");
      if (normalizeText(query)) {
        params.set("search", normalizeText(query));
      }
      if (status === "active" || status === "inactive") {
        params.set("status", status);
      }

      const response = await fetch(`/api/admin/modules/happy-customers?${params.toString()}`, {
        method: "GET",
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to load happy customer feed.");
        return;
      }

      setFeeds(Array.isArray(payload?.items) ? payload.items : []);
      setSettingsForm({
        happyCustomersTitle: payload?.settings?.happyCustomersTitle || INITIAL_SETTINGS.happyCustomersTitle,
        happyCustomersProfileUrl:
          payload?.settings?.happyCustomersProfileUrl || INITIAL_SETTINGS.happyCustomersProfileUrl,
      });
    } catch {
      setError("Failed to load happy customer feed.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFeeds();
  }, []);

  function resetForm() {
    setEditingId("");
    setForm(INITIAL_FORM);
    setImageFile(null);
  }

  function startEdit(item) {
    setEditingId(item.id);
    setForm({
      customerName: item.customerName || "",
      city: item.city || "",
      laptopModel: item.laptopModel || "",
      caption: item.caption || "",
      instagramUrl: item.instagramUrl || "",
      altText: item.altText || "",
      displayOrder: String(item.displayOrder ?? ""),
      status: item.status || "active",
    });
    setImageFile(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSettingsSave() {
    setSettingsSaving(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch("/api/admin/modules/happy-customers/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settingsForm),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to save settings.");
        return;
      }
      setSettingsForm({
        happyCustomersTitle: payload?.settings?.happyCustomersTitle || settingsForm.happyCustomersTitle,
        happyCustomersProfileUrl:
          payload?.settings?.happyCustomersProfileUrl || settingsForm.happyCustomersProfileUrl,
      });
      setSuccessMessage(payload?.message || "Settings saved successfully.");
    } catch {
      setError("Failed to save settings.");
    } finally {
      setSettingsSaving(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccessMessage("");

    try {
      const payload = new FormData();
      if (imageFile) {
        payload.append("image", imageFile);
      }
      payload.append("customerName", form.customerName);
      payload.append("city", form.city);
      payload.append("laptopModel", form.laptopModel);
      payload.append("caption", form.caption);
      payload.append("instagramUrl", form.instagramUrl);
      payload.append("altText", form.altText);
      payload.append("displayOrder", form.displayOrder);
      payload.append("status", form.status);

      const endpoint = isEditing
        ? `/api/admin/modules/happy-customers/${editingId}`
        : "/api/admin/modules/happy-customers";
      const method = isEditing ? "PUT" : "POST";

      if (!isEditing && !imageFile) {
        setError("Image is required.");
        return;
      }

      const response = await fetch(endpoint, {
        method,
        body: payload,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to save customer feed.");
        return;
      }

      setSuccessMessage(data?.message || "Customer feed saved successfully.");
      resetForm();
      await loadFeeds({ query: search, status: statusFilter });
    } catch {
      setError("Failed to save customer feed.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item) {
    if (!window.confirm("Delete this customer feed?")) {
      return;
    }
    setError("");
    setSuccessMessage("");

    try {
      const response = await fetch(`/api/admin/modules/happy-customers/${item.id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to delete customer feed.");
        return;
      }

      if (editingId === item.id) {
        resetForm();
      }
      setSuccessMessage(data?.message || "Customer feed deleted successfully.");
      await loadFeeds({ query: search, status: statusFilter });
    } catch {
      setError("Failed to delete customer feed.");
    }
  }

  async function handleToggleStatus(item) {
    const nextStatus = item.status === "active" ? "inactive" : "active";
    try {
      const response = await fetch(`/api/admin/modules/happy-customers/${item.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: item.customerName,
          city: item.city,
          laptopModel: item.laptopModel,
          caption: item.caption,
          instagramUrl: item.instagramUrl,
          altText: item.altText,
          displayOrder: item.displayOrder,
          status: nextStatus,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to update status.");
        return;
      }
      setFeeds((previous) =>
        previous.map((entry) =>
          entry.id === item.id ? { ...entry, status: nextStatus } : entry,
        ),
      );
      setSuccessMessage("Status updated.");
    } catch {
      setError("Failed to update status.");
    }
  }

  async function saveOrder(nextItems) {
    setReorderSaving(true);
    try {
      const response = await fetch("/api/admin/modules/happy-customers/reorder", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderedIds: nextItems.map((item) => item.id) }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to update order.");
        return;
      }
      setFeeds(
        nextItems.map((item, index) => ({
          ...item,
          displayOrder: index + 1,
        })),
      );
      setSuccessMessage("Display order updated.");
    } catch {
      setError("Failed to update order.");
    } finally {
      setReorderSaving(false);
    }
  }

  async function applyFilters() {
    await loadFeeds({ query: search, status: statusFilter });
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Module: #HappyCustomers</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage customer delivery images shown on homepage without Instagram token dependency.
        </p>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">Section Settings</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <input
            type="text"
            value={settingsForm.happyCustomersTitle}
            onChange={(event) =>
              setSettingsForm((previous) => ({
                ...previous,
                happyCustomersTitle: event.target.value,
              }))
            }
            placeholder="#HappyCustomers title"
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          />
          <input
            type="text"
            value={settingsForm.happyCustomersProfileUrl}
            onChange={(event) =>
              setSettingsForm((previous) => ({
                ...previous,
                happyCustomersProfileUrl: event.target.value,
              }))
            }
            placeholder="Instagram profile URL"
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          />
        </div>
        <div className="mt-3">
          <button
            type="button"
            onClick={handleSettingsSave}
            disabled={settingsSaving}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {settingsSaving ? "Saving..." : "Save Section Settings"}
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">
          {isEditing ? "Edit Customer Feed" : "Add Customer Feed"}
        </h2>
        <form onSubmit={handleSubmit} className="mt-3 space-y-3">
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Upload Image {isEditing ? "(optional)" : "*"}
              </label>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={(event) => setImageFile(event.target.files?.[0] || null)}
                className="block w-full cursor-pointer rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <p className="mt-1 text-xs text-slate-500">
                Max 2MB. Image auto-converted to WebP + thumbnail.
              </p>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <input
                type="text"
                value={form.customerName}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, customerName: event.target.value }))
                }
                placeholder="Customer Name"
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
              <input
                type="text"
                value={form.city}
                onChange={(event) => setForm((previous) => ({ ...previous, city: event.target.value }))}
                placeholder="City"
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
              <input
                type="text"
                value={form.laptopModel}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, laptopModel: event.target.value }))
                }
                placeholder="Laptop Model"
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
              <input
                type="number"
                value={form.displayOrder}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, displayOrder: event.target.value }))
                }
                placeholder="Display Order (optional)"
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
            </div>
          </div>

          <input
            type="text"
            value={form.instagramUrl}
            onChange={(event) =>
              setForm((previous) => ({ ...previous, instagramUrl: event.target.value }))
            }
            placeholder="Instagram Post URL"
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          />

          <textarea
            rows={2}
            value={form.caption}
            onChange={(event) => setForm((previous) => ({ ...previous, caption: event.target.value }))}
            placeholder="Caption"
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          />

          <input
            type="text"
            value={form.altText}
            onChange={(event) => setForm((previous) => ({ ...previous, altText: event.target.value }))}
            placeholder="Alt Text (SEO)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          />

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={form.status}
              onChange={(event) => setForm((previous) => ({ ...previous, status: event.target.value }))}
              className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Saving..." : isEditing ? "Update Feed" : "Add Feed"}
            </button>
            {isEditing ? (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Cancel Edit
              </button>
            ) : null}
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by customer, city, model..."
            className="min-w-[260px] flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          />
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <button
            type="button"
            onClick={applyFilters}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Search
          </button>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setStatusFilter("all");
              loadFeeds({ query: "", status: "all" });
            }}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Reset
          </button>
        </div>

        {loading ? (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-4 text-sm text-slate-600">
            Loading customer feed...
          </div>
        ) : sortedFeeds.length === 0 ? (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-4 text-sm text-slate-600">
            No customer feed items found.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Image
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Customer
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    City
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Laptop
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Instagram
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Order
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Status
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedFeeds.map((item) => (
                  <tr
                    key={item.id}
                    draggable
                    onDragStart={() => setDraggingId(item.id)}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={async (event) => {
                      event.preventDefault();
                      if (!draggingId || draggingId === item.id || reorderSaving) {
                        return;
                      }
                      const next = reorderByIds(sortedFeeds, draggingId, item.id);
                      setDraggingId("");
                      await saveOrder(next);
                    }}
                    className="bg-white"
                  >
                    <td className="px-3 py-2">
                      <img
                        src={item.thumbnailPath || item.imagePath}
                        alt={item.altText || item.caption || "Customer image"}
                        className="h-14 w-14 rounded-md object-cover"
                        loading="lazy"
                        width={56}
                        height={56}
                      />
                    </td>
                    <td className="px-3 py-2 text-slate-900">{item.customerName || "-"}</td>
                    <td className="px-3 py-2 text-slate-700">{item.city || "-"}</td>
                    <td className="px-3 py-2 text-slate-700">{item.laptopModel || "-"}</td>
                    <td className="px-3 py-2 text-slate-700">
                      {item.instagramUrl ? (
                        <a
                          href={item.instagramUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 hover:underline"
                        >
                          Open
                        </a>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="px-3 py-2 text-slate-700">{item.displayOrder}</td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(item)}
                        className={`rounded-full px-2 py-1 text-xs font-semibold ${
                          item.status === "active"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {item.status}
                      </button>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          className="rounded-md border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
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
      {successMessage ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {successMessage}
        </p>
      ) : null}
    </section>
  );
}
