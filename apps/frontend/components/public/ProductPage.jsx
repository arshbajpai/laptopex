"use client";
import Image from "next/image";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { addItemToCart } from "@/utils/cartClient";
import { resolveImageAssetUrl } from "@/utils/assetUrl";
import { canUseNextImageOptimization } from "@/utils/imageOptimization";
import { sendVisitorTrackEvent } from "@/utils/visitorTrackingClient";
import { usePublicAdminEdit } from "@/components/public/admin/PublicAdminEditProvider";

const ProductReviewsSection = dynamic(
  () => import("@/components/public/ProductReviewsSection"),
  {
    ssr: false,
    loading: () => null,
  },
);

const ProductVideoCallModal = dynamic(
  () => import("@/components/public/product/ProductVideoCallModal"),
  {
    ssr: false,
    loading: () => null,
  },
);

const PRODUCT_BADGE_IMAGE_BY_FILE = {
  "1-year-warranty.webp": "/images/product-badges/1-year-warranty.webp",
  "3-year-warranty.webp": "/images/product-badges/3-year-warranty.webp",
  "20-days-return-replacement.webp": "/images/product-badges/20-days-return-replacement.webp",
  "imported-commercial-laptop.webp": "/images/product-badges/imported-commercial-laptop.webp",
};
const DEFAULT_USP_TITLE = "Reliable Services, Satisfaction Guaranteed!";
const DEFAULT_OTHER_PRODUCT_LINK_TITLE = "Explore the Other Price Options for";
const DEFAULT_ABOUT_PRODUCT_TITLE = "About This Item";
const DEFAULT_PRODUCT_HIGHLIGHTS_TITLE = "Product Highlights";
const DEFAULT_PRODUCT_HIGHLIGHTS_CARDS = [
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
        value: "Get support at any of our service centers across India.",
      },
    ],
  },
];
const LEGACY_ATTRIBUTE_CODE_ALIAS = {
  screensize: "display_size",
  screen_size: "display_size",
  standing_screen_display_size: "display_size",
  pa_standing_screen_display_size: "display_size",
  storage: "ssd",
};
const ACTIVE_VARIANT_JSONLD_ID = "laptopex-active-variant-schema";
const REFURBISHED_CONDITION_URL = "https://schema.org/RefurbishedCondition";
const DEFAULT_CURRENCY_CODE = "INR";

function normalizeWhitespace(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim();
}

