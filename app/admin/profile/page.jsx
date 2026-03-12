"use client";

import { useEffect, useState } from "react";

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

export default function AdminProfilePage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({
    name: "",
    mobileNumber: "",
    whatsappNumber: "",
    currentPassword: "",
    newPassword: "",
    confirmNewPassword: "",
  });

  async function loadProfile() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/profile", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(normalizeText(data?.message) || "Failed to load profile.");
        return;
      }

      const nextProfile = data.profile || null;
      setProfile(nextProfile);
      setForm((previous) => ({
        ...previous,
        name: nextProfile?.name || "",
        mobileNumber: nextProfile?.mobileNumber || "",
        whatsappNumber: nextProfile?.whatsappNumber || "",
      }));
    } catch {
      setError("Failed to load profile.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProfile();
  }, []);

  async function submitProfile(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const payload = {
        name: form.name,
        mobileNumber: form.mobileNumber,
        whatsappNumber: form.whatsappNumber,
      };

      if (form.currentPassword || form.newPassword || form.confirmNewPassword) {
        payload.currentPassword = form.currentPassword;
        payload.newPassword = form.newPassword;
        payload.confirmNewPassword = form.confirmNewPassword;
      }

      const response = await fetch("/api/admin/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(normalizeText(data?.message) || "Failed to update profile.");
        return;
      }

      setSuccess(normalizeText(data?.message) || "Profile updated.");
      const nextProfile = data.profile || null;
      setProfile(nextProfile);
      setForm((previous) => ({
        ...previous,
        name: nextProfile?.name || previous.name,
        mobileNumber: nextProfile?.mobileNumber || previous.mobileNumber,
        whatsappNumber: nextProfile?.whatsappNumber || previous.whatsappNumber,
        currentPassword: "",
        newPassword: "",
        confirmNewPassword: "",
      }));
    } catch {
      setError("Failed to update profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">My Profile</h1>
        <p className="text-sm text-slate-600">Update your profile and account password.</p>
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

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-600">Loading profile...</p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
          <form
            onSubmit={submitProfile}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <h2 className="text-lg font-semibold text-slate-900">Profile Details</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Name
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(event) => setForm((previous) => ({ ...previous, name: event.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Email
                </label>
                <input
                  type="email"
                  value={profile?.email || ""}
                  disabled
                  className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Mobile Number
                </label>
                <input
                  type="text"
                  value={form.mobileNumber}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, mobileNumber: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  WhatsApp Number
                </label>
                <input
                  type="text"
                  value={form.whatsappNumber}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, whatsappNumber: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>

            <h3 className="mt-6 text-sm font-semibold uppercase tracking-wide text-slate-700">
              Change Password
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <input
                type="password"
                value={form.currentPassword}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, currentPassword: event.target.value }))
                }
                placeholder="Current Password"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
              <input
                type="password"
                value={form.newPassword}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, newPassword: event.target.value }))
                }
                placeholder="New Password"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
              <input
                type="password"
                value={form.confirmNewPassword}
                onChange={(event) =>
                  setForm((previous) => ({
                    ...previous,
                    confirmNewPassword: event.target.value,
                  }))
                }
                placeholder="Confirm New Password"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 sm:col-span-2"
              />
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={loadProfile}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Reload
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                {saving ? "Saving..." : "Save Profile"}
              </button>
            </div>
          </form>

          <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Account Info</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-500">Role</dt>
                <dd className="mt-1 font-semibold text-slate-900">
                  {profile?.accessRoleName || profile?.roleName || "-"}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-500">Status</dt>
                <dd className="mt-1 font-semibold capitalize text-slate-900">{profile?.status || "-"}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-500">Last Login</dt>
                <dd className="mt-1 font-semibold text-slate-900">{formatDate(profile?.lastLogin)}</dd>
              </div>
            </dl>
          </aside>
        </div>
      )}
    </section>
  );
}
