"use client";

import { useEffect, useMemo, useState } from "react";

function createClientId(prefix = "item") {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function toEditableBrandItems(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  return items.map((item) => ({
    id: createClientId("brand"),
    title: item?.title || "",
    href: item?.href || "",
    image: item?.image || "",
    alt: item?.alt || "",
  }));
}

function toEditablePriceItems(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  return items.map((item) => ({
    id: createClientId("price"),
    label: item?.label || "",
    href: item?.href || "",
  }));
}

function toEditableBusinessFeatures(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  return items.map((item) => ({
    id: createClientId("feature"),
    title: item?.title || "",
    description: item?.description || "",
  }));
}

function toPayloadBrandItems(items) {
  return items.map((item) => ({
    title: item.title,
    href: item.href,
    image: item.image,
    alt: item.alt,
  }));
}

function toPayloadPriceItems(items) {
  return items.map((item) => ({
    label: item.label,
    href: item.href,
  }));
}

function toPayloadBusinessFeatures(items) {
  return items.map((item) => ({
    title: item.title,
    description: item.description,
  }));
}

function toEditableBlogHighlightItems(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  return items.map((item) => ({
    id: createClientId("blog-highlight"),
    title: item?.title || "",
    image: item?.image || "",
    alt: item?.alt || "",
    description: item?.description || "",
  }));
}

function toPayloadBlogHighlightItems(items) {
  return items.map((item) => ({
    title: item.title,
    image: item.image,
    alt: item.alt,
    description: item.description,
  }));
}

const INITIAL_FORM = {
  shopByBrandTitle: "Shop By Brand",
  shopByBrandItems: [],
  shopByPriceTitle: "Shop By Price",
  shopByPriceItems: [],
  googleReviewsLogoUrl: "",
  googleReviewsSubtitle: "",
  googleReviewsSourceUrl: "",
  googleReviewsWriteReviewUrl: "",
  businessTitlePrefix: "Looking For Refurbished Laptops",
  businessTitleHighlight: "For Your Business?",
  businessFeatures: [],
  blogHighlightsEnabled: true,
  blogHighlightsTitle: "Product Highlights",
  blogHighlightsItems: [],
};

function ImagePreview({ src = "", alt = "Preview", label = "Image Preview" }) {
  const safeSrc = String(src || "").trim();

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <div className="mt-2 flex h-24 w-full items-center justify-center rounded-md border border-slate-200 bg-slate-50">
        {safeSrc ? (
          <img
            src={safeSrc}
            alt={alt || "Preview image"}
            className="max-h-full max-w-full object-contain"
            loading="lazy"
          />
        ) : (
          <span className="text-xs text-slate-400">No image selected</span>
        )}
      </div>
    </div>
  );
}