function toTagSlug(value) {
  return normalizeWhitespace(value)
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function normalizeAttributeCode(value) {
  return normalizeWhitespace(value)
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

function normalizeDynamicAttributeItems(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  return items
    .map((item) => ({
      code: normalizeCanonicalAttributeCode(item?.code),
      name:
        normalizeWhitespace(item?.name) ||
        normalizeCanonicalAttributeCode(item?.code).replaceAll("_", " "),
      value: normalizeWhitespace(item?.value),
    }))
    .filter((item) => item.code && item.value);
}

function toAbsoluteUrl(pathOrUrl) {
  const input = normalizeWhitespace(pathOrUrl);
  if (!input) {
    return "";
  }
  if (/^https?:\/\//i.test(input)) {
    return input;
  }
  if (typeof window === "undefined") {
    return input.startsWith("/") ? input : `/${input.replace(/^\/+/, "")}`;
  }
  try {
    return new URL(input, window.location.origin).toString();
  } catch {
    return input;
  }
}

function getOptionValueByCodes(variation, codes = []) {
  const targets = new Set(codes.map((item) => normalizeCanonicalAttributeCode(item)));
  const options = Array.isArray(variation?.options) ? variation.options : [];
  const fromOptions = options.find((item) => targets.has(normalizeCanonicalAttributeCode(item?.code)));
  if (fromOptions) {
    return normalizeWhitespace(fromOptions.value);
  }

  if (targets.has("ram")) {
    return normalizeWhitespace(variation?.ram);
  }
  if (targets.has("ssd") || targets.has("storage")) {
    return normalizeWhitespace(variation?.storage);
  }

  return "";
}

function buildActiveVariantSchema({
  product,
  selectedVariation,
  currentPrice,
  resolvedStockStatus,
  structuredDataSeed,
}) {
  if (!product || !selectedVariation) {
    return null;
  }

  const productUrl = toAbsoluteUrl(
    structuredDataSeed?.productUrl || `/product/${normalizeWhitespace(product?.slug)}`,
  );
  const brandName =
    normalizeWhitespace(structuredDataSeed?.brandName) ||
    normalizeWhitespace(product?.brand) ||
    "LaptopEx";
  const imageUrls = Array.isArray(structuredDataSeed?.imageUrls)
    ? structuredDataSeed.imageUrls
        .map((item) => toAbsoluteUrl(item))
        .filter(Boolean)
    : [];
  const variantSku =
    normalizeWhitespace(selectedVariation?.sku) ||
    normalizeWhitespace(structuredDataSeed?.fallbackSku) ||
    normalizeWhitespace(product?.sku) ||
    "LAPTOPEX-VARIANT";

  const memoryValue = getOptionValueByCodes(selectedVariation, ["ram"]);
  const storageValue = getOptionValueByCodes(selectedVariation, ["ssd", "storage"]);
  const variantNameParts = [memoryValue, storageValue].filter(Boolean);
  const variantName = variantNameParts.length
    ? `${normalizeWhitespace(product?.title)} - ${variantNameParts.join(" / ")}`
    : normalizeWhitespace(product?.title);

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${productUrl}#active-variant`,
    name: variantName,
    url: productUrl,
    sku: variantSku,
    mpn: variantSku,
    image: imageUrls,
    brand: {
      "@type": "Brand",
      name: brandName,
    },
    itemCondition:
      normalizeWhitespace(structuredDataSeed?.conditionUrl) || REFURBISHED_CONDITION_URL,
    additionalProperty: [
      ...(memoryValue
        ? [{ "@type": "PropertyValue", name: "RAM", value: memoryValue }]
        : []),
      ...(storageValue
        ? [{ "@type": "PropertyValue", name: "Storage", value: storageValue }]
        : []),
    ],
    offers: {
      "@type": "Offer",
      priceCurrency:
        normalizeWhitespace(structuredDataSeed?.currency) || DEFAULT_CURRENCY_CODE,
      price: Number(currentPrice) || 0,
      availability:
        resolvedStockStatus === "in_stock"
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      url: productUrl,
    },
  };
}

function upsertHeadJsonLdScript(id, payload) {
  if (typeof document === "undefined" || !id) {
    return;
  }

  const head = document.head || document.getElementsByTagName("head")[0];
  if (!head) {
    return;
  }

  let node = head.querySelector(`#${id}`);
  if (!node) {
    node = document.createElement("script");
    node.id = id;
    node.type = "application/ld+json";
    head.appendChild(node);
  }

  node.textContent = JSON.stringify(payload);
}

function toAttributeLabel(code) {
  const normalizedCode = normalizeCanonicalAttributeCode(code);
  if (!normalizedCode) {
    return "";
  }
  return normalizedCode
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function isExternalHref(href) {
  return /^https?:\/\//i.test(String(href || ""));
}

function normalizeProductLink(rawHref) {
  const input = normalizeWhitespace(rawHref);
  if (!input) {
    return "#";
  }
  if (/^(mailto:|tel:|#)/i.test(input)) {
    return input;
  }

  let href = input;
  if (isExternalHref(href)) {
    try {
      const parsedUrl = new URL(href);
      if (!/laptopex\.com$/i.test(parsedUrl.hostname)) {
        return href;
      }
      href = `${parsedUrl.pathname}${parsedUrl.search}${parsedUrl.hash}`;
    } catch {
      return href;
    }
  }

  if (!href.startsWith("/")) {
    href = `/${href.replace(/^\/+/, "")}`;
  }

  const hashIndex = href.indexOf("#");
  const searchIndex = href.indexOf("?");
  const pathEnd =
    hashIndex === -1 && searchIndex === -1
      ? href.length
      : Math.min(hashIndex === -1 ? href.length : hashIndex, searchIndex === -1 ? href.length : searchIndex);
  const path = href.slice(0, pathEnd).replace(/\/+$/, "") || "/";
  const suffix = href.slice(pathEnd);

  if (path.startsWith("/product/")) {
    return `${path}${suffix}`;
  }

  if (/^\/(refurbished|second-hand)-/i.test(path)) {
    return `/product${path}${suffix}`;
  }

  return `${path}${suffix}`;
}

function resolveImportedAssetUrl(rawUrl) {
  const input = normalizeWhitespace(rawUrl);
  if (!input) {
    return "";
  }
  const normalizedInput = input.startsWith("//") ? `https:${input}` : input;
  const mappedUrl = resolveImageAssetUrl(normalizedInput);
  if (mappedUrl && mappedUrl !== normalizedInput) {
    return mappedUrl;
  }

  if (isExternalHref(normalizedInput)) {
    return normalizedInput;
  }

  const normalizedPath = normalizedInput.startsWith("/")
    ? normalizedInput
    : `/${normalizedInput.replace(/^\/+/, "")}`;
  const cleanPath = normalizedPath.split("?")[0].split("#")[0];
  const fileName = cleanPath.split("/").pop()?.toLowerCase() || "";

  if (PRODUCT_BADGE_IMAGE_BY_FILE[fileName]) {
    return PRODUCT_BADGE_IMAGE_BY_FILE[fileName];
  }

  return normalizedPath;
}

function getResolvedPriceSeoDescription(product) {
  const rawShow = product?.priceSeoDescription?.showOnProductPage;
  const normalizedShow =
    typeof rawShow === "boolean"
      ? rawShow
      : typeof rawShow === "number"
        ? rawShow === 1
        : ["true", "1"].includes(String(rawShow || "").trim().toLowerCase());

  const content = String(product?.priceSeoDescription?.content || "")
    .replace(/\r\n?/g, "\n")
    .trim();

  if (!normalizedShow) {
    // Legacy compatibility: if boolean was never persisted but content exists,
    // still render so admin-entered text is not silently hidden.
    if (rawShow === undefined || rawShow === null) {
      return content || "";
    }
    return "";
  }

  return content || "";
}

function getResolvedUspData(product) {
  const showOnProductPage =
    typeof product?.usp?.showOnProductPage === "boolean"
      ? product.usp.showOnProductPage
      : true;
  if (!showOnProductPage) {
    return null;
  }

  const services = Array.isArray(product?.usp?.services)
    ? product.usp.services
        .map((item) => normalizeWhitespace(item))
        .filter(Boolean)
    : [];

  if (services.length === 0) {
    return null;
  }

  return {
    title: normalizeWhitespace(product?.usp?.title) || DEFAULT_USP_TITLE,
    services,
  };
}

function getResolvedOtherProductLinkData(product) {
  const hasConfiguredBlock = product?.otherProductLink && typeof product.otherProductLink === "object";
  const showOnProductPage =
    typeof product?.otherProductLink?.showOnProductPage === "boolean"
      ? product.otherProductLink.showOnProductPage
      : true;

  if (!showOnProductPage && hasConfiguredBlock) {
    return null;
  }

  const configuredText = normalizeWhitespace(product?.otherProductLink?.text);
  const configuredUrl = normalizeWhitespace(product?.otherProductLink?.url);
  const configuredLink =
    configuredText && configuredUrl
      ? [{ label: configuredText, href: normalizeProductLink(configuredUrl) }]
      : [];
  const links = configuredLink;
  if (!links.length) {
    return null;
  }

  return {
    title: normalizeWhitespace(product?.otherProductLink?.title) || DEFAULT_OTHER_PRODUCT_LINK_TITLE,
    links,
  };
}

function getResolvedAboutProductData(product) {
  const showOnProductPage =
    typeof product?.aboutProduct?.showOnProductPage === "boolean"
      ? product.aboutProduct.showOnProductPage
      : true;
  if (!showOnProductPage) {
    return null;
  }

  const configuredFeatures = Array.isArray(product?.aboutProduct?.features)
    ? product.aboutProduct.features
        .map((item) => ({
          label: normalizeWhitespace(item?.label),
          value: normalizeWhitespace(item?.value),
        }))
        .filter((item) => item.label && item.value)
    : [];

  if (configuredFeatures.length === 0) {
    return null;
  }

  return {
    title: normalizeWhitespace(product?.aboutProduct?.title) || DEFAULT_ABOUT_PRODUCT_TITLE,
    specs: configuredFeatures,
    paragraphs: [],
  };
}

function getResolvedAttributeSectionData(product, selectedVariation) {
  const coreMap = new Map();
  const technicalMap = new Map();

  const pushAttribute = (targetMap, item, options = {}) => {
    const code = normalizeCanonicalAttributeCode(item?.code);
    const value = normalizeWhitespace(item?.value);
    if (!code || !value) {
      return;
    }

    if (!options.override && targetMap.has(code)) {
      return;
    }

    targetMap.set(code, {
      code,
      name: normalizeWhitespace(item?.name) || toAttributeLabel(code),
      value,
    });
  };

  normalizeDynamicAttributeItems(product?.productAttributes).forEach((item) => {
    pushAttribute(coreMap, item);
  });

  if (coreMap.size === 0) {
    const legacy = product?.attributes && typeof product.attributes === "object" ? product.attributes : {};
    [
      { code: "processor", name: "Processor", value: legacy.processor },
      { code: "generation", name: "Generation", value: legacy.generation },
      { code: "display_size", name: "Display Size", value: legacy.screenSize },
      { code: "ram", name: "RAM", value: legacy.ram },
      { code: "ssd", name: "SSD", value: legacy.storage },
    ].forEach((item) => pushAttribute(coreMap, item));
  }

  if (Array.isArray(selectedVariation?.options) && selectedVariation.options.length > 0) {
    selectedVariation.options.forEach((item) => {
      pushAttribute(coreMap, item, { override: true });
    });
  } else if (Array.isArray(product?.variantAttributes)) {
    product.variantAttributes.forEach((variantRow) => {
      const firstValue = Array.isArray(variantRow?.values) ? variantRow.values[0] : "";
      pushAttribute(coreMap, {
        code: variantRow?.code,
        name: variantRow?.name,
        value: firstValue,
      });
    });
  }

  normalizeDynamicAttributeItems(product?.specificationAttributes).forEach((item) => {
    pushAttribute(technicalMap, item);
  });

  const core = Array.from(coreMap.values());
  const technical = Array.from(technicalMap.values());
  if (core.length === 0 && technical.length === 0) {
    return null;
  }

  return {
    title: "Product Attributes",
    core,
    technical,
  };
}

function getResolvedProductHighlightsData(product) {
  const showOnProductPage =
    typeof product?.productHighlights?.showOnProductPage === "boolean"
      ? product.productHighlights.showOnProductPage
      : true;

  if (!showOnProductPage) {
    return null;
  }

  const configuredCards = Array.isArray(product?.productHighlights?.cards)
    ? product.productHighlights.cards
        .map((item) => ({
          title: normalizeWhitespace(item?.title),
          image: resolveImportedAssetUrl(item?.image),
          description: normalizeWhitespace(item?.description),
        }))
        .filter((item) => item.title || item.image || item.description)
    : [];

  const cards =
    configuredCards.length > 0
      ? configuredCards
      : DEFAULT_PRODUCT_HIGHLIGHTS_CARDS.map((item) => ({
          title: item.title,
          image: item.image,
          description: item.description,
        }));

  if (cards.length === 0) {
    return null;
  }

  return {
    title:
      normalizeWhitespace(product?.productHighlights?.title) || DEFAULT_PRODUCT_HIGHLIGHTS_TITLE,
    cards,
  };
}

function getResolvedDetailedDescriptionData(product) {
  const showOnProductPage =
    typeof product?.detailedDescription?.showOnProductPage === "boolean"
      ? product.detailedDescription.showOnProductPage
      : true;
  if (!showOnProductPage) {
    return null;
  }

  const configuredBoxes = Array.isArray(product?.detailedDescription?.boxes)
    ? product.detailedDescription.boxes
        .map((box) => ({
          label: normalizeWhitespace(box?.label),
          fields: Array.isArray(box?.fields)
            ? box.fields
                .map((field) => ({
                  title: normalizeWhitespace(field?.title),
                  value: normalizeWhitespace(field?.value),
                }))
                .filter((field) => field.title || field.value)
            : [],
        }))
        .filter((box) => box.label || box.fields.length > 0)
    : [];

  const boxes =
    configuredBoxes.length > 0
      ? configuredBoxes
      : DEFAULT_DETAILED_DESCRIPTION_BOXES.map((box) => ({
          label: box.label,
          fields: box.fields.map((field) => ({ ...field })),
        }));

  const introTitle =
    normalizeWhitespace(product?.detailedDescription?.introTitle) || DEFAULT_DETAILED_INTRO_TITLE;
  const introDescription =
    normalizeWhitespace(product?.detailedDescription?.introDescription) ||
    DEFAULT_DETAILED_INTRO_DESCRIPTION;

  if (!introTitle && !introDescription && boxes.length === 0) {
    return null;
  }

  return {
    title:
      normalizeWhitespace(product?.detailedDescription?.title) || DEFAULT_DETAILED_DESCRIPTION_TITLE,
    introTitle,
    introDescription,
    boxes,
  };
}

function formatCurrency(value) {
  const amount = Number(value) || 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function normalizeVariation(variation, index) {
  const options = Array.isArray(variation?.options)
    ? variation.options
        .map((item) => ({
          code: normalizeCanonicalAttributeCode(item?.code),
          name:
            normalizeWhitespace(item?.name) ||
            normalizeCanonicalAttributeCode(item?.code).replaceAll("_", " "),
          value: normalizeWhitespace(item?.value),
        }))
        .filter((item) => item.code && item.value)
    : [];
  const optionMap = new Map(options.map((item) => [item.code, item.value]));
  const ram = normalizeWhitespace(variation?.ram || optionMap.get("ram"));
  const storage = normalizeWhitespace(
    variation?.storage || optionMap.get("storage") || optionMap.get("ssd"),
  );
  const sku = typeof variation?.sku === "string" ? variation.sku.trim() : "";
  const price = Number(variation?.price) || 0;
  const comparePrice = Number(variation?.comparePrice) || 0;
  const stockStatus = normalizeStockStatus({
    stockStatus: variation?.stockStatus,
    stock: variation?.stock,
  });

  const labelParts =
    options.length > 0
      ? options.map((item) => item.value).filter(Boolean)
      : [ram, storage].filter(Boolean);
  const label = labelParts.length > 0 ? labelParts.join(" / ") : sku || `Variant ${index + 1}`;

  return {
    key: normalizeWhitespace(variation?.combinationKey) || `${sku || "variant"}-${index}`,
    combinationKey:
      normalizeWhitespace(variation?.combinationKey) ||
      options.map((item) => `${item.code}:${item.value}`).join("|"),
    options,
    ram,
    storage,
    sku,
    price,
    comparePrice,
    stockStatus,
    label,
  };
}

function getVariationBadgeText(variation) {
  if (!variation) {
    return "";
  }

  if (Array.isArray(variation.options) && variation.options.length > 0) {
    return variation.options
      .map((item) => `${item.name || item.code}: ${item.value}`)
      .filter(Boolean)
      .join(" | ");
  }

  const pieces = [];
  if (variation.ram) {
    pieces.push(`RAM: ${variation.ram}`);
  }
  if (variation.storage) {
    pieces.push(`Storage: ${variation.storage}`);
  }
  if (!pieces.length && variation.sku) {
    pieces.push(`SKU: ${variation.sku}`);
  }
  return pieces.join(" | ");
}

function getNormalizedReviewSummary(product) {
  const summary = product?.reviewSummary && typeof product.reviewSummary === "object" ? product.reviewSummary : {};
  const averageRating = Number(summary?.averageRating) || 0;
  const totalReviews = Number(summary?.totalReviews) || 0;
  return {
    averageRating,
    totalReviews,
    label: totalReviews > 0 ? `${averageRating.toFixed(1)} (${totalReviews} Reviews)` : "0.0 (0 Reviews)",
  };
}

function normalizeStockStatus(product) {
  const rawStatus = typeof product?.stockStatus === "string" ? product.stockStatus.trim().toLowerCase() : "";
  if (rawStatus === "in_stock" || rawStatus === "out_of_stock") {
    return rawStatus;
  }
  return Number(product?.stock) > 0 ? "in_stock" : "out_of_stock";
}

function getStockState(stockStatus) {
  if (stockStatus === "in_stock") {
    return { label: "In Stock", className: "text-emerald-700" };
  }
  return { label: "Out of Stock", className: "text-rose-700" };
}

function ProductReviewsLoadingShell({ initialSummary, productTitle, containerRef }) {
  const summary = initialSummary && typeof initialSummary === "object" ? initialSummary : {};
  const averageRating = Number(summary?.averageRating) || 0;
  const totalReviews = Number(summary?.totalReviews) || 0;
  const averageLabel = totalReviews > 0 ? averageRating.toFixed(1) : "0.0";

  return (
    <section
      id="product-reviews"
      ref={containerRef}
      className="mt-8 min-h-[980px] rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:min-h-[760px] sm:p-6 md:rounded-2xl md:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 sm:text-2xl">Ratings & Reviews</h2>
          <p className="mt-1 text-sm text-slate-600">
            Real buyer feedback for {productTitle || "this product"}.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <p className="text-3xl font-bold text-slate-900">{averageLabel}</p>
          <p className="mt-1 text-sm text-slate-600">({totalReviews} reviews)</p>
        </div>
      </div>
      <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_1fr]">
        <div className="h-44 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />
        <div className="h-44 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />
      </div>
      <div className="mt-7 grid gap-6 xl:grid-cols-[1.1fr_1fr]">
        <div className="h-[520px] animate-pulse rounded-xl border border-slate-200 bg-slate-100" />
        <div className="space-y-3">
          <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
          <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />
          <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />
          <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />
        </div>
      </div>
    </section>
  );
}

function LazyProductReviewsSection({ productId, productTitle, initialSummary }) {
  const [shouldLoad, setShouldLoad] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (shouldLoad) {
      return undefined;
    }

    const loadReviews = () => setShouldLoad(true);
    const target = containerRef.current;

    if (typeof window !== "undefined" && window.location.hash === "#product-reviews") {
      loadReviews();
      return undefined;
    }

    window.addEventListener("laptopex:load-product-reviews", loadReviews);

    if (!target || typeof IntersectionObserver === "undefined") {
      const timeoutId = window.setTimeout(loadReviews, 2500);
      return () => {
        window.removeEventListener("laptopex:load-product-reviews", loadReviews);
        window.clearTimeout(timeoutId);
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadReviews();
        }
      },
      { rootMargin: "1200px 0px" },
    );

    observer.observe(target);
    return () => {
      window.removeEventListener("laptopex:load-product-reviews", loadReviews);
      observer.disconnect();
    };
  }, [shouldLoad]);

  if (shouldLoad) {
    return (
      <ProductReviewsSection
        productId={productId}
        productTitle={productTitle}
        initialSummary={initialSummary}
      />
    );
  }

  return (
    <ProductReviewsLoadingShell
      containerRef={containerRef}
      initialSummary={initialSummary}
      productTitle={productTitle}
    />
  );
}

