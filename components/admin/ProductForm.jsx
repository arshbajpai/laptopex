"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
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
const ATTRIBUTE_TYPE_PRODUCT = "product";
const ATTRIBUTE_TYPE_VARIANT = "variant";
const ATTRIBUTE_TYPE_SPECIFICATION = "specification";
const LEGACY_ATTRIBUTE_CODE_ALIAS = {
  screensize: "display_size",
  screen_size: "display_size",
  standing_screen_display_size: "display_size",
  pa_standing_screen_display_size: "display_size",
  storage: "ssd",
};
const LEGACY_PRODUCT_ATTRIBUTE_CODE_MAP = {
  processor: "processor",
  screensize: "display_size",
  screen_size: "display_size",
  standing_screen_display_size: "display_size",
  pa_standing_screen_display_size: "display_size",
  generation: "generation",
};
const MULTI_VALUE_DELIMITER = " | ";

function normalizeText(value) {
  return String(value || "").trim();
}

function parseMultiValue(value) {
  if (Array.isArray(value)) {
    return Array.from(
      new Set(
        value
          .map((item) => normalizeText(item))
          .filter(Boolean),
      ),
    );
  }

  const normalized = normalizeText(value);
  if (!normalized) {
    return [];
  }

  return Array.from(
    new Set(
      normalized
        .split(/\s*\|\s*|\s*,\s*/g)
        .map((item) => normalizeText(item))
        .filter(Boolean),
    ),
  );
}

function formatMultiValue(values) {
  const parsed = parseMultiValue(values);
  return parsed.join(MULTI_VALUE_DELIMITER);
}

function normalizeCategoryIds(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return Array.from(
    new Set(
      value
        .map((item) => normalizeText(item))
        .filter(Boolean),
    ),
  );
}

function buildCategoryHierarchyOptions(categories = []) {
  if (!Array.isArray(categories) || categories.length === 0) {
    return [];
  }

  const categoryById = new Map();
  const childMap = new Map();

  categories.forEach((category) => {
    const id = normalizeText(category?._id);
    if (!id) {
      return;
    }
    categoryById.set(id, {
      _id: id,
      name: normalizeText(category?.name) || "Untitled",
      parentId: normalizeText(category?.parentId),
    });
  });

  categoryById.forEach((category) => {
    const parentId = category.parentId;
    const parentKey = parentId && categoryById.has(parentId) ? parentId : "__root__";
    const siblings = childMap.get(parentKey) || [];
    siblings.push(category);
    childMap.set(parentKey, siblings);
  });

  childMap.forEach((siblings, key) => {
    siblings.sort((a, b) => a.name.localeCompare(b.name));
    childMap.set(key, siblings);
  });

  const ordered = [];
  const visited = new Set();

  function walk(node, depth = 0) {
    if (!node || visited.has(node._id)) {
      return;
    }

    visited.add(node._id);

    const treePrefix = depth > 0 ? `${"-- ".repeat(depth)}` : "";
    ordered.push({
      id: node._id,
      name: node.name,
      depth,
      label: `${treePrefix}${node.name}`,
    });

    const children = childMap.get(node._id) || [];
    children.forEach((child) => walk(child, depth + 1));
  }

  const roots = childMap.get("__root__") || [];
  roots.forEach((root) => walk(root, 0));

  categoryById.forEach((category) => {
    if (!visited.has(category._id)) {
      walk(category, 0);
    }
  });

  return ordered;
}

