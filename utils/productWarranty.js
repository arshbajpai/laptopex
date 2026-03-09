function normalizeWhitespace(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function normalizeCode(value) {
  return normalizeWhitespace(value)
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

function formatWarrantyLabel(rawValue, fallback) {
  const value = normalizeWhitespace(rawValue);
  if (!value) {
    return fallback;
  }
  if (/warranty/i.test(value)) {
    return value;
  }
  return `${value} Warranty`;
}

export function getProductWarrantyLabel(product, fallback = "3 Year Warranty") {
  const safeFallback = normalizeWhitespace(fallback) || "3 Year Warranty";

  const productAttributes = Array.isArray(product?.productAttributes)
    ? product.productAttributes
    : [];
  const fromProductAttribute = productAttributes.find((item) => {
    const code = normalizeCode(item?.code);
    const name = normalizeCode(item?.name);
    return code === "warranty" || name === "warranty";
  })?.value;
  if (normalizeWhitespace(fromProductAttribute)) {
    return formatWarrantyLabel(fromProductAttribute, safeFallback);
  }

  const filterAttributeIndex = Array.isArray(product?.filterAttributeIndex)
    ? product.filterAttributeIndex
    : [];
  const fromFilterAttribute = filterAttributeIndex.find((item) => {
    const code = normalizeCode(item?.code);
    const name = normalizeCode(item?.name);
    return code === "warranty" || name === "warranty";
  })?.values?.[0];
  if (normalizeWhitespace(fromFilterAttribute)) {
    return formatWarrantyLabel(fromFilterAttribute, safeFallback);
  }

  const legacyWarranty = product?.attributes?.warranty || product?.warranty;
  return formatWarrantyLabel(legacyWarranty, safeFallback);
}