function ProductImageLightbox({
  open,
  images,
  imageItems,
  selectedIndex,
  productTitle,
  onClose,
  onPrevious,
  onNext,
  onSelect,
}) {
  const touchStartXRef = useRef(0);
  const touchCurrentXRef = useRef(0);

  useEffect(() => {
    if (!open || typeof document === "undefined") {
      return undefined;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key === "ArrowLeft") {
        onPrevious();
        return;
      }
      if (event.key === "ArrowRight") {
        onNext();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose, onNext, onPrevious, open]);

  if (!open || !Array.isArray(images) || images.length === 0) {
    return null;
  }

  const activeIndex = Math.max(0, Math.min(selectedIndex, images.length - 1));
  const activeImage = images[activeIndex] || "";
  const activeAlt =
    imageItems?.[activeIndex]?.alt || `${productTitle || "Product"} image ${activeIndex + 1}`;
  const hasMultipleImages = images.length > 1;

  function handleTouchStart(event) {
    const touch = event.touches?.[0];
    touchStartXRef.current = touch ? touch.clientX : 0;
    touchCurrentXRef.current = touch ? touch.clientX : 0;
  }

  function handleTouchMove(event) {
    const touch = event.touches?.[0];
    touchCurrentXRef.current = touch ? touch.clientX : touchCurrentXRef.current;
  }

  function handleTouchEnd() {
    const delta = touchCurrentXRef.current - touchStartXRef.current;
    if (Math.abs(delta) < 40) {
      return;
    }
    if (delta > 0) {
      onPrevious();
      return;
    }
    onNext();
  }

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/88 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Product image gallery"
    >
      <button
        type="button"
        className="absolute inset-0"
        aria-label="Close image gallery"
        onClick={onClose}
      />
      <div className="relative z-10 flex h-full w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-950/95 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 text-white sm:px-5">
          <div>
            <p className="text-sm font-semibold">{productTitle || "Product Images"}</p>
            <p className="text-xs text-slate-300">
              Image {activeIndex + 1} of {images.length}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/10"
          >
            Close
          </button>
        </div>

        <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 py-3 sm:px-5 sm:py-5">
          {hasMultipleImages ? (
            <button
              type="button"
              onClick={onPrevious}
              className="absolute left-3 top-1/2 z-20 -translate-y-1/2 rounded-full bg-white/90 p-2 text-slate-950 shadow transition hover:bg-white sm:left-5"
              aria-label="Previous image"
            >
              <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
                <path
                  fillRule="evenodd"
                  d="M12.78 4.22a.75.75 0 0 1 0 1.06L8.06 10l4.72 4.72a.75.75 0 1 1-1.06 1.06l-5.25-5.25a.75.75 0 0 1 0-1.06l5.25-5.25a.75.75 0 0 1 1.06 0Z"
                  clipRule="evenodd"
                />
              </svg>
            </button>
          ) : null}

          <div
            className="relative flex h-full max-h-[calc(100vh-12rem)] w-full items-center justify-center overflow-hidden rounded-2xl bg-slate-900"
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            <Image
              src={activeImage}
              alt={activeAlt}
              width={1600}
              height={1600}
              sizes="100vw"
              unoptimized={!canUseNextImageOptimization(activeImage)}
              className="max-h-full w-auto max-w-full object-contain"
            />
          </div>

          {hasMultipleImages ? (
            <button
              type="button"
              onClick={onNext}
              className="absolute right-3 top-1/2 z-20 -translate-y-1/2 rounded-full bg-white/90 p-2 text-slate-950 shadow transition hover:bg-white sm:right-5"
              aria-label="Next image"
            >
              <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
                <path
                  fillRule="evenodd"
                  d="M7.22 15.78a.75.75 0 0 1 0-1.06L11.94 10 7.22 5.28a.75.75 0 1 1 1.06-1.06l5.25 5.25a.75.75 0 0 1 0 1.06l-5.25 5.25a.75.75 0 0 1-1.06 0Z"
                  clipRule="evenodd"
                />
              </svg>
            </button>
          ) : null}
        </div>

        {hasMultipleImages ? (
          <div className="border-t border-white/10 px-3 py-3 sm:px-5">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {images.map((image, index) => (
                <button
                  key={`${image}-${index}`}
                  type="button"
                  onClick={() => onSelect(index)}
                  className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border transition sm:h-20 sm:w-20 ${
                    index === activeIndex
                      ? "border-white ring-2 ring-white/30"
                      : "border-white/15 hover:border-white/40"
                  }`}
                  aria-label={`View image ${index + 1}`}
                >
                  <Image
                    src={image}
                    alt={
                      imageItems?.[index]?.alt ||
                      `${productTitle || "Product"} thumbnail ${index + 1}`
                    }
                    fill
                    sizes="80px"
                    unoptimized={!canUseNextImageOptimization(image)}
                    className="object-cover"
                  />
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function ProductPage({
  product,
  relatedProducts = [],
  structuredDataSeed = null,
  canEditProduct = false,
}) {
  const router = useRouter();
  const { canEdit: canUseAdminEdit } = usePublicAdminEdit();
  const showEditProduct = Boolean(canEditProduct && canUseAdminEdit);

  const imageItems = useMemo(() => {
    const fromAssets = Array.isArray(product?.imageAssets)
      ? product.imageAssets
          .map((item) => ({
            url: String(item?.url || "").trim(),
            alt: String(item?.alt || "").trim(),
          }))
          .filter((item) => item.url)
      : [];
    if (fromAssets.length > 0) {
      return fromAssets;
    }
    return Array.isArray(product?.images)
      ? product.images
          .filter((item) => typeof item === "string" && item.trim())
          .map((url) => ({ url: String(url).trim(), alt: "" }))
      : [];
  }, [product?.imageAssets, product?.images]);
  const images = useMemo(() => imageItems.map((item) => item.url), [imageItems]);
  const productTagItems = useMemo(() => {
    const seen = new Set();
    return (Array.isArray(product?.tags) ? product.tags : [])
      .map((item) => normalizeWhitespace(item))
      .filter(Boolean)
      .map((name) => {
        const slug = toTagSlug(name);
        if (!slug || seen.has(slug)) {
          return null;
        }
        seen.add(slug);
        return { name, slug };
      })
      .filter(Boolean);
  }, [product?.tags]);
  const resolvedUspData = useMemo(
    () => getResolvedUspData(product),
    [product],
  );
  const resolvedPriceSeoDescription = useMemo(
    () => getResolvedPriceSeoDescription(product),
    [product],
  );
  const resolvedOtherProductLinkData = useMemo(
    () => getResolvedOtherProductLinkData(product),
    [product],
  );
  const resolvedAboutProductData = useMemo(
    () => getResolvedAboutProductData(product),
    [product],
  );
  const resolvedProductHighlightsData = useMemo(
    () => getResolvedProductHighlightsData(product),
    [product],
  );
  const resolvedDetailedDescriptionData = useMemo(
    () => getResolvedDetailedDescriptionData(product),
    [product],
  );
  const variations = useMemo(() => {
    if (!Array.isArray(product?.variations)) {
      return [];
    }
    return product.variations.map((item, index) => normalizeVariation(item, index));
  }, [product?.variations]);
  const initialVariationIndex = useMemo(() => {
    if (variations.length === 0) {
      return 0;
    }
    const firstAvailable = variations.findIndex((item) => item.stockStatus === "in_stock");
    return firstAvailable >= 0 ? firstAvailable : 0;
  }, [variations]);

  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [isImageLightboxOpen, setIsImageLightboxOpen] = useState(false);
  const [isVideoCallModalOpen, setIsVideoCallModalOpen] = useState(false);
  const [selectedVariationIndex, setSelectedVariationIndex] = useState(initialVariationIndex);
  const [quantity, setQuantity] = useState(1);
  const [feedback, setFeedback] = useState("");
  const [feedbackTone, setFeedbackTone] = useState("neutral");
  const stickyGalleryColumnRef = useRef(null);
  const thumbnailStripRef = useRef(null);
  const variantSchemaHydratedRef = useRef(false);

  useEffect(() => {
    setSelectedImageIndex(0);
    setIsImageLightboxOpen(false);
    setIsVideoCallModalOpen(false);
    variantSchemaHydratedRef.current = false;
  }, [product?._id]);

  useEffect(() => {
    if (variations.length === 0) {
      setSelectedVariationIndex(0);
      return;
    }

    // The pre-owned guide links to the configuration behind its displayed price.
    // A fragment keeps filters out of canonical product URLs.
    const key = new URLSearchParams(window.location.hash.slice(1)).get("lp-config");
    const requested = key
      ? variations.findIndex((item) => item.combinationKey === key && item.stockStatus === "in_stock")
      : -1;
    setSelectedVariationIndex(requested >= 0 ? requested : initialVariationIndex);
  }, [initialVariationIndex, variations]);

  useEffect(() => {
    const container = stickyGalleryColumnRef.current;
    const thumbnails = thumbnailStripRef.current;
    if (!container || !thumbnails) {
      return;
    }

    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      container.scrollTop = 0;
      return;
    }

    // Keep thumbnail strip visible by default in sticky desktop view.
    const desiredScrollTop =
      thumbnails.offsetTop -
      Math.max(12, container.clientHeight - thumbnails.clientHeight - 16);

    const applyScroll = () => {
      container.scrollTop = Math.max(0, desiredScrollTop);
    };

    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(applyScroll);
      return;
    }

    applyScroll();
  }, [product?._id, images.length]);

  const selectedVariation =
    variations.length > 0 ? variations[selectedVariationIndex] || variations[0] : null;
  const resolvedAttributeSectionData = useMemo(
    () => getResolvedAttributeSectionData(product, selectedVariation),
    [product, selectedVariation],
  );
  const selectedImageAsset = imageItems[selectedImageIndex] || imageItems[0] || null;
  const selectedImage = selectedImageAsset?.url || "";
  const selectedImageAlt = selectedImageAsset?.alt || product?.title || "Product image";
  const selectedImageUnoptimized = !canUseNextImageOptimization(selectedImage);

  function openImageLightbox(index = selectedImageIndex) {
    if (!images.length) {
      return;
    }
    setSelectedImageIndex(Math.max(0, Math.min(index, images.length - 1)));
    setIsImageLightboxOpen(true);
  }

  function closeImageLightbox() {
    setIsImageLightboxOpen(false);
  }

  function showPreviousImage() {
    if (!images.length) {
      return;
    }
    setSelectedImageIndex((previous) => (previous - 1 + images.length) % images.length);
  }

  function showNextImage() {
    if (!images.length) {
      return;
    }
    setSelectedImageIndex((previous) => (previous + 1) % images.length);
  }

  function openVideoCallModal() {
    sendVisitorTrackEvent("video_call_click", {
      pageUrl: typeof window !== "undefined" ? window.location.href : "",
      pagePath:
        typeof window !== "undefined"
          ? `${window.location.pathname || "/"}${window.location.search || ""}`
          : "",
      pageTitle: typeof document !== "undefined" ? document.title : "",
      metadata: {
        actionName: "schedule_video_call",
        formKey: "video-call-form",
        source: "product-video-call",
        pageSection: "product_gallery",
        productId: String(product?._id || ""),
        productSlug: normalizeWhitespace(product?.slug),
        productTitle: normalizeWhitespace(product?.title),
      },
    });
    setIsVideoCallModalOpen(true);
  }

  const currentPrice = selectedVariation ? selectedVariation.price : Number(product?.basePrice) || 0;
  const currentComparePrice = selectedVariation
    ? selectedVariation.comparePrice
    : Number(product?.comparePrice) || 0;
  const resolvedStockStatus =
    variations.length > 0
      ? selectedVariation?.stockStatus || "out_of_stock"
      : normalizeStockStatus(product);
  const stockState = getStockState(resolvedStockStatus);
  const canAddToCart = Boolean(product?._id) && resolvedStockStatus === "in_stock";
  const maxAllowedQuantity = 99;
  const reviewSummary = useMemo(() => getNormalizedReviewSummary(product), [product]);

  useEffect(() => {
    if (!variantSchemaHydratedRef.current) {
      variantSchemaHydratedRef.current = true;
      return;
    }

    const payload = buildActiveVariantSchema({
      product,
      selectedVariation,
      currentPrice,
      resolvedStockStatus,
      structuredDataSeed,
    });
    if (!payload) {
      return;
    }

    upsertHeadJsonLdScript(ACTIVE_VARIANT_JSONLD_ID, payload);
  }, [currentPrice, product, resolvedStockStatus, selectedVariation, structuredDataSeed]);

  function updateQuantity(nextValue) {
    const parsed = Number.parseInt(String(nextValue), 10);
    if (!Number.isFinite(parsed)) {
      setQuantity(1);
      return;
    }
    setQuantity(Math.max(1, Math.min(parsed, maxAllowedQuantity)));
  }

  function buildSelectedVariationPayload() {
    if (!selectedVariation) {
      return undefined;
    }

    const options = Array.isArray(selectedVariation.options)
      ? selectedVariation.options
          .map((item) => ({
            code: normalizeCanonicalAttributeCode(item?.code),
            name: normalizeWhitespace(item?.name) || normalizeCanonicalAttributeCode(item?.code),
            value: normalizeWhitespace(item?.value),
          }))
          .filter((item) => item.code && item.value)
      : [];

    const payload = {
      sku: selectedVariation.sku || "",
      ram: selectedVariation.ram || "",
      storage: selectedVariation.storage || "",
      combinationKey: selectedVariation.combinationKey || "",
      options,
    };

    if (
      !payload.sku &&
      !payload.ram &&
      !payload.storage &&
      !payload.combinationKey &&
      payload.options.length === 0
    ) {
      return undefined;
    }

    return payload;
  }

  function addToCart({ redirectToCheckout = false } = {}) {
    setFeedback("");

    if (!canAddToCart) {
      setFeedbackTone("error");
      setFeedback("This product is currently out of stock.");
      return false;
    }

    const result = addItemToCart({
      productId: String(product._id),
      slug: product?.slug || "",
      title: product?.title || "",
      image: selectedImage,
      brand: product?.brand || "",
      quantity,
      price: currentPrice,
      comparePrice: currentComparePrice,
      selectedVariation: buildSelectedVariationPayload(),
    });

    if (!result.success) {
      setFeedbackTone("error");
      setFeedback(result.error || "Failed to add item to cart.");
      return false;
    }

    if (typeof window.dataLayer !== "undefined") {
      window.dataLayer.push({
        event: "add_to_cart",
        value: Number(currentPrice) || 0,
        currency: "INR",
        items: [{ item_name: product?.title || "", item_id: String(product?._id || "") }],
      });
    }

    if (redirectToCheckout) {
      router.push("/checkout");
    } else {
      setFeedbackTone("success");
      setFeedback("Added to cart successfully.");
    }
    return true;
  }

  function buyNow() {
    addToCart({ redirectToCheckout: true });
  }

  function scrollToReviews() {
    if (typeof document === "undefined") {
      return;
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("laptopex:load-product-reviews"));
    }
    const section = document.getElementById("product-reviews");
    if (!section) {
      return;
    }
    section.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const breadcrumbCategoryItems = useMemo(() => {
    const dynamicItems = Array.isArray(product?.breadcrumbCategories)
      ? product.breadcrumbCategories
          .map((item) => {
            const name = normalizeWhitespace(item?.name);
            const slug = normalizeWhitespace(item?.slug);
            const type = normalizeWhitespace(item?.type).toLowerCase();
            if (!name || !slug) {
              return null;
            }
            const isBaseCategory =
              type === "base_category" ||
              slug.toLowerCase() === "refurbished-laptops" ||
              name.toLowerCase() === "refurbished laptops";
            return {
              name,
              href: isBaseCategory ? "/store" : `/${slug.replace(/^\/+/, "")}`,
            };
          })
          .filter(Boolean)
      : [];

    if (dynamicItems.length > 0) {
      return dynamicItems;
    }

    const fallbackName = normalizeWhitespace(product?.category?.name);
    const fallbackSlug = normalizeWhitespace(product?.category?.slug);
    if (fallbackName && fallbackSlug) {
      return [{ name: fallbackName, href: `/${fallbackSlug.replace(/^\/+/, "")}` }];
    }

    return [];
  }, [product]);

  return (
    <main className="product-page-typography mx-auto max-w-[1200px] px-3 pb-14 pt-[74px] sm:px-4 md:pt-[78px]">
      <nav aria-label="Breadcrumb" className="product-page-breadcrumb mb-5 md:mb-6">
        <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#6B7280] md:text-xs">
          <li>
            <Link href="/" className="font-medium text-[#6B7280] hover:text-[#0B3C5D] hover:underline">
              Home
            </Link>
          </li>
          {breadcrumbCategoryItems.map((item, index) => (
            <Fragment key={`crumb-${item.name}-${index}`}>
              <li className="text-slate-400">
                &gt;
              </li>
              <li>
                <Link
                  href={item.href}
                  className="font-medium text-[#6B7280] hover:text-[#0B3C5D] hover:underline"
                >
                  {item.name}
                </Link>
              </li>
            </Fragment>
          ))}
          <li className="text-slate-400">&gt;</li>
          <li className="max-w-[60ch] truncate font-medium text-slate-700">{product?.title}</li>
        </ol>
      </nav>
      <section className="rounded-xl border border-slate-200 bg-white shadow-sm md:rounded-2xl">
        <div className="grid items-start gap-5 p-3 sm:p-4 md:gap-8 md:p-8 lg:grid-cols-[1fr_1fr]">
          <div
            ref={stickyGalleryColumnRef}
            className="hide-scrollbar lg:sticky lg:top-[96px] lg:max-h-[calc(100vh-112px)] lg:overflow-y-auto lg:pr-1"
          >
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 md:rounded-2xl">
              {selectedImage ? (
                <div className="group relative">
                  <button
                    type="button"
                    onClick={() => openImageLightbox(selectedImageIndex)}
                    className="block w-full text-left"
                    aria-label="Open product image gallery"
                  >
                    <Image
                      src={selectedImage}
                      alt={selectedImageAlt}
                      width={860}
                      height={860}
                      sizes="(max-width: 1023px) calc(100vw - 48px), 520px"
                      priority
                      unoptimized={selectedImageUnoptimized}
                      className="h-[312px] w-full object-contain p-3 transition duration-200 group-hover:scale-[1.02] sm:h-[340px] sm:p-3 md:h-[430px]"
                    />
                  </button>
                  <div className="pointer-events-none absolute bottom-3 left-3 right-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={openVideoCallModal}
                      className="pointer-events-auto inline-flex min-h-9 items-center justify-center gap-1 rounded-full bg-[#ead585] px-2.5 py-2 text-[11px] font-semibold text-slate-900 shadow-lg transition hover:bg-[#dfc86d] sm:text-xs"
                    >
                      <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5 shrink-0">
                        <path d="M2.5 5.75A2.25 2.25 0 0 1 4.75 3.5h6.5A2.25 2.25 0 0 1 13.5 5.75v.55l2.97-1.91A1.25 1.25 0 0 1 18.5 5.44v9.12a1.25 1.25 0 0 1-2.03 1.05l-2.97-1.91v.55a2.25 2.25 0 0 1-2.25 2.25h-6.5A2.25 2.25 0 0 1 2.5 14.25v-8.5Z" />
                      </svg>
                      <span className="truncate">Schedule Video Call</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openImageLightbox(selectedImageIndex)}
                      className="pointer-events-auto inline-flex min-h-9 items-center justify-center gap-1 rounded-full bg-slate-950/70 px-2.5 py-2 text-[11px] font-semibold text-white shadow-lg backdrop-blur transition hover:bg-slate-950/85 sm:text-xs"
                    >
                      <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5 shrink-0">
                        <path d="M8.5 3a.75.75 0 0 1 0 1.5H5.56l3.72 3.72a.75.75 0 0 1-1.06 1.06L4.5 5.56V8.5a.75.75 0 0 1-1.5 0v-4A1.5 1.5 0 0 1 4.5 3h4Zm3 0h4A1.5 1.5 0 0 1 17 4.5v4a.75.75 0 0 1-1.5 0V5.56l-3.72 3.72a.75.75 0 0 1-1.06-1.06l3.72-3.72H11.5a.75.75 0 0 1 0-1.5ZM8.22 10.72a.75.75 0 0 1 1.06 1.06L5.56 15.5H8.5a.75.75 0 0 1 0 1.5h-4A1.5 1.5 0 0 1 3 15.5v-4a.75.75 0 0 1 1.5 0v2.94l3.72-3.72Zm3.56 0 3.72 3.72V11.5a.75.75 0 0 1 1.5 0v4a1.5 1.5 0 0 1-1.5 1.5h-4a.75.75 0 0 1 0-1.5h2.94l-3.72-3.72a.75.75 0 1 1 1.06-1.06Z" />
                      </svg>
                      <span className="truncate">Tap to enlarge</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="h-[312px] bg-slate-100 sm:h-[340px] md:h-[430px]" />
              )}
            </div>

            {images.length > 1 ? (
              <div ref={thumbnailStripRef} className="mt-2 flex gap-2 overflow-x-auto pb-1 sm:mt-3">
                {images.map((image, index) => (
                  <button
                    type="button"
                    key={`${image}-${index}`}
                    onClick={() => setSelectedImageIndex(index)}
                    className={`h-[62px] w-[62px] shrink-0 overflow-hidden rounded-lg border transition sm:h-20 sm:w-20 ${
                      selectedImageIndex === index
                        ? "border-[#0B3C5D] ring-2 ring-[#0B3C5D]/20"
                        : "border-slate-200 hover:border-slate-400"
                    }`}
                  >
                    <Image
                      src={image}
                      alt={imageItems[index]?.alt || `${product?.title || "Product"} ${index + 1}`}
                      width={96}
                      height={96}
                      sizes="80px"
                      unoptimized={!canUseNextImageOptimization(image)}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex flex-col gap-4 self-start sm:gap-5">
            {showEditProduct && product?._id ? (
              <div className="flex items-center">
                <Link
                  href={`/admin/products/${String(product._id)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center rounded-md border border-[#ead585] bg-[#ead585] px-3 py-1.5 text-xs font-semibold text-slate-900 transition hover:bg-[#dbc56f]"
                >
                  Edit Product
                </Link>
              </div>
            ) : null}
            <h1 className="text-2xl font-extrabold leading-tight text-slate-900 sm:text-3xl md:text-4xl">
              {product?.title}
            </h1>

            {productTagItems.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {productTagItems.map((item) => (
                  <Link
                    key={`product-tag-${item.slug}`}
                    href={`/product-tag/${item.slug}`}
                    className="rounded-full border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                  >
                    #{item.name}
                  </Link>
                ))}
              </div>
            ) : null}

            <div className="flex flex-wrap items-end gap-3">
              <p className="product-price-amount text-[36px] leading-none font-extrabold text-[#0B3C5D] sm:text-4xl">
                {formatCurrency(currentPrice)}
              </p>
              {currentComparePrice > currentPrice ? (
                <p className="product-price-compare text-lg text-slate-400 line-through sm:text-xl">
                  {formatCurrency(currentComparePrice)}
                </p>
              ) : null}
            </div>
            {resolvedPriceSeoDescription ? (
              <p className="text-[15px] leading-7 text-slate-600 whitespace-pre-line md:text-sm md:leading-6">
                {resolvedPriceSeoDescription}
              </p>
            ) : null}

            <p className={`text-sm font-semibold ${stockState.className}`}>{stockState.label}</p>
            {reviewSummary.totalReviews > 0 ? (
              <div className="flex items-center gap-2">
                <p className="text-sm font-semibold text-slate-800">? {reviewSummary.label}</p>
                <button
                  type="button"
                  onClick={scrollToReviews}
                  className="text-xs font-medium text-[#0B3C5D] underline-offset-2 transition hover:underline"
                >
                  See all reviews
                </button>
              </div>
            ) : null}

            {resolvedUspData || resolvedOtherProductLinkData || resolvedAboutProductData ? (
              <section className="space-y-3">
                {resolvedUspData?.services?.length > 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
                    <h2 className="text-base font-semibold text-slate-900">{resolvedUspData.title}</h2>
                    <ul className="mt-3 grid gap-2 text-sm text-slate-700">
                      {resolvedUspData.services.map((item, index) => (
                        <li
                          key={`trust-${index}`}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-medium"
                        >
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {resolvedOtherProductLinkData?.links?.length > 0 ? (
                  <div className="rounded-xl border border-[#0B3C5D]/20 bg-[#0B3C5D]/5 p-3 sm:p-4">
                    <h2 className="text-sm font-semibold uppercase tracking-wide text-[#0B3C5D]">
                      {resolvedOtherProductLinkData.title}
                    </h2>
                    <div className="mt-2 space-y-2">
                      {resolvedOtherProductLinkData.links.map((item, index) =>
                        isExternalHref(item.href) ? (
                          <a
                            key={`option-${index}`}
                            href={item.href}
                            target="_blank"
                            rel="noreferrer"
                            className="block rounded-lg border border-[#ead585] bg-white px-3 py-2 text-sm font-semibold text-slate-900 transition hover:bg-[#ead585] hover:text-slate-900"
                          >
                            {item.label}
                          </a>
                        ) : (
                          <Link
                            key={`option-${index}`}
                            href={item.href}
                            className="block rounded-lg border border-[#ead585] bg-white px-3 py-2 text-sm font-semibold text-slate-900 transition hover:bg-[#ead585] hover:text-slate-900"
                          >
                            {item.label}
                          </Link>
                        ),
                      )}
                    </div>
                  </div>
                ) : null}

                {resolvedAboutProductData ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
                    <h2 className="text-base font-semibold text-slate-900">{resolvedAboutProductData.title}</h2>
                    {resolvedAboutProductData.specs.length > 0 ? (
                      <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                        {resolvedAboutProductData.specs.map((item, index) => (
                          <div key={`about-spec-${index}`} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</dt>
                            <dd className="mt-1 text-sm font-medium text-slate-800">{item.value}</dd>
                          </div>
                        ))}
                      </dl>
                    ) : null}
                    {resolvedAboutProductData.paragraphs.length > 0 ? (
                      <div className="mt-3 space-y-2 text-[15px] leading-7 text-slate-700 md:text-sm md:leading-6">
                        {resolvedAboutProductData.paragraphs.map((line, index) => (
                          <p key={`about-line-${index}`}>{line}</p>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </section>
            ) : null}

            {variations.length > 0 ? (
              <section className="rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-700">
                  Select Configuration
                </h2>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {variations.map((variation, index) => {
                    const checked = selectedVariationIndex === index;
                    const optionStock = getStockState(variation.stockStatus);
                    return (
                      <label
                        key={variation.key}
                        className={`relative cursor-pointer rounded-lg border bg-white p-3 transition ${
                          checked
                            ? "border-[#0B3C5D] ring-2 ring-[#0B3C5D]/20"
                            : "border-slate-200 hover:border-slate-400"
                        } ${variation.stockStatus === "out_of_stock" ? "cursor-not-allowed opacity-55" : ""}`}
                      >
                        <input
                          type="radio"
                          name="variation"
                          className="sr-only"
                          value={variation.key}
                          checked={checked}
                          disabled={variation.stockStatus === "out_of_stock"}
                          onChange={() => setSelectedVariationIndex(index)}
                        />
                        <p className="text-sm font-semibold text-slate-900">{variation.label}</p>
                        <p className="product-variation-price mt-1 text-sm font-bold text-[#0B3C5D]">
                          {formatCurrency(variation.price)}
                        </p>
                        <p className={`mt-1 text-xs font-semibold ${optionStock.className}`}>{optionStock.label}</p>
                      </label>
                    );
                  })}
                </div>
              </section>
            ) : null}
            <section className="flex flex-wrap items-stretch gap-3">
              <div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-300">
                <label htmlFor="product-quantity" className="sr-only">
                  Quantity
                </label>
                <button
                  type="button"
                  onClick={() => updateQuantity(quantity - 1)}
                  className="h-10 w-10 text-lg font-semibold text-slate-700 hover:bg-slate-100"
                  aria-label="Decrease quantity"
                >
                  -
                </button>
                <input
                  id="product-quantity"
                  type="number"
                  min="1"
                  max={maxAllowedQuantity}
                  value={quantity}
                  aria-label="Quantity"
                  onChange={(event) => updateQuantity(event.target.value)}
                  className="h-10 w-16 border-x border-slate-300 text-center text-sm font-semibold text-slate-900 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => updateQuantity(quantity + 1)}
                  className="h-10 w-10 text-lg font-semibold text-slate-700 hover:bg-slate-100"
                  aria-label="Increase quantity"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                onClick={() => addToCart({ redirectToCheckout: true })}
                disabled={!canAddToCart}
                data-track-event="add_to_cart"
                className="inline-flex w-full justify-center rounded-lg bg-[#ead585] px-5 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-[#dbc56f] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                Add To Cart
              </button>
              <button
                type="button"
                onClick={buyNow}
                disabled={!canAddToCart}
                data-track-event="buy_now"
                className="inline-flex w-full justify-center rounded-lg border border-[#ead585] bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-[#ead585] hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                Buy Now
              </button>
            </section>

            {feedback ? (
              <p
                className={`rounded-lg px-3 py-2 text-sm ${
                  feedbackTone === "success"
                    ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border border-rose-200 bg-rose-50 text-rose-700"
                }`}
              >
                {feedback}
              </p>
            ) : null}

            {selectedVariation ? (
              <p className="text-xs text-slate-500">{getVariationBadgeText(selectedVariation)}</p>
            ) : null}
          </div>
        </div>
      </section>

      {resolvedProductHighlightsData?.cards?.length > 0 ? (
        <section className="mt-8 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7 md:rounded-2xl md:p-9">
          <h2 className="text-xl font-semibold text-slate-900 sm:text-2xl">
            {resolvedProductHighlightsData.title}
          </h2>
          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {resolvedProductHighlightsData.cards.map((item, index) => (
              <article
                key={`${item.title}-${index}`}
                className="rounded-2xl border border-slate-200 bg-gradient-to-b from-slate-50 to-white p-5 text-center shadow-[0_10px_24px_rgba(15,23,42,0.06)]"
              >
                {item.image ? (
                  <div className="mx-auto inline-flex rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <Image
                      src={item.image}
                      alt={item.title}
                      width={168}
                      height={168}
                      sizes="210px"
                      unoptimized={!canUseNextImageOptimization(item.image)}
                      className="h-[196px] w-[196px] max-w-full object-contain sm:h-[210px] sm:w-[210px]"
                    />
                  </div>
                ) : null}
                <h3 className="mt-4 text-[18px] font-bold leading-tight text-slate-900 sm:text-[20px]">
                  {item.title}
                </h3>
                {item.description ? (
                  <p className="mt-2 text-[13px] leading-5 text-slate-600 sm:text-sm">
                    {item.description}
                  </p>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {resolvedDetailedDescriptionData ? (
        <section className="mt-8 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 md:rounded-2xl md:p-8">
          <h2 className="text-xl font-semibold text-slate-900 sm:text-2xl">
            {resolvedDetailedDescriptionData.title}
          </h2>

          {resolvedDetailedDescriptionData.introTitle || resolvedDetailedDescriptionData.introDescription ? (
            <article className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
              {resolvedDetailedDescriptionData.introTitle ? (
                <h3 className="text-[18px] font-semibold leading-7 text-slate-900 sm:text-lg sm:leading-7">
                  {resolvedDetailedDescriptionData.introTitle}
                </h3>
              ) : null}
              {resolvedDetailedDescriptionData.introDescription ? (
                <p className="mt-3 text-[16px] leading-8 text-slate-700 sm:text-[15px] sm:leading-7">
                  {resolvedDetailedDescriptionData.introDescription}
                </p>
              ) : null}
            </article>
          ) : null}

          {resolvedDetailedDescriptionData.boxes.length > 0 ? (
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {resolvedDetailedDescriptionData.boxes.map((box, index) => (
                <article
                  key={`${box.label || "detailed-box"}-${index}`}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5"
                >
                  {box.label ? (
                    <h3 className="text-lg font-semibold text-slate-900">{box.label}</h3>
                  ) : null}
                  {box.fields.length > 0 ? (
                    <div className={`mt-3 grid gap-3 ${box.fields.length > 1 ? "sm:grid-cols-2" : ""}`}>
                      {box.fields.map((field, fieldIndex) => (
                        <div
                          key={`${field.title || "field"}-${fieldIndex}`}
                          className="rounded-lg border border-slate-200 bg-white p-3"
                        >
                          {field.title ? (
                            <h4 className="text-[13px] font-semibold uppercase tracking-wide leading-5 text-slate-500 sm:text-xs">
                              {field.title}
                            </h4>
                          ) : null}
                          {field.value ? (
                            <p className={`text-[16px] leading-8 text-slate-700 sm:text-sm sm:leading-6 ${field.title ? "mt-1" : ""}`}>
                              {field.value}
                            </p>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {resolvedAttributeSectionData ? (
        <section className="mt-8 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 md:rounded-2xl md:p-8">
          <h2 className="text-xl font-semibold text-slate-900 sm:text-2xl">
            {resolvedAttributeSectionData.title}
          </h2>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {resolvedAttributeSectionData.core.length > 0 ? (
              <article className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
                <h3 className="text-base font-semibold text-slate-900">Core Configuration</h3>
                <dl className="mt-3 grid gap-3">
                  {resolvedAttributeSectionData.core.map((item) => (
                    <div
                      key={`core-attr-${item.code}`}
                      className="grid grid-cols-[minmax(120px,1fr)_2fr] items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2"
                    >
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {item.name}
                      </dt>
                      <dd className="text-sm font-medium text-slate-800">{item.value}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            ) : null}

            {resolvedAttributeSectionData.technical.length > 0 ? (
              <article className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
                <h3 className="text-base font-semibold text-slate-900">Technical Specifications</h3>
                <dl className="mt-3 grid gap-3">
                  {resolvedAttributeSectionData.technical.map((item) => (
                    <div
                      key={`tech-attr-${item.code}`}
                      className="grid grid-cols-[minmax(120px,1fr)_2fr] items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2"
                    >
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {item.name}
                      </dt>
                      <dd className="text-sm font-medium text-slate-800">{item.value}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            ) : null}
          </div>
        </section>
      ) : null}

      <LazyProductReviewsSection
        productId={String(product?._id || "")}
        productTitle={product?.title || "Product"}
        initialSummary={product?.reviewSummary}
      />

      <ProductImageLightbox
        open={isImageLightboxOpen}
        images={images}
        imageItems={imageItems}
        selectedIndex={selectedImageIndex}
        productTitle={product?.title || "Product Images"}
        onClose={closeImageLightbox}
        onPrevious={showPreviousImage}
        onNext={showNextImage}
        onSelect={setSelectedImageIndex}
      />
      {isVideoCallModalOpen ? (
        <ProductVideoCallModal
          open
          onClose={() => setIsVideoCallModalOpen(false)}
          productTitle={product?.title || ""}
        />
      ) : null}

      {relatedProducts.length > 0 ? (
        <section className="mt-10">
          <h2 className="text-xl font-semibold text-slate-900 sm:text-2xl">Related Products</h2>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {relatedProducts.map((item) => {
              const relatedImage = item.images?.[0] || "";
              return (
                <Link
                  key={item._id}
                  href={`/product/${item.slug}`}
                  className="group rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="overflow-hidden rounded-lg bg-slate-50">
                    {relatedImage ? (
                      <Image
                        src={relatedImage}
                        alt={item.title}
                        width={420}
                        height={240}
                        sizes="(max-width: 640px) calc(100vw - 48px), (max-width: 1024px) 50vw, 260px"
                        unoptimized={!canUseNextImageOptimization(relatedImage)}
                        className="h-56 w-full object-contain p-2 transition duration-300 group-hover:scale-105 sm:h-40 sm:p-0 sm:object-cover"
                      />
                    ) : (
                      <div className="h-56 bg-slate-100 sm:h-40" />
                    )}
                  </div>
                  <h3 className="mt-3 line-clamp-2 text-sm font-semibold text-slate-900">{item.title}</h3>
                  <p className="product-related-price mt-2 text-sm font-bold text-[#0B3C5D]">
                    {formatCurrency(item.basePrice)}
                  </p>
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}
    </main>
  );
}
