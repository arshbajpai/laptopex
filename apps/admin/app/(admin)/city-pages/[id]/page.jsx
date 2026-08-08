"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import InlineEditableField from "@/components/admin/city-pages/InlineEditableField";
import InlineEditableImageField from "@/components/admin/city-pages/InlineEditableImageField";
import NoidaTemplateFields from "@/components/admin/city-pages/NoidaTemplateFields";
import GurgaonTemplateFields from "@/components/admin/city-pages/GurgaonTemplateFields";

const TEMPLATE_OPTIONS = [
  { id: "city_1", label: "City Template 1 (Legacy Sales)" },
  { id: "city_2", label: "City Template 2 (Amravati Style)" },
  { id: "city_3", label: "City Template 3 (Bangalore LP Style)" },
  { id: "city_4", label: "City Template 4 (Noida Style)" },
  { id: "city_5", label: "City Template 5 (Gurgaon Style)" },
];

const DEFAULT_INFO_CARD = {
  title: "",
  description: "",
  image: "",
};

const DEFAULT_BRAND_ROW = {
  title: "",
  href: "",
  image: "",
  description: "",
};

const DEFAULT_HERO_FEATURE = {
  text: "",
  iconClassName: "fa-solid fa-check",
  colorClassName: "text-[#0d6efd]",
};

const DEFAULT_BANGALORE_HERO_SLIDE = {
  src: "",
  alt: "",
};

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

function deepClone(value) {
  if (typeof structuredClone === "function") {
    return structuredClone(value);
  }

  return JSON.parse(JSON.stringify(value));
}

function setNestedValue(target, path, value) {
  if (!Array.isArray(path) || path.length === 0) {
    return;
  }

  let current = target;

  for (let index = 0; index < path.length - 1; index += 1) {
    const key = path[index];
    const nextKey = path[index + 1];
    const hasCurrentValue = current[key] !== undefined && current[key] !== null;

    if (!hasCurrentValue) {
      // A numeric string is an array index too — paths built from list indices
      // arrive as strings (e.g. ["content","store","stores","0","name"]) and
      // would otherwise create a plain object where an array is required.
      const nextIsIndex =
        typeof nextKey === "number" || (typeof nextKey === "string" && /^\d+$/.test(nextKey));
      current[key] = nextIsIndex ? [] : {};
    }

    current = current[key];
  }

  current[path[path.length - 1]] = value;
}

function getNestedValue(target, path, fallback) {
  if (!Array.isArray(path) || path.length === 0) {
    return fallback;
  }

  let current = target;
  for (const key of path) {
    if (current === null || current === undefined) {
      return fallback;
    }
    current = current[key];
  }

  return current === undefined ? fallback : current;
}

function normalizeInfoCards(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((item) => ({
    title: item?.title || "",
    description: item?.description || "",
    image: item?.image || "",
  }));
}

function normalizeBrandRows(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((item) => ({
    title: item?.title || "",
    href: item?.href || "",
    image: item?.image || "",
    description: item?.description || "",
  }));
}

function normalizeHeroFeatures(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((item) => ({
    text: item?.text || "",
    iconClassName: item?.iconClassName || DEFAULT_HERO_FEATURE.iconClassName,
    colorClassName: item?.colorClassName || DEFAULT_HERO_FEATURE.colorClassName,
  }));
}

function normalizeHeroSlides(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((item) => ({
    src: item?.src || item?.image || item?.url || "",
    alt: item?.alt || "",
  }));
}