function normalizeAttributeCode(value) {
  return normalizeText(value)
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

function normalizeCanonicalAttributeCode(value) {
  const normalized = normalizeAttributeCode(value);
  if (!normalized) {
    return "";
  }
  return LEGACY_ATTRIBUTE_CODE_ALIAS[normalized] || normalized;
}

function resolveAttributeType(attribute) {
  const directType = normalizeText(attribute?.attributeType).toLowerCase();
  if (
    directType === ATTRIBUTE_TYPE_PRODUCT ||
    directType === ATTRIBUTE_TYPE_VARIANT ||
    directType === ATTRIBUTE_TYPE_SPECIFICATION
  ) {
    return directType;
  }

  const legacyKey = normalizeText(attribute?.productAttributeKey).toLowerCase();
  if (legacyKey === "ram" || legacyKey === "storage") {
    return ATTRIBUTE_TYPE_VARIANT;
  }
  return ATTRIBUTE_TYPE_PRODUCT;
}

function toAttributeDefinition(attribute) {
  const code = normalizeAttributeCode(attribute?.code || attribute?.slug || attribute?.name);
  if (!code) {
    return null;
  }

  const terms = Array.isArray(attribute?.terms)
    ? attribute.terms
        .map((item) => normalizeText(item?.name))
        .filter(Boolean)
    : [];

  return {
    id: normalizeText(attribute?._id),
    code,
    name: normalizeText(attribute?.name) || code.replaceAll("_", " "),
    attributeType: resolveAttributeType(attribute),
    inputType: normalizeText(attribute?.inputType).toLowerCase() || "dropdown",
    useInFilter: Boolean(attribute?.useInFilter),
    useInSchema: Boolean(attribute?.useInSchema),
    sortOrder: Number(attribute?.sortOrder) || 0,
    status: normalizeText(attribute?.status) || (attribute?.isActive === false ? "inactive" : "active"),
    isDeleted: Boolean(attribute?.isDeleted),
    terms,
  };
}

function toAttributeSetDefinition(attributeSet) {
  const id = normalizeText(attributeSet?._id);
  if (!id) {
    return null;
  }

  const items = Array.isArray(attributeSet?.attributes) ? attributeSet.attributes : [];
  return {
    id,
    name: normalizeText(attributeSet?.name) || "Untitled Attribute Set",
    isActive: attributeSet?.isActive !== false,
    isDeleted: Boolean(attributeSet?.isDeleted),
    attributes: items
      .map((item, index) => ({
        attributeId: normalizeText(item?.attributeId || item?.attribute?._id),
        sortOrder: Number(item?.sortOrder ?? index) || 0,
      }))
      .filter((item) => item.attributeId),
  };
}

function mapAttributeListByCode(items = []) {
  const map = new Map();
  items.forEach((item) => {
    const code = normalizeCanonicalAttributeCode(item?.code);
    const value = normalizeText(item?.value);
    if (!code || !value) {
      return;
    }
    map.set(code, {
      code,
      name: normalizeText(item?.name) || code,
      value,
      attributeId: normalizeText(item?.attributeId),
    });
  });
  return map;
}

function mapVariantSelectionsByCode(items = []) {
  const map = new Map();
  items.forEach((item) => {
    const code = normalizeCanonicalAttributeCode(item?.code);
    if (!code) {
      return;
    }
    const values = Array.isArray(item?.values)
      ? item.values.map((entry) => normalizeText(entry)).filter(Boolean)
      : [];
    map.set(code, {
      code,
      name: normalizeText(item?.name) || code,
      values,
      isSelected: values.length > 0,
      attributeId: normalizeText(item?.attributeId),
    });
  });
  return map;
}

function buildVariantCombinationKey(options = []) {
  return options
    .map((item) => `${normalizeAttributeCode(item?.code)}:${normalizeText(item?.value).toLowerCase()}`)
    .join("|");
}

function cartesianProduct(list = []) {
  if (!Array.isArray(list) || list.length === 0) {
    return [];
  }

  return list.reduce(
    (accumulator, item) => {
      const next = [];
      accumulator.forEach((row) => {
        item.values.forEach((value) => {
          next.push([
            ...row,
            {
              code: item.code,
              name: item.name,
              value,
            },
          ]);
        });
      });
      return next;
    },
    [[]],
  );
}

function cloneDetailedBoxes() {
  return DEFAULT_DETAILED_DESCRIPTION_BOXES.map((box) => ({
    label: box.label,
    fields: box.fields.map((field) => ({ ...field })),
  }));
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
  const productAttributes = Array.isArray(product?.productAttributes) ? product.productAttributes : [];
  const specificationAttributes = Array.isArray(product?.specificationAttributes)
    ? product.specificationAttributes
    : [];
  const variantAttributes = Array.isArray(product?.variantAttributes) ? product.variantAttributes : [];
  const rawImageAssets = Array.isArray(product?.imageAssets)
    ? product.imageAssets
        .filter((item) => item && typeof item === "object")
        .map((item) => ({
          url: normalizeText(item.url),
          key: normalizeText(item.key),
          alt: normalizeText(item.alt),
        }))
        .filter((item) => item.url)
    : [];
  const images =
    rawImageAssets.length > 0
      ? rawImageAssets
      : Array.isArray(product?.images)
        ? product.images
            .filter((item) => typeof item === "string" && item.trim())
            .map((url) => ({ url: url.trim(), key: "", alt: "" }))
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

  const normalizedVariations =
    variations.length > 0
      ? variations.map((variation) => {
          const options = Array.isArray(variation?.options)
            ? variation.options
                .map((item) => ({
                  code: normalizeCanonicalAttributeCode(item?.code),
                  name: normalizeText(item?.name),
                  value: normalizeText(item?.value),
                }))
                .filter((item) => item.code && item.value)
            : [];

          const optionMap = new Map(options.map((item) => [item.code, item.value]));
          const ram = normalizeText(variation?.ram || optionMap.get("ram"));
          const storage = normalizeText(
            variation?.storage || optionMap.get("storage") || optionMap.get("ssd"),
          );

          return {
            combinationKey: normalizeText(variation?.combinationKey) || buildVariantCombinationKey(options),
            options,
            ram,
            storage,
            sku: normalizeText(variation?.sku),
            price: variation?.price ?? "",
            stockStatus: normalizeStockStatus(variation?.stockStatus, variation?.stock),
          };
        })
      : [];

  const legacyProductAttributeEntries = Object.entries(attributes || {})
    .map(([legacyKey, legacyValue]) => {
      const code =
        LEGACY_PRODUCT_ATTRIBUTE_CODE_MAP[normalizeAttributeCode(legacyKey)] ||
        normalizeCanonicalAttributeCode(legacyKey);
      return {
        code,
        name: code.replaceAll("_", " "),
        value: normalizeText(legacyValue),
      };
    })
    .filter((item) => item.code && item.value);

  const mergedProductAttributeMap = new Map();
  legacyProductAttributeEntries.forEach((item) => mergedProductAttributeMap.set(item.code, item));
  productAttributes.forEach((item) => {
    const code = normalizeCanonicalAttributeCode(item?.code);
    const value = normalizeText(item?.value);
    if (!code || !value) {
      return;
    }
    mergedProductAttributeMap.set(code, {
      code,
      name: normalizeText(item?.name) || code.replaceAll("_", " "),
      value,
      attributeId: normalizeText(item?.attributeId),
    });
  });

  const mergedVariantSelectionMap = mapVariantSelectionsByCode(variantAttributes);
  if (mergedVariantSelectionMap.size === 0 && normalizedVariations.length > 0) {
    const derived = new Map();
    normalizedVariations.forEach((variation) => {
      const options = Array.isArray(variation.options)
        ? variation.options
        : [
            { code: "ram", name: "RAM", value: variation.ram },
            { code: "storage", name: "Storage", value: variation.storage },
          ];
      options.forEach((option) => {
        const code = normalizeAttributeCode(option?.code);
        const value = normalizeText(option?.value);
        if (!code || !value) {
          return;
        }
        const existing = derived.get(code) || {
          code,
          name: normalizeText(option?.name) || code.replaceAll("_", " "),
          values: [],
          isSelected: true,
        };
        if (!existing.values.includes(value)) {
          existing.values.push(value);
        }
        derived.set(code, existing);
      });
    });
    derived.forEach((value, key) => mergedVariantSelectionMap.set(key, value));
  }

  return {
    title: product?.title || "",
    slug: product?.slug || "",
    shortDescription: product?.shortDescription || "",
    priceSeoDescription: {
      showOnProductPage:
        typeof product?.priceSeoDescription?.showOnProductPage === "boolean"
          ? product.priceSeoDescription.showOnProductPage
          : false,
      content: product?.priceSeoDescription?.content || "",
    },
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
    attributeSetId: normalizeText(product?.attributeSetId),
    categoryIds: (() => {
      const fromList = normalizeCategoryIds(product?.categoryIds);
      if (fromList.length > 0) {
        return fromList;
      }
      const fromSingle = normalizeText(product?.categoryId);
      return fromSingle ? [fromSingle] : [];
    })(),
    attributes: {
      processor: normalizeText(attributes.processor),
      ram: normalizeText(attributes.ram),
      storage: normalizeText(attributes.storage),
      screenSize: normalizeText(attributes.screenSize),
      generation: normalizeText(attributes.generation),
    },
    productAttributes: Array.from(mergedProductAttributeMap.values()),
    specificationAttributes: specificationAttributes
      .map((item) => ({
        code: normalizeCanonicalAttributeCode(item?.code),
        name: normalizeText(item?.name),
        value: normalizeText(item?.value),
        attributeId: normalizeText(item?.attributeId),
      }))
      .filter((item) => item.code && item.value),
    variantAttributes: Array.from(mergedVariantSelectionMap.values()).map((item) => ({
      attributeId: normalizeText(item?.attributeId),
      code: item.code,
      name: normalizeText(item.name) || item.code.replaceAll("_", " "),
      values: Array.isArray(item.values) ? item.values : [],
      isSelected: Boolean(item.isSelected),
    })),
    variations: normalizedVariations.length > 0 ? normalizedVariations : [],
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
      ogTitle: seo.ogTitle || "",
      ogDescription: seo.ogDescription || "",
      ogImage: seo.ogImage || "",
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
  const [attributeDefinitions, setAttributeDefinitions] = useState([]);
  const [attributeSets, setAttributeSets] = useState([]);
  const [formData, setFormData] = useState(DEFAULT_FORM_STATE);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");
  const [loading, setLoading] = useState(isEditMode);
  const [saving, setSaving] = useState(false);
  const [regeneratingStatic, setRegeneratingStatic] = useState(false);
  const [seoOpen, setSeoOpen] = useState(false);
  const [originalSlug, setOriginalSlug] = useState("");
  const [productHighlightUploading, setProductHighlightUploading] = useState({});

  const activeAttributeDefinitions = useMemo(
    () =>
      attributeDefinitions
        .filter((item) => item && !item.isDeleted && item.status !== "inactive")
        .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0)),
    [attributeDefinitions],
  );

  const activeAttributeSets = useMemo(
    () =>
      attributeSets
        .filter((item) => item && !item.isDeleted && item.isActive !== false)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [attributeSets],
  );

  const selectedAttributeSet = useMemo(
    () => activeAttributeSets.find((item) => item.id === formData.attributeSetId) || null,
    [activeAttributeSets, formData.attributeSetId],
  );

  const scopedAttributeDefinitions = useMemo(() => {
    if (activeAttributeSets.length === 0) {
      return activeAttributeDefinitions;
    }
    if (!selectedAttributeSet) {
      return [];
    }

    const sortMap = new Map(
      (selectedAttributeSet.attributes || []).map((item) => [item.attributeId, item.sortOrder]),
    );

    return activeAttributeDefinitions
      .filter((item) => sortMap.has(item.id))
      .sort((a, b) => {
        const aSort = Number(sortMap.get(a.id) ?? a.sortOrder ?? 0);
        const bSort = Number(sortMap.get(b.id) ?? b.sortOrder ?? 0);
        if (aSort !== bSort) {
          return aSort - bSort;
        }
        return a.name.localeCompare(b.name);
      });
  }, [activeAttributeDefinitions, activeAttributeSets.length, selectedAttributeSet]);

  const productAttributeDefinitions = useMemo(
    () => scopedAttributeDefinitions.filter((item) => item.attributeType === ATTRIBUTE_TYPE_PRODUCT),
    [scopedAttributeDefinitions],
  );
  const variantAttributeDefinitions = useMemo(
    () => scopedAttributeDefinitions.filter((item) => item.attributeType === ATTRIBUTE_TYPE_VARIANT),
    [scopedAttributeDefinitions],
  );
  const specificationAttributeDefinitions = useMemo(
    () => scopedAttributeDefinitions.filter((item) => item.attributeType === ATTRIBUTE_TYPE_SPECIFICATION),
    [scopedAttributeDefinitions],
  );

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

  const categoryOptions = useMemo(
    () => buildCategoryHierarchyOptions(categories),
    [categories],
  );

  const previewProductUrl = useMemo(
    () => buildAbsoluteUrl(generatedProductSlug ? `/product/${generatedProductSlug}` : "/product"),
    [generatedProductSlug],
  );

  useEffect(() => {
    let cancelled = false;

    async function loadPageData() {
      try {
        const [categoryResponse, attributeResponse, attributeSetResponse] = await Promise.all([
          fetch("/api/admin/categories", {
            method: "GET",
            cache: "no-store",
          }),
          fetch("/api/admin/attributes?activeOnly=true", {
            method: "GET",
            cache: "no-store",
          }),
          fetch("/api/admin/attribute-sets?activeOnly=true", {
            method: "GET",
            cache: "no-store",
          }),
        ]);

        const [categoryData, attributeData, attributeSetData] = await Promise.all([
          categoryResponse.json().catch(() => ({})),
          attributeResponse.json().catch(() => ({})),
          attributeSetResponse.json().catch(() => ({})),
        ]);

        if (!cancelled && categoryResponse.ok && Array.isArray(categoryData.categories)) {
          setCategories(categoryData.categories);
        }
        if (!cancelled && attributeResponse.ok && Array.isArray(attributeData.attributes)) {
          setAttributeDefinitions(
            attributeData.attributes.map(toAttributeDefinition).filter(Boolean),
          );
        }
        const normalizedAttributeSets =
          attributeSetResponse.ok && Array.isArray(attributeSetData.attributeSets)
            ? attributeSetData.attributeSets.map(toAttributeSetDefinition).filter(Boolean)
            : [];
        if (!cancelled && attributeSetResponse.ok) {
          setAttributeSets(normalizedAttributeSets);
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
            const normalizedProduct = normalizeProductForForm(productData.product);
            const normalizedDefinitions =
              attributeResponse.ok && Array.isArray(attributeData.attributes)
                ? attributeData.attributes.map(toAttributeDefinition).filter(Boolean)
                : [];
            const activeDefinitions = normalizedDefinitions
              .filter((item) => item && !item.isDeleted && item.status !== "inactive")
              .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0));

            const activeSets = normalizedAttributeSets
              .filter((item) => item && !item.isDeleted && item.isActive !== false)
              .sort((a, b) => a.name.localeCompare(b.name));
            const selectedSetId =
              normalizedProduct.attributeSetId ||
              (activeSets.length > 0 ? activeSets[0]?.id : "") ||
              "";
            const selectedSet =
              activeSets.find((item) => item.id === selectedSetId) || null;
            const sortMap = new Map(
              (selectedSet?.attributes || []).map((item) => [item.attributeId, item.sortOrder]),
            );
            const scopedDefinitions =
              activeSets.length === 0
                ? activeDefinitions
                : selectedSet
                  ? activeDefinitions
                      .filter((item) => sortMap.has(item.id))
                      .sort((a, b) => {
                        const aSort = Number(sortMap.get(a.id) ?? a.sortOrder ?? 0);
                        const bSort = Number(sortMap.get(b.id) ?? b.sortOrder ?? 0);
                        if (aSort !== bSort) {
                          return aSort - bSort;
                        }
                        return a.name.localeCompare(b.name);
                      })
                  : [];

            const productDefs = scopedDefinitions.filter(
              (item) => item.attributeType === ATTRIBUTE_TYPE_PRODUCT,
            );
            const variantDefs = scopedDefinitions.filter(
              (item) => item.attributeType === ATTRIBUTE_TYPE_VARIANT,
            );
            const specDefs = scopedDefinitions.filter(
              (item) => item.attributeType === ATTRIBUTE_TYPE_SPECIFICATION,
            );

            const currentProductMap = mapAttributeListByCode(
              normalizedProduct.productAttributes || [],
            );
            const currentSpecMap = mapAttributeListByCode(
              normalizedProduct.specificationAttributes || [],
            );
            const currentVariantMap = mapVariantSelectionsByCode(
              normalizedProduct.variantAttributes || [],
            );

            const mergedProductAttributes = productDefs.map((definition) => {
              const existing = currentProductMap.get(definition.code);
              return {
                attributeId: definition.id || existing?.attributeId || "",
                code: definition.code,
                name: definition.name,
                value: existing?.value || "",
              };
            });

            const mergedSpecAttributes = specDefs.map((definition) => {
              const existing = currentSpecMap.get(definition.code);
              return {
                attributeId: definition.id || existing?.attributeId || "",
                code: definition.code,
                name: definition.name,
                value: existing?.value || "",
              };
            });

            const mergedVariantAttributes = variantDefs.map((definition) => {
              const existing = currentVariantMap.get(definition.code);
              return {
                attributeId: definition.id || existing?.attributeId || "",
                code: definition.code,
                name: definition.name,
                values: existing?.values || [],
                isSelected: Boolean(existing?.isSelected || (existing?.values || []).length > 0),
              };
            });

            const hasVariantDefinitions = mergedVariantAttributes.some(
              (row) => row.isSelected && row.values.length > 0,
            );
            const mergedVariations = hasVariantDefinitions
              ? generateVariationRows(
                  normalizedProduct.variations || [],
                  mergedVariantAttributes,
                  normalizedProduct.basePrice,
                )
              : [];

            setFormData({
              ...normalizedProduct,
              attributeSetId: selectedSetId,
              productAttributes: mergedProductAttributes,
              specificationAttributes: mergedSpecAttributes,
              variantAttributes: mergedVariantAttributes,
              variations: mergedVariations,
            });
            setOriginalSlug(
              typeof productData.product?.slug === "string" ? productData.product.slug : "",
            );
          }
        }
        if (!cancelled && !isEditMode) {
          const activeSets = normalizedAttributeSets
            .filter((item) => item && !item.isDeleted && item.isActive !== false)
            .sort((a, b) => a.name.localeCompare(b.name));
          if (activeSets.length > 0) {
            setFormData((previous) => ({
              ...previous,
              attributeSetId: previous.attributeSetId || activeSets[0].id,
            }));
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

      if (path.startsWith("priceSeoDescription.")) {
        const key = path.replace("priceSeoDescription.", "");
        next.priceSeoDescription = { ...previous.priceSeoDescription, [key]: value };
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

  function buildMergedAttributeRows(definitions, currentRows = []) {
    const currentMap = mapAttributeListByCode(currentRows);
    return definitions.map((definition) => {
      const existing = currentMap.get(definition.code);
      return {
        attributeId: definition.id || existing?.attributeId || "",
        code: definition.code,
        name: definition.name,
        value: existing?.value || "",
      };
    });
  }

  function buildMergedVariantSelections(definitions, currentRows = []) {
    const currentMap = mapVariantSelectionsByCode(currentRows);
    return definitions.map((definition) => {
      const existing = currentMap.get(definition.code);
      return {
        attributeId: definition.id || existing?.attributeId || "",
        code: definition.code,
        name: definition.name,
        values: existing?.values || [],
        isSelected: Boolean(existing?.isSelected || (existing?.values || []).length > 0),
      };
    });
  }

  function generateVariationRows(previousRows, variantRows, basePrice) {
    const selected = variantRows
      .filter((row) => row.isSelected)
      .map((row) => ({
        ...row,
        values: Array.isArray(row.values) ? row.values.filter(Boolean) : [],
      }))
      .filter((row) => row.values.length > 0);

    if (selected.length === 0) {
      return [];
    }

    const matrix = cartesianProduct(selected);
    const previousMap = new Map(
      (Array.isArray(previousRows) ? previousRows : []).map((row) => {
        const options = Array.isArray(row?.options)
          ? row.options
              .map((item) => ({
                code: normalizeAttributeCode(item?.code),
                name: normalizeText(item?.name),
                value: normalizeText(item?.value),
              }))
              .filter((item) => item.code && item.value)
          : [];
        const key = normalizeText(row?.combinationKey) || buildVariantCombinationKey(options);
        return [key, row];
      }),
    );

    return matrix.map((options) => {
      const normalizedOptions = options.map((option) => ({
        code: normalizeAttributeCode(option.code),
        name: normalizeText(option.name) || normalizeAttributeCode(option.code).replaceAll("_", " "),
        value: normalizeText(option.value),
      }));
      const combinationKey = buildVariantCombinationKey(normalizedOptions);
      const previous = previousMap.get(combinationKey);
      const optionMap = new Map(normalizedOptions.map((item) => [item.code, item.value]));
      const ramValue = optionMap.get("ram") || "";
      const storageValue = optionMap.get("storage") || optionMap.get("ssd") || "";

      return {
        combinationKey,
        options: normalizedOptions,
        ram: ramValue,
        storage: storageValue,
        sku: normalizeText(previous?.sku),
        price:
          previous?.price !== undefined && previous?.price !== null
            ? previous.price
            : toNumberOrDefault(basePrice, 0),
        stockStatus: normalizeStockStatus(previous?.stockStatus),
      };
    });
  }

  function updateProductAttributeValue(code, value) {
    setFormData((previous) => ({
      ...previous,
      productAttributes: (previous.productAttributes || []).map((item) =>
        item.code === code ? { ...item, value } : item,
      ),
    }));
  }

  function updateProductAttributeMultiValue(code, term, checked) {
    setFormData((previous) => ({
      ...previous,
      productAttributes: (previous.productAttributes || []).map((item) => {
        if (item.code !== code) {
          return item;
        }
        const current = parseMultiValue(item.value);
        const next = checked
          ? Array.from(new Set([...current, term]))
          : current.filter((entry) => entry !== term);
        return { ...item, value: formatMultiValue(next) };
      }),
    }));
  }

  function updateSpecificationAttributeValue(code, value) {
    setFormData((previous) => ({
      ...previous,
      specificationAttributes: (previous.specificationAttributes || []).map((item) =>
        item.code === code ? { ...item, value } : item,
      ),
    }));
  }

  function updateSpecificationAttributeMultiValue(code, term, checked) {
    setFormData((previous) => ({
      ...previous,
      specificationAttributes: (previous.specificationAttributes || []).map((item) => {
        if (item.code !== code) {
          return item;
        }
        const current = parseMultiValue(item.value);
        const next = checked
          ? Array.from(new Set([...current, term]))
          : current.filter((entry) => entry !== term);
        return { ...item, value: formatMultiValue(next) };
      }),
    }));
  }

  function setVariantAttributeSelected(code, isSelected) {
    setFormData((previous) => {
      const nextVariantAttributes = (previous.variantAttributes || []).map((row) =>
        row.code === code
          ? { ...row, isSelected, values: isSelected ? row.values : [] }
          : row,
      );
      return {
        ...previous,
        variantAttributes: nextVariantAttributes,
        variations: generateVariationRows(previous.variations, nextVariantAttributes, previous.basePrice),
      };
    });
  }

  function updateVariantAttributeValues(code, values) {
    setFormData((previous) => {
      const cleanValues = Array.isArray(values)
        ? values.map((entry) => normalizeText(entry)).filter(Boolean)
        : [];
      const nextVariantAttributes = (previous.variantAttributes || []).map((row) =>
        row.code === code
          ? {
              ...row,
              values: cleanValues,
              isSelected: cleanValues.length > 0 || row.isSelected,
            }
          : row,
      );

      return {
        ...previous,
        variantAttributes: nextVariantAttributes,
        variations: generateVariationRows(previous.variations, nextVariantAttributes, previous.basePrice),
      };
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

  async function uploadProductHighlightCardImage(index, file) {
    if (!file || saving) {
      return;
    }

    setFormError("");
    setProductHighlightUploading((previous) => ({ ...previous, [index]: true }));

    try {
      const formDataPayload = new FormData();
      formDataPayload.append("file", file);
      formDataPayload.append("folder", "products/highlights");

      const response = await fetch("/api/admin/uploads", {
        method: "POST",
        body: formDataPayload,
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success || !data?.file?.url) {
        throw new Error(data?.message || "Failed to upload highlight image.");
      }

      updateProductHighlightCard(index, "image", normalizeText(data.file.url));
    } catch (error) {
      setFormError(error?.message || "Failed to upload highlight image.");
    } finally {
      setProductHighlightUploading((previous) => {
        const next = { ...previous };
        delete next[index];
        return next;
      });
    }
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
      const updatedImagesRaw =
        typeof updater === "function" ? updater(currentImages) : updater;
      const updatedImages = Array.isArray(updatedImagesRaw)
        ? updatedImagesRaw
            .map((item) => ({
              url: normalizeText(item?.url),
              key: normalizeText(item?.key),
              alt: normalizeText(item?.alt),
            }))
            .filter((item) => item.url)
        : [];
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

  useEffect(() => {
    setFormData((previous) => {
      const nextProductAttributes = buildMergedAttributeRows(
        productAttributeDefinitions,
        previous.productAttributes || [],
      );
      const nextSpecificationAttributes = buildMergedAttributeRows(
        specificationAttributeDefinitions,
        previous.specificationAttributes || [],
      );
      const nextVariantAttributes = buildMergedVariantSelections(
        variantAttributeDefinitions,
        previous.variantAttributes || [],
      );

      const hasVariantDefinitions = nextVariantAttributes.some((row) => row.isSelected && row.values.length > 0);
      const nextVariations = hasVariantDefinitions
        ? generateVariationRows(previous.variations, nextVariantAttributes, previous.basePrice)
        : [];

      return {
        ...previous,
        productAttributes: nextProductAttributes,
        specificationAttributes: nextSpecificationAttributes,
        variantAttributes: nextVariantAttributes,
        variations: nextVariations,
      };
    });
  }, [
    productAttributeDefinitions,
    specificationAttributeDefinitions,
    variantAttributeDefinitions,
  ]);

  function validateForm() {
    const nextErrors = {};
    const normalizedManualSlug = slugify(formData.slug || "");

    if (!formData.title.trim()) {
      nextErrors.title = "Title is required.";
    }
    if (formData.slug.trim() && !normalizedManualSlug) {
      nextErrors.slug = "Slug format is invalid.";
    }
    if (!Array.isArray(formData.categoryIds) || formData.categoryIds.length === 0) {
      nextErrors.categoryIds = "At least one category is required.";
    }
    if (activeAttributeSets.length > 0 && !formData.attributeSetId) {
      nextErrors.attributeSetId = "Attribute set is required.";
    }
    if (formData.basePrice === "" || Number.isNaN(Number(formData.basePrice))) {
      nextErrors.basePrice = "Base price is required.";
    }

    const selectedVariantCount = (formData.variantAttributes || []).filter(
      (item) => item.isSelected && Array.isArray(item.values) && item.values.length > 0,
    ).length;

    if (selectedVariantCount > 0 && (!Array.isArray(formData.variations) || formData.variations.length === 0)) {
      nextErrors.variations = "Please select at least one value for each selected variant attribute.";
    }

    (Array.isArray(formData.variations) ? formData.variations : []).forEach((variation, index) => {
      const hasOptions = Array.isArray(variation?.options) && variation.options.length > 0;
      if (!hasOptions) {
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

    const filteredVariations = (Array.isArray(formData.variations) ? formData.variations : [])
      .filter((variation) => Array.isArray(variation.options) && variation.options.length > 0)
      .map((variation) => {
        const options = variation.options
          .map((option) => ({
            code: normalizeCanonicalAttributeCode(option?.code),
            name: normalizeText(option?.name) || normalizeCanonicalAttributeCode(option?.code),
            value: normalizeText(option?.value),
          }))
          .filter((option) => option.code && option.value);
        const optionMap = new Map(options.map((item) => [item.code, item.value]));
        const stockStatus = normalizeStockStatus(variation.stockStatus);
        return {
          combinationKey:
            normalizeText(variation.combinationKey) || buildVariantCombinationKey(options),
          options,
          ram: normalizeText(variation.ram || optionMap.get("ram")),
          storage: normalizeText(
            variation.storage || optionMap.get("storage") || optionMap.get("ssd"),
          ),
          sku: normalizeText(variation.sku),
          price: toNumberOrDefault(variation.price, 0),
          stockStatus,
          stock: stockStatus === "in_stock" ? 1 : 0,
        };
      });

    const productDefinitionMap = new Map(
      productAttributeDefinitions.map((item) => [item.code, item]),
    );
    const specificationDefinitionMap = new Map(
      specificationAttributeDefinitions.map((item) => [item.code, item]),
    );
    const variantDefinitionMap = new Map(
      variantAttributeDefinitions.map((item) => [item.code, item]),
    );

    const productAttributesPayload = (formData.productAttributes || [])
      .map((item) => ({
        attributeId: normalizeText(item?.attributeId) || undefined,
        code: normalizeCanonicalAttributeCode(item?.code),
        name: normalizeText(item?.name) || normalizeCanonicalAttributeCode(item?.code),
        value: normalizeText(item?.value),
      }))
      .filter((item) => item.code && item.value && productDefinitionMap.has(item.code))
      .map((item) => {
        const definition = productDefinitionMap.get(item.code);
        const normalizedValue =
          definition?.inputType === "multiselect"
            ? formatMultiValue(item.value)
            : normalizeText(item.value);
        return {
          ...item,
          attributeId: item.attributeId || definition?.id || undefined,
          name: definition?.name || item.name,
          value: normalizedValue,
        };
      });

    const specificationAttributesPayload = (formData.specificationAttributes || [])
      .map((item) => ({
        attributeId: normalizeText(item?.attributeId) || undefined,
        code: normalizeCanonicalAttributeCode(item?.code),
        name: normalizeText(item?.name) || normalizeCanonicalAttributeCode(item?.code),
        value: normalizeText(item?.value),
      }))
      .filter((item) => item.code && item.value && specificationDefinitionMap.has(item.code))
      .map((item) => {
        const definition = specificationDefinitionMap.get(item.code);
        const normalizedValue =
          definition?.inputType === "multiselect"
            ? formatMultiValue(item.value)
            : normalizeText(item.value);
        return {
          ...item,
          attributeId: item.attributeId || definition?.id || undefined,
          name: definition?.name || item.name,
          value: normalizedValue,
        };
      });

    const variantAttributesPayload = (formData.variantAttributes || [])
      .filter((item) => item.isSelected)
      .map((item) => ({
        attributeId: normalizeText(item?.attributeId) || undefined,
        code: normalizeCanonicalAttributeCode(item?.code),
        name: normalizeText(item?.name) || normalizeCanonicalAttributeCode(item?.code),
        values: Array.isArray(item?.values)
          ? item.values.map((value) => normalizeText(value)).filter(Boolean)
          : [],
      }))
      .filter((item) => item.code && item.values.length > 0 && variantDefinitionMap.has(item.code))
      .map((item) => {
        const definition = variantDefinitionMap.get(item.code);
        return {
          ...item,
          attributeId: item.attributeId || definition?.id || undefined,
          name: definition?.name || item.name,
          values: Array.from(new Set(item.values)),
        };
      });

    const attributeDefinitionMap = new Map(
      activeAttributeDefinitions.map((item) => [item.code, item]),
    );
    const filterIndexMap = new Map();
    const schemaIndex = [];

    productAttributesPayload.forEach((item) => {
      const definition = attributeDefinitionMap.get(item.code);
      if (definition?.useInFilter) {
        const filterValues =
          definition?.inputType === "multiselect"
            ? parseMultiValue(item.value)
            : [item.value];
        filterIndexMap.set(item.code, {
          code: item.code,
          name: item.name,
          values: filterValues,
        });
      }
      schemaIndex.push({
        attributeId: item.attributeId,
        code: item.code,
        name: item.name,
        value: item.value,
      });
    });

    variantAttributesPayload.forEach((item) => {
      const definition = attributeDefinitionMap.get(item.code);
      if (definition?.useInFilter) {
        filterIndexMap.set(item.code, {
          code: item.code,
          name: item.name,
          values: item.values,
        });
      }
      schemaIndex.push({
        attributeId: item.attributeId,
        code: item.code,
        name: item.name,
        value: item.values.join(", "),
      });
    });

    specificationAttributesPayload.forEach((item) => {
      schemaIndex.push({
        attributeId: item.attributeId,
        code: item.code,
        name: item.name,
        value: item.value,
      });
    });

    const filterAttributeIndex = Array.from(filterIndexMap.values());
    const legacyAttributeMap = {};
    productAttributesPayload.forEach((item) => {
      legacyAttributeMap[item.code] = item.value;
    });
    const firstRamAttribute = variantAttributesPayload.find((item) => item.code === "ram");
    const firstStorageAttribute = variantAttributesPayload.find(
      (item) => item.code === "storage" || item.code === "ssd",
    );
    const normalizedManualSlug = slugify(formData.slug || "");
    const normalizedCategoryIds = normalizeCategoryIds(formData.categoryIds);

    const payload = {
      title: formData.title.trim(),
      ...(normalizedManualSlug ? { slug: normalizedManualSlug } : {}),
      shortDescription: formData.shortDescription.trim(),
      priceSeoDescription: {
        showOnProductPage: Boolean(formData.priceSeoDescription.showOnProductPage),
        content: String(formData.priceSeoDescription.content || "").trim(),
      },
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
      attributeSetId: normalizeText(formData.attributeSetId) || null,
      categoryIds: normalizedCategoryIds,
      categoryId: normalizedCategoryIds[0] || "",
      attributes: {
        processor:
          legacyAttributeMap.processor ||
          legacyAttributeMap.cpu ||
          formData.attributes.processor.trim(),
        ram: firstRamAttribute?.values?.[0] || legacyAttributeMap.ram || formData.attributes.ram.trim(),
        storage:
          firstStorageAttribute?.values?.[0] ||
          legacyAttributeMap.storage ||
          formData.attributes.storage.trim(),
        screenSize:
          legacyAttributeMap.screen_size ||
          legacyAttributeMap.display_size ||
          formData.attributes.screenSize.trim(),
        generation: legacyAttributeMap.generation || formData.attributes.generation.trim(),
      },
      productAttributes: productAttributesPayload,
      specificationAttributes: specificationAttributesPayload,
      variantAttributes: variantAttributesPayload,
      filterAttributeIndex,
      schemaAttributeIndex: schemaIndex,
      variations: filteredVariations,
      productType: filteredVariations.length > 0 ? "variable" : "simple",
      basePrice: toNumberOrDefault(formData.basePrice, 0),
      stockStatus: normalizeStockStatus(formData.stockStatus),
      stock: normalizeStockStatus(formData.stockStatus) === "in_stock" ? 1 : 0,
      images: formData.images.map((item) => item.url),
      imageAssets: formData.images.map((item) => ({
        url: normalizeText(item?.url),
        key: normalizeText(item?.key),
        alt: normalizeText(item?.alt),
      })),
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
        ogTitle: formData.seo.ogTitle.trim(),
        ogDescription: formData.seo.ogDescription.trim(),
        ogImage: formData.seo.ogImage.trim(),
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

  async function regenerateStaticProduct() {
    if (!isEditMode || !productId) {
      return;
    }

    setRegeneratingStatic(true);
    setFormError("");
    setFormSuccess("");

    try {
      const response = await fetch(`/api/admin/products/${productId}/regenerate`, {
        method: "POST",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success) {
        setFormError(data?.message || "Failed to regenerate product static version.");
        return;
      }

      setFormSuccess(data?.message || "Product page static version regenerated.");
    } catch {
      setFormError("Failed to regenerate product static version.");
    } finally {
      setRegeneratingStatic(false);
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
          Warning: Changing slug may affect SEO and existing links.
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
                Keep this same as old live URL for SEO continuity. Example: <code>second-hand-dell-latitude-e7470-i7</code>
              </p>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Categories</label>
              <select
                value={formData.categoryIds}
                onChange={(event) =>
                  setField(
                    "categoryIds",
                    Array.from(event.target.selectedOptions).map((option) => option.value),
                  )
                }
                multiple
                className="min-h-[132px] w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              >
                {categoryOptions.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-slate-500">
                Hold Ctrl (Windows) or Command (Mac) to select multiple categories.
              </p>
              {errors.categoryIds ? (
                <p className="mt-1 text-xs text-rose-600">{errors.categoryIds}</p>
              ) : null}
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

            <div className="md:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <h3 className="text-sm font-semibold text-slate-900">Price SEO Description (Below Price)</h3>
              <p className="mt-1 text-xs text-slate-600">
                Product page me price ke niche yeh short SEO content dikhega.
              </p>
              <label className="mt-3 flex items-center gap-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={Boolean(formData.priceSeoDescription.showOnProductPage)}
                  onChange={(event) =>
                    setField("priceSeoDescription.showOnProductPage", event.target.checked)
                  }
                  className="h-4 w-4 rounded border-slate-300"
                />
                Show on product page
              </label>
              <textarea
                rows={4}
                value={formData.priceSeoDescription.content}
                onChange={(event) => setField("priceSeoDescription.content", event.target.value)}
                placeholder="Refurbished Dell Latitude E7470 i7 laptop with 8GB RAM and 256GB SSD.
Perfect business laptop for office work, coding and online meetings.
Includes 3 year warranty and 20 day return policy."
                className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-sm font-medium text-slate-700">Attribute Set</label>
              <select
                value={formData.attributeSetId || ""}
                onChange={(event) => setField("attributeSetId", event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              >
                <option value="">Select Attribute Set</option>
                {activeAttributeSets.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              {errors.attributeSetId ? (
                <p className="mt-1 text-xs text-rose-600">{errors.attributeSetId}</p>
              ) : null}
              {activeAttributeSets.length === 0 ? (
                <p className="mt-1 text-xs text-amber-700">
                  No active Attribute Set found. Create one in Catalog &gt; Attribute Set.
                </p>
              ) : null}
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
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={card.image}
                      onChange={(event) =>
                        updateProductHighlightCard(index, "image", event.target.value)
                      }
                      placeholder="Image URL"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex cursor-pointer items-center rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
                        {productHighlightUploading[index] ? "Uploading..." : "Upload Image"}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          disabled={saving || Boolean(productHighlightUploading[index])}
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            event.target.value = "";
                            if (file) {
                              void uploadProductHighlightCardImage(index, file);
                            }
                          }}
                        />
                      </label>
                      {card.image ? (
                        <span className="text-xs text-emerald-700">Image selected</span>
                      ) : (
                        <span className="text-xs text-slate-500">No image selected</span>
                      )}
                    </div>
                    {card.image ? (
                      <div className="h-16 w-20 overflow-hidden rounded-md border border-slate-200 bg-slate-50">
                        <Image
                          src={card.image}
                          alt={`Product highlight ${index + 1}`}
                          width={160}
                          height={120}
                          unoptimized
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ) : null}
                  </div>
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
            <ImageUploader
              images={formData.images}
              onChange={setImageList}
              disabled={saving}
              enableAltEditor
              enableReplace
              deleteFromStorageOnRemove={false}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md">
          <h2 className="text-lg font-semibold text-slate-900">Product Attributes</h2>
          <p className="mt-1 text-sm text-slate-600">These values remain same for all configurations.</p>

          {productAttributeDefinitions.length === 0 ? (
            <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-700">
              {formData.attributeSetId
                ? "Selected Attribute Set has no Product Attributes."
                : "Select Attribute Set to load Product Attributes."}
            </p>
          ) : (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {(formData.productAttributes || []).map((item) => {
                const definition =
                  productAttributeDefinitions.find((entry) => entry.code === item.code) || null;
                const terms = Array.isArray(definition?.terms) ? definition.terms : [];
                const inputType = definition?.inputType || "dropdown";
                const selectedValues = new Set(parseMultiValue(item.value));

                if (inputType === "dropdown" && terms.length > 0) {
                  return (
                    <div key={`product-attribute-${item.code}`}>
                      <label className="mb-1 block text-sm font-medium text-slate-700">{item.name}</label>
                      <select
                        value={item.value}
                        onChange={(event) => updateProductAttributeValue(item.code, event.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                      >
                        <option value="">Select {item.name}</option>
                        {terms.map((term) => (
                          <option key={`${item.code}-${term}`} value={term}>
                            {term}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                }

                if (inputType === "multiselect" && terms.length > 0) {
                  return (
                    <div key={`product-attribute-${item.code}`} className="rounded-xl border border-slate-200 p-3">
                      <label className="mb-2 block text-sm font-medium text-slate-700">{item.name}</label>
                      <div className="flex flex-wrap gap-2">
                        {terms.map((term) => {
                          const checked = selectedValues.has(term);
                          return (
                            <label
                              key={`${item.code}-${term}`}
                              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs ${
                                checked
                                  ? "border-slate-900 bg-slate-900 text-white"
                                  : "border-slate-300 text-slate-700"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(event) =>
                                  updateProductAttributeMultiValue(item.code, term, event.target.checked)
                                }
                                className="hidden"
                              />
                              {term}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={`product-attribute-${item.code}`}>
                    <label className="mb-1 block text-sm font-medium text-slate-700">{item.name}</label>
                    <input
                      type={inputType === "number" ? "number" : "text"}
                      value={item.value}
                      onChange={(event) => updateProductAttributeValue(item.code, event.target.value)}
                      placeholder={`Enter ${item.name}`}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md">
          <h2 className="text-lg font-semibold text-slate-900">Variant Attributes</h2>
          <p className="mt-1 text-sm text-slate-600">
            Select variant attributes and values. Combinations are auto generated for pricing.
          </p>

          {variantAttributeDefinitions.length === 0 ? (
            <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-700">
              {formData.attributeSetId
                ? "Selected Attribute Set has no Variant Attributes."
                : "Select Attribute Set to load Variant Attributes."}
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              {(formData.variantAttributes || []).map((item) => {
                const definition =
                  variantAttributeDefinitions.find((entry) => entry.code === item.code) || null;
                const terms = Array.isArray(definition?.terms) ? definition.terms : [];
                const hasTermValues = terms.length > 0;
                const selectedValueSet = new Set(item.values || []);
                return (
                  <div key={`variant-attribute-${item.code}`} className="rounded-xl border border-slate-200 p-4">
                    <label className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-800">{item.name}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(item.isSelected)}
                        onChange={(event) => setVariantAttributeSelected(item.code, event.target.checked)}
                      />
                    </label>

                    {item.isSelected ? (
                      <div className="mt-3">
                        {hasTermValues ? (
                          <div className="flex flex-wrap gap-2">
                            {terms.map((term) => {
                              const checked = selectedValueSet.has(term);
                              return (
                                <label
                                  key={`${item.code}-${term}`}
                                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs ${
                                    checked
                                      ? "border-slate-900 bg-slate-900 text-white"
                                      : "border-slate-300 text-slate-700"
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(event) => {
                                      const current = item.values || [];
                                      const nextValues = event.target.checked
                                        ? [...current, term]
                                        : current.filter((value) => value !== term);
                                      updateVariantAttributeValues(item.code, nextValues);
                                    }}
                                    className="hidden"
                                  />
                                  {term}
                                </label>
                              );
                            })}
                          </div>
                        ) : (
                          <input
                            type="text"
                            value={(item.values || []).join(", ")}
                            onChange={(event) =>
                              updateVariantAttributeValues(
                                item.code,
                                event.target.value
                                  .split(",")
                                  .map((value) => value.trim())
                                  .filter(Boolean),
                              )
                            }
                            placeholder={`Enter ${item.name} values separated by comma`}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                          />
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}

          {errors.variations ? (
            <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {errors.variations}
            </p>
          ) : null}

          <div className="mt-4 space-y-3">
            {(formData.variations || []).length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 px-3 py-3 text-sm text-slate-500">
                Select values for variant attributes to generate combinations.
              </p>
            ) : (
              formData.variations.map((variation, index) => (
                <div
                  key={`variation-${variation.combinationKey || index}`}
                  className="grid gap-2 rounded-xl border border-slate-200 p-3 lg:grid-cols-[2fr_1fr_1fr_1fr]"
                >
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                    {(variation.options || [])
                      .map((item) => `${item.name}: ${item.value}`)
                      .join(" | ")}
                  </div>
                  <div>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="Price"
                      value={variation.price}
                      onChange={(event) => updateVariation(index, "price", event.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                    {errors[`variation_price_${index}`] ? (
                      <p className="mt-1 text-xs text-rose-600">{errors[`variation_price_${index}`]}</p>
                    ) : null}
                  </div>
                  <input
                    type="text"
                    placeholder="SKU"
                    value={variation.sku}
                    onChange={(event) => updateVariation(index, "sku", event.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <select
                    value={variation.stockStatus || "in_stock"}
                    onChange={(event) => updateVariation(index, "stockStatus", event.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="in_stock">In Stock</option>
                    <option value="out_of_stock">Out of Stock</option>
                  </select>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md">
          <h2 className="text-lg font-semibold text-slate-900">Specification Attributes</h2>
          <p className="mt-1 text-sm text-slate-600">Technical specs shown in product information section.</p>

          {specificationAttributeDefinitions.length === 0 ? (
            <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500">
              {formData.attributeSetId
                ? "Selected Attribute Set has no Specification Attributes."
                : "Select Attribute Set to load Specification Attributes."}
            </p>
          ) : (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {(formData.specificationAttributes || []).map((item) => {
                const definition =
                  specificationAttributeDefinitions.find((entry) => entry.code === item.code) || null;
                const terms = Array.isArray(definition?.terms) ? definition.terms : [];
                const inputType = definition?.inputType || "dropdown";
                const selectedValues = new Set(parseMultiValue(item.value));

                if (inputType === "dropdown" && terms.length > 0) {
                  return (
                    <div key={`spec-attribute-${item.code}`}>
                      <label className="mb-1 block text-sm font-medium text-slate-700">{item.name}</label>
                      <select
                        value={item.value}
                        onChange={(event) => updateSpecificationAttributeValue(item.code, event.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                      >
                        <option value="">Select {item.name}</option>
                        {terms.map((term) => (
                          <option key={`${item.code}-${term}`} value={term}>
                            {term}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                }

                if (inputType === "multiselect" && terms.length > 0) {
                  return (
                    <div key={`spec-attribute-${item.code}`} className="rounded-xl border border-slate-200 p-3">
                      <label className="mb-2 block text-sm font-medium text-slate-700">{item.name}</label>
                      <div className="flex flex-wrap gap-2">
                        {terms.map((term) => {
                          const checked = selectedValues.has(term);
                          return (
                            <label
                              key={`${item.code}-${term}`}
                              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs ${
                                checked
                                  ? "border-slate-900 bg-slate-900 text-white"
                                  : "border-slate-300 text-slate-700"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(event) =>
                                  updateSpecificationAttributeMultiValue(item.code, term, event.target.checked)
                                }
                                className="hidden"
                              />
                              {term}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={`spec-attribute-${item.code}`}>
                    <label className="mb-1 block text-sm font-medium text-slate-700">{item.name}</label>
                    <input
                      type={inputType === "number" ? "number" : "text"}
                      value={item.value}
                      onChange={(event) => updateSpecificationAttributeValue(item.code, event.target.value)}
                      placeholder={`Enter ${item.name}`}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                    />
                  </div>
                );
              })}
            </div>
          )}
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
                placeholder="OG title"
                value={formData.seo.ogTitle}
                onChange={(event) => setField("seo.ogTitle", event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
              <textarea
                rows={3}
                placeholder="OG description"
                value={formData.seo.ogDescription}
                onChange={(event) => setField("seo.ogDescription", event.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              />
              <input
                type="text"
                placeholder="OG image URL"
                value={formData.seo.ogImage}
                onChange={(event) => setField("seo.ogImage", event.target.value)}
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
                className="rounded-lg border border-[#ead585] px-4 py-2.5 text-sm font-medium text-slate-900 transition hover:bg-[#ead585] hover:text-slate-900"
              >
                View Product
              </Link>
            ) : null}
            {isEditMode && productId ? (
              <button
                type="button"
                onClick={regenerateStaticProduct}
                disabled={saving || regeneratingStatic}
                className="rounded-lg bg-[#eab308] px-4 py-2.5 text-sm font-medium text-slate-900 transition hover:bg-[#facc15] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {regeneratingStatic ? "Regenerating..." : "Generate Product Page Static Version"}
              </button>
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
