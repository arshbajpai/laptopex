"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { STATIC_PAGE_DEFINITIONS } from "@/config/static-pages-config";

function createInitialForm(slug = "") {
  return {
    title: "",
    slug,
    heading: "",
    contentHtml: "",
    seo: {
      metaTitle: "",
      metaDescription: "",
      ogTitle: "",
      ogDescription: "",
      ogImage: "",
      canonical: slug ? `/${slug}` : "",
      index: true,
    },
  };
}

function mapPageToForm(page, slug) {
  const textSection = Array.isArray(page?.sections)
    ? page.sections.find((section) => section?.type === "textBlock")
    : null;

  return {
    title: page?.title || "",
    slug: page?.slug || slug,
    heading: textSection?.data?.heading || "",
    contentHtml: textSection?.data?.content || "",
    seo: {
      metaTitle: page?.seo?.metaTitle || "",
      metaDescription: page?.seo?.metaDescription || "",
      ogTitle: page?.seo?.ogTitle || "",
      ogDescription: page?.seo?.ogDescription || "",
      ogImage: page?.seo?.ogImage || "",
      canonical: page?.seo?.canonical || `/${slug}`,
      index: page?.seo?.index !== false,
    },
  };
}

export default function AdminStaticPageEditor() {
  const params = useParams();
  const slug = useMemo(
    () => (typeof params?.slug === "string" ? params.slug.trim().toLowerCase() : ""),
    [params],
  );
  const pageDefinition = useMemo(
    () => STATIC_PAGE_DEFINITIONS.find((item) => item.slug === slug) || null,
    [slug],
  );

  const [form, setForm] = useState(createInitialForm(slug));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [regeneratingStatic, setRegeneratingStatic] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [sourceLabel, setSourceLabel] = useState("");

  useEffect(() => {
    if (!slug || !pageDefinition) {
      setLoading(false);
      return;
    }

    let active = true;

    async function loadPage() {
      setLoading(true);
      setError("");
      setSuccessMessage("");

      try {
        const response = await fetch(`/api/admin/pages/static/${encodeURIComponent(slug)}`, {
          method: "GET",
          cache: "no-store",
        });
        const payload = await response.json().catch(() => ({}));

        if (!active) {
          return;
        }

        if (!response.ok || !payload?.success || !payload?.page) {
          setError(payload?.message || "Failed to load page.");
          return;
        }

        setForm(mapPageToForm(payload.page, slug));
        setSourceLabel(payload?.source === "default" ? "Default Backup Content" : "Database");
      } catch {
        if (active) {
          setError("Failed to load page.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadPage();
    return () => {
      active = false;
    };
  }, [pageDefinition, slug]);

  async function savePage() {
    setSaving(true);
    setError("");
    setSuccessMessage("");

    if (!form.title.trim()) {
      setError("Page title is required.");
      setSaving(false);
      return;
    }

    const payload = {
      page: {
        title: form.title.trim(),
        slug,
        pageType: "static",
        sections: [
          {
            type: "textBlock",
            data: {
              heading: form.heading,
              content: form.contentHtml,
            },
          },
        ],
        seo: {
          metaTitle: form.seo.metaTitle,
          metaDescription: form.seo.metaDescription,
          ogTitle: form.seo.ogTitle,
          ogDescription: form.seo.ogDescription,
          ogImage: form.seo.ogImage,
          canonical: form.seo.canonical,
          index: Boolean(form.seo.index),
        },
      },
    };

    try {
      const response = await fetch(`/api/admin/pages/static/${encodeURIComponent(slug)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success || !data?.page) {
        setError(data?.message || "Failed to save page.");
        return;
      }

      setForm(mapPageToForm(data.page, slug));
      setSourceLabel("Database");
      setSuccessMessage(data?.message || "Page saved successfully.");
    } catch {
      setError("Failed to save page.");
    } finally {
      setSaving(false);
    }
  }

  async function regenerateStaticPage() {
    setRegeneratingStatic(true);
    setError("");
    setSuccessMessage("");

    try {
      const response = await fetch(`/api/admin/pages/static/${encodeURIComponent(slug)}/regenerate`, {
        method: "POST",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to regenerate page static version.");
        return;
      }

      setSuccessMessage(data?.message || "Page static version regenerated.");
    } catch {
      setError("Failed to regenerate page static version.");
    } finally {
      setRegeneratingStatic(false);
    }
  }

  if (!pageDefinition) {
    return (
      <section className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        Unsupported static page.
      </section>
    );
  }

  if (loading) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-sm text-slate-600">Loading page editor...</p>
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/admin/pages"
            className="text-xs font-semibold uppercase text-slate-600 hover:text-slate-900"
          >
            Back to Pages
          </Link>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">{pageDefinition.title}</h1>
          <p className="mt-1 text-sm text-slate-600">
            Edit content and SEO for this static page.
          </p>
          <p className="mt-1 text-xs text-slate-500">Source: {sourceLabel || "Unknown"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/${slug}`}
            target="_blank"
            rel="noreferrer"
            className="rounded-md border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            View Page
          </a>
          <button
            type="button"
            disabled={saving}
            onClick={savePage}
            className="rounded-md bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Page"}
          </button>
          <button
            type="button"
            disabled={saving || regeneratingStatic}
            onClick={regenerateStaticPage}
            className="rounded-md bg-[#eab308] px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-[#facc15] disabled:opacity-60"
          >
            {regeneratingStatic ? "Regenerating..." : "Generate Page Static Version"}
          </button>
        </div>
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

      <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-2">
        <h2 className="md:col-span-2 text-lg font-semibold text-slate-900">Page Content</h2>
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
            Slug
          </label>
          <input
            type="text"
            value={`/${slug}`}
            readOnly
            className="w-full rounded-lg border border-slate-300 bg-slate-100 px-3 py-2.5 text-sm text-slate-600"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
            Title
          </label>
          <input
            type="text"
            value={form.title}
            onChange={(event) => setForm((previous) => ({ ...previous, title: event.target.value }))}
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          />
        </div>
        <div className="md:col-span-2">
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
            Section Heading (Optional)
          </label>
          <input
            type="text"
            value={form.heading}
            onChange={(event) => setForm((previous) => ({ ...previous, heading: event.target.value }))}
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          />
        </div>
        <div className="md:col-span-2">
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
            HTML Content
          </label>
          <textarea
            rows={20}
            value={form.contentHtml}
            onChange={(event) =>
              setForm((previous) => ({ ...previous, contentHtml: event.target.value }))
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-xs text-slate-900"
          />
        </div>
      </section>

      <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-2">
        <h2 className="md:col-span-2 text-lg font-semibold text-slate-900">SEO</h2>
        <div className="md:col-span-2">
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
            Meta Title
          </label>
          <input
            type="text"
            value={form.seo.metaTitle}
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                seo: { ...previous.seo, metaTitle: event.target.value },
              }))
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          />
        </div>
        <div className="md:col-span-2">
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
            Meta Description
          </label>
          <textarea
            rows={3}
            value={form.seo.metaDescription}
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                seo: { ...previous.seo, metaDescription: event.target.value },
              }))
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          />
        </div>
        <div className="md:col-span-2">
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
            OG Title
          </label>
          <input
            type="text"
            value={form.seo.ogTitle || ""}
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                seo: { ...previous.seo, ogTitle: event.target.value },
              }))
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          />
        </div>
        <div className="md:col-span-2">
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
            OG Description
          </label>
          <textarea
            rows={3}
            value={form.seo.ogDescription || ""}
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                seo: { ...previous.seo, ogDescription: event.target.value },
              }))
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
            OG Image URL
          </label>
          <input
            type="text"
            value={form.seo.ogImage || ""}
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                seo: { ...previous.seo, ogImage: event.target.value },
              }))
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
            Canonical URL
          </label>
          <input
            type="text"
            value={form.seo.canonical}
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                seo: { ...previous.seo, canonical: event.target.value },
              }))
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          />
        </div>
        <label className="inline-flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={Boolean(form.seo.index)}
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                seo: { ...previous.seo, index: event.target.checked },
              }))
            }
          />
          Allow indexing
        </label>
      </section>
    </section>
  );
}

