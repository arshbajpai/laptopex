"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ImageUploader from "@/components/admin/ImageUploader";
import slugify from "@/utils/slugify";
import { buildAbsoluteUrl } from "@/utils/seo";

const DEFAULT_USP_TITLE = "Reliable Services, Satisfaction Guaranteed!";
const DEFAULT_USP_SERVICES = [
  "1 Year Warranty",
  "20 Days Return or Replacement",
  "Pay After Delivery",
  "All Over India Service Centers",
];
const DEFAULT_OTHER_PRODUCT_LINK_TITLE = "Explore the Other Price Options for";
const DEFAULT_ABOUT_PRODUCT_TITLE = "About This Item";
const DEFAULT_ABOUT_PRODUCT_FEATURE_LABELS = [
  "Processor",
  "Memory",
  "Storage",
  "Display",
  "Operating System",
];
const DEFAULT_PRODUCT_HIGHLIGHTS_TITLE = "Product Highlights";
const DEFAULT_PRODUCT_HIGHLIGHT_CARDS = [
  {
    title: "3 Year Warranty",
    image: "/images/product-badges/3-year-warranty.webp",
    description: "",
  },
  {
    title: "Imported Business Laptop",
    image: "/images/product-badges/imported-commercial-laptop.webp",
    description: "",
  },
  {
    title: "20 Days Return / Replacement",
    image: "/images/product-badges/20-days-return-replacement.webp",
    description: "",
  },
];
const DEFAULT_DETAILED_DESCRIPTION_TITLE = "Detailed Description";
const DEFAULT_DETAILED_INTRO_TITLE =
  "Refurbished Dell Latitude E7470 i7 (8 GB DDR4 RAM/256 GB SSD/14\" FHD)";
const DEFAULT_DETAILED_INTRO_DESCRIPTION =
  "The Refurbished Dell Latitude E7470 is a powerful laptop designed for everyday work, business tasks, and more. It combines fast performance with a sleek design and offers great value for anyone looking for a reliable laptop. Equipped with an Intel Core i7 processor, 8 GB of DDR4 RAM, and a 256 GB SSD, this laptop can handle your daily tasks with ease.";
const DEFAULT_DETAILED_DESCRIPTION_BOXES = [
  {
    label: "Key Features",
    fields: [
      {
        title: "Processor",
        value:
          "The laptop is powered by the Intel Core i7-6300U processor. It has a base speed of 2.40 GHz, which helps with faster processing, even for multiple tasks at once.",
      },
      {
        title: "Memory",
        value:
          "With 8 GB of DDR4 RAM, this laptop runs programs quickly and can handle multitasking without lag. DDR4 RAM is faster than the older DDR3, making the laptop feel smooth and responsive.",
      },
      {
        title: "Storage",
        value:
          "The 256 GB SSD offers fast startup times and quick access to files. You can save your documents, photos, and videos without worrying about storage space.",
      },
      {
        title: "Display",
        value:
          "The 14-inch Full HD screen gives clear and vibrant visuals. Whether you're working on spreadsheets, watching videos, or browsing the internet, the display provides a comfortable view.",
      },
      {
        title: "Graphics",
        value:
          "Powered by Intel HD Graphics, this laptop is suitable for office work, light entertainment, and media streaming.",
      },
      {
        title: "Operating System",
        value:
          "Windows 10 comes pre-installed for smooth performance and access to productivity tools.",
      },
    ],
  },
  {
    label: "Connectivity & Ports",
    fields: [
      { title: "Wi-Fi", value: "It has Wi-Fi 802.11ac for fast and stable internet." },
      { title: "Bluetooth", value: "Connect to devices like wireless headphones with Bluetooth 4.1." },
      {
        title: "USB Ports",
        value:
          "Multiple USB 3.0 ports for quick data transfer, plus USB Type-C for modern connectivity.",
      },
      { title: "HDMI Output", value: "Connect your laptop to TV, projector, or monitor with HDMI port." },
      { title: "Ethernet", value: "Use the Ethernet port for fast wired network connections." },
      { title: "Audio", value: "The stereo speakers and audio jack provide clear sound for meetings and media." },
    ],
  },
  {
    label: "Additional Features",
    fields: [
      { title: "Webcam", value: "720p HD webcam for video calls and online meetings." },
      { title: "Keyboard", value: "The keyboard has soft lighting, making it easy to type in low light." },
      { title: "Security", value: "Advanced security with optional Smart Card Reader and lock protection." },
    ],
  },
  {
    label: "Why Choose the Refurbished Dell Latitude E7470?",
    fields: [
      {
        title: "3 Year Warranty",
        value:
          "Enjoy 3 years of warranty, so you can be confident that your laptop is protected.",
      },
      {
        title: "20 Days Return Policy",
        value:
          "If you're not satisfied, you can return or replacement policy for hassle-free shopping experience.",
      },
      {
        title: "India Wide Service Centers",
        value:
          "Get support at any of our service centers across India.",
      },
    ],
  },
];

