"use client";

import { useEffect, useState } from "react";
import {
  dispatchCustomerAuthRequired,
  dispatchCustomerAuthUpdated,
  fetchCurrentCustomer,
} from "@/utils/customerAuthClient";

export default function MyAccountClient() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      setLoading(true);
      const session = await fetchCurrentCustomer();
      if (cancelled) {
        return;
      }
      setUser(session.authenticated ? session.user : null);
      setLoading(false);
    }

    loadProfile();
    return () => {
      cancelled = true;
    };
  }, []);

  async function logout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Ignore network errors.
    } finally {
      setUser(null);
      dispatchCustomerAuthUpdated({
        authenticated: false,
        user: null,
      });
      setMessage("You have been logged out.");
    }
  }

  if (loading) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-sm text-slate-600">Loading account...</p>
      </section>
    );
  }

  if (!user) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">My Account</h1>
        <p className="mt-2 text-sm text-slate-600">
          Please login to view your account details.
        </p>
        <button
          type="button"
          onClick={() =>
            dispatchCustomerAuthRequired({
              mode: "login",
              intent: "my-account",
            })
          }
          className="mt-4 rounded-lg bg-[#ead585] px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-[#dbc56f]"
        >
          Login
        </button>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h1 className="text-2xl font-bold text-slate-900">My Account</h1>
      {message ? (
        <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
          {message}
        </p>
      ) : null}

      <dl className="mt-5 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <dt className="text-xs uppercase tracking-wide text-slate-500">Name</dt>
          <dd className="mt-1 text-sm font-semibold text-slate-900">{user.name || "-"}</dd>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <dt className="text-xs uppercase tracking-wide text-slate-500">Email</dt>
          <dd className="mt-1 text-sm font-semibold text-slate-900">{user.email || "-"}</dd>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <dt className="text-xs uppercase tracking-wide text-slate-500">Phone</dt>
          <dd className="mt-1 text-sm font-semibold text-slate-900">{user.phone || "-"}</dd>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <dt className="text-xs uppercase tracking-wide text-slate-500">Login Type</dt>
          <dd className="mt-1 text-sm font-semibold capitalize text-slate-900">
            {user.loginType || "password"}
          </dd>
        </div>
      </dl>

      <button
        type="button"
        onClick={logout}
        className="mt-6 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-100"
      >
        Logout
      </button>
    </section>
  );
}
