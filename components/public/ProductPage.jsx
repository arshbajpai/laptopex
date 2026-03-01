"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import sanitizeHtml from "@/utils/sanitizeHtml";
import { addItemToCart } from "@/utils/cartClient";
import { resolveImageAssetUrl } from "@/utils/assetUrl";

const PRODUCT_BADGE_IMAGE_BY_FILE = {
  "1-year-warranty.webp": "/images/product-badges/1-year-warranty.webp",
  "3-year-warranty.webp": "/images/product-badges/3-year-warranty.webp",
  "20-days-return-replacement.webp": "/images/product-badges/20-days-return-replacement.webp",
  "imported-commercial-laptop.webp": "/images/product-badges/imported-commercial-laptop.webp",
};

function decodeHtmlEntities(value) {
  if (typeof value !== "string" || !value) {
    return "";
  }

  return value
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&nbsp;/gi, " ");
}

function normalizeWhitespace(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim();
}

function stripHtmlTags(value) {
  return normalizeWhitespace(decodeHtmlEntities(String(value || "").replace(/<[^>]*>/g, " ")));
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

function cleanImportedHtml(rawHtml) {
  const decoded = decodeHtmlEntities(rawHtml || "");
  const sanitized = sanitizeHtml(decoded);

  return sanitized
    .replace(/\s(?:style|class|id|width|height|loading|decoding)=(".*?"|'.*?')/gi, "")
    .replace(/\sdata-[\w-]+=(".*?"|'.*?')/gi, "")
    .replace(/href=(["'])(.*?)\1/gi, (_, quote, href) => `href=${quote}${normalizeProductLink(href)}${quote}`)
    .replace(/src=(["'])(.*?)\1/gi, (_, quote, src) => `src=${quote}${resolveImportedAssetUrl(src)}${quote}`);
}
function htmlToLines(rawHtml) {
  const normalized = String(rawHtml || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h1|h2|h3|h4|h5|h6|tr|section|article)>/gi, "\n")
    .replace(/<(ul|ol)[^>]*>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<hr[^>]*>/gi, "\n")
    .replace(/<[^>]*>/g, " ");

  return decodeHtmlEntities(normalized)
    .split(/\n+/)
    .map((line) => normalizeWhitespace(line))
    .filter(Boolean);
}

function extractAnchors(rawHtml) {
  const anchors = [];
  const source = rawHtml || "";
  const regex = /<a[^>]*href=(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi;
  let match = regex.exec(source);

  while (match) {
    const href = normalizeProductLink(match[2]);
    const label = stripHtmlTags(match[3]);
    if (href && label) {
      anchors.push({ href, label });
    }
    match = regex.exec(source);
  }

  return anchors;
}

function parseKeyValueLine(line) {
  const normalizedLine = normalizeWhitespace(line).replace(/^-+\s*/, "");
  const colonMatch = normalizedLine.match(/^([A-Za-z0-9()/%+.\-\s]{2,48}):\s*(.+)$/);
  if (!colonMatch) {
    return null;
  }

  const label = normalizeWhitespace(colonMatch[1]);
  const value = normalizeWhitespace(colonMatch[2]);
  if (!label || !value) {
    return null;
  }

  return { label, value };
}

function isSpecificationsTitle(value) {
  const normalized = normalizeWhitespace(value)
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, "");
  if (!normalized) {
    return false;
  }
  return normalized === "specifications" || normalized.startsWith("specifications ");
}

function trimLinesAtSpecifications(lines) {
  const index = lines.findIndex((line) => isSpecificationsTitle(line));
  if (index === -1) {
    return lines;
  }
  return lines.slice(0, index);
}

function removeSpecificationsHtmlSections(rawHtml) {
  if (!rawHtml) {
    return "";
  }

  return String(rawHtml)
    .replace(
      /<h[1-6][^>]*>\s*specifications?\s*<\/h[1-6]>\s*[\s\S]*?(?=<h[1-6][^>]*>|$)/gi,
      "",
    )
    .replace(/<p[^>]*>\s*<strong[^>]*>\s*specifications?\s*<\/strong>\s*<\/p>/gi, "");
}

function parseShortDescription(rawHtml) {
  if (!rawHtml) {
    return null;
  }

  const lines = htmlToLines(rawHtml);
  if (!lines.length) {
    return null;
  }

  const lowerLines = lines.map((line) => line.toLowerCase());
  const trustTitleIndex = lowerLines.findIndex((line) => line.includes("reliable services"));
  const exploreTitleIndex = lowerLines.findIndex((line) => line.includes("explore the other price options"));
  const aboutTitleIndex = lowerLines.findIndex((line) => line.includes("about this item"));

  const trustEnd = [exploreTitleIndex, aboutTitleIndex].filter((index) => index >= 0);
  const trustItems =
    trustTitleIndex >= 0
      ? lines
          .slice(trustTitleIndex + 1, trustEnd.length ? Math.min(...trustEnd) : lines.length)
          .filter((line) => !line.toLowerCase().includes("explore the other price options"))
      : [];

  const linkCandidates = extractAnchors(rawHtml).filter((item) =>
    /warranty|price|second hand|refurbished|laptop|rs|inr|\u20b9/i.test(item.label),
  );

  const aboutLines =
    aboutTitleIndex >= 0
      ? lines.slice(aboutTitleIndex + 1).filter((line) => !line.toLowerCase().includes("select configuration"))
      : [];

  const aboutSpecs = [];
  const aboutParagraphs = [];
  for (const line of aboutLines) {
    const keyValue = parseKeyValueLine(line);
    if (keyValue) {
      aboutSpecs.push(keyValue);
    } else {
      aboutParagraphs.push(line.replace(/^-+\s*/, ""));
    }
  }

  const hasData = trustItems.length || linkCandidates.length || aboutSpecs.length || aboutParagraphs.length;
  if (!hasData) {
    return null;
  }

  return {
    trustTitle: trustTitleIndex >= 0 ? lines[trustTitleIndex] : "Reliable Services, Satisfaction Guaranteed!",
    trustItems,
    optionsTitle: exploreTitleIndex >= 0 ? lines[exploreTitleIndex] : "Explore the other price options",
    optionLinks: linkCandidates,
    aboutTitle: aboutTitleIndex >= 0 ? lines[aboutTitleIndex] : "About This Item",
    aboutSpecs,
    aboutParagraphs,
  };
}

function extractFeatureCards(rawHtml) {
  const cards = [];
  const source = rawHtml || "";
  const imageRegex = /<img[^>]*src=(["'])(.*?)\1[^>]*>/gi;
  let imageMatch = imageRegex.exec(source);

  while (imageMatch) {
    const imageTag = imageMatch[0];
    const src = resolveImportedAssetUrl(imageMatch[2] || "");
    const altMatch = imageTag.match(/alt=(["'])(.*?)\1/i);
    const altText = altMatch ? stripHtmlTags(altMatch[2]) : "";

    const snippet = source.slice(imageMatch.index, imageMatch.index + 350);
    const strongMatch = snippet.match(/<strong[^>]*>([\s\S]*?)<\/strong>/i);
    const title = stripHtmlTags(strongMatch?.[1] || altText || "");

    if (title && /warranty|imported|return|replacement|business/i.test(title)) {
      cards.push({
        title,
        image: src,
        description: altText && altText.toLowerCase() !== title.toLowerCase() ? altText : "",
      });
    }

    imageMatch = imageRegex.exec(source);
  }

  const unique = [];
  const seenTitles = new Set();
  for (const item of cards) {
    const key = item.title.toLowerCase();
    if (seenTitles.has(key)) {
      continue;
    }
    seenTitles.add(key);
    unique.push(item);
  }

  return unique.slice(0, 3);
}
function mapSectionLines(lines) {
  const paragraphs = [];
  const bullets = [];
  const specs = [];

  for (const rawLine of lines) {
    const line = normalizeWhitespace(rawLine);
    if (!line) {
      continue;
    }

    const normalizedLine = line.replace(/^-+\s*/, "");
    const parsedKeyValue = parseKeyValueLine(normalizedLine);
    if (parsedKeyValue && parsedKeyValue.label.split(" ").length <= 7) {
      specs.push(parsedKeyValue);
      continue;
    }

    if (/^-+\s/.test(line)) {
      bullets.push(normalizedLine);
      continue;
    }

    paragraphs.push(normalizedLine);
  }

  return { paragraphs, bullets, specs };
}

function parseDescription(rawHtml, featureCards) {
  if (!rawHtml) {
    return { sections: [], fallbackHtml: "" };
  }
  const htmlWithoutSpecs = removeSpecificationsHtmlSections(rawHtml);

  const headingRegex = /<h([2-6])[^>]*>([\s\S]*?)<\/h\1>/gi;
  const matches = [];
  let match = headingRegex.exec(htmlWithoutSpecs);
  while (match) {
    matches.push({
      index: match.index,
      end: match.index + match[0].length,
      title: stripHtmlTags(match[2]),
    });
    match = headingRegex.exec(htmlWithoutSpecs);
  }

  const sections = [];
  const ignoredTitles = new Set(featureCards.map((item) => item.title.toLowerCase()));

  if (matches.length > 0) {
    const introLines = trimLinesAtSpecifications(
      htmlToLines(htmlWithoutSpecs.slice(0, matches[0].index)).filter(
        (line) => !ignoredTitles.has(line.toLowerCase()) && !isSpecificationsTitle(line),
      ),
    );
    if (introLines.length > 0) {
      sections.push({
        title: "Product Overview",
        ...mapSectionLines(introLines),
      });
    }

    for (let index = 0; index < matches.length; index += 1) {
      const current = matches[index];
      if (isSpecificationsTitle(current.title)) {
        continue;
      }
      const next = matches[index + 1];
      const bodyHtml = htmlWithoutSpecs.slice(current.end, next ? next.index : htmlWithoutSpecs.length);
      const lines = trimLinesAtSpecifications(
        htmlToLines(bodyHtml).filter(
          (line) => !ignoredTitles.has(line.toLowerCase()) && !isSpecificationsTitle(line),
        ),
      );

      if (!current.title && lines.length === 0) {
        continue;
      }

      sections.push({
        title: current.title || `Section ${index + 1}`,
        ...mapSectionLines(lines),
      });
    }
  } else {
    const lines = trimLinesAtSpecifications(
      htmlToLines(htmlWithoutSpecs).filter(
        (line) => !ignoredTitles.has(line.toLowerCase()) && !isSpecificationsTitle(line),
      ),
    );
    if (lines.length > 0) {
      sections.push({
        title: "Product Details",
        ...mapSectionLines(lines),
      });
    }
  }

  return { sections, fallbackHtml: htmlWithoutSpecs };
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
  const ram = typeof variation?.ram === "string" ? variation.ram.trim() : "";
  const storage = typeof variation?.storage === "string" ? variation.storage.trim() : "";
  const sku = typeof variation?.sku === "string" ? variation.sku.trim() : "";
  const price = Number(variation?.price) || 0;
  const comparePrice = Number(variation?.comparePrice) || 0;
  const stock = Math.max(0, Number(variation?.stock) || 0);

  const labelParts = [ram, storage].filter(Boolean);
  const label = labelParts.length > 0 ? labelParts.join(" / ") : sku || `Variant ${index + 1}`;

  return {
    key: `${sku || "variant"}-${index}`,
    ram,
    storage,
    sku,
    price,
    comparePrice,
    stock,
    label,
  };
}

function getVariationBadgeText(variation) {
  if (!variation) {
    return "";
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

function getStockState(stock) {
  if (stock > 5) {
    return { label: "In Stock", className: "text-emerald-700" };
  }
  if (stock > 0) {
    return { label: `Only ${stock} left`, className: "text-amber-700" };
  }
  return { label: "Out of Stock", className: "text-rose-700" };
}

export default function ProductPage({ product, relatedProducts = [] }) {
  const router = useRouter();

  const images = useMemo(
    () =>
      Array.isArray(product?.images)
        ? product.images.filter((item) => typeof item === "string" && item.trim())
        : [],
    [product?.images],
  );
  const cleanedDescriptionHtml = useMemo(
    () => cleanImportedHtml(product?.description || ""),
    [product?.description],
  );
  const cleanedShortDescriptionHtml = useMemo(
    () => cleanImportedHtml(product?.shortDescription || ""),
    [product?.shortDescription],
  );
  const parsedShortDescription = useMemo(
    () => parseShortDescription(cleanedShortDescriptionHtml),
    [cleanedShortDescriptionHtml],
  );
  const featureCards = useMemo(
    () => extractFeatureCards(cleanedDescriptionHtml),
    [cleanedDescriptionHtml],
  );
  const parsedDescription = useMemo(
    () => parseDescription(cleanedDescriptionHtml, featureCards),
    [cleanedDescriptionHtml, featureCards],
  );
  const variations = useMemo(() => {
    if (!Array.isArray(product?.variations)) {
      return [];
    }
    return product.variations.map((item, index) => normalizeVariation(item, index));
  }, [product?.variations]);

  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [selectedVariationIndex, setSelectedVariationIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [feedback, setFeedback] = useState("");
  const [feedbackTone, setFeedbackTone] = useState("neutral");
  const stickyGalleryColumnRef = useRef(null);
  const thumbnailStripRef = useRef(null);

  useEffect(() => {
    setSelectedImageIndex(0);
  }, [product?._id]);

  useEffect(() => {
    if (variations.length === 0) {
      setSelectedVariationIndex(0);
      return;
    }

    const firstAvailable = variations.findIndex((item) => item.stock > 0);
    setSelectedVariationIndex(firstAvailable >= 0 ? firstAvailable : 0);
  }, [variations]);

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
  const selectedImage = images[selectedImageIndex] || images[0] || "";

  const currentPrice = selectedVariation ? selectedVariation.price : Number(product?.basePrice) || 0;
  const currentComparePrice = selectedVariation
    ? selectedVariation.comparePrice
    : Number(product?.comparePrice) || 0;
  const availableStock = selectedVariation
    ? selectedVariation.stock
    : Math.max(0, Number(product?.stock) || 0);

  const stockState = getStockState(availableStock);
  const canAddToCart = Boolean(product?._id) && availableStock > 0;
  const maxAllowedQuantity = availableStock > 0 ? availableStock : 1;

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

    const payload = {
      sku: selectedVariation.sku || "",
      ram: selectedVariation.ram || "",
      storage: selectedVariation.storage || "",
    };

    if (!payload.sku && !payload.ram && !payload.storage) {
      return undefined;
    }

    return payload;
  }

  function addToCart() {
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
      maxStock: availableStock,
      selectedVariation: buildSelectedVariationPayload(),
    });

    if (!result.success) {
      setFeedbackTone("error");
      setFeedback(result.error || "Failed to add item to cart.");
      return false;
    }

    setFeedbackTone("success");
    setFeedback("Added to cart successfully.");
    return true;
  }

  function buyNow() {
    const ok = addToCart();
    if (!ok) {
      return;
    }
    router.push("/cart");
  }

  const categoryLabel = product?.category?.name || "Store";
  const categoryHref = product?.category?.slug ? `/${product.category.slug}` : "/store";

  return (
    <main className="mx-auto max-w-[1200px] px-3 pb-14 pt-[74px] sm:px-4 md:pt-[78px]">
      <nav aria-label="Breadcrumb" className="mb-5 md:mb-6">
        <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#6B7280] md:text-xs">
          <li>
            <Link href="/" className="font-medium text-[#6B7280] hover:text-[#0B3C5D] hover:underline">
              Home
            </Link>
          </li>
          <li className="text-slate-400">&gt;</li>
          <li>
            <Link
              href={categoryHref}
              className="font-medium text-[#6B7280] hover:text-[#0B3C5D] hover:underline"
            >
              {categoryLabel}
            </Link>
          </li>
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
                <img
                  src={selectedImage}
                  alt={product?.title || "Product image"}
                  className="h-[240px] w-full object-contain p-2 sm:h-[300px] sm:p-3 md:h-[430px]"
                />
              ) : (
                <div className="h-[240px] bg-slate-100 sm:h-[300px] md:h-[430px]" />
              )}
            </div>

            {images.length > 1 ? (
              <div ref={thumbnailStripRef} className="mt-2 flex gap-2 overflow-x-auto pb-1 sm:mt-3">
                {images.map((image, index) => (
                  <button
                    type="button"
                    key={`${image}-${index}`}
                    onClick={() => setSelectedImageIndex(index)}
                    className={`h-14 w-14 shrink-0 overflow-hidden rounded-lg border transition sm:h-20 sm:w-20 ${
                      selectedImageIndex === index
                        ? "border-[#0B3C5D] ring-2 ring-[#0B3C5D]/20"
                        : "border-slate-200 hover:border-slate-400"
                    }`}
                  >
                    <img src={image} alt={`${product?.title || "Product"} ${index + 1}`} className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex flex-col gap-4 self-start sm:gap-5">
            <h1 className="text-2xl font-extrabold leading-tight text-slate-900 sm:text-3xl md:text-4xl">
              {product?.title}
            </h1>

            <div className="flex flex-wrap items-end gap-3">
              <p className="text-2xl font-extrabold text-[#0B3C5D] sm:text-3xl">{formatCurrency(currentPrice)}</p>
              {currentComparePrice > currentPrice ? (
                <p className="text-base text-slate-400 line-through sm:text-lg">{formatCurrency(currentComparePrice)}</p>
              ) : null}
            </div>

            <p className={`text-sm font-semibold ${stockState.className}`}>{stockState.label}</p>

            {parsedShortDescription ? (
              <section className="space-y-3">
                {parsedShortDescription.trustItems.length > 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
                    <h2 className="text-base font-semibold text-slate-900">{parsedShortDescription.trustTitle}</h2>
                    <ul className="mt-3 grid gap-2 text-sm text-slate-700">
                      {parsedShortDescription.trustItems.map((item, index) => (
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

                {parsedShortDescription.optionLinks.length > 0 ? (
                  <div className="rounded-xl border border-[#0B3C5D]/20 bg-[#0B3C5D]/5 p-3 sm:p-4">
                    <h2 className="text-sm font-semibold uppercase tracking-wide text-[#0B3C5D]">
                      {parsedShortDescription.optionsTitle}
                    </h2>
                    <div className="mt-2 space-y-2">
                      {parsedShortDescription.optionLinks.map((item, index) =>
                        isExternalHref(item.href) ? (
                          <a
                            key={`option-${index}`}
                            href={item.href}
                            target="_blank"
                            rel="noreferrer"
                            className="block rounded-lg border border-[#0B3C5D]/20 bg-white px-3 py-2 text-sm font-semibold text-[#0B3C5D] transition hover:bg-[#0B3C5D] hover:text-white"
                          >
                            {item.label}
                          </a>
                        ) : (
                          <Link
                            key={`option-${index}`}
                            href={item.href}
                            className="block rounded-lg border border-[#0B3C5D]/20 bg-white px-3 py-2 text-sm font-semibold text-[#0B3C5D] transition hover:bg-[#0B3C5D] hover:text-white"
                          >
                            {item.label}
                          </Link>
                        ),
                      )}
                    </div>
                  </div>
                ) : null}

                {parsedShortDescription.aboutSpecs.length > 0 || parsedShortDescription.aboutParagraphs.length > 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
                    <h2 className="text-base font-semibold text-slate-900">{parsedShortDescription.aboutTitle}</h2>
                    {parsedShortDescription.aboutSpecs.length > 0 ? (
                      <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                        {parsedShortDescription.aboutSpecs.map((item, index) => (
                          <div key={`about-spec-${index}`} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</dt>
                            <dd className="mt-1 text-sm font-medium text-slate-800">{item.value}</dd>
                          </div>
                        ))}
                      </dl>
                    ) : null}
                    {parsedShortDescription.aboutParagraphs.length > 0 ? (
                      <div className="mt-3 space-y-2 text-sm leading-6 text-slate-700">
                        {parsedShortDescription.aboutParagraphs.map((line, index) => (
                          <p key={`about-line-${index}`}>{line}</p>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </section>
            ) : cleanedShortDescriptionHtml ? (
              <div
                className="prose prose-slate max-w-none rounded-xl border border-slate-200 bg-slate-50 p-4 text-[15px]"
                dangerouslySetInnerHTML={{ __html: cleanedShortDescriptionHtml }}
              />
            ) : null}

            {variations.length > 0 ? (
              <section className="rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-700">
                  Select Configuration
                </h2>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {variations.map((variation, index) => {
                    const checked = selectedVariationIndex === index;
                    const optionStock = getStockState(variation.stock);
                    return (
                      <label
                        key={variation.key}
                        className={`relative cursor-pointer rounded-lg border bg-white p-3 transition ${
                          checked
                            ? "border-[#0B3C5D] ring-2 ring-[#0B3C5D]/20"
                            : "border-slate-200 hover:border-slate-400"
                        } ${variation.stock <= 0 ? "cursor-not-allowed opacity-55" : ""}`}
                      >
                        <input
                          type="radio"
                          name="variation"
                          className="sr-only"
                          value={variation.key}
                          checked={checked}
                          disabled={variation.stock <= 0}
                          onChange={() => setSelectedVariationIndex(index)}
                        />
                        <p className="text-sm font-semibold text-slate-900">{variation.label}</p>
                        <p className="mt-1 text-sm font-bold text-[#0B3C5D]">{formatCurrency(variation.price)}</p>
                        <p className={`mt-1 text-xs font-semibold ${optionStock.className}`}>{optionStock.label}</p>
                      </label>
                    );
                  })}
                </div>
              </section>
            ) : null}
            <section className="flex flex-wrap items-stretch gap-3">
              <div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-300">
                <button
                  type="button"
                  onClick={() => updateQuantity(quantity - 1)}
                  className="h-10 w-10 text-lg font-semibold text-slate-700 hover:bg-slate-100"
                  aria-label="Decrease quantity"
                >
                  -
                </button>
                <input
                  type="number"
                  min="1"
                  max={maxAllowedQuantity}
                  value={quantity}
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
                onClick={addToCart}
                disabled={!canAddToCart}
                className="inline-flex w-full justify-center rounded-lg bg-[#0B3C5D] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#082d45] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                Add To Cart
              </button>
              <button
                type="button"
                onClick={buyNow}
                disabled={!canAddToCart}
                className="inline-flex w-full justify-center rounded-lg border border-[#0B3C5D] bg-white px-5 py-2.5 text-sm font-semibold text-[#0B3C5D] transition hover:bg-[#0B3C5D] hover:text-white disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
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

      {featureCards.length > 0 ? (
        <section className="mt-8 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 md:rounded-2xl md:p-8">
          <h2 className="text-xl font-semibold text-slate-900 sm:text-2xl">Product Highlights</h2>
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            {featureCards.map((item, index) => (
              <article
                key={`${item.title}-${index}`}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center"
              >
                {item.image ? (
                  <img
                    src={item.image}
                    alt={item.title}
                    className="mx-auto h-24 w-24 rounded-xl border border-slate-200 bg-white object-contain p-2"
                    loading="lazy"
                  />
                ) : null}
                <h3 className="mt-3 text-lg font-semibold text-slate-900">{item.title}</h3>
                {item.description ? (
                  <p className="mt-1 text-sm leading-6 text-slate-600">{item.description}</p>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {parsedDescription.sections.length > 0 ? (
        <section className="mt-8 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 md:rounded-2xl md:p-8">
          <h2 className="text-xl font-semibold text-slate-900 sm:text-2xl">Detailed Description</h2>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {parsedDescription.sections.map((section, index) => (
              <article
                key={`${section.title}-${index}`}
                className={`rounded-xl border border-slate-200 bg-slate-50 p-5 ${
                  index === 0 ? "md:col-span-2" : ""
                }`}
              >
                <h3 className="text-lg font-semibold text-slate-900 sm:text-xl">{section.title}</h3>

                {section.specs.length > 0 ? (
                  <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                    {section.specs.map((item, specIndex) => (
                      <div key={`${item.label}-${specIndex}`} className="rounded-lg border border-slate-200 bg-white p-3">
                        <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</dt>
                        <dd className="mt-1 text-sm text-slate-800">{item.value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}

                {section.paragraphs.length > 0 ? (
                  <div className="mt-4 space-y-3 text-sm leading-7 text-slate-700">
                    {section.paragraphs.map((line, paragraphIndex) => (
                      <p key={`${section.title}-paragraph-${paragraphIndex}`}>{line}</p>
                    ))}
                  </div>
                ) : null}

                {section.bullets.length > 0 ? (
                  <ul className="mt-4 space-y-2 text-sm leading-7 text-slate-700">
                    {section.bullets.map((item, bulletIndex) => (
                      <li key={`${section.title}-bullet-${bulletIndex}`} className="rounded-lg bg-white px-3 py-2">
                        {item}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ) : parsedDescription.fallbackHtml ? (
        <section className="mt-8 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 md:rounded-2xl md:p-8">
          <h2 className="text-xl font-semibold text-slate-900 sm:text-2xl">Product Details</h2>
          <div
            className="prose prose-slate mt-4 max-w-none text-[15px] leading-7"
            dangerouslySetInnerHTML={{ __html: parsedDescription.fallbackHtml }}
          />
        </section>
      ) : null}

      {relatedProducts.length > 0 ? (
        <section className="mt-10">
          <h2 className="text-xl font-semibold text-slate-900 sm:text-2xl">Related Products</h2>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {relatedProducts.map((item) => (
              <Link
                key={item._id}
                href={`/product/${item.slug}`}
                className="group rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="overflow-hidden rounded-lg bg-slate-50">
                  {item.images?.[0] ? (
                    <img
                      src={item.images[0]}
                      alt={item.title}
                      className="h-32 w-full object-contain p-2 transition duration-300 group-hover:scale-105 sm:h-40 sm:p-0 sm:object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="h-40 bg-slate-100" />
                  )}
                </div>
                <h3 className="mt-3 line-clamp-2 text-sm font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-2 text-sm font-bold text-[#0B3C5D]">
                  {formatCurrency(item.basePrice)}
                </p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}
