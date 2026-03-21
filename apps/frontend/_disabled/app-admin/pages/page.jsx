"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { createDefaultHomePageData } from "@/config/home-page-defaults";
import { STATIC_PAGE_DEFINITIONS } from "@/config/static-pages-config";

function toDateText(value) {
  if (!value) {
    return "-";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return date.toLocaleString();
}

function toQuickEditFromDraft(draft, hasPublished = false) {
  const seo = draft?.seo || {};
  return {
    status: hasPublished ? "public" : "draft",
    metaTitle: seo?.metaTitle || "",
    metaDescription: seo?.metaDescription || "",
    ogTitle: seo?.ogTitle || "",
    ogDescription: seo?.ogDescription || "",
    ogImage: seo?.ogImage || "",
    canonical: seo?.canonical || "",
    index: seo?.index !== false,
  };
}

export default function AdminCmsPagesPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickSaving, setQuickSaving] = useState(false);

  const [draft, setDraft] = useState(createDefaultHomePageData());
  const [hasPublished, setHasPublished] = useState(false);
  const [draftUpdatedAt, setDraftUpdatedAt] = useState("");
  const [publishedAt, setPublishedAt] = useState("");
  const [quickEdit, setQuickEdit] = useState(
    toQuickEditFromDraft(createDefaultHomePageData(), false),
  );

  function applyHomePayload(payload) {
    const nextDraft = payload?.draft || createDefaultHomePageData();
    const nextHasPublished = Boolean(payload?.hasPublished);
    setDraft(nextDraft);
    setHasPublished(nextHasPublished);
    setDraftUpdatedAt(payload?.draftUpdatedAt || "");
    setPublishedAt(payload?.publishedAt || "");
    setQuickEdit((previous) => ({
      ...toQuickEditFromDraft(nextDraft, nextHasPublished),
      status: previous?.status || (nextHasPublished ? "public" : "draft"),
    }));
  }

  const loadHomePage = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/pages/home", {
        method: "GET",
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to load Home Page.");
        return;
      }

      applyHomePayload(payload);
    } catch {
      setError("Failed to load Home Page.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHomePage();
  }, [loadHomePage]);

  async function saveQuickEdit() {
    setQuickSaving(true);
    setError("");
    setSuccessMessage("");

    const nextDraft = {
      ...(draft || createDefaultHomePageData()),
      seo: {
        ...(draft?.seo || {}),
        metaTitle: quickEdit.metaTitle || "",
        metaDescription: quickEdit.metaDescription || "",
        ogTitle: quickEdit.ogTitle || "",
        ogDescription: quickEdit.ogDescription || "",
        ogImage: quickEdit.ogImage || "",
        canonical: quickEdit.canonical || "",
        index: Boolean(quickEdit.index),
      },
    };

    try {
      const saveDraftResponse = await fetch("/api/admin/pages/home", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ homePage: nextDraft }),
      });
      const saveDraftPayload = await saveDraftResponse.json().catch(() => ({}));

      if (!saveDraftResponse.ok || !saveDraftPayload?.success) {
        setError(saveDraftPayload?.message || "Failed to save quick edit.");
        return;
      }

      if (quickEdit.status === "public") {
        const publishResponse = await fetch("/api/admin/pages/home", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ homePage: nextDraft }),
        });
        const publishPayload = await publishResponse.json().catch(() => ({}));

        if (!publishResponse.ok || !publishPayload?.success) {
          setError(publishPayload?.message || "Draft saved but publish failed.");
          applyHomePayload(saveDraftPayload);
          return;
        }

        applyHomePayload(publishPayload);
        setSuccessMessage("Quick edit saved and published.");
      } else {
        applyHomePayload(saveDraftPayload);
        setSuccessMessage("Quick edit saved to draft.");
      }

      setQuickOpen(false);
    } catch {
      setError("Failed to save quick edit.");
    } finally {
      setQuickSaving(false);
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Pages</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage static pages. Home and About Us support draft and publish workflow.
        </p>
      </div>

      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Home Page</h2>
            <p className="mt-1 text-sm text-slate-600">
              Edit content, images, product data sets and SEO. Save draft first, publish when ready.
            </p>
            <div className="mt-3 grid gap-1 text-xs text-slate-600">
              <p>
                URL: <span className="font-semibold text-slate-800">/</span>
              </p>
              <p>
                Draft Updated:{" "}
                <span className="font-semibold text-slate-800">{toDateText(draftUpdatedAt)}</span>
              </p>
              <p>
                Status:{" "}
                <span className={`font-semibold ${hasPublished ? "text-emerald-700" : "text-amber-700"}`}>
                  {hasPublished ? `Public (${toDateText(publishedAt)})` : "Draft"}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setQuickOpen((previous) => !previous);
                setError("");
                setSuccessMessage("");
              }}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-slate-100"
            >
              {quickOpen ? "Close Quick Edit" : "Quick Edit"}
            </button>
            <Link
              href="/admin/pages/home"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Edit Home Page
            </Link>
          </div>
        </div>

        {loading ? <p className="mt-4 text-sm text-slate-600">Loading Home Page...</p> : null}

        {quickOpen && !loading ? (
          <div className="mt-4 rounded-xl bg-slate-50 p-4">
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  URL
                </label>
                <input
                  type="text"
                  value="/"
                  readOnly
                  className="w-full rounded-md border border-slate-300 bg-slate-100 px-3 py-2 text-sm text-slate-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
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
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                >
                  <option value="draft">Draft</option>
                  <option value="public">Public</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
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
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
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
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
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
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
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
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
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
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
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
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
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
                onClick={saveQuickEdit}
                className="rounded-md bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {quickSaving ? "Saving..." : "Save Quick Edit"}
              </button>
              <button
                type="button"
                onClick={() => setQuickOpen(false)}
                className="rounded-md border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : null}
      </article>

      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">About Us Page</h2>
            <p className="mt-1 text-sm text-slate-600">
              Manage About Us page content, SEO, draft and publish workflow.
            </p>
            <div className="mt-3 grid gap-1 text-xs text-slate-600">
              <p>
                URL: <span className="font-semibold text-slate-800">/aboutus</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin/pages/aboutus"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Edit About Us
            </Link>
          </div>
        </div>
      </article>

      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Policy Pages</h2>
          <p className="mt-1 text-sm text-slate-600">
            Edit static policy pages from WordPress backup content.
          </p>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {STATIC_PAGE_DEFINITIONS.map((page) => (
            <div key={page.slug} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm font-semibold text-slate-900">{page.title}</p>
              <p className="mt-1 text-xs text-slate-600">URL: /{page.slug}</p>
              <div className="mt-3 flex items-center gap-2">
                <a
                  href={`/${page.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  View
                </a>
                <Link
                  href={`/admin/pages/static/${page.slug}`}
                  className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Edit
                </Link>
              </div>
            </div>
          ))}
        </div>
      </article>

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
    </section>
  );
}