function normalizeContent(value) {
  const content = value && typeof value === "object" ? deepClone(value) : {};

  return {
    ...content,
    trendingDescription: content?.trendingDescription || "",
    topDealsHeading: content?.topDealsHeading || "",
    topDealsDescription: content?.topDealsDescription || "",
    refurbishedIntro: content?.refurbishedIntro || "",
    brandsHeading: content?.brandsHeading || "",
    brandsIntro: content?.brandsIntro || "",
    channelPartnersHeading: content?.channelPartnersHeading || "",
    channelPartnersDescription: content?.channelPartnersDescription || "",
    infoCards: normalizeInfoCards(content?.infoCards),
    brandRows: normalizeBrandRows(content?.brandRows),
    heroSlides: normalizeHeroSlides(content?.heroSlides),
    // Each nested object spreads the saved value FIRST so keys belonging to other
    // templates survive a load/save round-trip. Without the spread, opening a page
    // in this editor and pressing Save silently deleted every key not listed here
    // (e.g. the Noida template's hero.ratingText / hero.badges).
    office: {
      ...(content?.office || {}),
      heading: content?.office?.heading || "",
      address: content?.office?.address || "",
      mapEmbedUrl: content?.office?.mapEmbedUrl || "",
    },
    hero: {
      ...(content?.hero || {}),
      title: content?.hero?.title || "",
      callbackHref: content?.hero?.callbackHref || "",
      callbackLabel: content?.hero?.callbackLabel || "",
      chatHref: content?.hero?.chatHref || "",
      chatLabel: content?.hero?.chatLabel || "",
      imageUrl: content?.hero?.imageUrl || "",
      imageAlt: content?.hero?.imageAlt || "",
      features: normalizeHeroFeatures(content?.hero?.features),
    },
    quote: {
      ...(content?.quote || {}),
      imageUrl: content?.quote?.imageUrl || "",
      imageAlt: content?.quote?.imageAlt || "",
    },
    partnerCta: {
      ...(content?.partnerCta || {}),
      heading: content?.partnerCta?.heading || "",
      backgroundImage: content?.partnerCta?.backgroundImage || "",
    },
  };
}

function normalizeDatasets(value) {
  const datasets = value && typeof value === "object" ? deepClone(value) : {};

  return {
    trending: datasets?.trending || "recent-added",
    premiumThreeYear: datasets?.premiumThreeYear || "3-year-warranty",
    premiumOneYear: datasets?.premiumOneYear || "1-year-warranty",
  };
}

function normalizeCityPage(cityPage) {
  return {
    id: cityPage?._id || "",
    cityName: cityPage?.cityName || "",
    slug: cityPage?.slug || "",
    templateId: cityPage?.templateId || "city_1",
    status: cityPage?.status === "public" ? "public" : "draft",
    datasets: normalizeDatasets(cityPage?.datasets),
    content: normalizeContent(cityPage?.content),
    happyCustomersPriorityCity: cityPage?.happyCustomersPriorityCity || "",
    seo: {
      metaTitle: cityPage?.seo?.metaTitle || "",
      metaDescription: cityPage?.seo?.metaDescription || "",
      ogTitle: cityPage?.seo?.ogTitle || "",
      ogDescription: cityPage?.seo?.ogDescription || "",
      ogImage: cityPage?.seo?.ogImage || "",
      canonical: cityPage?.seo?.canonical || "",
      index: cityPage?.seo?.index !== false,
    },
    createdAt: cityPage?.createdAt || "",
    updatedAt: cityPage?.updatedAt || "",
  };
}

function prepareCityPagePayload(form, overrideStatus) {
  const status = overrideStatus || form.status;

  return {
    cityName: form.cityName.trim(),
    slug: form.slug.trim(),
    templateId: form.templateId,
    status,
    datasets: form.datasets,
    content: form.content,
    happyCustomersPriorityCity: form.happyCustomersPriorityCity.trim(),
    seo: {
      metaTitle: form.seo.metaTitle.trim(),
      metaDescription: form.seo.metaDescription.trim(),
      ogTitle: form.seo.ogTitle.trim(),
      ogDescription: form.seo.ogDescription.trim(),
      ogImage: form.seo.ogImage.trim(),
      canonical: form.seo.canonical.trim(),
      index: Boolean(form.seo.index),
    },
  };
}

function validateForm(form) {
  if (!form.cityName.trim()) {
    return "City name is required.";
  }

  if (!["city_1", "city_2", "city_3", "city_4", "city_5"].includes(form.templateId)) {
    return "Template selection is invalid.";
  }

  if (!["draft", "public"].includes(form.status)) {
    return "Status must be draft or public.";
  }

  return "";
}

