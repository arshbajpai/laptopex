"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import ImageUploader from "@/components/admin/ImageUploader";
import slugify from "@/utils/slugify";
import { buildAbsoluteUrl } from "@/utils/seo";

function createEmptyVariation() {
  return {
    ram: "",
    storage: "",
    sku: "",
    price: "",
    stock: "",
  };
}

function toNumberOrDefault(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeProductForForm(product) {
  const attributes = product?.attributes || {};
  const seo = product?.seo || {};
  const variations = Array.isArray(product?.variations) ? product.variations : [];
  const images = Array.isArray(product?.images)
    ? product.images
        .filter((item) => typeof item === "string" && item.trim())
        .map((url) => ({ url: url.trim() }))
    : [];
  const tags = Array.isArray(product?.tags) ? product.tags.join(", ") : "";

  return {
    title: product?.title || "",
    shortDescription: product?.shortDescription || "",
    description: product?.description || "",
    categoryId: product?.categoryId ? String(product.categoryId) : "",
    brand: product?.brand || "",
    attributes: {
      processor: attributes.processor || "",
      ram: attributes.ram || "",
      storage: attributes.storage || "",
      screenSize: attributes.screenSize || "",
      generation: attributes.generation || "",
    },
    variations:
      variations.length > 0
        ? variations.map((variation) => ({
            ram: variation.ram || "",
            storage: variation.storage || "",
            sku: variation.sku || "",
            price: variation.price ?? "",
            stock: variation.stock ?? "",
          }))
        : [createEmptyVariation()],
    basePrice: product?.basePrice ?? "",
    stock: product?.stock ?? 0,
    images,
    tags,
    featured: Boolean(product?.featured),
    bestSeller: Boolean(product?.bestSeller),
    isActive: product?.isActive !== false,
    seo: {
      metaTitle: seo.metaTitle || "",
      metaDescription: seo.metaDescription || "",
      canonical: seo.canonical || "",
      index: seo.index !== false,
    },
  };
}

const DEFAULT_FORM_STATE = normalizeProductForForm({});

function ToggleField({ label, checked, onChange, disabled = false }) {
  return (
    <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-3">
      <span className="text-sm font-medium text-slate-700">{label}</span>
      <button
        type="button"
        onClick={onChange}
        disabled={disabled}
        aria-pressed={checked}
        className={`relative h-6 w-11 rounded-full transition ${
          checked ? "bg-slate-900" : "bg-slate-300"
        } disabled:cursor-not-allowed disabled:opacity-60`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${
            checked ? "left-[22px]" : "left-0.5"
          }`}
        />
      </button>
    </label>
  );
}

export default function ProductForm({ mode = "create", productId = null }) {
  const router = useRouter();
  const isEditMode = mode === "edit";

  const [categories, setCategories] = useState([]);
  const [formData, setFormData] = useState(DEFAULT_FORM_STATE);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(isEditMode);
  const [saving, setSaving] = useState(false);
  const [seoOpen, setSeoOpen] = useState(false);
  const [originalSlug, setOriginalSlug] = useState("");

  const titleText = useMemo(
    () => (isEditMode ? "Edit Product" : "Create Product"),
    [isEditMode],
  );

  const wouldChangeSlug = useMemo(() => {
    if (!isEditMode || !originalSlug) {
      return false;
    }

    const nextSlug = slugify(formData.title || "");
    return Boolean(nextSlug) && nextSlug !== originalSlug;
  }, [formData.title, isEditMode, originalSlug]);

  const generatedProductSlug = useMemo(() => {
    const nextSlug = slugify(formData.title || "");
    return nextSlug || originalSlug || "";
  }, [formData.title, originalSlug]);

  const currentProductUrl = useMemo(
    () => buildAbsoluteUrl(generatedProductSlug ? `/product/${generatedProductSlug}` : "/product"),
    [generatedProductSlug],
  );

  useEffect(() => {
    let cancelled = false;

    async function loadPageData() {
      try {
        const categoryResponse = await fetch("/api/admin/categories", {
          method: "GET",
          cache: "no-store",
        });
        const categoryData = await categoryResponse.json().catch(() => ({}));
        if (!cancelled && categoryResponse.ok && Array.isArray(categoryData.categories)) {
          setCategories(categoryData.categories);
        }

        if (isEditMode && productId) {
          const productResponse = await fetch(`/api/admin/products/${productId}`, {
            method: "GET",
            cache: "no-store",
          });
          const productData = await productResponse.json().catch(() => ({}));

          if (!productResponse.ok || !productData?.product) {
            if (!cancelled) {
              setFormError(productData?.message || "Unable to load product details.");
            }
            return;
          }

          if (!cancelled) {
            setFormData(normalizeProductForForm(productData.product));
            setOriginalSlug(
              typeof productData.product?.slug === "string" ? productData.product.slug : "",
            );
          }
        }
      } catch {
        if (!cancelled) {
          setFormError("Unable to load product form data.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadPageData();

    return () => {
      cancelled = true;
    };
  }, [isEditMode, productId]);

  function setField(path, value) {
    setFormData((previous) => {
      const next = { ...previous };

      if (path.startsWith("attributes.")) {
        const key = path.replace("attributes.", "");
        next.attributes = { ...previous.attributes, [key]: value };
        return next;
      }

      if (path.startsWith("seo.")) {
        const key = path.replace("seo.", "");
        next.seo = { ...previous.seo, [key]: value };
        return next;
      }

      next[path] = value;
      return next;
    });
  }

  function setImageList(updater) {
    setFormData((previous) => {
      const currentImages = previous.images || [];
      const updatedImages =
        typeof updater === "function" ? updater(currentImages) : updater;
      return {
        ...previous,
        images: updatedImages,
      };
    });
  }

  function updateVariation(index, key, value) {
    setFormData((previous) => {
      const nextVariations = [...previous.variations];
      nextVariations[index] = {
        ...nextVariations[index],
        [key]: value,
      };
      return {
        ...previous,
        variations: nextVariations,
      };
    });
  }

  function addVariationRow() {
    setFormData((previous) => ({
      ...previous,
      variations: [...previous.variations, createEmptyVariation()],
    }));
  }

  function removeVariationRow(index) {
    setFormData((previous) => {
      const nextVariations = previous.variations.filter((_, row) => row !== index);
      return {
        ...previous,
        variations: nextVariations.length > 0 ? nextVariations : [createEmptyVariation()],
      };
    });
  }

  function validateForm() {
    const nextErrors = {};

    if (!formData.title.trim()) {
      nextErrors.title = "Title is required.";
    }
    if (!formData.categoryId) {
      nextErrors.categoryId = "Category is required.";
    }
    if (formData.basePrice === "" || Number.isNaN(Number(formData.basePrice))) {
      nextErrors.basePrice = "Base price is required.";
    }

    formData.variations.forEach((variation, index) => {
      const hasAnyValue =
        variation.ram ||
        variation.storage ||
        variation.sku ||
        variation.price !== "" ||
        variation.stock !== "";

      if (!hasAnyValue) {
        return;
      }

      if (variation.price === "" || Number.isNaN(Number(variation.price))) {
        nextErrors[`variation_price_${index}`] = "Variation price is required.";
      }

      if (variation.stock === "" || Number.isNaN(Number(variation.stock))) {
        nextErrors[`variation_stock_${index}`] = "Variation stock is required.";
      }
    });

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    if (!validateForm()) {
      return;
    }

    setSaving(true);

    const filteredVariations = formData.variations
      .filter(
        (variation) =>
          variation.ram ||
          variation.storage ||
          variation.sku ||
          variation.price !== "" ||
          variation.stock !== "",
      )
      .map((variation) => ({
        ram: variation.ram.trim(),
        storage: variation.storage.trim(),
        sku: variation.sku.trim(),
        price: toNumberOrDefault(variation.price, 0),
        stock: toNumberOrDefault(variation.stock, 0),
      }));

    const payload = {
      title: formData.title.trim(),
      shortDescription: formData.shortDescription.trim(),
      description: formData.description.trim(),
      categoryId: formData.categoryId,
      brand: formData.brand.trim(),
      attributes: {
        processor: formData.attributes.processor.trim(),
        ram: formData.attributes.ram.trim(),
        storage: formData.attributes.storage.trim(),
        screenSize: formData.attributes.screenSize.trim(),
        generation: formData.attributes.generation.trim(),
      },
      variations: filteredVariations,
      basePrice: toNumberOrDefault(formData.basePrice, 0),
      stock: toNumberOrDefault(formData.stock, 0),
      images: formData.images.map((item) => item.url),
      featured: formData.featured,
      bestSeller: formData.bestSeller,
      isActive: formData.isActive,
      tags: formData.tags
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
      seo: {
        metaTitle: formData.seo.metaTitle.trim(),
        metaDescription: formData.seo.metaDescription.trim(),
        canonical: formData.seo.canonical.trim(),
        index: formData.seo.index,
      },
    };

    const endpoint = isEditMode ? `/api/admin/products/${productId}` : "/api/admin/products";
    const method = isEditMode ? "PUT" : "POST";

    try {
      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setFormError(data?.message || "Failed to save product.");
        return;
      }

      router.push("/admin/products");
      router.refresh();
    } catch {
      setFormError("Unable to save product.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-slate-600">Loading product form...</p>;
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">{titleText}</h1>
        <p className="mt-1 text-sm text-slate-600">
          {isEditMode
            ? "Update product information, media, and SEO settings."
            : "Create a new product for your catalog."}
        </p>
      </div>

      {formError ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {formError}
        </p>
      ) : null}
      {wouldChangeSlug ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-700">
          ⚠ Changing slug may affect SEO and existing links.
        </p>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md">
          <h2 className="text-lg font-semibold text-slate-900">Basic Information</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <label className="mb-1 block text-sm font-medium text-slate-700">Title</label>
              <input
                type="text"
                value={formData.title}
                onChange={(event) => setField("title", event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
              {errors.title ? <p className="mt-1 text-xs text-rose-600">{errors.title}</p> : null}
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Category</label>
              <select
                value={formData.categoryId}
                onChange={(event) => setField("categoryId", event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              >
                <option value="">Select Category</option>
                {categories.map((category) => (
                  <option key={category._id} value={category._id}>
                    {category.name}
                  </option>
                ))}
              </select>
              {errors.categoryId ? (
                <p className="mt-1 text-xs text-rose-600">{errors.categoryId}</p>
              ) : null}
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Brand</label>
              <input
                type="text"
                value={formData.brand}
                onChange={(event) => setField("brand", event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Base Price</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={formData.basePrice}
                onChange={(event) => setField("basePrice", event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
              {errors.basePrice ? (
                <p className="mt-1 text-xs text-rose-600">{errors.basePrice}</p>
              ) : null}
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Stock</label>
              <input
                type="number"
                min="0"
                value={formData.stock}
                onChange={(event) => setField("stock", event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Short Description
              </label>
              <textarea
                rows={2}
                value={formData.shortDescription}
                onChange={(event) => setField("shortDescription", event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-sm font-medium text-slate-700">Description</label>
              <textarea
                rows={4}
                value={formData.description}
                onChange={(event) => setField("description", event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md">
          <h2 className="text-lg font-semibold text-slate-900">Images</h2>
          <p className="mt-1 text-sm text-slate-600">Upload product gallery images.</p>
          <div className="mt-4">
            <ImageUploader images={formData.images} onChange={setImageList} disabled={saving} />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md">
          <h2 className="text-lg font-semibold text-slate-900">Attributes</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <input
              type="text"
              placeholder="Processor"
              value={formData.attributes.processor}
              onChange={(event) => setField("attributes.processor", event.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
            />
            <input
              type="text"
              placeholder="RAM"
              value={formData.attributes.ram}
              onChange={(event) => setField("attributes.ram", event.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
            />
            <input
              type="text"
              placeholder="Storage"
              value={formData.attributes.storage}
              onChange={(event) => setField("attributes.storage", event.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
            />
            <input
              type="text"
              placeholder="Screen Size"
              value={formData.attributes.screenSize}
              onChange={(event) => setField("attributes.screenSize", event.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
            />
            <input
              type="text"
              placeholder="Generation"
              value={formData.attributes.generation}
              onChange={(event) => setField("attributes.generation", event.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
            />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">Variations</h2>
            <button
              type="button"
              onClick={addVariationRow}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Add Variation
            </button>
          </div>

          <div className="mt-4 space-y-3">
            {formData.variations.map((variation, index) => (
              <div
                key={`variation-${index}`}
                className="grid gap-2 rounded-xl border border-slate-200 p-3 md:grid-cols-6"
              >
                <input
                  type="text"
                  placeholder="RAM"
                  value={variation.ram}
                  onChange={(event) => updateVariation(index, "ram", event.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
                <input
                  type="text"
                  placeholder="Storage"
                  value={variation.storage}
                  onChange={(event) => updateVariation(index, "storage", event.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
                <input
                  type="text"
                  placeholder="SKU"
                  value={variation.sku}
                  onChange={(event) => updateVariation(index, "sku", event.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
                <div>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Price"
                    value={variation.price}
                    onChange={(event) => updateVariation(index, "price", event.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                  />
                  {errors[`variation_price_${index}`] ? (
                    <p className="mt-1 text-xs text-rose-600">{errors[`variation_price_${index}`]}</p>
                  ) : null}
                </div>
                <div>
                  <input
                    type="number"
                    min="0"
                    placeholder="Stock"
                    value={variation.stock}
                    onChange={(event) => updateVariation(index, "stock", event.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                  />
                  {errors[`variation_stock_${index}`] ? (
                    <p className="mt-1 text-xs text-rose-600">{errors[`variation_stock_${index}`]}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => removeVariationRow(index)}
                  className="rounded-lg border border-rose-300 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md">
          <h2 className="text-lg font-semibold text-slate-900">Visibility</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            <ToggleField
              label="isActive"
              checked={formData.isActive}
              onChange={() => setField("isActive", !formData.isActive)}
              disabled={saving}
            />
            <ToggleField
              label="featured"
              checked={formData.featured}
              onChange={() => setField("featured", !formData.featured)}
              disabled={saving}
            />
            <ToggleField
              label="bestSeller"
              checked={formData.bestSeller}
              onChange={() => setField("bestSeller", !formData.bestSeller)}
              disabled={saving}
            />
          </div>

          <div className="mt-4">
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Tags (comma separated)
            </label>
            <input
              type="text"
              value={formData.tags}
              onChange={(event) => setField("tags", event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
            />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md">
          <button
            type="button"
            onClick={() => setSeoOpen((previous) => !previous)}
            className="flex w-full items-center justify-between text-left"
          >
            <span className="text-lg font-semibold text-slate-900">SEO</span>
            <span className="text-sm text-slate-600">{seoOpen ? "Hide" : "Show"}</span>
          </button>

          {seoOpen ? (
            <div className="mt-4 grid gap-4">
              <input
                type="text"
                placeholder="Meta title"
                value={formData.seo.metaTitle}
                onChange={(event) => setField("seo.metaTitle", event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
              <textarea
                rows={3}
                placeholder="Meta description"
                value={formData.seo.metaDescription}
                onChange={(event) => setField("seo.metaDescription", event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
              <input
                type="text"
                placeholder="Canonical URL"
                value={formData.seo.canonical}
                onChange={(event) => setField("seo.canonical", event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
              <div className="space-y-1 text-xs text-slate-500">
                <p>Current URL: {currentProductUrl}</p>
                {formData.seo.canonical.trim() ? (
                  <p>Custom Canonical: {formData.seo.canonical.trim()}</p>
                ) : null}
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={formData.seo.index}
                  onChange={(event) => setField("seo.index", event.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Allow search indexing
              </label>
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => router.push("/admin/products")}
            className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
            disabled={saving}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "Saving..." : isEditMode ? "Update Product" : "Create Product"}
          </button>
        </div>
      </form>
    </section>
  );
}
