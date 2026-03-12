"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { dispatchCustomerAuthRequired } from "@/utils/customerAuthClient";
import { getPasswordStrength, PASSWORD_RULES_TEXT } from "@/utils/passwords";
import { executeRecaptcha } from "@/utils/recaptchaClient";

export default function ResetPasswordClient() {
  const searchParams = useSearchParams();
  const token = String(searchParams?.get("token") || "").trim();

  const [form, setForm] = useState({
    password: "",
    confirmPassword: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const strength = useMemo(() => getPasswordStrength(form.password), [form.password]);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      const recaptchaToken = await executeRecaptcha("auth_reset_password");
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          password: form.password,
          confirmPassword: form.confirmPassword,
          recaptchaToken,
        }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success) {
        setError(data?.message || "Unable to reset password.");
        return;
      }

      setSuccess(data?.message || "Password reset successful.");
      setForm({
        password: "",
        confirmPassword: "",
      });
    } catch {
      setError("Unable to reset password right now.");
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <section className="rounded-2xl border border-rose-200 bg-rose-50 p-6">
        <h1 className="text-xl font-bold text-rose-800">Invalid reset link</h1>
        <p className="mt-2 text-sm text-rose-700">The password reset token is missing.</p>
      </section>
    );
  }

  return (
    <section className="mx-auto w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h1 className="text-2xl font-bold text-slate-900">Reset Password</h1>
      <p className="mt-1 text-sm text-slate-600">Set a new password for your LaptopEx account.</p>

      {error ? (
        <p className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
          {success}
        </p>
      ) : null}

      <form className="mt-4 space-y-3" onSubmit={submit}>
        <input
          type="password"
          value={form.password}
          onChange={(event) => setForm((previous) => ({ ...previous, password: event.target.value }))}
          placeholder="New Password"
          className="h-12 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
          required
        />
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
          <p>
            Strength: <span className="font-semibold text-slate-900">{strength.label}</span>
          </p>
          <p className="mt-1">{PASSWORD_RULES_TEXT}</p>
        </div>
        <input
          type="password"
          value={form.confirmPassword}
          onChange={(event) =>
            setForm((previous) => ({ ...previous, confirmPassword: event.target.value }))
          }
          placeholder="Confirm Password"
          className="h-12 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
          required
        />
        <button
          type="submit"
          disabled={loading}
          className="h-12 w-full rounded-xl bg-[#ead585] text-sm font-semibold text-slate-900 transition hover:bg-[#dbc56f] disabled:opacity-60"
        >
          {loading ? "Resetting..." : "Reset Password"}
        </button>
      </form>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() =>
            dispatchCustomerAuthRequired({
              mode: "login",
              intent: "reset-password",
            })
          }
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          Open Login Popup
        </button>
        <Link
          href="/"
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          Back to Home
        </Link>
      </div>
    </section>
  );
}
