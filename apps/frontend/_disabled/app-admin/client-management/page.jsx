"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

const DEFAULT_LIST_STATE = {
  clients: [],
  totalCount: 0,
  totalPages: 0,
  currentPage: 1,
  currentAdmin: null,
};

function normalizeText(value) {
  return String(value || "").trim();
}

function formatDate(value) {
  if (!value) {
    return "-";
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "-";
  }
  return parsed.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function statusBadgeClass(status) {
  if (status === "active") {
    return "border-emerald-200 bg-emerald-100 text-emerald-700";
  }
  return "border-rose-200 bg-rose-100 text-rose-700";
}

function getErrorMessage(data, fallback) {
  return normalizeText(data?.message) || fallback;
}

function normalizePhoneDigits(value) {
  return normalizeText(value).replace(/\D+/g, "");
}

function ModalShell({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/45 p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-500 transition hover:bg-slate-100"
            aria-label="Close"
          >
            X
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

function hasEditPermission(admin) {
  if (admin?.isSuperAdmin) {
    return true;
  }
  const tokens = Array.isArray(admin?.permissions) ? admin.permissions : [];
  return tokens.includes("admin.users:edit");
}

export default function AdminClientManagementPage() {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [generatedPassword, setGeneratedPassword] = useState("");

  const [searchInput, setSearchInput] = useState("");
  const [filters, setFilters] = useState({
    page: 1,
    search: "",
    status: "",
  });

  const [listState, setListState] = useState(DEFAULT_LIST_STATE);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [selectedClient, setSelectedClient] = useState(null);

  const [createForm, setCreateForm] = useState({
    name: "",
    email: "",
    mobileNumber: "",
  });

  const [editForm, setEditForm] = useState({
    name: "",
    mobileNumber: "",
    status: "active",
  });

  const canEdit = useMemo(
    () => hasEditPermission(listState.currentAdmin),
    [listState.currentAdmin],
  );

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set("page", String(filters.page || 1));
    params.set("limit", "20");
    if (filters.search) {
      params.set("search", filters.search);
    }
    if (filters.status) {
      params.set("status", filters.status);
    }
    return params.toString();
  }, [filters.page, filters.search, filters.status]);

  const loadClients = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`/api/admin/client-users?${queryString}`, {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(getErrorMessage(data, "Failed to load client users."));
        return;
      }

      setListState({
        clients: Array.isArray(data.clients) ? data.clients : [],
        totalCount: Number(data.totalCount) || 0,
        totalPages: Number(data.totalPages) || 0,
        currentPage: Number(data.currentPage) || 1,
        currentAdmin: data.currentAdmin || null,
      });
    } catch {
      setError("Failed to load client users.");
    } finally {
      setLoading(false);
    }
  }, [queryString]);

  useEffect(() => {
    loadClients();
  }, [loadClients]);

  function closeCreateModal() {
    setCreateModalOpen(false);
    setCreateForm({
      name: "",
      email: "",
      mobileNumber: "",
    });
  }

  function closeEditModal() {
    setEditModalOpen(false);
    setSelectedClient(null);
    setEditForm({
      name: "",
      mobileNumber: "",
      status: "active",
    });
  }

  function openEditModal(client) {
    setSelectedClient(client);
    setEditForm({
      name: client?.name || "",
      mobileNumber: client?.mobileNumber || "",
      status: client?.status || "active",
    });
    setEditModalOpen(true);
  }

  async function submitCreateClient(event) {
    event.preventDefault();
    if (submitting) {
      return;
    }

    const mobileDigits = normalizePhoneDigits(createForm.mobileNumber);
    if (mobileDigits.length < 10 || mobileDigits.length > 15) {
      setError("Please enter a valid mobile number.");
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccess("");
    setGeneratedPassword("");

    try {
      const response = await fetch("/api/admin/client-users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(createForm),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(getErrorMessage(data, "Failed to create client user."));
        return;
      }

      setSuccess(data?.message || "Client user created successfully.");
      if (!data?.emailSent && data?.generatedPassword) {
        setGeneratedPassword(String(data.generatedPassword));
      }
      closeCreateModal();
      await loadClients();
    } catch {
      setError("Failed to create client user.");
    } finally {
      setSubmitting(false);
    }
  }

  async function submitEditClient(event) {
    event.preventDefault();
    if (!selectedClient?.id || submitting) {
      return;
    }

    const mobileDigits = normalizePhoneDigits(editForm.mobileNumber);
    if (mobileDigits.length < 10 || mobileDigits.length > 15) {
      setError("Please enter a valid mobile number.");
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(`/api/admin/client-users/${selectedClient.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(getErrorMessage(data, "Failed to update client user."));
        return;
      }

      setSuccess(data?.message || "Client user updated successfully.");
      closeEditModal();
      await loadClients();
    } catch {
      setError("Failed to update client user.");
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleClientStatus(client) {
    if (!client?.id || submitting) {
      return;
    }

    const nextStatus = client.status === "active" ? "inactive" : "active";
    setSubmitting(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(`/api/admin/client-users/${client.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(getErrorMessage(data, "Failed to update client status."));
        return;
      }

      setSuccess(data?.message || "Client status updated successfully.");
      await loadClients();
    } catch {
      setError("Failed to update client status.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Client Management</h1>
          <p className="text-sm text-slate-600">
            Create and manage client users, then place orders directly for selected clients.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateModalOpen(true)}
          disabled={!canEdit}
          className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Add Client User
        </button>
      </div>

      {error ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {success}
        </p>
      ) : null}
      {generatedPassword ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Email delivery failed. Temporary password:{" "}
          <span className="font-semibold">{generatedPassword}</span>
        </p>
      ) : null}

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 md:grid-cols-4">
          <input
            type="text"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search by name, email, mobile..."
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
          <select
            value={filters.status}
            onChange={(event) =>
              setFilters((previous) => ({ ...previous, status: event.target.value, page: 1 }))
            }
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          >
            <option value="">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <div className="flex items-center gap-2 md:col-span-2">
            <button
              type="button"
              onClick={() =>
                setFilters((previous) => ({
                  ...previous,
                  search: normalizeText(searchInput),
                  page: 1,
                }))
              }
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              Search
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                setFilters({ page: 1, search: "", status: "" });
              }}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Reset
            </button>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500">{listState.totalCount} clients found</p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Client ID
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Name
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Email
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Mobile
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Status
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Last Login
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
            {loading ? (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-slate-500">
                  Loading client users...
                </td>
              </tr>
            ) : listState.clients.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-slate-500">
                  No client users found.
                </td>
              </tr>
            ) : (
              listState.clients.map((client) => (
                <tr key={client.id} className="transition hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">{client.userId}</td>
                  <td className="px-4 py-3 text-slate-900">{client.name || "-"}</td>
                  <td className="px-4 py-3 text-slate-700">{client.email || "-"}</td>
                  <td className="px-4 py-3 text-slate-700">{client.mobileNumber || "-"}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full border px-2 py-1 text-xs font-semibold ${statusBadgeClass(
                        client.status,
                      )}`}
                    >
                      {client.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{formatDate(client.lastLogin)}</td>
                  <td className="px-4 py-3 text-slate-700">{formatDate(client.createdAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      <Link
                        href={`/admin/client-management/orders/new?clientId=${encodeURIComponent(client.id)}`}
                        className="rounded-lg border border-blue-300 px-2.5 py-1 text-xs font-semibold text-blue-700 transition hover:bg-blue-50"
                      >
                        Create Order
                      </Link>
                      <button
                        type="button"
                        onClick={() => openEditModal(client)}
                        disabled={!canEdit || submitting}
                        className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleClientStatus(client)}
                        disabled={!canEdit || submitting}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                          client.status === "active"
                            ? "border-rose-200 text-rose-700 hover:bg-rose-50"
                            : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                        }`}
                      >
                        {client.status === "active" ? "Deactivate" : "Activate"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <p className="text-sm text-slate-600">
          Page {listState.totalPages === 0 ? 0 : listState.currentPage} of {listState.totalPages}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={listState.currentPage <= 1}
            onClick={() =>
              setFilters((previous) => ({
                ...previous,
                page: Math.max(1, previous.page - 1),
              }))
            }
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={listState.currentPage >= listState.totalPages}
            onClick={() =>
              setFilters((previous) => ({
                ...previous,
                page: previous.page + 1,
              }))
            }
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </div>

      {createModalOpen ? (
        <ModalShell title="Create Client User" onClose={closeCreateModal}>
          <form className="space-y-3" onSubmit={submitCreateClient}>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={createForm.name}
                onChange={(event) =>
                  setCreateForm((previous) => ({ ...previous, name: event.target.value }))
                }
                placeholder="Full name"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                required
              />
              <input
                type="email"
                value={createForm.email}
                onChange={(event) =>
                  setCreateForm((previous) => ({ ...previous, email: event.target.value }))
                }
                placeholder="Email address"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                required
              />
              <input
                type="text"
                value={createForm.mobileNumber}
                onChange={(event) =>
                  setCreateForm((previous) => ({ ...previous, mobileNumber: event.target.value }))
                }
                placeholder="Mobile number"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 sm:col-span-2"
                required
              />
            </div>

            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              A random password will be generated and emailed to the client automatically.
            </p>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeCreateModal}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                {submitting ? "Creating..." : "Create Client"}
              </button>
            </div>
          </form>
        </ModalShell>
      ) : null}

      {editModalOpen && selectedClient ? (
        <ModalShell title="Edit Client User" onClose={closeEditModal}>
          <form className="space-y-3" onSubmit={submitEditClient}>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={editForm.name}
                onChange={(event) =>
                  setEditForm((previous) => ({ ...previous, name: event.target.value }))
                }
                placeholder="Full name"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                required
              />
              <input
                type="email"
                value={selectedClient.email}
                disabled
                className="rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500"
              />
              <input
                type="text"
                value={editForm.mobileNumber}
                onChange={(event) =>
                  setEditForm((previous) => ({
                    ...previous,
                    mobileNumber: event.target.value,
                  }))
                }
                placeholder="Mobile number"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                required
              />
              <select
                value={editForm.status}
                onChange={(event) =>
                  setEditForm((previous) => ({ ...previous, status: event.target.value }))
                }
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeEditModal}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                {submitting ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </ModalShell>
      ) : null}
    </section>
  );
}