export default function AdminCommonModulesPage() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState("");
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const hasBrandItems = useMemo(() => form.shopByBrandItems.length > 0, [form.shopByBrandItems.length]);
  const hasPriceItems = useMemo(() => form.shopByPriceItems.length > 0, [form.shopByPriceItems.length]);
  const hasBusinessFeatures = useMemo(
    () => form.businessFeatures.length > 0,
    [form.businessFeatures.length],
  );
  const hasBlogHighlights = useMemo(
    () => form.blogHighlightsItems.length > 0,
    [form.blogHighlightsItems.length],
  );

  async function loadSettings() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/settings/shared-modules", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.settings) {
        setError(data?.message || "Failed to load common module settings.");
        return;
      }

      const settings = data.settings;
      setForm({
        shopByBrandTitle: settings.shopByBrandTitle || "Shop By Brand",
        shopByBrandItems: toEditableBrandItems(settings.shopByBrandItems),
        shopByPriceTitle: settings.shopByPriceTitle || "Shop By Price",
        shopByPriceItems: toEditablePriceItems(settings.shopByPriceItems),
        googleReviewsLogoUrl: settings.googleReviewsLogoUrl || "",
        googleReviewsSubtitle: settings.googleReviewsSubtitle || "",
        googleReviewsSourceUrl: settings.googleReviewsSourceUrl || "",
        googleReviewsWriteReviewUrl: settings.googleReviewsWriteReviewUrl || "",
        businessTitlePrefix: settings.businessTitlePrefix || "Looking For Refurbished Laptops",
        businessTitleHighlight: settings.businessTitleHighlight || "For Your Business?",
        businessFeatures: toEditableBusinessFeatures(settings.businessFeatures),
        blogHighlightsEnabled: settings.blogHighlightsEnabled !== false,
        blogHighlightsTitle: settings.blogHighlightsTitle || "Product Highlights",
        blogHighlightsItems: toEditableBlogHighlightItems(settings.blogHighlightsItems),
      });
    } catch {
      setError("Failed to load common module settings.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSettings();
  }, []);

  async function uploadImage(file, folder = "modules") {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("folder", folder);

    const response = await fetch("/api/admin/uploads", {
      method: "POST",
      body: formData,
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data?.success || !data?.file?.url) {
      return { error: data?.message || "Failed to upload image." };
    }

    return { url: data.file.url };
  }

  async function handleGoogleLogoUpload(event) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setUploadingKey("google-logo");
    setError("");
    setSuccessMessage("");

    const result = await uploadImage(file, "home-modules");
    if (result.error) {
      setError(result.error);
    } else {
      setForm((previous) => ({ ...previous, googleReviewsLogoUrl: result.url }));
    }

    setUploadingKey("");
    event.target.value = "";
  }

  async function handleBrandImageUpload(itemId, event) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setUploadingKey(`brand-${itemId}`);
    setError("");
    setSuccessMessage("");

    const result = await uploadImage(file, "home-modules");
    if (result.error) {
      setError(result.error);
    } else {
      setForm((previous) => ({
        ...previous,
        shopByBrandItems: previous.shopByBrandItems.map((item) =>
          item.id === itemId ? { ...item, image: result.url } : item,
        ),
      }));
    }

    setUploadingKey("");
    event.target.value = "";
  }

  function addBrandItem() {
    setForm((previous) => ({
      ...previous,
      shopByBrandItems: [
        ...previous.shopByBrandItems,
        { id: createClientId("brand"), title: "", href: "", image: "", alt: "" },
      ],
    }));
  }

  function updateBrandItem(itemId, key, value) {
    setForm((previous) => ({
      ...previous,
      shopByBrandItems: previous.shopByBrandItems.map((item) =>
        item.id === itemId ? { ...item, [key]: value } : item,
      ),
    }));
  }

  function removeBrandItem(itemId) {
    setForm((previous) => ({
      ...previous,
      shopByBrandItems: previous.shopByBrandItems.filter((item) => item.id !== itemId),
    }));
  }

  function addPriceItem() {
    setForm((previous) => ({
      ...previous,
      shopByPriceItems: [...previous.shopByPriceItems, { id: createClientId("price"), label: "", href: "" }],
    }));
  }

  function updatePriceItem(itemId, key, value) {
    setForm((previous) => ({
      ...previous,
      shopByPriceItems: previous.shopByPriceItems.map((item) =>
        item.id === itemId ? { ...item, [key]: value } : item,
      ),
    }));
  }

  function removePriceItem(itemId) {
    setForm((previous) => ({
      ...previous,
      shopByPriceItems: previous.shopByPriceItems.filter((item) => item.id !== itemId),
    }));
  }

  function addBusinessFeature() {
    setForm((previous) => ({
      ...previous,
      businessFeatures: [
        ...previous.businessFeatures,
        { id: createClientId("feature"), title: "", description: "" },
      ],
    }));
  }

  function updateBusinessFeature(itemId, key, value) {
    setForm((previous) => ({
      ...previous,
      businessFeatures: previous.businessFeatures.map((item) =>
        item.id === itemId ? { ...item, [key]: value } : item,
      ),
    }));
  }

  function removeBusinessFeature(itemId) {
    setForm((previous) => ({
      ...previous,
      businessFeatures: previous.businessFeatures.filter((item) => item.id !== itemId),
    }));
  }

  function addBlogHighlightItem() {
    setForm((previous) => ({
      ...previous,
      blogHighlightsItems: [
        ...previous.blogHighlightsItems,
        { id: createClientId("blog-highlight"), title: "", image: "", alt: "", description: "" },
      ],
    }));
  }

  function updateBlogHighlightItem(itemId, key, value) {
    setForm((previous) => ({
      ...previous,
      blogHighlightsItems: previous.blogHighlightsItems.map((item) =>
        item.id === itemId ? { ...item, [key]: value } : item,
      ),
    }));
  }

  function removeBlogHighlightItem(itemId) {
    setForm((previous) => ({
      ...previous,
      blogHighlightsItems: previous.blogHighlightsItems.filter((item) => item.id !== itemId),
    }));
  }

  async function handleBlogHighlightImageUpload(itemId, event) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setUploadingKey(`blog-highlight-${itemId}`);
    setError("");
    setSuccessMessage("");

    const result = await uploadImage(file, "home-modules");
    if (result.error) {
      setError(result.error);
    } else {
      setForm((previous) => ({
        ...previous,
        blogHighlightsItems: previous.blogHighlightsItems.map((item) =>
          item.id === itemId ? { ...item, image: result.url } : item,
        ),
      }));
    }

    setUploadingKey("");
    event.target.value = "";
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccessMessage("");

    try {
      const response = await fetch("/api/admin/settings/shared-modules", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
          shopByBrandTitle: form.shopByBrandTitle,
          shopByBrandItems: toPayloadBrandItems(form.shopByBrandItems),
          shopByPriceTitle: form.shopByPriceTitle,
          shopByPriceItems: toPayloadPriceItems(form.shopByPriceItems),
          googleReviewsLogoUrl: form.googleReviewsLogoUrl,
          googleReviewsSubtitle: form.googleReviewsSubtitle,
          googleReviewsSourceUrl: form.googleReviewsSourceUrl,
          googleReviewsWriteReviewUrl: form.googleReviewsWriteReviewUrl,
            businessTitlePrefix: form.businessTitlePrefix,
            businessTitleHighlight: form.businessTitleHighlight,
            businessFeatures: toPayloadBusinessFeatures(form.businessFeatures),
            blogHighlightsEnabled: form.blogHighlightsEnabled,
            blogHighlightsTitle: form.blogHighlightsTitle,
            blogHighlightsItems: toPayloadBlogHighlightItems(form.blogHighlightsItems),
          }),
        });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data?.message || "Failed to save common module settings.");
        return;
      }

      setSuccessMessage(data?.message || "Common module settings saved.");
      await loadSettings();
    } catch {
      setError("Failed to save common module settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Module: Common Sections</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage reusable modules used on home and city template pages from one place.
        </p>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          Loading common module settings...
        </div>
      ) : null}

      {!loading ? (
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Shop By Brand</h2>
              <button
                type="button"
                onClick={addBrandItem}
                className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Add Brand Item
              </button>
            </div>

            <input
              type="text"
              value={form.shopByBrandTitle}
              onChange={(event) =>
                setForm((previous) => ({ ...previous, shopByBrandTitle: event.target.value }))
              }
              placeholder="Section title"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
            />

            {!hasBrandItems ? (
              <p className="text-sm text-slate-600">No brand items added.</p>
            ) : (
              <div className="space-y-3">
                {form.shopByBrandItems.map((item, index) => (
                  <div key={item.id} className="rounded-lg border border-slate-200 bg-white p-3">
                    <div className="grid gap-3 md:grid-cols-2">
                      <input
                        type="text"
                        value={item.title}
                        onChange={(event) => updateBrandItem(item.id, "title", event.target.value)}
                        placeholder={`Brand #${index + 1} title`}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      />
                      <input
                        type="text"
                        value={item.href}
                        onChange={(event) => updateBrandItem(item.id, "href", event.target.value)}
                        placeholder="/brand-link"
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      />
                      <input
                        type="text"
                        value={item.image}
                        onChange={(event) => updateBrandItem(item.id, "image", event.target.value)}
                        placeholder="Image URL"
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      />
                      <input
                        type="text"
                        value={item.alt}
                        onChange={(event) => updateBrandItem(item.id, "alt", event.target.value)}
                        placeholder="Image alt text"
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      />
                      <div className="md:col-span-2">
                        <ImagePreview
                          src={item.image}
                          alt={item.alt || item.title || "Brand image preview"}
                          label="Brand Image Preview"
                        />
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(event) => handleBrandImageUpload(item.id, event)}
                        disabled={uploadingKey === `brand-${item.id}`}
                        className="block cursor-pointer rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => removeBrandItem(item.id)}
                        className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        Remove
                      </button>
                      <span className="text-xs text-slate-500">
                        {uploadingKey === `brand-${item.id}` ? "Uploading..." : ""}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Shop By Price</h2>
              <button
                type="button"
                onClick={addPriceItem}
                className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Add Price Item
              </button>
            </div>

            <input
              type="text"
              value={form.shopByPriceTitle}
              onChange={(event) =>
                setForm((previous) => ({ ...previous, shopByPriceTitle: event.target.value }))
              }
              placeholder="Section title"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
            />

            {!hasPriceItems ? (
              <p className="text-sm text-slate-600">No price items added.</p>
            ) : (
              <div className="space-y-3">
                {form.shopByPriceItems.map((item, index) => (
                  <div key={item.id} className="grid gap-3 rounded-lg border border-slate-200 bg-white p-3 md:grid-cols-[1fr_1fr_auto]">
                    <input
                      type="text"
                      value={item.label}
                      onChange={(event) => updatePriceItem(item.id, "label", event.target.value)}
                      placeholder={`Price #${index + 1} label`}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                    <input
                      type="text"
                      value={item.href}
                      onChange={(event) => updatePriceItem(item.id, "href", event.target.value)}
                      placeholder="/price-link"
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => removePriceItem(item.id)}
                      className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h2 className="text-sm font-semibold text-slate-900">Google Reviews</h2>
            <div className="grid gap-3 md:grid-cols-2">
              <input
                type="text"
                value={form.googleReviewsLogoUrl}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, googleReviewsLogoUrl: event.target.value }))
                }
                placeholder="Google reviews logo URL"
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
              <input
                type="file"
                accept="image/*"
                onChange={handleGoogleLogoUpload}
                disabled={uploadingKey === "google-logo"}
                className="block cursor-pointer rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
              <textarea
                rows={2}
                value={form.googleReviewsSubtitle}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, googleReviewsSubtitle: event.target.value }))
                }
                placeholder="Google reviews subtitle text"
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 md:col-span-2"
              />
              <input
                type="text"
                value={form.googleReviewsSourceUrl}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, googleReviewsSourceUrl: event.target.value }))
                }
                placeholder="Source URL for reviews scraping (optional)"
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
              <input
                type="text"
                value={form.googleReviewsWriteReviewUrl}
                onChange={(event) =>
                  setForm((previous) => ({
                    ...previous,
                    googleReviewsWriteReviewUrl: event.target.value,
                  }))
                }
                placeholder="Write review URL override (optional)"
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
              <div className="md:col-span-2">
                <ImagePreview
                  src={form.googleReviewsLogoUrl}
                  alt="Google reviews logo preview"
                  label="Google Reviews Logo Preview"
                />
              </div>
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Looking For Refurbished Laptops For Your Business?
              </h2>
              <button
                type="button"
                onClick={addBusinessFeature}
                className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Add Feature
              </button>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <input
                type="text"
                value={form.businessTitlePrefix}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, businessTitlePrefix: event.target.value }))
                }
                placeholder="Title prefix"
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
              <input
                type="text"
                value={form.businessTitleHighlight}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, businessTitleHighlight: event.target.value }))
                }
                placeholder="Title highlight"
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
            </div>

            {!hasBusinessFeatures ? (
              <p className="text-sm text-slate-600">No business features added.</p>
            ) : (
              <div className="space-y-3">
                {form.businessFeatures.map((item, index) => (
                  <div key={item.id} className="rounded-lg border border-slate-200 bg-white p-3">
                    <div className="grid gap-3 md:grid-cols-[1fr_auto]">
                      <input
                        type="text"
                        value={item.title}
                        onChange={(event) => updateBusinessFeature(item.id, "title", event.target.value)}
                        placeholder={`Feature #${index + 1} title`}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => removeBusinessFeature(item.id)}
                        className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        Remove
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={item.description}
                      onChange={(event) =>
                        updateBusinessFeature(item.id, "description", event.target.value)
                      }
                      placeholder="Feature description"
                      className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Blog Highlights (Above Comments)</h2>
              <button
                type="button"
                onClick={addBlogHighlightItem}
                className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Add Highlight Card
              </button>
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={Boolean(form.blogHighlightsEnabled)}
                onChange={(event) =>
                  setForm((previous) => ({
                    ...previous,
                    blogHighlightsEnabled: event.target.checked,
                  }))
                }
                className="h-4 w-4 rounded border-slate-300"
              />
              Show this section on blog details
            </label>

            <input
              type="text"
              value={form.blogHighlightsTitle}
              onChange={(event) =>
                setForm((previous) => ({ ...previous, blogHighlightsTitle: event.target.value }))
              }
              placeholder="Section title"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
            />

            {!hasBlogHighlights ? (
              <p className="text-sm text-slate-600">No blog highlight cards added.</p>
            ) : (
              <div className="space-y-3">
                {form.blogHighlightsItems.map((item, index) => (
                  <div key={item.id} className="rounded-lg border border-slate-200 bg-white p-3">
                    <div className="grid gap-3 md:grid-cols-2">
                      <input
                        type="text"
                        value={item.title}
                        onChange={(event) =>
                          updateBlogHighlightItem(item.id, "title", event.target.value)
                        }
                        placeholder={`Highlight #${index + 1} title`}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      />
                      <input
                        type="text"
                        value={item.image}
                        onChange={(event) =>
                          updateBlogHighlightItem(item.id, "image", event.target.value)
                        }
                        placeholder="Image URL"
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      />
                      <input
                        type="text"
                        value={item.alt}
                        onChange={(event) => updateBlogHighlightItem(item.id, "alt", event.target.value)}
                        placeholder="Image alt text"
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      />
                      <input
                        type="text"
                        value={item.description}
                        onChange={(event) =>
                          updateBlogHighlightItem(item.id, "description", event.target.value)
                        }
                        placeholder="Description (optional)"
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      />
                      <div className="md:col-span-2">
                        <ImagePreview
                          src={item.image}
                          alt={item.alt || item.title || "Blog highlight image preview"}
                          label="Blog Highlight Image Preview"
                        />
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(event) => handleBlogHighlightImageUpload(item.id, event)}
                        disabled={uploadingKey === `blog-highlight-${item.id}`}
                        className="block cursor-pointer rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => removeBlogHighlightItem(item.id)}
                        className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        Remove
                      </button>
                      <span className="text-xs text-slate-500">
                        {uploadingKey === `blog-highlight-${item.id}` ? "Uploading..." : ""}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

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

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Common Module Settings"}
          </button>
        </form>
      ) : null}
    </section>
  );
}
