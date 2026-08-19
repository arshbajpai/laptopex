"use client";

import { useEffect, useMemo, useState } from "react";

const INITIAL_FORM = {
  customerName: "",
  city: "",
  address: "",
  laptopModel: "",
  caption: "",
  instagramUrl: "",
  altText: "",
  displayOrder: "",
  customerType: "individual",
  isFeatured: false,
  status: "active",
};

// The API caps `limit` at 100, so 100 is the largest page size that can be
// offered honestly — asking for more silently returns 100 and looks like missing
// data, which is exactly the bug this page had (it requested 500).
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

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
  const [typeFilter, setTypeFilter] = useState("all");
  const [featuredFilter, setFeaturedFilter] = useState("all");
  const [feeds, setFeeds] = useState([]);
  const [editingId, setEditingId] = useState("");
  const [form, setForm] = useState(INITIAL_FORM);
  const [imageFile, setImageFile] = useState(null);
  const [draggingId, setDraggingId] = useState("");
  const [settingsForm, setSettingsForm] = useState(INITIAL_SETTINGS);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [cityOptions, setCityOptions] = useState([]);
  // The preview is tracked by id, not by a copy of the row, so Prev/Next can
  // walk the list and so an inline edit behind the modal stays reflected in it.
  const [previewId, setPreviewId] = useState("");
  const [downloadingId, setDownloadingId] = useState("");

  const isEditing = Boolean(editingId);

  const sortedFeeds = useMemo(
    () => [...feeds].sort((a, b) => toNumber(a.displayOrder) - toNumber(b.displayOrder)),
    [feeds],
  );

  // Navigation is over the rows currently on screen. Reaching past either end
  // would mean fetching another page mid-modal, so the arrows stop there.
  const previewIndex = previewId ? sortedFeeds.findIndex((item) => item.id === previewId) : -1;
  const previewItem = previewIndex >= 0 ? sortedFeeds[previewIndex] : null;

  // A row can vanish under the modal — deleted, or filtered out by a reload. If
  // the id no longer resolves, close rather than leave an empty dialog open.
  useEffect(() => {
    if (previewId && previewIndex < 0) {
      setPreviewId("");
    }
  }, [previewId, previewIndex]);

  function showPreviewAt(nextIndex) {
    const target = sortedFeeds[nextIndex];
    if (target) {
      setPreviewId(target.id);
    }
  }

  /**
   * Downloads through our own origin: the images sit on S3, where the anchor
   * `download` attribute is ignored, so a plain link would open the image
   * instead of saving it. Errors land in the page banner rather than replacing
   * the modal with a JSON body.
   */
  async function handleDownload(item) {
    if (!item?.id || downloadingId) {
      return;
    }
    setDownloadingId(item.id);
    setError("");
    try {
      const response = await fetch(`/api/admin/modules/happy-customers/${item.id}/download`, {
        cache: "no-store",
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        setError(payload?.message || "Failed to download the image.");
        return;
      }

      const disposition = response.headers.get("content-disposition") || "";
      const fileName = disposition.match(/filename="([^"]+)"/)?.[1] || "happy-customer.webp";
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      setError("Failed to download the image.");
    } finally {
      setDownloadingId("");
    }
  }

  // Absolute index of the first row on this page. Drag-to-reorder sends it so
  // positions are written relative to the whole collection, not the page.
  const pageOffset = (pagination.page - 1) * pagination.limit;

  // The row being edited may hold a city the option list has not caught up with
  // — a value saved before this dropdown existed. Folding it in keeps the select
  // showing the row's real city instead of silently resetting it to blank on save.
  const selectableCities = useMemo(() => {
    const merged = new Set(cityOptions);
    if (normalizeText(form.city)) {
      merged.add(form.city);
    }
    return Array.from(merged).sort((a, b) => a.localeCompare(b));
  }, [cityOptions, form.city]);

  // Compact page-number window: always first and last, the current page and one
  // either side, and an ellipsis for whatever it skips. 63 pages of feed cannot
  // be rendered as 63 buttons.
  const pageNumbers = useMemo(() => {
    const { page: current, totalPages } = pagination;
    const wanted = new Set([1, totalPages, current - 1, current, current + 1]);
    const list = Array.from(wanted)
      .filter((value) => value >= 1 && value <= totalPages)
      .sort((a, b) => a - b);

    const withGaps = [];
    list.forEach((value, index) => {
      if (index > 0 && value - list[index - 1] > 1) {
        withGaps.push(`gap-${value}`);
      }
      withGaps.push(value);
    });
    return withGaps;
  }, [pagination]);

  async function loadFeeds({
    query = search,
    status = statusFilter,
    type = typeFilter,
    featured = featuredFilter,
    nextPage = page,
    limit = pageSize,
  } = {}) {
    setLoading(true);
    setError("");
    setSuccessMessage("");
    try {
      const params = new URLSearchParams();
      params.set("page", String(nextPage));
      params.set("limit", String(limit));
      if (normalizeText(query)) {
        params.set("search", normalizeText(query));
      }
      if (status === "active" || status === "inactive") {
        params.set("status", status);
      }
      if (type === "individual" || type === "corporate") {
        params.set("customerType", type);
      }
      if (featured === "true" || featured === "false") {
        params.set("featured", featured);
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
      setCityOptions(Array.isArray(payload?.cityOptions) ? payload.cityOptions : []);

      const nextPagination = payload?.pagination || {};
      const totalPages = Math.max(1, toNumber(nextPagination.totalPages, 1));
      const resolvedPage = Math.min(Math.max(1, toNumber(nextPagination.page, 1)), totalPages);
      setPagination({
        page: resolvedPage,
        limit: toNumber(nextPagination.limit, limit),
        total: toNumber(nextPagination.total, 0),
        totalPages,
      });
      setPage(resolvedPage);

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
    loadFeeds({ nextPage: 1, limit: pageSize });
    // Deliberately once on mount — every later reload goes through an explicit
    // call so the page/limit being requested is always visible at the call site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Deleting the last row on the last page would otherwise leave the table empty
  // with no way back except pressing Reset.
  function pageAfterDeletion() {
    const remaining = pagination.total - 1;
    const lastPage = Math.max(1, Math.ceil(remaining / pagination.limit));
    return Math.min(pagination.page, lastPage);
  }

  async function goToPage(nextPage) {
    const target = Math.min(Math.max(1, nextPage), pagination.totalPages);
    if (target === pagination.page) {
      return;
    }
    await loadFeeds({ nextPage: target });
  }

  async function changePageSize(nextSize) {
    setPageSize(nextSize);
    // Back to page 1: page 7 of 63 does not exist once the size becomes 100.
    await loadFeeds({ nextPage: 1, limit: nextSize });
  }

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
      address: item.address || "",
      laptopModel: item.laptopModel || "",
      caption: item.caption || "",
      instagramUrl: item.instagramUrl || "",
      altText: item.altText || "",
      displayOrder: String(item.displayOrder ?? ""),
      customerType: item.customerType || "individual",
      isFeatured: Boolean(item.isFeatured),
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
      payload.append("address", form.address);
      payload.append("laptopModel", form.laptopModel);
      payload.append("caption", form.caption);
      payload.append("instagramUrl", form.instagramUrl);
      payload.append("altText", form.altText);
      payload.append("displayOrder", form.displayOrder);
      payload.append("status", form.status);
      payload.append("customerType", form.customerType);
      payload.append("isFeatured", String(form.isFeatured));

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
      // A new row lands at the end of the order, so jump to the last page for it.
      await loadFeeds({ nextPage: isEditing ? pagination.page : pagination.totalPages });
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
      await loadFeeds({ nextPage: pageAfterDeletion() });
    } catch {
      setError("Failed to delete customer feed.");
    }
  }

  /**
   * Inline edit from the list. PATCHes only the field that changed, so a toggle
   * can never overwrite the rest of the row with whatever this client last saw.
   */
  async function patchRow(item, changes) {
    setError("");
    try {
      const response = await fetch(`/api/admin/modules/happy-customers/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to update.");
        return;
      }
      setFeeds((previous) =>
        previous.map((entry) => (entry.id === item.id ? { ...entry, ...changes } : entry)),
      );
      setSuccessMessage("Updated.");
    } catch {
      setError("Failed to update.");
    }
  }

  async function saveOrder(nextItems) {
    setReorderSaving(true);
    try {
      const response = await fetch("/api/admin/modules/happy-customers/reorder", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderedIds: nextItems.map((item) => item.id),
          startAt: pageOffset,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to update order.");
        return;
      }
      setFeeds(
        nextItems.map((item, index) => ({
          ...item,
          displayOrder: pageOffset + index + 1,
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
    await loadFeeds({
      query: search,
      status: statusFilter,
      type: typeFilter,
      featured: featuredFilter,
      nextPage: 1,
    });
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
              <select
                value={form.city}
                onChange={(event) => setForm((previous) => ({ ...previous, city: event.target.value }))}
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              >
                <option value="">Select City</option>
                {selectableCities.map((cityName) => (
                  <option key={cityName} value={cityName}>
                    {cityName}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={form.address}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, address: event.target.value }))
                }
                placeholder="Address / Area (e.g. Dwarka, Sector 62)"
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
            <select
              value={form.customerType}
              onChange={(event) =>
                setForm((previous) => ({ ...previous, customerType: event.target.value }))
              }
              className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
            >
              <option value="individual">Individual</option>
              <option value="corporate">Corporate</option>
            </select>
            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.isFeatured}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, isFeatured: event.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300"
              />
              Featured
            </label>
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
          <select
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          >
            <option value="all">All Types</option>
            <option value="individual">Individual</option>
            <option value="corporate">Corporate</option>
          </select>
          <select
            value={featuredFilter}
            onChange={(event) => setFeaturedFilter(event.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          >
            <option value="all">All (Featured &amp; Not)</option>
            <option value="true">Featured only</option>
            <option value="false">Not featured</option>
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
              setTypeFilter("all");
              setFeaturedFilter("all");
              loadFeeds({ query: "", status: "all", type: "all", featured: "all", nextPage: 1 });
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
                    Address
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Laptop
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Instagram
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Type
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Featured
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
                      {/* Opens the full-size image. A real <button>, not a click
                          handler on the <img>, so it is keyboard reachable. */}
                      <button
                        type="button"
                        onClick={() => setPreviewId(item.id)}
                        className="block rounded-md ring-offset-2 transition hover:opacity-80 focus:outline-none focus:ring-2 focus:ring-slate-400"
                        title="Click to view full image"
                      >
                        <img
                          src={item.thumbnailPath || item.imagePath}
                          alt={item.altText || item.caption || "Customer image"}
                          className="h-14 w-14 cursor-zoom-in rounded-md object-cover"
                          loading="lazy"
                          width={56}
                          height={56}
                        />
                      </button>
                    </td>
                    <td className="px-3 py-2 text-slate-900">{item.customerName || "-"}</td>
                    <td className="px-3 py-2 text-slate-700">{item.city || "-"}</td>
                    <td className="px-3 py-2 text-slate-700">{item.address || "-"}</td>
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
                    <td className="px-3 py-2">
                      {/* Edited straight from the list — no need to open the form. */}
                      <select
                        value={item.customerType || "individual"}
                        onChange={(event) => patchRow(item, { customerType: event.target.value })}
                        className="rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-800"
                      >
                        <option value="individual">Individual</option>
                        <option value="corporate">Corporate</option>
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => patchRow(item, { isFeatured: !item.isFeatured })}
                        aria-pressed={Boolean(item.isFeatured)}
                        title={item.isFeatured ? "Featured — click to unset" : "Not featured — click to set"}
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                          item.isFeatured
                            ? "bg-amber-100 text-amber-800 hover:bg-amber-200"
                            : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                        }`}
                      >
                        {item.isFeatured ? "★ Featured" : "☆ No"}
                      </button>
                    </td>
                    <td className="px-3 py-2 text-slate-700">{item.displayOrder}</td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() =>
                          patchRow(item, {
                            status: item.status === "active" ? "inactive" : "active",
                          })
                        }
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

        {/* Rows-per-page + page numbers. Rendered even while loading so the
            control does not jump around between fetches. */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <span>Show</span>
            <select
              value={pageSize}
              onChange={(event) => changePageSize(toNumber(event.target.value, 20))}
              className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm text-slate-900"
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
            <span>per page</span>
            <span className="ml-1 text-slate-400">|</span>
            <span>
              {pagination.total === 0
                ? "0 records"
                : `${pageOffset + 1}–${Math.min(pageOffset + sortedFeeds.length, pagination.total)} of ${pagination.total}`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => goToPage(pagination.page - 1)}
              disabled={loading || pagination.page <= 1}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Prev
            </button>

            {pageNumbers.map((entry) =>
              typeof entry === "number" ? (
                <button
                  key={entry}
                  type="button"
                  onClick={() => goToPage(entry)}
                  disabled={loading}
                  aria-current={entry === pagination.page ? "page" : undefined}
                  className={`min-w-[36px] rounded-md border px-2.5 py-1.5 text-sm font-semibold transition disabled:cursor-not-allowed ${
                    entry === pagination.page
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-300 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {entry}
                </button>
              ) : (
                <span key={entry} className="px-1 text-sm text-slate-400">
                  &hellip;
                </span>
              ),
            )}

            <button
              type="button"
              onClick={() => goToPage(pagination.page + 1)}
              disabled={loading || pagination.page >= pagination.totalPages}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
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

      {/* Full-image preview with gallery navigation. Backdrop click and Escape
          close it; the arrow keys step through the page without closing. The
          inner panel stops propagation so clicking the photo does not close. */}
      {previewItem ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Customer image preview"
          tabIndex={-1}
          onClick={() => setPreviewId("")}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setPreviewId("");
            } else if (event.key === "ArrowLeft") {
              event.preventDefault();
              showPreviewAt(previewIndex - 1);
            } else if (event.key === "ArrowRight") {
              event.preventDefault();
              showPreviewAt(previewIndex + 1);
            }
          }}
          ref={(node) => node?.focus()}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 p-4"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="max-h-full w-full max-w-3xl overflow-auto rounded-2xl bg-white p-4 shadow-xl"
          >
            <div className="mb-3 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">
                  {previewItem.customerName || "Customer image"}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {[previewItem.address, previewItem.city].filter(Boolean).join(", ") || "-"}
                  {previewItem.laptopModel ? ` · ${previewItem.laptopModel}` : ""}
                </p>
              </div>
              <div className="flex flex-none items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownload(previewItem)}
                  disabled={downloadingId === previewItem.id}
                  className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {downloadingId === previewItem.id ? "Downloading..." : "Download"}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewId("")}
                  className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Close
                </button>
              </div>
            </div>

            <div className="relative">
              <img
                src={previewItem.imagePath || previewItem.thumbnailPath}
                alt={previewItem.altText || previewItem.caption || "Customer image"}
                className="mx-auto max-h-[70vh] w-auto rounded-lg object-contain"
              />
              {/* Overlaid on the image so the arrows sit where the eye already
                  is, instead of below the fold on a tall photo. */}
              <button
                type="button"
                onClick={() => showPreviewAt(previewIndex - 1)}
                disabled={previewIndex <= 0}
                aria-label="Previous image"
                className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-white/90 px-3 py-2 text-lg font-semibold text-slate-700 shadow transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-30"
              >
                &#8249;
              </button>
              <button
                type="button"
                onClick={() => showPreviewAt(previewIndex + 1)}
                disabled={previewIndex >= sortedFeeds.length - 1}
                aria-label="Next image"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/90 px-3 py-2 text-lg font-semibold text-slate-700 shadow transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-30"
              >
                &#8250;
              </button>
            </div>

            {previewItem.caption ? (
              <p className="mt-3 text-sm text-slate-600">{previewItem.caption}</p>
            ) : null}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs text-slate-500">
              <span>
                Image {previewIndex + 1} of {sortedFeeds.length} on this page
              </span>
              <span>Use &larr; &rarr; keys to move, Esc to close</span>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
