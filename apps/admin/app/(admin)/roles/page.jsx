"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

function normalizeText(value) {
  return String(value || "").trim();
}

function slugifyRoleKey(value) {
  return normalizeText(value)
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function ModalShell({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/45 p-4">
      <div className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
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

function EmptyRolePermissions(catalog = []) {
  return (catalog || []).flatMap((group) =>
    (group.items || []).map((item) => ({ key: item.key, canView: true, canEdit: true })),
  );
}

function ensurePermissionRows(catalog, input) {
  const incoming = Array.isArray(input) ? input : [];
  const map = new Map(
    incoming.map((row) => [
      normalizeText(row?.key),
      { canView: Boolean(row?.canView), canEdit: Boolean(row?.canEdit) },
    ]),
  );
  return (catalog || []).flatMap((group) =>
    (group.items || []).map((item) => {
      const row = map.get(item.key);
      return {
        key: item.key,
        canView: Boolean(row?.canView) || Boolean(row?.canEdit),
        canEdit: Boolean(row?.canEdit),
      };
    }),
  );
}

function getGroupPermissionKeys(group) {
  return Array.isArray(group?.items)
    ? group.items.map((item) => normalizeText(item?.key)).filter(Boolean)
    : [];
}

const DEFAULT_ROLE_FORM = {
  id: "",
  name: "",
  key: "",
  description: "",
  baseRole: "sales",
  isActive: true,
  permissions: [],
};

export default function AdminRolesPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [roles, setRoles] = useState([]);
  const [permissionCatalog, setPermissionCatalog] = useState([]);
  const [baseRoleOptions, setBaseRoleOptions] = useState([]);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [formMode, setFormMode] = useState("create");
  const [formState, setFormState] = useState(DEFAULT_ROLE_FORM);

  const permissionLookup = useMemo(() => {
    const map = new Map();
    (formState.permissions || []).forEach((row) => {
      const key = normalizeText(row?.key);
      if (!key) {
        return;
      }
      map.set(key, {
        canView: Boolean(row?.canView),
        canEdit: Boolean(row?.canEdit),
      });
    });
    return map;
  }, [formState.permissions]);

  const allPermissionsEnabled = useMemo(() => {
    const rows = formState.permissions || [];
    return rows.length > 0 && rows.every((row) => Boolean(row?.canView) && Boolean(row?.canEdit));
  }, [formState.permissions]);

  const loadRoles = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/roles", { method: "GET", cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(normalizeText(data?.message) || "Failed to load roles.");
        setRoles([]);
        setPermissionCatalog([]);
        return;
      }

      setRoles(Array.isArray(data.roles) ? data.roles : []);
      setPermissionCatalog(Array.isArray(data.permissionCatalog) ? data.permissionCatalog : []);
      setBaseRoleOptions(Array.isArray(data.baseRoleOptions) ? data.baseRoleOptions : []);
      setIsSuperAdmin(true);
    } catch {
      setError("Failed to load roles.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRoles();
  }, [loadRoles]);

  function openCreateModal() {
    setFormMode("create");
    setFormState({
      ...DEFAULT_ROLE_FORM,
      baseRole: baseRoleOptions?.[0]?.roleId || "sales",
      permissions: EmptyRolePermissions(permissionCatalog),
    });
    setModalOpen(true);
  }

  function openEditModal(role) {
    setFormMode("edit");
    setFormState({
      id: role?.id || "",
      name: role?.name || "",
      key: role?.key || "",
      description: role?.description || "",
      baseRole: role?.baseRole || "sales",
      isActive: role?.isActive !== false,
      permissions: ensurePermissionRows(permissionCatalog, role?.permissions),
    });
    setModalOpen(true);
  }

  function closeModal() {
    if (saving) {
      return;
    }
    setModalOpen(false);
  }

  function setPermissionValue(key, field, value) {
    setFormState((previous) => ({
      ...previous,
      permissions: (previous.permissions || []).map((row) => {
        if (row.key !== key) {
          return row;
        }
        if (field === "canEdit") {
          return { ...row, canEdit: Boolean(value), canView: Boolean(value) || row.canView };
        }
        if (field === "canView") {
          return {
            ...row,
            canView: Boolean(value),
            canEdit: Boolean(value) ? row.canEdit : false,
          };
        }
        return row;
      }),
    }));
  }

  function setAllPermissions(enabled) {
    setFormState((previous) => ({
      ...previous,
      permissions: (previous.permissions || []).map((row) => ({
        ...row,
        canView: Boolean(enabled),
        canEdit: Boolean(enabled),
      })),
    }));
  }

  function setGroupPermissions(groupKeys, enabled) {
    const groupKeySet = new Set(groupKeys);
    setFormState((previous) => ({
      ...previous,
      permissions: (previous.permissions || []).map((row) => {
        if (!groupKeySet.has(normalizeText(row?.key))) {
          return row;
        }
        return {
          ...row,
          canView: Boolean(enabled),
          canEdit: Boolean(enabled),
        };
      }),
    }));
  }

  async function submitRole(event) {
    event.preventDefault();
    if (!isSuperAdmin || saving) {
      return;
    }

    const name = normalizeText(formState.name);
    const key = slugifyRoleKey(formState.key || name);
    if (!name || !key) {
      setError("Role name and key are required.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    const payload = {
      name,
      key,
      description: normalizeText(formState.description),
      baseRole: normalizeText(formState.baseRole),
      isActive: Boolean(formState.isActive),
      permissions: ensurePermissionRows(permissionCatalog, formState.permissions),
    };

    try {
      const response = await fetch(
        formMode === "create" ? "/api/admin/roles" : `/api/admin/roles/${formState.id}`,
        {
          method: formMode === "create" ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(normalizeText(data?.message) || "Failed to save role.");
        return;
      }

      setSuccess(normalizeText(data?.message) || "Role saved.");
      setModalOpen(false);
      await loadRoles();
    } catch {
      setError("Failed to save role.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteRole(role) {
    if (!role?.id || role?.isSystem) {
      return;
    }

    const confirmDelete = window.confirm(`Delete role "${role.name}"?`);
    if (!confirmDelete) {
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch(`/api/admin/roles/${role.id}`, { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(normalizeText(data?.message) || "Failed to delete role.");
        return;
      }
      setSuccess(normalizeText(data?.message) || "Role deleted.");
      await loadRoles();
    } catch {
      setError("Failed to delete role.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Role Management</h1>
          <p className="text-sm text-slate-600">Create roles and define module access (view/edit).</p>
        </div>
        {isSuperAdmin ? (
          <button
            type="button"
            onClick={openCreateModal}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Add Role
          </button>
        ) : null}
      </div>

      {error ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>
      ) : null}
      {success ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {success}
        </p>
      ) : null}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        {loading ? (
          <p className="text-sm text-slate-600">Loading roles...</p>
        ) : roles.length === 0 ? (
          <p className="text-sm text-slate-600">No roles found.</p>
        ) : (
          <div className="space-y-3">
            {roles.map((role) => (
              <article
                key={role.id}
                className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">{role.name}</h2>
                    <p className="text-sm text-slate-600">
                      Key: {role.key} | Base Role: {role.baseRole}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {role.isSystem ? "System Role" : "Custom Role"} |{" "}
                      {role.isActive ? "Active" : "Inactive"}
                    </p>
                  </div>
                  {isSuperAdmin ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(role)}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 transition hover:bg-white"
                      >
                        Edit
                      </button>
                      {!role.isSystem ? (
                        <button
                          type="button"
                          onClick={() => deleteRole(role)}
                          className="rounded-lg border border-rose-300 px-3 py-1.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-50"
                        >
                          Delete
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {modalOpen ? (
        <ModalShell title={formMode === "create" ? "Create Role" : "Edit Role"} onClose={closeModal}>
          <form onSubmit={submitRole} className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Role Name</label>
                <input
                  type="text"
                  value={formState.name}
                  onChange={(event) => {
                    const nextName = event.target.value;
                    setFormState((previous) => {
                      const shouldAutoGenerateKey = formMode === "create";
                      return {
                        ...previous,
                        name: nextName,
                        key: shouldAutoGenerateKey ? slugifyRoleKey(nextName) : previous.key,
                      };
                    });
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Role Key</label>
                <input
                  type="text"
                  value={formState.key}
                  onChange={(event) =>
                    setFormState((previous) => ({ ...previous, key: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  required
                />
                <p className="mt-1 text-xs text-slate-500">Auto-generated from role name (editable).</p>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Base Role</label>
                <select
                  value={formState.baseRole}
                  onChange={(event) =>
                    setFormState((previous) => ({ ...previous, baseRole: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                >
                  {baseRoleOptions.map((option) => (
                    <option key={option.roleId} value={option.roleId}>
                      {option.roleName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Status</label>
                <select
                  value={formState.isActive ? "active" : "inactive"}
                  onChange={(event) =>
                    setFormState((previous) => ({
                      ...previous,
                      isActive: event.target.value === "active",
                    }))
                  }
                  disabled={Boolean(formState.id) && roles.find((row) => row.id === formState.id)?.isSystem}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Description</label>
              <textarea
                rows={2}
                value={formState.description}
                onChange={(event) =>
                  setFormState((previous) => ({ ...previous, description: event.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">Permissions</h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAllPermissions(true)}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllPermissions(false)}
                    disabled={!allPermissionsEnabled && (formState.permissions || []).every((row) => !row?.canView && !row?.canEdit)}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Unselect All
                  </button>
                </div>
              </div>
              {(permissionCatalog || []).map((group) => (
                <div key={group.section} className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-slate-900">{group.section}</h4>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setGroupPermissions(getGroupPermissionKeys(group), true)}
                        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                      >
                        Select
                      </button>
                      <button
                        type="button"
                        onClick={() => setGroupPermissions(getGroupPermissionKeys(group), false)}
                        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                      >
                        Unselect
                      </button>
                    </div>
                  </div>
                  <div className="mt-2 grid gap-2 md:grid-cols-2">
                    {(group.items || []).map((item) => {
                      const row = permissionLookup.get(item.key) || { canView: false, canEdit: false };
                      return (
                        <div
                          key={item.key}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                        >
                          <p className="text-sm font-medium text-slate-800">{item.label}</p>
                          <p className="text-xs text-slate-500">{item.key}</p>
                          <div className="mt-2 flex items-center gap-4">
                            <label className="inline-flex items-center gap-1 text-sm text-slate-700">
                              <input
                                type="checkbox"
                                checked={Boolean(row.canView)}
                                onChange={(event) =>
                                  setPermissionValue(item.key, "canView", event.target.checked)
                                }
                              />
                              View
                            </label>
                            <label className="inline-flex items-center gap-1 text-sm text-slate-700">
                              <input
                                type="checkbox"
                                checked={Boolean(row.canEdit)}
                                onChange={(event) =>
                                  setPermissionValue(item.key, "canEdit", event.target.checked)
                                }
                              />
                              Edit
                            </label>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={closeModal}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {saving ? "Saving..." : formMode === "create" ? "Create Role" : "Save Role"}
              </button>
            </div>
          </form>
        </ModalShell>
      ) : null}
    </section>
  );
}
