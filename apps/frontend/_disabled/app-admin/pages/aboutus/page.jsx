"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createDefaultAboutPageData } from "@/config/about-page-defaults";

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

function listFromText(value) {
  return String(value || "")
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);
}

export default function AdminAboutUsPageEditor() {
  const [form, setForm] = useState(createDefaultAboutPageData());
  const [hasPublished, setHasPublished] = useState(false);
  const [draftUpdatedAt, setDraftUpdatedAt] = useState("");
  const [publishedAt, setPublishedAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [regeneratingStatic, setRegeneratingStatic] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  async function loadAboutPage() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/pages/aboutus", {
        method: "GET",
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to load About Us page draft.");
        return;
      }

      setForm(payload?.draft || createDefaultAboutPageData());
      setHasPublished(Boolean(payload?.hasPublished));
      setDraftUpdatedAt(payload?.draftUpdatedAt || "");
      setPublishedAt(payload?.publishedAt || "");
    } catch {
      setError("Failed to load About Us page draft.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAboutPage();
  }, []);

  function updateField(path, value) {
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

  function addWhyItem() {
    setForm((previous) => ({
      ...previous,
      content: {
        ...previous.content,
        whyChoose: {
          ...previous.content.whyChoose,
          items: [...(previous.content.whyChoose.items || []), { title: "", description: "" }],
        },
      },
    }));
  }

  function removeWhyItem(index) {
    setForm((previous) => ({
      ...previous,
      content: {
        ...previous.content,
        whyChoose: {
          ...previous.content.whyChoose,
          items: (previous.content.whyChoose.items || []).filter((_, itemIndex) => itemIndex !== index),
        },
      },
    }));
  }

  function addSeoLink() {
    setForm((previous) => ({
      ...previous,
      content: {
        ...previous.content,
        seoBlock: {
          ...previous.content.seoBlock,
          links: [...(previous.content.seoBlock.links || []), { label: "", href: "" }],
        },
      },
    }));
  }

  function removeSeoLink(index) {
    setForm((previous) => ({
      ...previous,
      content: {
        ...previous.content,
        seoBlock: {
          ...previous.content.seoBlock,
          links: (previous.content.seoBlock.links || []).filter((_, itemIndex) => itemIndex !== index),
        },
      },
    }));
  }

  async function saveDraft() {
    setSavingDraft(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch("/api/admin/pages/aboutus", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aboutPage: form }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to save draft.");
        return;
      }

      setForm(payload?.draft || form);
      setHasPublished(Boolean(payload?.hasPublished));
      setDraftUpdatedAt(payload?.draftUpdatedAt || "");
      setPublishedAt(payload?.publishedAt || "");
      setSuccessMessage(payload?.message || "About Us page draft saved.");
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
      const response = await fetch("/api/admin/pages/aboutus", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aboutPage: form }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to publish About Us page.");
        return;
      }

      setForm(payload?.draft || form);
      setHasPublished(Boolean(payload?.hasPublished));
      setDraftUpdatedAt(payload?.draftUpdatedAt || "");
      setPublishedAt(payload?.publishedAt || "");
      setSuccessMessage(payload?.message || "About Us page published.");
    } catch {
      setError("Failed to publish About Us page.");
    } finally {
      setPublishing(false);
    }
  }

  async function regenerateStaticPage() {
    setRegeneratingStatic(true);
    setError("");
    setSuccessMessage("");

    try {
      const response = await fetch("/api/admin/pages/aboutus/regenerate", {
        method: "POST",
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to regenerate About Us static version.");
        return;
      }

      setSuccessMessage(payload?.message || "About Us static version regenerated.");
    } catch {
      setError("Failed to regenerate About Us static version.");
    } finally {
      setRegeneratingStatic(false);
    }
  }

  if (loading) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-sm text-slate-600">Loading About Us editor...</p>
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
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">About Us Page</h1>
          <p className="mt-1 text-sm text-slate-600">
            Edit content and SEO. Save draft first, publish when ready.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/aboutus"
            target="_blank"
            rel="noreferrer"
            className="rounded-md border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            View About Us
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
            onClick={regenerateStaticPage}
            className="rounded-md bg-[#eab308] px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-[#facc15] disabled:opacity-60"
          >
            {regeneratingStatic ? "Regenerating..." : "Generate Page Static Version"}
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

      <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-2">
        <h2 className="md:col-span-2 text-lg font-semibold text-slate-900">Hero</h2>
        <input type="text" value={form.content.hero.title} onChange={(event) => updateField(["content", "hero", "title"], event.target.value)} placeholder="Hero title" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 md:col-span-2" />
        <textarea rows={2} value={form.content.hero.subtitle} onChange={(event) => updateField(["content", "hero", "subtitle"], event.target.value)} placeholder="Hero subtitle" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 md:col-span-2" />
        <input type="text" value={form.content.hero.primaryCtaLabel} onChange={(event) => updateField(["content", "hero", "primaryCtaLabel"], event.target.value)} placeholder="Primary CTA label" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900" />
        <input type="text" value={form.content.hero.primaryCtaHref} onChange={(event) => updateField(["content", "hero", "primaryCtaHref"], event.target.value)} placeholder="Primary CTA href" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900" />
        <input type="text" value={form.content.hero.secondaryCtaLabel} onChange={(event) => updateField(["content", "hero", "secondaryCtaLabel"], event.target.value)} placeholder="Secondary CTA label" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900" />
        <input type="text" value={form.content.hero.secondaryCtaHref} onChange={(event) => updateField(["content", "hero", "secondaryCtaHref"], event.target.value)} placeholder="Secondary CTA href" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900" />
        <textarea rows={3} value={(form.content.hero.badges || []).join("\n")} onChange={(event) => updateField(["content", "hero", "badges"], listFromText(event.target.value))} placeholder="Badges (one per line)" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 md:col-span-2" />
      </section>

      <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-2">
        <h2 className="md:col-span-2 text-lg font-semibold text-slate-900">Story</h2>
        <input type="text" value={form.content.story.title} onChange={(event) => updateField(["content", "story", "title"], event.target.value)} placeholder="Story title" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 md:col-span-2" />
        <textarea rows={6} value={(form.content.story.paragraphs || []).join("\n")} onChange={(event) => updateField(["content", "story", "paragraphs"], listFromText(event.target.value))} placeholder="Story paragraphs (one per line)" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 md:col-span-2" />
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">Why Choose Cards</h2>
          <button type="button" onClick={addWhyItem} className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800">Add Card</button>
        </div>
        <input type="text" value={form.content.whyChoose.title} onChange={(event) => updateField(["content", "whyChoose", "title"], event.target.value)} placeholder="Section title" className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900" />
        {form.content.whyChoose.items.map((item, index) => (
          <div key={`why-${index + 1}`} className="grid gap-2 rounded-lg border border-slate-200 p-3 md:grid-cols-[1fr_1fr_auto]">
            <input type="text" value={item.title} onChange={(event) => updateField(["content", "whyChoose", "items", index, "title"], event.target.value)} placeholder="Title" className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900" />
            <input type="text" value={item.description} onChange={(event) => updateField(["content", "whyChoose", "items", index, "description"], event.target.value)} placeholder="Description" className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900" />
            <button type="button" onClick={() => removeWhyItem(index)} className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100">Remove</button>
          </div>
        ))}
      </section>

      <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-2">
        <h2 className="md:col-span-2 text-lg font-semibold text-slate-900">Process, Mission, Corporate, Presence</h2>
        <input type="text" value={form.content.process.title} onChange={(event) => updateField(["content", "process", "title"], event.target.value)} placeholder="Process title" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900" />
        <textarea rows={4} value={(form.content.process.steps || []).join("\n")} onChange={(event) => updateField(["content", "process", "steps"], listFromText(event.target.value))} placeholder="Process steps (one per line)" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900" />
        <input type="text" value={form.content.missionVision.title} onChange={(event) => updateField(["content", "missionVision", "title"], event.target.value)} placeholder="Mission & Vision title" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 md:col-span-2" />
        <input type="text" value={form.content.missionVision.missionTitle} onChange={(event) => updateField(["content", "missionVision", "missionTitle"], event.target.value)} placeholder="Mission title" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900" />
        <input type="text" value={form.content.missionVision.visionTitle} onChange={(event) => updateField(["content", "missionVision", "visionTitle"], event.target.value)} placeholder="Vision title" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900" />
        <textarea rows={3} value={form.content.missionVision.missionText} onChange={(event) => updateField(["content", "missionVision", "missionText"], event.target.value)} placeholder="Mission text" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900" />
        <textarea rows={3} value={form.content.missionVision.visionText} onChange={(event) => updateField(["content", "missionVision", "visionText"], event.target.value)} placeholder="Vision text" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900" />
        <input type="text" value={form.content.corporate.title} onChange={(event) => updateField(["content", "corporate", "title"], event.target.value)} placeholder="Corporate title" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 md:col-span-2" />
        <textarea rows={2} value={form.content.corporate.intro} onChange={(event) => updateField(["content", "corporate", "intro"], event.target.value)} placeholder="Corporate intro" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 md:col-span-2" />
        <textarea rows={4} value={(form.content.corporate.points || []).join("\n")} onChange={(event) => updateField(["content", "corporate", "points"], listFromText(event.target.value))} placeholder="Corporate points (one per line)" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900" />
        <textarea rows={4} value={(form.content.presence.locations || []).join("\n")} onChange={(event) => updateField(["content", "presence", "locations"], listFromText(event.target.value))} placeholder="Locations (one per line)" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900" />
        <input type="text" value={form.content.presence.title} onChange={(event) => updateField(["content", "presence", "title"], event.target.value)} placeholder="Presence title" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 md:col-span-2" />
        <textarea rows={2} value={form.content.presence.description} onChange={(event) => updateField(["content", "presence", "description"], event.target.value)} placeholder="Presence description" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 md:col-span-2" />
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">SEO Block Links</h2>
          <button type="button" onClick={addSeoLink} className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800">Add Link</button>
        </div>
        <input type="text" value={form.content.seoBlock.title} onChange={(event) => updateField(["content", "seoBlock", "title"], event.target.value)} placeholder="SEO block title" className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900" />
        <textarea rows={4} value={form.content.seoBlock.paragraph} onChange={(event) => updateField(["content", "seoBlock", "paragraph"], event.target.value)} placeholder="SEO paragraph" className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900" />
        {form.content.seoBlock.links.map((linkItem, index) => (
          <div key={`link-${index + 1}`} className="grid gap-2 md:grid-cols-[1fr_1fr_auto]">
            <input type="text" value={linkItem.label} onChange={(event) => updateField(["content", "seoBlock", "links", index, "label"], event.target.value)} placeholder="Label" className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900" />
            <input type="text" value={linkItem.href} onChange={(event) => updateField(["content", "seoBlock", "links", index, "href"], event.target.value)} placeholder="/href" className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900" />
            <button type="button" onClick={() => removeSeoLink(index)} className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100">Remove</button>
          </div>
        ))}
      </section>

      <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-2">
        <h2 className="md:col-span-2 text-lg font-semibold text-slate-900">Final CTA and SEO Meta</h2>
        <input type="text" value={form.content.finalCta.title} onChange={(event) => updateField(["content", "finalCta", "title"], event.target.value)} placeholder="Final CTA title" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 md:col-span-2" />
        <input type="text" value={form.content.finalCta.primaryLabel} onChange={(event) => updateField(["content", "finalCta", "primaryLabel"], event.target.value)} placeholder="Primary button label" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900" />
        <input type="text" value={form.content.finalCta.primaryHref} onChange={(event) => updateField(["content", "finalCta", "primaryHref"], event.target.value)} placeholder="Primary button href" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900" />
        <input type="text" value={form.content.finalCta.secondaryLabel} onChange={(event) => updateField(["content", "finalCta", "secondaryLabel"], event.target.value)} placeholder="Secondary button label" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900" />
        <input type="text" value={form.content.finalCta.secondaryHref} onChange={(event) => updateField(["content", "finalCta", "secondaryHref"], event.target.value)} placeholder="Secondary button href" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900" />
        <input type="text" value={form.seo.metaTitle} onChange={(event) => updateField(["seo", "metaTitle"], event.target.value)} placeholder="Meta title" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 md:col-span-2" />
        <textarea rows={3} value={form.seo.metaDescription} onChange={(event) => updateField(["seo", "metaDescription"], event.target.value)} placeholder="Meta description" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 md:col-span-2" />
        <input type="text" value={form.seo.ogTitle || ""} onChange={(event) => updateField(["seo", "ogTitle"], event.target.value)} placeholder="OG title" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 md:col-span-2" />
        <textarea rows={3} value={form.seo.ogDescription || ""} onChange={(event) => updateField(["seo", "ogDescription"], event.target.value)} placeholder="OG description" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 md:col-span-2" />
        <input type="text" value={form.seo.ogImage || ""} onChange={(event) => updateField(["seo", "ogImage"], event.target.value)} placeholder="OG image URL" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 md:col-span-2" />
        <input type="text" value={form.seo.canonical} onChange={(event) => updateField(["seo", "canonical"], event.target.value)} placeholder="Canonical URL (optional)" className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900" />
        <label className="inline-flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={Boolean(form.seo.index)} onChange={(event) => updateField(["seo", "index"], event.target.checked)} />
          Allow indexing
        </label>
      </section>
    </section>
  );
}
