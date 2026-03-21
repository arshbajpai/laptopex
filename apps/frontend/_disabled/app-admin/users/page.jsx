"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PASSWORD_RULES_TEXT, isStrongPassword } from "@/utils/passwords";

const DEFAULT_ROLE_OPTIONS = [
  { roleId: "super_admin", roleName: "Super Admin" },
  { roleId: "sales", roleName: "Sales" },
  { roleId: "manager", roleName: "Manager" },
  { roleId: "marketing_manager", roleName: "Marketing" },
  { roleId: "operation", roleName: "Operation" },
];

const DEFAULT_LIST_STATE = {
  users: [],
  totalCount: 0,
  totalPages: 0,
  currentPage: 1,
  roleOptions: DEFAULT_ROLE_OPTIONS,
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

function roleBadgeClass(roleId) {
  if (roleId === "super_admin") {
    return "border-violet-200 bg-violet-100 text-violet-700";
  }
  if (roleId === "sales") {
    return "border-blue-200 bg-blue-100 text-blue-700";
  }
  if (roleId === "manager") {
    return "border-indigo-200 bg-indigo-100 text-indigo-700";
  }
  if (roleId === "marketing_manager" || roleId === "marketing") {
    return "border-amber-200 bg-amber-100 text-amber-700";
  }
  if (roleId === "operation") {
    return "border-cyan-200 bg-cyan-100 text-cyan-700";
  }
  return "border-slate-200 bg-slate-100 text-slate-700";
}

function getErrorMessage(data, fallback) {
  return normalizeText(data?.message) || fallback;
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

export default function AdminUsersPage() {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [clientLoading, setClientLoading] = useState(true);
  const [clientError, setClientError] = useState("");
  const [clientUsers, setClientUsers] = useState([]);

  const [searchInput, setSearchInput] = useState("");
  const [filters, setFilters] = useState({
    page: 1,
    search: "",
    role: "",
    status: "",
  });

  const [listState, setListState] = useState(DEFAULT_LIST_STATE);

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);

  const [selectedUser, setSelectedUser] = useState(null);
  const [generatedPassword, setGeneratedPassword] = useState("");

  const [createForm, setCreateForm] = useState({
    name: "",
    email: "",
    mobileNumber: "",
    whatsappNumber: "",
    role: "sales",
    password: "",
    confirmPassword: "",
  });

  const [editForm, setEditForm] = useState({
    name: "",
    mobileNumber: "",
    whatsappNumber: "",
    role: "sales",
    status: "active",
  });

  const [resetForm, setResetForm] = useState({
    mode: "generate",
    password: "",
  });

  const isSuperAdmin = Boolean(listState.currentAdmin?.isSuperAdmin);

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set("page", String(filters.page || 1));
    params.set("limit", "20");
    if (filters.search) {
      params.set("search", filters.search);
    }
    if (filters.role) {
      params.set("role", filters.role);
    }
    if (filters.status) {
      params.set("status", filters.status);
    }
    return params.toString();
  }, [filters.page, filters.role, filters.search, filters.status]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`/api/admin/users?${queryString}`, {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success) {
        setError(getErrorMessage(data, "Failed to load users."));
        return;
      }

      setListState({
        users: Array.isArray(data.users) ? data.users : [],
        totalCount: Number(data.totalCount) || 0,
        totalPages: Number(data.totalPages) || 0,
        currentPage: Number(data.currentPage) || 1,
        roleOptions:
          Array.isArray(data.roleOptions) && data.roleOptions.length > 0
            ? data.roleOptions
            : DEFAULT_ROLE_OPTIONS,
        currentAdmin: data.currentAdmin || null,
      });
    } catch {
      setError("Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, [queryString]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const loadClientUsers = useCallback(async () => {
    setClientLoading(true);
    setClientError("");

    try {
      const response = await fetch("/api/admin/users?userType=client&page=1&limit=20", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success) {
        setClientError(getErrorMessage(data, "Failed to load client users."));
        setClientUsers([]);
        return;
      }

      setClientUsers(Array.isArray(data.users) ? data.users : []);
    } catch {
      setClientError("Failed to load client users.");
      setClientUsers([]);
    } finally {
      setClientLoading(false);
    }
  }, []);

  useEffect(() => {
    loadClientUsers();
  }, [loadClientUsers]);

  function closeCreateModal() {
    setCreateModalOpen(false);
    setCreateForm({
      name: "",
      email: "",
      mobileNumber: "",
      whatsappNumber: "",
      role: "sales",
      password: "",
      confirmPassword: "",
    });
  }

  function closeEditModal() {
    setEditModalOpen(false);
    setSelectedUser(null);
  }

  function closeResetModal() {
    setResetModalOpen(false);
    setSelectedUser(null);
    setGeneratedPassword("");
    setResetForm({ mode: "generate", password: "" });
  }

  async function submitCreateUser(event) {
    event.preventDefault();
    if (submitting) {
      return;
    }

    if (!isSuperAdmin) {
      setError("Only Super Admin can create users.");
      return;
    }

    if (createForm.password !== createForm.confirmPassword) {
      setError("Password and confirm password do not match.");
      return;
    }

    if (!isStrongPassword(createForm.password)) {
      setError(PASSWORD_RULES_TEXT);
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(createForm),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success) {
        setError(getErrorMessage(data, "Failed to create user."));
        return;
      }

      setSuccess(data?.message || "User created successfully.");
      closeCreateModal();
      loadUsers();
    } catch {
      setError("Failed to create user.");
    } finally {
      setSubmitting(false);
    }
  }

  function openEditModal(user) {
    setSelectedUser(user);
    setEditForm({
      name: user?.name || "",
      mobileNumber: user?.mobileNumber || "",
      whatsappNumber: user?.whatsappNumber || "",
      role: user?.roleId || "sales",
      status: user?.status || "active",
    });
    setEditModalOpen(true);
  }

  async function submitEditUser(event) {
    event.preventDefault();
    if (!selectedUser) {
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(`/api/admin/users/${selectedUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(getErrorMessage(data, "Failed to update user."));
        return;
      }

      setSuccess(data?.message || "User updated successfully.");
      closeEditModal();
      loadUsers();
    } catch {
      setError("Failed to update user.");
    } finally {
      setSubmitting(false);
    }
  }

  function openResetPasswordModal(user) {
    setSelectedUser(user);
    setGeneratedPassword("");
    setResetForm({ mode: "generate", password: "" });
    setResetModalOpen(true);
  }

  async function submitResetPassword(event) {
    event.preventDefault();
    if (!selectedUser) {
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccess("");
    setGeneratedPassword("");

    try {
      const payload =
        resetForm.mode === "manual"
          ? {
              mode: "manual",
              password: resetForm.password,
            }
          : { mode: "generate" };

      const response = await fetch(`/api/admin/users/${selectedUser.id}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(getErrorMessage(data, "Failed to reset password."));
        return;
      }

      setSuccess(data?.message || "Password reset successfully.");
      if (data.generatedPassword) {
        setGeneratedPassword(String(data.generatedPassword));
      }
    } catch {
      setError("Failed to reset password.");
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleUserStatus(user) {
    if (!user) {
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccess("");

    const nextStatus = user.status === "active" ? "inactive" : "active";
    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(getErrorMessage(data, "Failed to update user status."));
        return;
      }

      setSuccess(data?.message || "User status updated.");
      loadUsers();
    } catch {
      setError("Failed to update user status.");
    } finally {
      setSubmitting(false);
    }
  }

  async function deleteUser(user) {
    if (!user) {
      return;
    }

    const confirmed = window.confirm(
      `Delete user "${user.name || user.email || user.id}"? This action cannot be undone.`,
    );
    if (!confirmed) {
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(getErrorMessage(data, "Failed to delete user."));
        return;
      }

      setSuccess(data?.message || "User deleted successfully.");
      loadUsers();
    } catch {
      setError("Failed to delete user.");
    } finally {
      setSubmitting(false);
    }
  }

  const canShowTable = !loading;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">User Management</h1>
          <p className="text-sm text-slate-600">
            Manage admin users, and review separate frontend client accounts.
          </p>
        </div>
        {isSuperAdmin ? (
          <div className="flex items-center gap-2">
            <Link
              href="/admin/roles"
              className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              Role Management
            </Link>
            <button
              type="button"
              onClick={() => setCreateModalOpen(true)}
              className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              Add User
            </button>
          </div>
        ) : null}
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
            value={filters.role}
            onChange={(event) => setFilters((previous) => ({ ...previous, role: event.target.value, page: 1 }))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          >
            <option value="">All Roles</option>
            {listState.roleOptions.map((roleOption) => (
              <option key={roleOption.roleId} value={roleOption.roleId}>
                {roleOption.roleName}
              </option>
            ))}
          </select>
          <select
            value={filters.status}
            onChange={(event) => setFilters((previous) => ({ ...previous, status: event.target.value, page: 1 }))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          >
            <option value="">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <div className="flex items-center gap-2">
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
                setFilters({ page: 1, search: "", role: "", status: "" });
              }}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Reset
            </button>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500">{listState.totalCount} users found</p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                User ID
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Name
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Email
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Mobile Number
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Role
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Status
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Last Login
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {!canShowTable ? (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-slate-500">
                  Loading users...
                </td>
              </tr>
            ) : listState.users.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-slate-500">
                  No users found.
                </td>
              </tr>
            ) : (
              listState.users.map((user) => (
                <tr key={user.id} className="transition hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">{user.userId}</td>
                  <td className="px-4 py-3 text-slate-900">{user.name || "-"}</td>
                  <td className="px-4 py-3 text-slate-700">{user.email || "-"}</td>
                  <td className="px-4 py-3 text-slate-700">{user.mobileNumber || "-"}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full border px-2 py-1 text-xs font-semibold ${roleBadgeClass(user.roleId)}`}>
                      {user.roleName || user.roleId || "-"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full border px-2 py-1 text-xs font-semibold ${statusBadgeClass(user.status)}`}>
                      {user.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{formatDate(user.lastLogin)}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(user)}
                        disabled={!isSuperAdmin || submitting}
                        className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => openResetPasswordModal(user)}
                        disabled={!isSuperAdmin || submitting}
                        className="rounded-lg border border-amber-300 px-2.5 py-1 text-xs font-semibold text-amber-700 transition hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Reset Password
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleUserStatus(user)}
                        disabled={!isSuperAdmin || submitting}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                          user.status === "active"
                            ? "border-rose-200 text-rose-700 hover:bg-rose-50"
                            : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                        }`}
                      >
                        {user.status === "active" ? "Deactivate" : "Activate"}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteUser(user)}
                        disabled={!isSuperAdmin || submitting}
                        className="rounded-lg border border-rose-300 px-2.5 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60"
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

      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Client Users (Frontend)</h2>
          <p className="text-sm text-slate-600">
            Frontend customers are tracked here as clients and remain separate from admin users.
          </p>
        </div>

        {clientError ? (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {clientError}
          </p>
        ) : null}

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  User ID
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
                  RFID Mapped
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {clientLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-slate-500">
                    Loading client users...
                  </td>
                </tr>
              ) : clientUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-slate-500">
                    No client users found.
                  </td>
                </tr>
              ) : (
                clientUsers.map((user) => (
                  <tr key={`client-${user.id}`} className="transition hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">{user.userId || "-"}</td>
                    <td className="px-4 py-3 text-slate-900">{user.name || "-"}</td>
                    <td className="px-4 py-3 text-slate-700">{user.email || "-"}</td>
                    <td className="px-4 py-3 text-slate-700">{user.mobileNumber || "-"}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full border px-2 py-1 text-xs font-semibold ${statusBadgeClass(user.status)}`}>
                        {user.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{formatDate(user.lastLogin)}</td>
                    <td className="px-4 py-3 text-slate-700">{Number(user.rfidCount) || 0}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {createModalOpen ? (
        <ModalShell title="Create User" onClose={closeCreateModal}>
          <form className="space-y-3" onSubmit={submitCreateUser}>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={createForm.name}
                onChange={(event) => setCreateForm((previous) => ({ ...previous, name: event.target.value }))}
                placeholder="Name"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                required
              />
              <input
                type="email"
                value={createForm.email}
                onChange={(event) => setCreateForm((previous) => ({ ...previous, email: event.target.value }))}
                placeholder="Email"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                required
              />
              <input
                type="text"
                value={createForm.mobileNumber}
                onChange={(event) =>
                  setCreateForm((previous) => ({ ...previous, mobileNumber: event.target.value }))
                }
                placeholder="Mobile Number"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                required
              />
              <input
                type="text"
                value={createForm.whatsappNumber}
                onChange={(event) =>
                  setCreateForm((previous) => ({ ...previous, whatsappNumber: event.target.value }))
                }
                placeholder="WhatsApp Number"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
              <select
                value={createForm.role}
                onChange={(event) => setCreateForm((previous) => ({ ...previous, role: event.target.value }))}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                required
              >
                {listState.roleOptions.map((option) => (
                  <option key={option.roleId} value={option.roleId}>
                    {option.roleName}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="password"
                value={createForm.password}
                onChange={(event) =>
                  setCreateForm((previous) => ({ ...previous, password: event.target.value }))
                }
                placeholder="Password"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                required
              />
              <input
                type="password"
                value={createForm.confirmPassword}
                onChange={(event) =>
                  setCreateForm((previous) => ({
                    ...previous,
                    confirmPassword: event.target.value,
                  }))
                }
                placeholder="Confirm Password"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                required
              />
            </div>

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
                {submitting ? "Creating..." : "Create User"}
              </button>
            </div>
          </form>
        </ModalShell>
      ) : null}

      {editModalOpen ? (
        <ModalShell title="Edit User" onClose={closeEditModal}>
          <form className="space-y-3" onSubmit={submitEditUser}>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={editForm.name}
                onChange={(event) => setEditForm((previous) => ({ ...previous, name: event.target.value }))}
                placeholder="Name"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                required
              />
              <input
                type="email"
                value={selectedUser?.email || ""}
                disabled
                className="rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500"
              />
              <input
                type="text"
                value={editForm.mobileNumber}
                onChange={(event) =>
                  setEditForm((previous) => ({ ...previous, mobileNumber: event.target.value }))
                }
                placeholder="Mobile Number"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                required
              />
              <input
                type="text"
                value={editForm.whatsappNumber}
                onChange={(event) =>
                  setEditForm((previous) => ({ ...previous, whatsappNumber: event.target.value }))
                }
                placeholder="WhatsApp Number"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
              <select
                value={editForm.role}
                onChange={(event) => setEditForm((previous) => ({ ...previous, role: event.target.value }))}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                required
              >
                {listState.roleOptions.map((option) => (
                  <option key={option.roleId} value={option.roleId}>
                    {option.roleName}
                  </option>
                ))}
              </select>
              <select
                value={editForm.status}
                onChange={(event) => setEditForm((previous) => ({ ...previous, status: event.target.value }))}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                required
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

      {resetModalOpen ? (
        <ModalShell title="Reset Password" onClose={closeResetModal}>
          <form className="space-y-3" onSubmit={submitResetPassword}>
            <p className="text-sm text-slate-700">
              Reset password for <span className="font-semibold">{selectedUser?.name}</span>
            </p>
            <div className="flex flex-wrap gap-3">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="radio"
                  name="resetMode"
                  value="generate"
                  checked={resetForm.mode === "generate"}
                  onChange={() => setResetForm((previous) => ({ ...previous, mode: "generate" }))}
                />
                Generate New Password
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="radio"
                  name="resetMode"
                  value="manual"
                  checked={resetForm.mode === "manual"}
                  onChange={() => setResetForm((previous) => ({ ...previous, mode: "manual" }))}
                />
                Manual Password
              </label>
            </div>

            {resetForm.mode === "manual" ? (
              <input
                type="password"
                value={resetForm.password}
                onChange={(event) => setResetForm((previous) => ({ ...previous, password: event.target.value }))}
                placeholder="Enter new password"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                required
              />
            ) : null}

            {generatedPassword ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Generated Password: <span className="font-mono font-semibold">{generatedPassword}</span>
              </p>
            ) : null}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeResetModal}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                {submitting ? "Resetting..." : "Reset Password"}
              </button>
            </div>
          </form>
        </ModalShell>
      ) : null}
    </section>
  );
}
