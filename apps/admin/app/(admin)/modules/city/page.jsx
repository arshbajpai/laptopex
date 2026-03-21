"use client";

import { useEffect, useMemo, useState } from "react";

const INITIAL_FORM = {
  cityName: "",
  href: "",
  isActive: true,
};

function createFormFromCity(city) {
  return {
    cityName: city?.cityName || "",
    href: city?.href || "",
    isActive: city?.isActive !== false,
  };
}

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

function statusBadge(city) {
  if (city.isDeleted) {
    return "border border-rose-200 bg-rose-100 text-rose-700";
  }

  if (city.isActive === false) {
    return "border border-slate-200 bg-slate-100 text-slate-700";
  }

  return "border border-emerald-200 bg-emerald-100 text-emerald-700";
}

function statusText(city) {
  if (city.isDeleted) {
    return "Deleted";
  }

  if (city.isActive === false) {
    return "Inactive";
  }

  return "Active";
}

function normalizePreviewHref(value) {
  if (typeof value !== "string") {
    return "";
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return "";
  }

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  return `/${trimmed.replace(/^\/+/, "")}`;
}

export default function AdminCityModulePage() {
  const [cities, setCities] = useState([]);
  const [form, setForm] = useState(INITIAL_FORM);
  const [editingId, setEditingId] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rowLoadingId, setRowLoadingId] = useState("");

  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [listError, setListError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const isEditMode = Boolean(editingId);
  const submitLabel = useMemo(
    () => (isEditMode ? "Update City" : "Create City"),
    [isEditMode],
  );
  const previewHref = useMemo(() => normalizePreviewHref(form.href), [form.href]);

  async function loadCities(showLoader = false) {
    if (showLoader) {
      setLoading(true);
    }

    setListError("");
    try {
      const response = await fetch("/api/admin/modules/cities?includeDeleted=true", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setListError(data?.message || "Unable to load city module entries.");
        return;
      }

      setCities(Array.isArray(data?.cities) ? data.cities : []);
    } catch {
      setListError("Unable to load city module entries.");
    } finally {
      if (showLoader) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    loadCities(true);
  }, []);

  function resetForm() {
    setForm(INITIAL_FORM);
    setEditingId("");
    setErrors({});
    setFormError("");
  }

  function onFieldChange(key, value) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  function validateForm() {
    const nextErrors = {};

    if (!form.cityName.trim()) {
      nextErrors.cityName = "City name is required.";
    }

    if (!form.href.trim()) {
      nextErrors.href = "Link is required.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSuccessMessage("");
    setFormError("");

    if (!validateForm()) {
      return;
    }

    setSaving(true);

    const payload = {
      cityName: form.cityName.trim(),
      href: form.href.trim(),
      isActive: Boolean(form.isActive),
    };

    const endpoint = isEditMode
      ? `/api/admin/modules/cities/${editingId}`
      : "/api/admin/modules/cities";
    const method = isEditMode ? "PUT" : "POST";

    try {
      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setFormError(data?.message || "Failed to save city module entry.");
        return;
      }

      setSuccessMessage(
        isEditMode
          ? "City module entry updated successfully."
          : "City module entry created successfully.",
      );
      resetForm();
      await loadCities(false);
    } catch {
      setFormError("Failed to save city module entry.");
    } finally {
      setSaving(false);
    }
  }

  function handleEdit(city) {
    setSuccessMessage("");
    setFormError("");
    setErrors({});
    setEditingId(city._id);
    setForm(createFormFromCity(city));
  }

  async function handleDelete(city) {
    const confirmed = window.confirm("Are you sure you want to delete this city entry?");
    if (!confirmed) {
      return;
    }

    setRowLoadingId(city._id);
    setSuccessMessage("");
    setListError("");

    try {
      const response = await fetch(`/api/admin/modules/cities/${city._id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setListError(data?.message || "Failed to delete city module entry.");
        return;
      }

      if (editingId === city._id) {
        resetForm();
      }

      setSuccessMessage("City module entry deleted successfully.");
      await loadCities(false);
    } catch {
      setListError("Failed to delete city module entry.");
    } finally {
      setRowLoadingId("");
    }
  }

  async function handleRestore(city) {
    setRowLoadingId(city._id);
    setSuccessMessage("");
    setListError("");

    try {
      const response = await fetch(`/api/admin/modules/cities/${city._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDeleted: false }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setListError(data?.message || "Failed to restore city module entry.");
        return;
      }

      setSuccessMessage("City module entry restored successfully.");
      await loadCities(false);
    } catch {
      setListError("Failed to restore city module entry.");
    } finally {
      setRowLoadingId("");
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Module: City</h1>
        <p className="mt-1 text-sm text-slate-600">
          Add and manage reusable city name + link entries for city templates.
        </p>
      </div>

      {successMessage ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {successMessage}
        </p>
      ) : null}

      {listError ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {listError}
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">
              {isEditMode ? "Edit City Entry" : "Create City Entry"}
            </h2>
            {isEditMode ? (
              <button
                type="button"
                onClick={resetForm}
                className="text-sm font-medium text-slate-600 hover:text-slate-900"
              >
                Cancel
              </button>
            ) : null}
          </div>

          <div className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">City Name</label>
              <input
                type="text"
                value={form.cityName}
                onChange={(event) => onFieldChange("cityName", event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
              {errors.cityName ? <p className="mt-1 text-xs text-rose-600">{errors.cityName}</p> : null}
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Link</label>
              <input
                type="text"
                value={form.href}
                placeholder="/second-hand-laptop-in-delhi"
                onChange={(event) => onFieldChange("href", event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
              {previewHref ? (
                <p className="mt-1 text-xs text-slate-500">Normalized link: {previewHref}</p>
              ) : null}
              {errors.href ? <p className="mt-1 text-xs text-rose-600">{errors.href}</p> : null}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <label className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-700">Is Active</span>
                <button
                  type="button"
                  onClick={() => onFieldChange("isActive", !form.isActive)}
                  className={`relative h-6 w-11 rounded-full transition ${
                    form.isActive ? "bg-slate-900" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${
                      form.isActive ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </label>
            </div>

            {formError ? (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {formError}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Saving..." : submitLabel}
            </button>
          </div>
        </form>

        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          {loading ? <p className="p-6 text-sm text-slate-600">Loading city module entries...</p> : null}

          {!loading ? (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      City Name
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Link
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Status
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Created
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cities.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-sm text-slate-500">
                        No city module entries found.
                      </td>
                    </tr>
                  ) : (
                    cities.map((city) => (
                      <tr key={city._id} className="transition-colors hover:bg-slate-50">
                        <td className="px-4 py-3 font-medium text-slate-900">{city.cityName}</td>
                        <td className="px-4 py-3 text-slate-600">{city.href}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2 py-1 text-xs font-medium ${statusBadge(city)}`}
                          >
                            {statusText(city)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{toDateText(city.createdAt)}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => handleEdit(city)}
                              className="text-xs font-semibold text-slate-900 hover:underline"
                            >
                              Edit
                            </button>

                            {!city.isDeleted ? (
                              <button
                                type="button"
                                onClick={() => handleDelete(city)}
                                disabled={rowLoadingId === city._id}
                                className="text-xs font-semibold text-rose-700 hover:underline disabled:opacity-60"
                              >
                                {rowLoadingId === city._id ? "Deleting..." : "Delete"}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleRestore(city)}
                                disabled={rowLoadingId === city._id}
                                className="text-xs font-semibold text-emerald-700 hover:underline disabled:opacity-60"
                              >
                                {rowLoadingId === city._id ? "Restoring..." : "Restore"}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
