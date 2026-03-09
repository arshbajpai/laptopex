"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export default function AdminSeoPage() {
  const [robotsContent, setRobotsContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadSeoSettings() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch("/api/admin/seo", {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          if (!cancelled) {
            setError(data?.message || "Failed to load SEO settings.");
          }
          return;
        }

        if (!cancelled) {
          setRobotsContent(data?.settings?.robotsContent || "");
        }
      } catch {
        if (!cancelled) {
          setError("Failed to load SEO settings.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadSeoSettings();

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSave(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/admin/seo", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ robotsContent }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.message || "Failed to save SEO settings.");
        return;
      }

      setSuccess("robots.txt content saved successfully.");
    } catch {
      setError("Failed to save SEO settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-slate-900">SEO Management</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/seo/redirects"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Redirect Manager
          </Link>
          <Link
            href="/admin/seo/404-errors"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            404 Errors
          </Link>
        </div>
      </div>

      {error ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {success}
        </p>
      ) : null}

      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <label className="mb-2 block text-sm font-medium text-slate-700">
          robots.txt content
        </label>
        <textarea
          rows={18}
          value={robotsContent}
          onChange={(event) => setRobotsContent(event.target.value)}
          disabled={loading || saving}
          className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 disabled:cursor-not-allowed disabled:opacity-60"
        />

        <div className="mt-4">
          <button
            type="submit"
            disabled={loading || saving}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </form>
    </section>
  );
}