function cloneDetailedBoxes() {
  return DEFAULT_DETAILED_DESCRIPTION_BOXES.map((box) => ({
    label: box.label,
    fields: box.fields.map((field) => ({ ...field })),
  }));
}

function createEmptyVariation() {
  return {
    ram: "",
    storage: "",
    sku: "",
    price: "",
    stockStatus: "in_stock",
  };
}

function toNumberOrDefault(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeStockStatus(value, legacyStock = undefined) {
  const normalized = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (normalized === "in_stock" || normalized === "out_of_stock") {
    return normalized;
  }
  if (legacyStock !== undefined) {
    return Number(legacyStock) > 0 ? "in_stock" : "out_of_stock";
  }
  return normalized === "out_of_stock" ? "out_of_stock" : "in_stock";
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
  const rawUspServices = Array.isArray(product?.usp?.services)
    ? product.usp.services
        .filter((item) => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
    : [];
  const rawAboutFeatures = Array.isArray(product?.aboutProduct?.features)
    ? product.aboutProduct.features
        .filter((item) => item && typeof item === "object")
        .map((item) => ({
          label: typeof item.label === "string" ? item.label.trim() : "",
          value: typeof item.value === "string" ? item.value.trim() : "",
        }))
        .filter((item) => item.label || item.value)
    : [];
  const rawProductHighlightCards = Array.isArray(product?.productHighlights?.cards)
    ? product.productHighlights.cards
        .filter((item) => item && typeof item === "object")
        .map((item) => ({
          title: typeof item.title === "string" ? item.title.trim() : "",
          image: typeof item.image === "string" ? item.image.trim() : "",
          description: typeof item.description === "string" ? item.description.trim() : "",
        }))
        .filter((item) => item.title || item.image || item.description)
    : [];
  const rawDetailedDescriptionBoxes = Array.isArray(product?.detailedDescription?.boxes)
    ? product.detailedDescription.boxes
        .filter((item) => item && typeof item === "object")
        .map((box) => ({
          label: typeof box.label === "string" ? box.label.trim() : "",
          fields: Array.isArray(box.fields)
            ? box.fields
                .filter((field) => field && typeof field === "object")
                .map((field) => ({
                  title: typeof field.title === "string" ? field.title.trim() : "",
                  value: typeof field.value === "string" ? field.value.trim() : "",
                }))
                .filter((field) => field.title || field.value)
            : [],
        }))
        .filter((box) => box.label || box.fields.length > 0)
    : [];

  return {
    title: product?.title || "",
    slug: product?.slug || "",
    shortDescription: product?.shortDescription || "",
    description: product?.description || "",
    usp: {
      showOnProductPage:
        typeof product?.usp?.showOnProductPage === "boolean"
          ? product.usp.showOnProductPage
          : true,
      title: product?.usp?.title || DEFAULT_USP_TITLE,
      services: rawUspServices.length > 0 ? rawUspServices : [...DEFAULT_USP_SERVICES],
    },
    otherProductLink: {
      showOnProductPage:
        typeof product?.otherProductLink?.showOnProductPage === "boolean"
          ? product.otherProductLink.showOnProductPage
          : true,
      title: product?.otherProductLink?.title || DEFAULT_OTHER_PRODUCT_LINK_TITLE,
      text: product?.otherProductLink?.text || "",
      url: product?.otherProductLink?.url || "",
    },
    aboutProduct: {
      showOnProductPage:
        typeof product?.aboutProduct?.showOnProductPage === "boolean"
          ? product.aboutProduct.showOnProductPage
          : true,
      title: product?.aboutProduct?.title || DEFAULT_ABOUT_PRODUCT_TITLE,
      features:
        rawAboutFeatures.length > 0
          ? rawAboutFeatures
          : DEFAULT_ABOUT_PRODUCT_FEATURE_LABELS.map((label) => ({ label, value: "" })),
    },
    productHighlights: {
      showOnProductPage:
        typeof product?.productHighlights?.showOnProductPage === "boolean"
          ? product.productHighlights.showOnProductPage
          : true,
      title: product?.productHighlights?.title || DEFAULT_PRODUCT_HIGHLIGHTS_TITLE,
      cards:
        rawProductHighlightCards.length > 0
          ? rawProductHighlightCards
          : DEFAULT_PRODUCT_HIGHLIGHT_CARDS.map((card) => ({ ...card })),
    },
    detailedDescription: {
      showOnProductPage:
        typeof product?.detailedDescription?.showOnProductPage === "boolean"
          ? product.detailedDescription.showOnProductPage
          : true,
      title: product?.detailedDescription?.title || DEFAULT_DETAILED_DESCRIPTION_TITLE,
      introTitle: product?.detailedDescription?.introTitle || DEFAULT_DETAILED_INTRO_TITLE,
      introDescription:
        product?.detailedDescription?.introDescription || DEFAULT_DETAILED_INTRO_DESCRIPTION,
      boxes:
        rawDetailedDescriptionBoxes.length > 0
          ? rawDetailedDescriptionBoxes
          : cloneDetailedBoxes(),
    },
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
            stockStatus: normalizeStockStatus(variation.stockStatus, variation.stock),
          }))
        : [createEmptyVariation()],
    basePrice: product?.basePrice ?? "",
    stockStatus: normalizeStockStatus(product?.stockStatus, product?.stock),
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
  const [formSuccess, setFormSuccess] = useState("");
  const [loading, setLoading] = useState(isEditMode);
  const [saving, setSaving] = useState(false);
  const [seoOpen, setSeoOpen] = useState(false);
  const [originalSlug, setOriginalSlug] = useState("");

  const titleText = useMemo(
    () => (isEditMode ? "Edit Product" : "Create Product"),
    [isEditMode],
  );

  const generatedProductSlug = useMemo(() => {
    const manualSlug = slugify(formData.slug || "");
    const titleSlug = slugify(formData.title || "");
    if (isEditMode) {
      return manualSlug || originalSlug || "";
    }
    return manualSlug || titleSlug || "";
  }, [formData.slug, formData.title, isEditMode, originalSlug]);

  const wouldChangeSlug = useMemo(() => {
    if (!isEditMode || !originalSlug) {
      return false;
    }
    return Boolean(generatedProductSlug) && generatedProductSlug !== originalSlug;
  }, [generatedProductSlug, isEditMode, originalSlug]);

  const viewProductSlug = useMemo(() => {
    if (isEditMode) {
      return originalSlug || "";
    }
    return generatedProductSlug;
  }, [generatedProductSlug, isEditMode, originalSlug]);

  const currentProductUrl = useMemo(
    () => buildAbsoluteUrl(viewProductSlug ? `/product/${viewProductSlug}` : "/product"),
    [viewProductSlug],
  );

  const previewProductUrl = useMemo(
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

      if (path.startsWith("usp.")) {
        const key = path.replace("usp.", "");
        next.usp = { ...previous.usp, [key]: value };
        return next;
      }

      if (path.startsWith("otherProductLink.")) {
        const key = path.replace("otherProductLink.", "");
        next.otherProductLink = { ...previous.otherProductLink, [key]: value };
        return next;
      }

      if (path.startsWith("aboutProduct.")) {
        const key = path.replace("aboutProduct.", "");
        next.aboutProduct = { ...previous.aboutProduct, [key]: value };
        return next;
      }

      if (path.startsWith("productHighlights.")) {
        const key = path.replace("productHighlights.", "");
        next.productHighlights = { ...previous.productHighlights, [key]: value };
        return next;
      }

      if (path.startsWith("detailedDescription.")) {
        const key = path.replace("detailedDescription.", "");
        next.detailedDescription = { ...previous.detailedDescription, [key]: value };
        return next;
      }

      next[path] = value;
      return next;
    });
  }

  function updateUspService(index, value) {
    setFormData((previous) => {
      const nextServices = [...(previous.usp?.services || [])];
      nextServices[index] = value;
      return {
        ...previous,
        usp: {
          ...previous.usp,
          services: nextServices,
        },
      };
    });
  }

  function addUspService() {
    setFormData((previous) => ({
      ...previous,
      usp: {
        ...previous.usp,
        services: [...(previous.usp?.services || []), ""],
      },
    }));
  }

  function removeUspService(index) {
    setFormData((previous) => {
      const currentServices = previous.usp?.services || [];
      const nextServices = currentServices.filter((_, rowIndex) => rowIndex !== index);

      return {
        ...previous,
        usp: {
          ...previous.usp,
          services: nextServices.length > 0 ? nextServices : [""],
        },
      };
    });
  }

  function updateAboutProductFeature(index, key, value) {
    setFormData((previous) => {
      const nextFeatures = [...(previous.aboutProduct?.features || [])];
      nextFeatures[index] = {
        ...(nextFeatures[index] || { label: "", value: "" }),
        [key]: value,
      };

      return {
        ...previous,
        aboutProduct: {
          ...previous.aboutProduct,
          features: nextFeatures,
        },
      };
    });
  }

  function addAboutProductFeature() {
    setFormData((previous) => ({
      ...previous,
      aboutProduct: {
        ...previous.aboutProduct,
        features: [...(previous.aboutProduct?.features || []), { label: "", value: "" }],
      },
    }));
  }

  function removeAboutProductFeature(index) {
    setFormData((previous) => {
      const currentFeatures = previous.aboutProduct?.features || [];
      const nextFeatures = currentFeatures.filter((_, rowIndex) => rowIndex !== index);

      return {
        ...previous,
        aboutProduct: {
          ...previous.aboutProduct,
          features:
            nextFeatures.length > 0
              ? nextFeatures
              : [{ label: "", value: "" }],
        },
      };
    });
  }

  function updateProductHighlightCard(index, key, value) {
    setFormData((previous) => {
      const nextCards = [...(previous.productHighlights?.cards || [])];
      nextCards[index] = {
        ...(nextCards[index] || { title: "", image: "", description: "" }),
        [key]: value,
      };

      return {
        ...previous,
        productHighlights: {
          ...previous.productHighlights,
          cards: nextCards,
        },
      };
    });
  }

  function addProductHighlightCard() {
    setFormData((previous) => ({
      ...previous,
      productHighlights: {
        ...previous.productHighlights,
        cards: [...(previous.productHighlights?.cards || []), { title: "", image: "", description: "" }],
      },
    }));
  }

  function removeProductHighlightCard(index) {
    setFormData((previous) => {
      const currentCards = previous.productHighlights?.cards || [];
      const nextCards = currentCards.filter((_, rowIndex) => rowIndex !== index);

      return {
        ...previous,
        productHighlights: {
          ...previous.productHighlights,
          cards: nextCards.length > 0 ? nextCards : [{ title: "", image: "", description: "" }],
        },
      };
    });
  }

  function updateDetailedDescriptionBox(index, key, value) {
    setFormData((previous) => {
      const nextBoxes = [...(previous.detailedDescription?.boxes || [])];
      nextBoxes[index] = {
        ...(nextBoxes[index] || { label: "", fields: [] }),
        [key]: value,
      };

      return {
        ...previous,
        detailedDescription: {
          ...previous.detailedDescription,
          boxes: nextBoxes,
        },
      };
    });
  }

  function addDetailedDescriptionBox() {
    setFormData((previous) => ({
      ...previous,
      detailedDescription: {
        ...previous.detailedDescription,
        boxes: [...(previous.detailedDescription?.boxes || []), { label: "", fields: [] }],
      },
    }));
  }

  function removeDetailedDescriptionBox(index) {
    setFormData((previous) => {
      const currentBoxes = previous.detailedDescription?.boxes || [];
      const nextBoxes = currentBoxes.filter((_, rowIndex) => rowIndex !== index);

      return {
        ...previous,
        detailedDescription: {
          ...previous.detailedDescription,
          boxes: nextBoxes.length > 0 ? nextBoxes : [{ label: "", fields: [] }],
        },
      };
    });
  }

  function updateDetailedDescriptionField(boxIndex, fieldIndex, key, value) {
    setFormData((previous) => {
      const nextBoxes = [...(previous.detailedDescription?.boxes || [])];
      const targetBox = nextBoxes[boxIndex] || { label: "", fields: [] };
      const nextFields = [...(targetBox.fields || [])];
      nextFields[fieldIndex] = {
        ...(nextFields[fieldIndex] || { title: "", value: "" }),
        [key]: value,
      };
      nextBoxes[boxIndex] = {
        ...targetBox,
        fields: nextFields,
      };

      return {
        ...previous,
        detailedDescription: {
          ...previous.detailedDescription,
          boxes: nextBoxes,
        },
      };
    });
  }

  function addDetailedDescriptionField(boxIndex) {
    setFormData((previous) => {
      const nextBoxes = [...(previous.detailedDescription?.boxes || [])];
      const targetBox = nextBoxes[boxIndex] || { label: "", fields: [] };
      nextBoxes[boxIndex] = {
        ...targetBox,
        fields: [...(targetBox.fields || []), { title: "", value: "" }],
      };

      return {
        ...previous,
        detailedDescription: {
          ...previous.detailedDescription,
          boxes: nextBoxes,
        },
      };
    });
  }

  function removeDetailedDescriptionField(boxIndex, fieldIndex) {
    setFormData((previous) => {
      const nextBoxes = [...(previous.detailedDescription?.boxes || [])];
      const targetBox = nextBoxes[boxIndex] || { label: "", fields: [] };
      const nextFields = (targetBox.fields || []).filter((_, rowIndex) => rowIndex !== fieldIndex);
      nextBoxes[boxIndex] = {
        ...targetBox,
        fields: nextFields.length > 0 ? nextFields : [{ title: "", value: "" }],
      };

      return {
        ...previous,
        detailedDescription: {
          ...previous.detailedDescription,
          boxes: nextBoxes,
        },
      };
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
    const normalizedManualSlug = slugify(formData.slug || "");

    if (!formData.title.trim()) {
      nextErrors.title = "Title is required.";
    }
    if (formData.slug.trim() && !normalizedManualSlug) {
      nextErrors.slug = "Slug format is invalid.";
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
        variation.price !== "";

      if (!hasAnyValue) {
        return;
      }

      if (variation.price === "" || Number.isNaN(Number(variation.price))) {
        nextErrors[`variation_price_${index}`] = "Variation price is required.";
      }

    });

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setFormSuccess("");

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
          variation.price !== "",
      )
      .map((variation) => ({
        ram: variation.ram.trim(),
        storage: variation.storage.trim(),
        sku: variation.sku.trim(),
        price: toNumberOrDefault(variation.price, 0),
        stockStatus: normalizeStockStatus(variation.stockStatus),
        stock: normalizeStockStatus(variation.stockStatus) === "in_stock" ? 1 : 0,
      }));
    const normalizedManualSlug = slugify(formData.slug || "");

    const payload = {
      title: formData.title.trim(),
      ...(normalizedManualSlug ? { slug: normalizedManualSlug } : {}),
      shortDescription: formData.shortDescription.trim(),
      description: formData.description.trim(),
      usp: {
        showOnProductPage: Boolean(formData.usp.showOnProductPage),
        title: formData.usp.title.trim() || DEFAULT_USP_TITLE,
        services: (formData.usp.services || [])
          .map((item) => item.trim())
          .filter(Boolean),
      },
      otherProductLink: {
        showOnProductPage: Boolean(formData.otherProductLink.showOnProductPage),
        title: formData.otherProductLink.title.trim() || DEFAULT_OTHER_PRODUCT_LINK_TITLE,
        text: formData.otherProductLink.text.trim(),
        url: formData.otherProductLink.url.trim(),
      },
      aboutProduct: {
        showOnProductPage: Boolean(formData.aboutProduct.showOnProductPage),
        title: formData.aboutProduct.title.trim() || DEFAULT_ABOUT_PRODUCT_TITLE,
        features: (formData.aboutProduct.features || []).map((feature) => ({
          label: String(feature?.label || "").trim(),
          value: String(feature?.value || "").trim(),
        })),
      },
      productHighlights: {
        showOnProductPage: Boolean(formData.productHighlights.showOnProductPage),
        title: formData.productHighlights.title.trim() || DEFAULT_PRODUCT_HIGHLIGHTS_TITLE,
        cards: (formData.productHighlights.cards || []).map((card) => ({
          title: String(card?.title || "").trim(),
          image: String(card?.image || "").trim(),
          description: String(card?.description || "").trim(),
        })),
      },
      detailedDescription: {
        showOnProductPage: Boolean(formData.detailedDescription.showOnProductPage),
        title: formData.detailedDescription.title.trim() || DEFAULT_DETAILED_DESCRIPTION_TITLE,
        introTitle: String(formData.detailedDescription.introTitle || "").trim(),
        introDescription: String(formData.detailedDescription.introDescription || "").trim(),
        boxes: (formData.detailedDescription.boxes || []).map((box) => ({
          label: String(box?.label || "").trim(),
          fields: (box?.fields || []).map((field) => ({
            title: String(field?.title || "").trim(),
            value: String(field?.value || "").trim(),
          })),
        })),
      },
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
      stockStatus: normalizeStockStatus(formData.stockStatus),
      stock: normalizeStockStatus(formData.stockStatus) === "in_stock" ? 1 : 0,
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

      if (isEditMode) {
        setFormSuccess("Product Data Has been updated Successfully.");
        if (data?.product?.slug) {
          setFormData((previous) => ({ ...previous, slug: data.product.slug }));
          setOriginalSlug(data.product.slug);
        }
        return;
      }

      setFormSuccess("Product created successfully.");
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
      {formSuccess ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {formSuccess}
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

            <div className="md:col-span-2">
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Slug (SEO URL)
              </label>
              <input
                type="text"
                value={formData.slug}
                onChange={(event) => setField("slug", event.target.value)}
                placeholder="refurbished-dell-latitude-e7470-i7"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
              {errors.slug ? <p className="mt-1 text-xs text-rose-600">{errors.slug}</p> : null}
              <p className="mt-1 text-xs text-slate-500">
                Keep this same as WordPress URL for SEO. Example: <code>second-hand-dell-latitude-e7470-i7</code>
              </p>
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
              <label className="mb-1 block text-sm font-medium text-slate-700">Stock Status</label>
              <select
                value={formData.stockStatus}
                onChange={(event) => setField("stockStatus", event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              >
                <option value="in_stock">In Stock</option>
                <option value="out_of_stock">Out of Stock</option>
              </select>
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
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">USP</h2>
            <button
              type="button"
              onClick={addUspService}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Add Service
            </button>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Product page me service highlights section yahin se control hoga.
          </p>
          <div className="mt-4 grid gap-4">
            <div>
              <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={formData.usp.showOnProductPage}
                  onChange={(event) => setField("usp.showOnProductPage", event.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Show on product page
              </label>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">USP Title</label>
              <input
                type="text"
                value={formData.usp.title}
                onChange={(event) => setField("usp.title", event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-700">Services</label>
              {(formData.usp.services || []).map((service, index) => (
                <div key={`usp-service-${index}`} className="flex gap-2">
                  <input
                    type="text"
                    value={service}
                    onChange={(event) => updateUspService(index, event.target.value)}
                    placeholder={`Service ${index + 1}`}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                  />
                  <button
                    type="button"
                    onClick={() => removeUspService(index)}
                    className="rounded-lg border border-rose-300 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md">
          <h2 className="text-lg font-semibold text-slate-900">Other Product Link</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={formData.otherProductLink.showOnProductPage}
                  onChange={(event) =>
                    setField("otherProductLink.showOnProductPage", event.target.checked)
                  }
                  className="h-4 w-4 rounded border-slate-300"
                />
                Show on product page
              </label>
            </div>
            <div className="md:col-span-2">
              <label className="mb-1 block text-sm font-medium text-slate-700">Title</label>
              <input
                type="text"
                value={formData.otherProductLink.title}
                onChange={(event) => setField("otherProductLink.title", event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Other Product Link Text
              </label>
              <input
                type="text"
                value={formData.otherProductLink.text}
                onChange={(event) => setField("otherProductLink.text", event.target.value)}
                placeholder="Refurbished Dell Latitude E7470 i7 With 3 Year Warranty - ₹19500"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Other Product Link</label>
              <input
                type="text"
                value={formData.otherProductLink.url}
                onChange={(event) => setField("otherProductLink.url", event.target.value)}
                placeholder="/product/refurbished-dell-latitude-e7470-i7"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">About Product</h2>
            <button
              type="button"
              onClick={addAboutProductFeature}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Add Feature
            </button>
          </div>

          <div className="mt-4 grid gap-4">
            <div>
              <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={formData.aboutProduct.showOnProductPage}
                  onChange={(event) =>
                    setField("aboutProduct.showOnProductPage", event.target.checked)
                  }
                  className="h-4 w-4 rounded border-slate-300"
                />
                Show on product page
              </label>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Title</label>
              <input
                type="text"
                value={formData.aboutProduct.title}
                onChange={(event) => setField("aboutProduct.title", event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </div>

            <div className="space-y-2">
              {(formData.aboutProduct.features || []).map((feature, index) => (
                <div
                  key={`about-feature-${index}`}
                  className="grid gap-2 rounded-xl border border-slate-200 p-3 md:grid-cols-[1fr_2fr_auto]"
                >
                  <input
                    type="text"
                    value={feature.label}
                    onChange={(event) =>
                      updateAboutProductFeature(index, "label", event.target.value)
                    }
                    placeholder="Feature title"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                  />
                  <textarea
                    rows={2}
                    value={feature.value}
                    onChange={(event) =>
                      updateAboutProductFeature(index, "value", event.target.value)
                    }
                    placeholder="Feature value"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                  />
                  <button
                    type="button"
                    onClick={() => removeAboutProductFeature(index)}
                    className="rounded-lg border border-rose-300 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">Product Highlights</h2>
            <button
              type="button"
              onClick={addProductHighlightCard}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Add Card
            </button>
          </div>

          <div className="mt-4 grid gap-4">
            <div>
              <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={formData.productHighlights.showOnProductPage}
                  onChange={(event) =>
                    setField("productHighlights.showOnProductPage", event.target.checked)
                  }
                  className="h-4 w-4 rounded border-slate-300"
                />
                Show on product page
              </label>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Title</label>
              <input
                type="text"
                value={formData.productHighlights.title}
                onChange={(event) => setField("productHighlights.title", event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </div>

            <div className="space-y-2">
              {(formData.productHighlights.cards || []).map((card, index) => (
                <div
                  key={`product-highlight-${index}`}
                  className="grid gap-2 rounded-xl border border-slate-200 p-3 md:grid-cols-[1fr_2fr_2fr_auto]"
                >
                  <input
                    type="text"
                    value={card.title}
                    onChange={(event) =>
                      updateProductHighlightCard(index, "title", event.target.value)
                    }
                    placeholder="Card title"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                  />
                  <input
                    type="text"
                    value={card.image}
                    onChange={(event) =>
                      updateProductHighlightCard(index, "image", event.target.value)
                    }
                    placeholder="Image URL"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                  />
                  <input
                    type="text"
                    value={card.description}
                    onChange={(event) =>
                      updateProductHighlightCard(index, "description", event.target.value)
                    }
                    placeholder="Description (optional)"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                  />
                  <button
                    type="button"
                    onClick={() => removeProductHighlightCard(index)}
                    className="rounded-lg border border-rose-300 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">Detailed Description</h2>
            <button
              type="button"
              onClick={addDetailedDescriptionBox}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Add New Box
            </button>
          </div>

          <div className="mt-4 grid gap-4">
            <div>
              <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={formData.detailedDescription.showOnProductPage}
                  onChange={(event) =>
                    setField("detailedDescription.showOnProductPage", event.target.checked)
                  }
                  className="h-4 w-4 rounded border-slate-300"
                />
                Show on product page
              </label>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Section Title</label>
              <input
                type="text"
                value={formData.detailedDescription.title}
                onChange={(event) => setField("detailedDescription.title", event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Intro Title</label>
              <input
                type="text"
                value={formData.detailedDescription.introTitle}
                onChange={(event) => setField("detailedDescription.introTitle", event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Intro Description</label>
              <textarea
                rows={4}
                value={formData.detailedDescription.introDescription}
                onChange={(event) =>
                  setField("detailedDescription.introDescription", event.target.value)
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </div>

            <div className="space-y-4">
              {(formData.detailedDescription.boxes || []).map((box, boxIndex) => (
                <div key={`dd-box-${boxIndex}`} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex-1">
                      <label className="mb-1 block text-sm font-medium text-slate-700">Label</label>
                      <input
                        type="text"
                        value={box.label}
                        onChange={(event) =>
                          updateDetailedDescriptionBox(boxIndex, "label", event.target.value)
                        }
                        placeholder="Key Features"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => addDetailedDescriptionField(boxIndex)}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Add Field
                      </button>
                      <button
                        type="button"
                        onClick={() => removeDetailedDescriptionBox(boxIndex)}
                        className="rounded-lg border border-rose-300 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50"
                      >
                        Remove Box
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 space-y-2">
                    {(box.fields || []).map((field, fieldIndex) => (
                      <div
                        key={`dd-field-${boxIndex}-${fieldIndex}`}
                        className="grid gap-2 rounded-lg border border-slate-200 p-3 md:grid-cols-[1fr_2fr_auto]"
                      >
                        <input
                          type="text"
                          value={field.title}
                          onChange={(event) =>
                            updateDetailedDescriptionField(
                              boxIndex,
                              fieldIndex,
                              "title",
                              event.target.value,
                            )
                          }
                          placeholder="Processor"
                          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                        />
                        <textarea
                          rows={2}
                          value={field.value}
                          onChange={(event) =>
                            updateDetailedDescriptionField(
                              boxIndex,
                              fieldIndex,
                              "value",
                              event.target.value,
                            )
                          }
                          placeholder="Field value"
                          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                        />
                        <button
                          type="button"
                          onClick={() => removeDetailedDescriptionField(boxIndex, fieldIndex)}
                          className="rounded-lg border border-rose-300 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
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
                <select
                  value={variation.stockStatus || "in_stock"}
                  onChange={(event) => updateVariation(index, "stockStatus", event.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                >
                  <option value="in_stock">In Stock</option>
                  <option value="out_of_stock">Out of Stock</option>
                </select>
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
                {isEditMode && wouldChangeSlug ? <p>After Save URL: {previewProductUrl}</p> : null}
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

        <div className="sticky bottom-0 z-30 -mx-1 rounded-xl border border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-10px_24px_rgba(15,23,42,0.08)] backdrop-blur">
          <div className="flex flex-wrap items-center justify-end gap-3">
            {viewProductSlug ? (
              <Link
                href={`/product/${viewProductSlug}`}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg border border-[#0B3C5D] px-4 py-2.5 text-sm font-medium text-[#0B3C5D] transition hover:bg-[#0B3C5D] hover:text-white"
              >
                View Product
              </Link>
            ) : null}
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
        </div>
      </form>
    </section>
  );
}
