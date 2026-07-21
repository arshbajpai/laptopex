"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";

const TEMPLATE_OPTIONS = [
  { id: "city_1", label: "City Template 1 (Gurgaon Style)" },
  { id: "city_2", label: "City Template 2 (Amravati Style)" },
  { id: "city_3", label: "City Template 3 (Bangalore LP Style)" },
];

const TEMPLATE_LABELS = Object.fromEntries(TEMPLATE_OPTIONS.map((item) => [item.id, item.label]));

function toDateText(value) {
  if (!value) {
    return "-";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  return date.toLocaleDateString();
}

function toQuickEdit(cityPage) {
  return {
    slug: cityPage?.slug || "",
    status: cityPage?.status || "draft",
    happyCustomersPriorityCity: cityPage?.happyCustomersPriorityCity || "",
    metaTitle: cityPage?.seo?.metaTitle || "",
    metaDescription: cityPage?.seo?.metaDescription || "",
    ogTitle: cityPage?.seo?.ogTitle || "",
    ogDescription: cityPage?.seo?.ogDescription || "",
    ogImage: cityPage?.seo?.ogImage || "",
    canonical: cityPage?.seo?.canonical || "",
    index: cityPage?.seo?.index !== false,
  };
}

export default function AdminCityPagesPage() {
  const [cityPages, setCityPages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [creating, setCreating] = useState(false);
  const [newCityName, setNewCityName] = useState("");
  const [newTemplateId, setNewTemplateId] = useState("city_1");

  const [quickEditId, setQuickEditId] = useState("");
  const [quickEdit, setQuickEdit] = useState(toQuickEdit({}));
  const [quickSaving, setQuickSaving] = useState(false);
  const [rowLoadingId, setRowLoadingId] = useState("");

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set("includeDeleted", "false");
    if (search.trim()) {
      params.set("search", search.trim());
    }
    if (statusFilter) {
      params.set("status", statusFilter);
    }
    return params.toString();
  }, [search, statusFilter]);

  const loadCityPages = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/city-pages?${queryString}`, {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data?.message || "Failed to load city pages.");
        return;
      }

      setCityPages(Array.isArray(data?.cityPages) ? data.cityPages : []);
    } catch {
      setError("Failed to load city pages.");
    } finally {
      setLoading(false);
    }
  }, [queryString]);

  useEffect(() => {
    loadCityPages();
  }, [loadCityPages]);

  async function handleCreateCityPage(event) {
    event.preventDefault();
    setError("");
    setSuccessMessage("");

    if (!newCityName.trim()) {
      setError("City name is required.");
      return;
    }

    setCreating(true);
    try {
      const response = await fetch("/api/admin/city-pages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cityName: newCityName.trim(),
          templateId: newTemplateId,
        }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data?.message || "Failed to create city page.");
        return;
      }

      setSuccessMessage("City page created in draft. You can edit and publish it.");
      setNewCityName("");
      await loadCityPages();
      if (data?.cityPage?._id) {
        window.location.href = `/city-pages/${data.cityPage._id}`;
      }
    } catch {
      setError("Failed to create city page.");
    } finally {
      setCreating(false);
    }
  }

  function openQuickEdit(cityPage) {
    setQuickEditId(cityPage._id);
    setQuickEdit(toQuickEdit(cityPage));
    setError("");
    setSuccessMessage("");
  }

  async function saveQuickEdit(cityPageId) {
    setQuickSaving(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch(`/api/admin/city-pages/${cityPageId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: quickEdit.slug,
          status: quickEdit.status,
          happyCustomersPriorityCity: quickEdit.happyCustomersPriorityCity,
          seo: {
            metaTitle: quickEdit.metaTitle,
            metaDescription: quickEdit.metaDescription,
            ogTitle: quickEdit.ogTitle,
            ogDescription: quickEdit.ogDescription,
            ogImage: quickEdit.ogImage,
            canonical: quickEdit.canonical,
            index: Boolean(quickEdit.index),
          },
        }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data?.message || "Failed to save quick edit.");
        return;
      }

      setSuccessMessage("Quick edit saved.");
      setQuickEditId("");
      await loadCityPages();
    } catch {
      setError("Failed to save quick edit.");
    } finally {
      setQuickSaving(false);
    }
  }

  async function handleDelete(cityPageId) {
    const confirmed = window.confirm("Delete this city page?");
    if (!confirmed) {
      return;
    }

    setRowLoadingId(cityPageId);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch(`/api/admin/city-pages/${cityPageId}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.message || "Failed to delete city page.");
        return;
      }

      setSuccessMessage("City page deleted.");
      await loadCityPages();
    } catch {
      setError("Failed to delete city page.");
    } finally {
      setRowLoadingId("");
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">City Pages</h1>
        <p className="mt-1 text-sm text-slate-600">
          Create city pages with template `city_1`, `city_2`, or `city_3`, edit content, and publish when ready.
        </p>
      </div>

      <form
        onSubmit={handleCreateCityPage}
        className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-[1.2fr_1fr_auto]"
      >
        <input
          type="text"
          value={newCityName}
          onChange={(event) => setNewCityName(event.target.value)}
          placeholder="City name (e.g. Jaipur)"
          className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
        />
        <select
          value={newTemplateId}
          onChange={(event) => setNewTemplateId(event.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
        >
          {TEMPLATE_OPTIONS.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={creating}
          className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {creating ? "Creating..." : "Create Draft"}
        </button>
      </form>

      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[1.3fr_0.7fr_auto]">
        <input
          type="text"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search city / slug / SEO title"
          className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
        />
        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
        >
          <option value="">All Status</option>
          <option value="draft">Draft</option>
          <option value="public">Public</option>
        </select>
        <button
          type="button"
          onClick={loadCityPages}
          className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
        >
          Refresh
        </button>
      </div>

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

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? <p className="p-6 text-sm text-slate-600">Loading city pages...</p> : null}

        {!loading ? (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    City
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Slug
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Template
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Status
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Priority City
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Updated
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cityPages.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-slate-500">
                      No city pages found.
                    </td>
                  </tr>
                ) : (
                  cityPages.map((cityPage) => {
                    const isQuickEditing = quickEditId === cityPage._id;
                    return (
                      <Fragment key={cityPage._id}>
                        <tr className="align-top hover:bg-slate-50">
                          <td className="px-4 py-3 font-medium text-slate-900">{cityPage.cityName}</td>
                          <td className="px-4 py-3 text-slate-700">/{cityPage.slug}</td>
                          <td className="px-4 py-3 text-slate-700">
                            {TEMPLATE_LABELS[cityPage.templateId] || cityPage.templateId}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2 py-1 text-xs font-semibold ${
                                cityPage.status === "public"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-amber-100 text-amber-700"
                              }`}
                            >
                              {cityPage.status === "public" ? "Public" : "Draft"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {cityPage.happyCustomersPriorityCity || "-"}
                          </td>
                          <td className="px-4 py-3 text-slate-600">{toDateText(cityPage.updatedAt)}</td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-3">
                              <Link
                                href={`/city-pages/${cityPage._id}`}
                                className="text-xs font-semibold text-slate-900 hover:underline"
                              >
                                Edit
                              </Link>
                              <button
                                type="button"
                                onClick={() => openQuickEdit(cityPage)}
                                className="text-xs font-semibold text-indigo-700 hover:underline"
                              >
                                Quick Edit
                              </button>
                              <a
                                href={`/${cityPage.slug}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-xs font-semibold text-emerald-700 hover:underline"
                              >
                                View
                              </a>
                              <button
                                type="button"
                                disabled={rowLoadingId === cityPage._id}
                                onClick={() => handleDelete(cityPage._id)}
                                className="text-xs font-semibold text-rose-700 hover:underline disabled:opacity-60"
                              >
                                {rowLoadingId === cityPage._id ? "Deleting..." : "Delete"}
                              </button>
                            </div>
                          </td>
                        </tr>

                        {isQuickEditing ? (
                          <tr>
                            <td colSpan={7} className="bg-slate-50 px-4 py-3">
                              <div className="grid gap-3 md:grid-cols-2">
                                <div>
                                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                                    Slug
                                  </label>
                                  <input
                                    type="text"
                                    value={quickEdit.slug}
                                    onChange={(event) =>
                                      setQuickEdit((previous) => ({
                                        ...previous,
                                        slug: event.target.value,
                                      }))
                                    }
                                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                                  />
                                </div>
                                <div>
                                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                                    Status
                                  </label>
                                  <select
                                    value={quickEdit.status}
                                    onChange={(event) =>
                                      setQuickEdit((previous) => ({
                                        ...previous,
                                        status: event.target.value,
                                      }))
                                    }
                                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                                  >
                                    <option value="draft">Draft</option>
                                    <option value="public">Public</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                                    Happy Customers Priority City
                                  </label>
                                  <input
                                    type="text"
                                    value={quickEdit.happyCustomersPriorityCity}
                                    onChange={(event) =>
                                      setQuickEdit((previous) => ({
                                        ...previous,
                                        happyCustomersPriorityCity: event.target.value,
                                      }))
                                    }
                                    placeholder="Blank = default order"
                                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                                  />
                                </div>
                                <div>
                                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                                    SEO Title
                                  </label>
                                  <input
                                    type="text"
                                    value={quickEdit.metaTitle}
                                    onChange={(event) =>
                                      setQuickEdit((previous) => ({
                                        ...previous,
                                        metaTitle: event.target.value,
                                      }))
                                    }
                                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                                  />
                                </div>
                                <div>
                                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                                    OG Title
                                  </label>
                                  <input
                                    type="text"
                                    value={quickEdit.ogTitle}
                                    onChange={(event) =>
                                      setQuickEdit((previous) => ({
                                        ...previous,
                                        ogTitle: event.target.value,
                                      }))
                                    }
                                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                                  />
                                </div>
                                <div>
                                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                                    Canonical URL
                                  </label>
                                  <input
                                    type="text"
                                    value={quickEdit.canonical}
                                    onChange={(event) =>
                                      setQuickEdit((previous) => ({
                                        ...previous,
                                        canonical: event.target.value,
                                      }))
                                    }
                                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                                  />
                                </div>
                                <div className="md:col-span-2">
                                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                                    SEO Description
                                  </label>
                                  <textarea
                                    rows={2}
                                    value={quickEdit.metaDescription}
                                    onChange={(event) =>
                                      setQuickEdit((previous) => ({
                                        ...previous,
                                        metaDescription: event.target.value,
                                      }))
                                    }
                                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                                  />
                                </div>
                                <div className="md:col-span-2">
                                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                                    OG Description
                                  </label>
                                  <textarea
                                    rows={2}
                                    value={quickEdit.ogDescription}
                                    onChange={(event) =>
                                      setQuickEdit((previous) => ({
                                        ...previous,
                                        ogDescription: event.target.value,
                                      }))
                                    }
                                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                                  />
                                </div>
                                <div className="md:col-span-2">
                                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                                    OG Image URL
                                  </label>
                                  <input
                                    type="text"
                                    value={quickEdit.ogImage}
                                    onChange={(event) =>
                                      setQuickEdit((previous) => ({
                                        ...previous,
                                        ogImage: event.target.value,
                                      }))
                                    }
                                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                                  />
                                </div>
                                <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(quickEdit.index)}
                                    onChange={(event) =>
                                      setQuickEdit((previous) => ({
                                        ...previous,
                                        index: event.target.checked,
                                      }))
                                    }
                                  />
                                  Allow indexing
                                </label>
                              </div>
                              <div className="mt-3 flex items-center gap-3">
                                <button
                                  type="button"
                                  disabled={quickSaving}
                                  onClick={() => saveQuickEdit(cityPage._id)}
                                  className="rounded-md bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                                >
                                  {quickSaving ? "Saving..." : "Save Quick Edit"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setQuickEditId("")}
                                  className="rounded-md border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                >
                                  Cancel
                                </button>
                              </div>
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </section>
  );
}