function ArraySection({ title, children, addLabel, onAdd }) {
  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-4">
        <h3 className="text-base font-semibold text-slate-900">{title}</h3>
        <button
          type="button"
          onClick={onAdd}
          className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
        >
          {addLabel}
        </button>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

export default function AdminCityPageEditor() {
  const params = useParams();
  const cityPageId = useMemo(() => {
    if (typeof params?.id === "string") {
      return params.id;
    }
    if (Array.isArray(params?.id)) {
      return params.id[0] || "";
    }
    return "";
  }, [params?.id]);

  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [regeneratingStatic, setRegeneratingStatic] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const templateLabel = useMemo(
    () => TEMPLATE_OPTIONS.find((item) => item.id === form?.templateId)?.label || "-",
    [form?.templateId],
  );

  const updateField = useCallback((path, value) => {
    setForm((previous) => {
      if (!previous) {
        return previous;
      }

      const next = deepClone(previous);
      setNestedValue(next, path, value);
      return next;
    });
  }, []);

  const addArrayItem = useCallback((path, item) => {
    setForm((previous) => {
      if (!previous) {
        return previous;
      }

      const next = deepClone(previous);
      const currentItems = getNestedValue(next, path, []);
      setNestedValue(next, path, [...currentItems, deepClone(item)]);
      return next;
    });
  }, []);

  const removeArrayItem = useCallback((path, indexToRemove) => {
    setForm((previous) => {
      if (!previous) {
        return previous;
      }

      const next = deepClone(previous);
      const currentItems = getNestedValue(next, path, []);
      setNestedValue(
        next,
        path,
        currentItems.filter((_, index) => index !== indexToRemove),
      );
      return next;
    });
  }, []);

  const loadCityPage = useCallback(async () => {
    if (!cityPageId) {
      setError("Invalid city page id.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch(`/api/admin/city-pages/${cityPageId}`, {
        method: "GET",
        cache: "no-store",
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.cityPage) {
        setError(data?.message || "Failed to load city page.");
        return;
      }

      setForm(normalizeCityPage(data.cityPage));
    } catch {
      setError("Failed to load city page.");
    } finally {
      setLoading(false);
    }
  }, [cityPageId]);

  useEffect(() => {
    loadCityPage();
  }, [loadCityPage]);

  async function saveCityPage(overrideStatus) {
    if (!form) {
      return;
    }

    setError("");
    setSuccessMessage("");

    const validationError = validateForm(form);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(`/api/admin/city-pages/${cityPageId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(prepareCityPagePayload(form, overrideStatus)),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.cityPage) {
        setError(data?.message || "Failed to save city page.");
        return;
      }

      const updatedForm = normalizeCityPage(data.cityPage);
      setForm(updatedForm);
      setSuccessMessage(
        updatedForm.status === "public"
          ? "City page saved and published."
          : "City page draft saved successfully.",
      );
    } catch {
      setError("Failed to save city page.");
    } finally {
      setSaving(false);
    }
  }

  async function regenerateStaticPage() {
    if (!cityPageId) {
      return;
    }

    setRegeneratingStatic(true);
    setError("");
    setSuccessMessage("");

    try {
      const response = await fetch(`/api/admin/city-pages/${cityPageId}/regenerate`, {
        method: "POST",
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to regenerate city page static version.");
        return;
      }

      setSuccessMessage(data?.message || "City page static version regenerated.");
    } catch {
      setError("Failed to regenerate city page static version.");
    } finally {
      setRegeneratingStatic(false);
    }
  }

  const commonTextFields = [
    {
      label: "Refurbished Intro",
      path: ["content", "refurbishedIntro"],
      multiline: true,
      rows: 7,
    },
    {
      label: "Trending Description",
      path: ["content", "trendingDescription"],
      multiline: true,
      rows: 6,
    },
    {
      label: "Top Deals Heading",
      path: ["content", "topDealsHeading"],
    },
    {
      label: "Top Deals Description",
      path: ["content", "topDealsDescription"],
      multiline: true,
      rows: 6,
    },
    {
      label: "Brands Heading",
      path: ["content", "brandsHeading"],
    },
    {
      label: "Brands Intro",
      path: ["content", "brandsIntro"],
      multiline: true,
      rows: 6,
    },
    {
      label: "Channel Partners Heading",
      path: ["content", "channelPartnersHeading"],
    },
    {
      label: "Channel Partners Description",
      path: ["content", "channelPartnersDescription"],
      multiline: true,
      rows: 6,
    },
  ];

  if (loading) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-sm text-slate-600">Loading city page editor...</p>
      </section>
    );
  }

  if (!form) {
    return (
      <section className="space-y-3 rounded-2xl border border-rose-200 bg-rose-50 p-6">
        <h1 className="text-lg font-semibold text-rose-800">City page not available</h1>
        <p className="text-sm text-rose-700">{error || "Unable to open city page editor."}</p>
        <Link href="/city-pages" className="text-sm font-semibold text-rose-800 underline">
          Back to City Pages
        </Link>
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/city-pages"
            className="text-xs font-semibold uppercase tracking-wide text-slate-600 hover:text-slate-900"
          >
            Back to City Pages
          </Link>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">
            Edit Draft: {form.cityName || "City"}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Template: {templateLabel} | Last updated: {toDateText(form.updatedAt)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/${form.slug}`}
            target="_blank"
            rel="noreferrer"
            className="rounded-md border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            View Page
          </a>
          <button
            type="button"
            disabled={saving}
            onClick={() => saveCityPage("draft")}
            className="rounded-md border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Draft"}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => saveCityPage("public")}
            className="rounded-md bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save and Publish"}
          </button>
          <button
            type="button"
            disabled={saving || regeneratingStatic}
            onClick={regenerateStaticPage}
            className="rounded-md bg-[#eab308] px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-[#facc15] disabled:opacity-60"
          >
            {regeneratingStatic ? "Regenerating..." : "Generate City Page Static Version"}
          </button>
        </div>
      </div>

      <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        Draft pages are visible only to admin login users. Public users can view this page only after
        status is set to public.
      </p>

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
        <h2 className="text-lg font-semibold text-slate-900">Basic Settings</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <InlineEditableField
            label="City Name"
            value={form.cityName}
            onChange={(value) => updateField(["cityName"], value)}
            placeholder="Enter city name"
          />
          <InlineEditableField
            label="Slug"
            value={form.slug}
            onChange={(value) => updateField(["slug"], value)}
            placeholder="second-hand-laptop-in-city-name"
          />
          <InlineEditableField
            label="Template"
            type="select"
            value={form.templateId}
            onChange={(value) => updateField(["templateId"], value)}
            options={TEMPLATE_OPTIONS.map((item) => ({ value: item.id, label: item.label }))}
            description="Change only if this page should use another layout."
          />
          <InlineEditableField
            label="Status"
            type="select"
            value={form.status}
            onChange={(value) => updateField(["status"], value)}
            options={[
              { value: "draft", label: "Draft" },
              { value: "public", label: "Public" },
            ]}
          />
          <InlineEditableField
            label="Happy Customers Priority City"
            value={form.happyCustomersPriorityCity}
            onChange={(value) => updateField(["happyCustomersPriorityCity"], value)}
            placeholder="Blank = default order, e.g. Bangalore"
            description="If set, happy customer images from this city appear first on this city page."
          />
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">SEO Settings</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <InlineEditableField
            label="SEO Meta Title"
            value={form.seo.metaTitle}
            onChange={(value) => updateField(["seo", "metaTitle"], value)}
            placeholder="Meta title"
          />
          <InlineEditableField
            label="Canonical URL"
            value={form.seo.canonical}
            onChange={(value) => updateField(["seo", "canonical"], value)}
            placeholder="https://www.laptopex.com/..."
          />
          <InlineEditableField
            label="OG Title"
            value={form.seo.ogTitle}
            onChange={(value) => updateField(["seo", "ogTitle"], value)}
            placeholder="Open Graph title"
          />
          <InlineEditableField
            label="SEO Meta Description"
            value={form.seo.metaDescription}
            onChange={(value) => updateField(["seo", "metaDescription"], value)}
            multiline
            rows={4}
          />
          <InlineEditableField
            label="OG Description"
            value={form.seo.ogDescription}
            onChange={(value) => updateField(["seo", "ogDescription"], value)}
            multiline
            rows={4}
            placeholder="Open Graph description"
          />
          <InlineEditableField
            label="OG Image URL"
            value={form.seo.ogImage}
            onChange={(value) => updateField(["seo", "ogImage"], value)}
            placeholder="https://..."
          />
          <InlineEditableField
            label="Allow Search Engine Indexing"
            type="select"
            value={form.seo.index ? "true" : "false"}
            onChange={(value) => updateField(["seo", "index"], value === "true")}
            options={[
              { value: "true", label: "Yes (index)" },
              { value: "false", label: "No (noindex)" },
            ]}
          />
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Product Data Set Mapping</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <InlineEditableField
            label="Trending Data Set Slug"
            value={form.datasets.trending}
            onChange={(value) => updateField(["datasets", "trending"], value)}
            placeholder="recent-added"
          />

          {["city_1", "city_3", "city_4", "city_5"].includes(form.templateId) ? (
            <>
              <InlineEditableField
                label="3-Year Warranty Data Set"
                value={form.datasets.premiumThreeYear}
                onChange={(value) => updateField(["datasets", "premiumThreeYear"], value)}
                placeholder="3-year-warranty"
              />
              <InlineEditableField
                label="1-Year Warranty Data Set"
                value={form.datasets.premiumOneYear}
                onChange={(value) => updateField(["datasets", "premiumOneYear"], value)}
                placeholder="1-year-warranty"
              />
            </>
          ) : null}
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Template Content</h2>
        <p className="text-sm text-slate-600">
          Each block has an Edit button. Click Edit to change text or image URL, then click Done.
        </p>

        <div className="space-y-4">
          {commonTextFields.map((field) => (
            <InlineEditableField
              key={field.label}
              label={field.label}
              value={getNestedValue(form, field.path, "")}
              onChange={(value) => updateField(field.path, value)}
              multiline={Boolean(field.multiline)}
              rows={field.rows || 4}
            />
          ))}
        </div>
      </section>

      <ArraySection
        title="Info Cards"
        addLabel="Add Info Card"
        onAdd={() => addArrayItem(["content", "infoCards"], DEFAULT_INFO_CARD)}
      >
        {form.content.infoCards.length === 0 ? (
          <p className="text-sm text-slate-500">No info cards added.</p>
        ) : null}

        {form.content.infoCards.map((item, index) => (
          <div key={`info-card-${index}`} className="space-y-3 rounded-xl border border-slate-200 p-4">
            <div className="flex items-center justify-between gap-3">
              <h4 className="text-sm font-semibold text-slate-900">Card #{index + 1}</h4>
              <button
                type="button"
                onClick={() => removeArrayItem(["content", "infoCards"], index)}
                className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              >
                Remove
              </button>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <InlineEditableField
                label="Card Title"
                value={item.title}
                onChange={(value) => updateField(["content", "infoCards", index, "title"], value)}
              />
              <InlineEditableField
                label="Card Description"
                value={item.description}
                onChange={(value) =>
                  updateField(["content", "infoCards", index, "description"], value)
                }
                multiline
                rows={4}
              />
            </div>
            <InlineEditableImageField
              label="Card Image"
              imageUrl={item.image}
              onChange={(value) => updateField(["content", "infoCards", index, "image"], value)}
            />
          </div>
        ))}
      </ArraySection>

      <ArraySection
        title="Brand Rows"
        addLabel="Add Brand Row"
        onAdd={() => addArrayItem(["content", "brandRows"], DEFAULT_BRAND_ROW)}
      >
        {form.content.brandRows.length === 0 ? (
          <p className="text-sm text-slate-500">No brand rows added.</p>
        ) : null}

        {form.content.brandRows.map((row, index) => (
          <div key={`brand-row-${index}`} className="space-y-3 rounded-xl border border-slate-200 p-4">
            <div className="flex items-center justify-between gap-3">
              <h4 className="text-sm font-semibold text-slate-900">Brand Row #{index + 1}</h4>
              <button
                type="button"
                onClick={() => removeArrayItem(["content", "brandRows"], index)}
                className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              >
                Remove
              </button>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <InlineEditableField
                label="Brand Title"
                value={row.title}
                onChange={(value) => updateField(["content", "brandRows", index, "title"], value)}
              />
              <InlineEditableField
                label="Brand Link"
                value={row.href}
                onChange={(value) => updateField(["content", "brandRows", index, "href"], value)}
              />
              <InlineEditableField
                label="Brand Description"
                value={row.description}
                onChange={(value) =>
                  updateField(["content", "brandRows", index, "description"], value)
                }
                multiline
                rows={5}
              />
            </div>
            <InlineEditableImageField
              label="Brand Image"
              imageUrl={row.image}
              onChange={(value) => updateField(["content", "brandRows", index, "image"], value)}
            />
          </div>
        ))}
      </ArraySection>

      {form.templateId === "city_4" ? (
        <NoidaTemplateFields
          form={form}
          getValue={(path, fallback) => getNestedValue(form, path, fallback)}
          updateField={updateField}
        />
      ) : null}

      {form.templateId === "city_5" ? (
        <GurgaonTemplateFields
          form={form}
          getValue={(path, fallback) => getNestedValue(form, path, fallback)}
          updateField={updateField}
        />
      ) : null}

      {form.templateId === "city_3" ? (
        <ArraySection
          title="Template city_3: Bangalore Hero Slider Images"
          addLabel="Add Hero Slide"
          onAdd={() => addArrayItem(["content", "heroSlides"], DEFAULT_BANGALORE_HERO_SLIDE)}
        >
          {form.content.heroSlides.length === 0 ? (
            <p className="text-sm text-slate-500">No hero slider images added. The public page will use default Bangalore hero images.</p>
          ) : null}

          {form.content.heroSlides.map((slide, index) => (
            <div key={`bangalore-hero-slide-${index}`} className="space-y-3 rounded-xl border border-slate-200 p-4">
              <div className="flex items-center justify-between gap-3">
                <h4 className="text-sm font-semibold text-slate-900">Hero Slide #{index + 1}</h4>
                <button
                  type="button"
                  onClick={() => removeArrayItem(["content", "heroSlides"], index)}
                  className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  Remove
                </button>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <InlineEditableImageField
                  label="Hero Laptop Image"
                  imageUrl={slide.src}
                  onChange={(value) => updateField(["content", "heroSlides", index, "src"], value)}
                  folder="city-pages/bangalore-hero"
                  description="Uploads are converted to WebP automatically."
                />
                <InlineEditableField
                  label="Image Alt Text"
                  value={slide.alt}
                  onChange={(value) => updateField(["content", "heroSlides", index, "alt"], value)}
                  multiline
                  rows={4}
                />
              </div>
            </div>
          ))}
        </ArraySection>
      ) : null}

      {form.templateId === "city_1" ? (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Template city_1: Office Section</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <InlineEditableField
              label="Office Heading"
              value={form.content.office.heading}
              onChange={(value) => updateField(["content", "office", "heading"], value)}
            />
            <InlineEditableField
              label="Google Map Embed URL"
              value={form.content.office.mapEmbedUrl}
              onChange={(value) => updateField(["content", "office", "mapEmbedUrl"], value)}
              multiline
              rows={3}
            />
            <InlineEditableField
              label="Office Address"
              value={form.content.office.address}
              onChange={(value) => updateField(["content", "office", "address"], value)}
              multiline
              rows={4}
            />
          </div>
        </section>
      ) : null}

      {form.templateId === "city_2" ? (
        <>
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Template city_2: Hero Section</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <InlineEditableField
                label="Hero Title"
                value={form.content.hero.title}
                onChange={(value) => updateField(["content", "hero", "title"], value)}
              />
              <InlineEditableField
                label="Hero Image Alt"
                value={form.content.hero.imageAlt}
                onChange={(value) => updateField(["content", "hero", "imageAlt"], value)}
              />
              <InlineEditableField
                label="Callback Button Label"
                value={form.content.hero.callbackLabel}
                onChange={(value) => updateField(["content", "hero", "callbackLabel"], value)}
              />
              <InlineEditableField
                label="Callback URL"
                value={form.content.hero.callbackHref}
                onChange={(value) => updateField(["content", "hero", "callbackHref"], value)}
              />
              <InlineEditableField
                label="Chat Button Label"
                value={form.content.hero.chatLabel}
                onChange={(value) => updateField(["content", "hero", "chatLabel"], value)}
              />
              <InlineEditableField
                label="Chat URL"
                value={form.content.hero.chatHref}
                onChange={(value) => updateField(["content", "hero", "chatHref"], value)}
              />
            </div>
            <InlineEditableImageField
              label="Hero Banner Image"
              imageUrl={form.content.hero.imageUrl}
              onChange={(value) => updateField(["content", "hero", "imageUrl"], value)}
            />
          </section>

          <ArraySection
            title="Hero Feature Bullets"
            addLabel="Add Hero Feature"
            onAdd={() => addArrayItem(["content", "hero", "features"], DEFAULT_HERO_FEATURE)}
          >
            {form.content.hero.features.length === 0 ? (
              <p className="text-sm text-slate-500">No hero features added.</p>
            ) : null}

            {form.content.hero.features.map((feature, index) => (
              <div
                key={`hero-feature-${index}`}
                className="space-y-3 rounded-xl border border-slate-200 p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <h4 className="text-sm font-semibold text-slate-900">Feature #{index + 1}</h4>
                  <button
                    type="button"
                    onClick={() => removeArrayItem(["content", "hero", "features"], index)}
                    className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    Remove
                  </button>
                </div>
                <div className="grid gap-3 md:grid-cols-3">
                  <InlineEditableField
                    label="Feature Text"
                    value={feature.text}
                    onChange={(value) =>
                      updateField(["content", "hero", "features", index, "text"], value)
                    }
                  />
                  <InlineEditableField
                    label="Icon Class"
                    value={feature.iconClassName}
                    onChange={(value) =>
                      updateField(["content", "hero", "features", index, "iconClassName"], value)
                    }
                  />
                  <InlineEditableField
                    label="Icon Color Class"
                    value={feature.colorClassName}
                    onChange={(value) =>
                      updateField(["content", "hero", "features", index, "colorClassName"], value)
                    }
                  />
                </div>
              </div>
            ))}
          </ArraySection>

          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Template city_2: Quote Section</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <InlineEditableField
                label="Quote Image Alt"
                value={form.content.quote.imageAlt}
                onChange={(value) => updateField(["content", "quote", "imageAlt"], value)}
              />
              <InlineEditableImageField
                label="Quote Image"
                imageUrl={form.content.quote.imageUrl}
                onChange={(value) => updateField(["content", "quote", "imageUrl"], value)}
              />
            </div>
          </section>

          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Template city_2: Partner CTA</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <InlineEditableField
                label="Partner CTA Heading"
                value={form.content.partnerCta.heading}
                onChange={(value) => updateField(["content", "partnerCta", "heading"], value)}
              />
              <InlineEditableImageField
                label="Partner CTA Background Image"
                imageUrl={form.content.partnerCta.backgroundImage}
                onChange={(value) =>
                  updateField(["content", "partnerCta", "backgroundImage"], value)
                }
              />
            </div>
          </section>
        </>
      ) : null}
    </section>
  );
}
