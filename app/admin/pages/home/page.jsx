"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createDefaultHomePageData } from "@/config/home-page-defaults";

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

function limitOptions() {
  return [4, 6, 8, 10, 12, 16, 20];
}

function normalizeDataSetOptions(dataSets = []) {
  return dataSets
    .map((item) => ({
      slug: String(item?.slug || "").trim(),
      name: String(item?.name || "").trim(),
    }))
    .filter((item) => item.slug);
}

export default function AdminHomePageEditor() {
  const [form, setForm] = useState(createDefaultHomePageData());
  const [dataSetOptions, setDataSetOptions] = useState([]);
  const [hasPublished, setHasPublished] = useState(false);
  const [draftUpdatedAt, setDraftUpdatedAt] = useState("");
  const [publishedAt, setPublishedAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [regeneratingStatic, setRegeneratingStatic] = useState(false);
  const [uploadingHeroImage, setUploadingHeroImage] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  async function loadHomePage() {
    setLoading(true);
    setError("");

    try {
      const [homeResponse, dataSetResponse] = await Promise.all([
        fetch("/api/admin/pages/home", { method: "GET", cache: "no-store" }),
        fetch("/api/product-datasets", { method: "GET", cache: "no-store" }),
      ]);

      const homePayload = await homeResponse.json().catch(() => ({}));
      const dataSetPayload = await dataSetResponse.json().catch(() => ({}));

      if (!homeResponse.ok || !homePayload?.success) {
        setError(homePayload?.message || "Failed to load home page draft.");
        return;
      }

      setForm(homePayload?.draft || createDefaultHomePageData());
      setHasPublished(Boolean(homePayload?.hasPublished));
      setDraftUpdatedAt(homePayload?.draftUpdatedAt || "");
      setPublishedAt(homePayload?.publishedAt || "");
      setDataSetOptions(normalizeDataSetOptions(dataSetPayload?.dataSets || []));
    } catch {
      setError("Failed to load home page draft.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadHomePage();
  }, []);

  function updateForm(path, value) {
    setForm((previous) => {
      const next = JSON.parse(JSON.stringify(previous));
      let current = next;
      for (let index = 0; index < path.length - 1; index += 1) {
        current = current[path[index]];
      }
      current[path[path.length - 1]] = value;
      return next;
    });
  }

  async function handleHeroImageUpload(event) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setUploadingHeroImage(true);
    setError("");
    setSuccessMessage("");

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "home-page");

      const response = await fetch("/api/admin/uploads", {
        method: "POST",
        body: formData,
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success || !data?.file?.url) {
        setError(data?.message || "Failed to upload hero image.");
        return;
      }

      updateForm(["content", "hero", "imageUrl"], data.file.url);
    } catch {
      setError("Failed to upload hero image.");
    } finally {
      setUploadingHeroImage(false);
      event.target.value = "";
    }
  }

  async function saveDraft() {
    setSavingDraft(true);
    setError("");
    setSuccessMessage("");

    try {
      const response = await fetch("/api/admin/pages/home", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ homePage: form }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to save draft.");
        return;
      }

      setForm(data?.draft || form);
      setHasPublished(Boolean(data?.hasPublished));
      setDraftUpdatedAt(data?.draftUpdatedAt || "");
      setPublishedAt(data?.publishedAt || "");
      setSuccessMessage(data?.message || "Home page draft saved.");
    } catch {
      setError("Failed to save draft.");
    } finally {
      setSavingDraft(false);
    }
  }

  async function publishDraft() {
    setPublishing(true);
    setError("");
    setSuccessMessage("");

    try {
      const response = await fetch("/api/admin/pages/home", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ homePage: form }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to publish home page.");
        return;
      }

      setForm(data?.draft || form);
      setHasPublished(Boolean(data?.hasPublished));
      setDraftUpdatedAt(data?.draftUpdatedAt || "");
      setPublishedAt(data?.publishedAt || "");
      setSuccessMessage(data?.message || "Home page published.");
    } catch {
      setError("Failed to publish home page.");
    } finally {
      setPublishing(false);
    }
  }

  async function regenerateStaticHome() {
    setRegeneratingStatic(true);
    setError("");
    setSuccessMessage("");

    try {
      const response = await fetch("/api/admin/pages/home/regenerate", {
        method: "POST",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to regenerate static home page.");
        return;
      }

      setSuccessMessage(data?.message || "Home page static version regenerated.");
    } catch {
      setError("Failed to regenerate static home page.");
    } finally {
      setRegeneratingStatic(false);
    }
  }

  if (loading) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-sm text-slate-600">Loading home page editor...</p>
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin/pages" className="text-xs font-semibold uppercase text-slate-600 hover:text-slate-900">
            Back to Pages
          </Link>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">Home Page</h1>
          <p className="mt-1 text-sm text-slate-600">
            Static home page editor with draft and publish workflow.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="rounded-md border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            View Home
          </a>
          <button
            type="button"
            disabled={savingDraft}
            onClick={saveDraft}
            className="rounded-md border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
          >
            {savingDraft ? "Saving..." : "Save Draft"}
          </button>
          <button
            type="button"
            disabled={publishing}
            onClick={publishDraft}
            className="rounded-md bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {publishing ? "Publishing..." : "Publish"}
          </button>
          <button
            type="button"
            disabled={regeneratingStatic}
            onClick={regenerateStaticHome}
            className="rounded-md bg-[#eab308] px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-[#facc15] disabled:opacity-60"
          >
            {regeneratingStatic ? "Regenerating..." : "Generate Home Page Static Version"}
          </button>
        </div>
      </div>

      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700 md:grid-cols-2">
        <p>
          Draft updated: <span className="font-semibold">{toDateText(draftUpdatedAt)}</span>
        </p>
        <p>
          Published:{" "}
          <span className={`font-semibold ${hasPublished ? "text-emerald-700" : "text-amber-700"}`}>
            {hasPublished ? toDateText(publishedAt) : "Not published yet"}
          </span>
        </p>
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

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Hero Section</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <input
            type="text"
            value={form.content.hero.titlePrefix}
            onChange={(event) => updateForm(["content", "hero", "titlePrefix"], event.target.value)}
            placeholder="Title Prefix"
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          />
          <input
            type="text"
            value={form.content.hero.highlightText}
            onChange={(event) => updateForm(["content", "hero", "highlightText"], event.target.value)}
            placeholder="Highlight Text"
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          />
          <textarea
            rows={3}
            value={form.content.hero.subtitle}
            onChange={(event) => updateForm(["content", "hero", "subtitle"], event.target.value)}
            placeholder="Subtitle"
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 md:col-span-2"
          />
          <input
            type="text"
            value={form.content.hero.imageUrl}
            onChange={(event) => updateForm(["content", "hero", "imageUrl"], event.target.value)}
            placeholder="Hero Image URL"
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          />
          <input
            type="text"
            value={form.content.hero.imageAlt}
            onChange={(event) => updateForm(["content", "hero", "imageAlt"], event.target.value)}
            placeholder="Hero Image Alt Text"
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          />
          <div>
            <input
              type="file"
              accept="image/*"
              onChange={handleHeroImageUpload}
              disabled={uploadingHeroImage}
              className="block w-full cursor-pointer rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
            <p className="mt-1 text-xs text-slate-500">
              {uploadingHeroImage ? "Uploading..." : "Upload image and URL will auto-fill."}
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Why LAPTOPEX Section</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <input
            type="text"
            value={form.content.whyLaptopex.headingLine1}
            onChange={(event) => updateForm(["content", "whyLaptopex", "headingLine1"], event.target.value)}
            placeholder="Heading Line 1"
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          />
          <input
            type="text"
            value={form.content.whyLaptopex.headingLine2}
            onChange={(event) => updateForm(["content", "whyLaptopex", "headingLine2"], event.target.value)}
            placeholder="Heading Line 2"
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          />
          <textarea
            rows={3}
            value={form.content.whyLaptopex.description}
            onChange={(event) => updateForm(["content", "whyLaptopex", "description"], event.target.value)}
            placeholder="Section Description"
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 md:col-span-2"
          />
        </div>

        <div className="space-y-3 rounded-xl border border-slate-200 p-4">
          <p className="text-sm font-semibold text-slate-900">Why LAPTOPEX Cards</p>
          {(form.content.whyLaptopex.features || []).map((feature, index) => (
            <div key={`why-feature-${index}`} className="grid gap-3 rounded-lg border border-slate-200 p-3 md:grid-cols-2">
              <input
                type="text"
                value={feature.title}
                onChange={(event) =>
                  updateForm(["content", "whyLaptopex", "features", index, "title"], event.target.value)
                }
                placeholder={`Card #${index + 1} Title`}
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
              <textarea
                rows={2}
                value={feature.description}
                onChange={(event) =>
                  updateForm(
                    ["content", "whyLaptopex", "features", index, "description"],
                    event.target.value,
                  )
                }
                placeholder={`Card #${index + 1} Description`}
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Product Data Set Sections</h2>

        {[
          { key: "trending", label: "Top / High Performance Section" },
          { key: "premiumThreeYear", label: "Premium 3-Year Section" },
          { key: "premiumOneYear", label: "Premium 1-Year Section" },
        ].map((section) => {
          const currentDataSetSlug = form.datasets[section.key];
          const options = [...dataSetOptions];
          if (!options.some((option) => option.slug === currentDataSetSlug)) {
            options.unshift({
              slug: currentDataSetSlug,
              name: currentDataSetSlug || "Current",
            });
          }

          return (
          <div key={section.key} className="rounded-xl border border-slate-200 p-4">
            <h3 className="text-sm font-semibold text-slate-900">{section.label}</h3>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <input
                type="text"
                value={form.content.sections[section.key].title}
                onChange={(event) =>
                  updateForm(["content", "sections", section.key, "title"], event.target.value)
                }
                placeholder="Section Title"
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
              <select
                value={form.datasets[section.key]}
                onChange={(event) => updateForm(["datasets", section.key], event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              >
                {options.map((option) => (
                  <option key={option.slug} value={option.slug}>
                    {option.name} ({option.slug})
                  </option>
                ))}
              </select>
              <select
                value={form.content.sections[section.key].limit}
                onChange={(event) =>
                  updateForm(["content", "sections", section.key, "limit"], Number(event.target.value))
                }
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              >
                {limitOptions().map((item) => (
                  <option key={item} value={item}>
                    {item} products
                  </option>
                ))}
              </select>
              <textarea
                rows={2}
                value={form.content.sections[section.key].description}
                onChange={(event) =>
                  updateForm(["content", "sections", section.key, "description"], event.target.value)
                }
                placeholder="Section Description (optional)"
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
            </div>
          </div>
          );
        })}
      </section>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">SEO</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <input
            type="text"
            value={form.seo.metaTitle}
            onChange={(event) => updateForm(["seo", "metaTitle"], event.target.value)}
            placeholder="Meta Title"
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          />
          <input
            type="text"
            value={form.seo.canonical}
            onChange={(event) => updateForm(["seo", "canonical"], event.target.value)}
            placeholder="Canonical URL (optional)"
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          />
          <textarea
            rows={3}
            value={form.seo.metaDescription}
            onChange={(event) => updateForm(["seo", "metaDescription"], event.target.value)}
            placeholder="Meta Description"
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 md:col-span-2"
          />
          <input
            type="text"
            value={form.seo.ogTitle || ""}
            onChange={(event) => updateForm(["seo", "ogTitle"], event.target.value)}
            placeholder="OG Title"
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          />
          <input
            type="text"
            value={form.seo.ogImage || ""}
            onChange={(event) => updateForm(["seo", "ogImage"], event.target.value)}
            placeholder="OG Image URL"
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
          />
          <textarea
            rows={3}
            value={form.seo.ogDescription || ""}
            onChange={(event) => updateForm(["seo", "ogDescription"], event.target.value)}
            placeholder="OG Description"
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 md:col-span-2"
          />
          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={Boolean(form.seo.index)}
              onChange={(event) => updateForm(["seo", "index"], event.target.checked)}
            />
            Allow indexing (index, follow)
          </label>
        </div>
      </section>
    </section>
  );
}
