function toFiniteNumber(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : undefined;
}

function normalizeStockStatus(item) {
  const status = String(item?.stockStatus || "").trim().toLowerCase();
  if (status === "in_stock" || status === "out_of_stock") {
    return status;
  }
  return Number(item?.stock) > 0 ? "in_stock" : "out_of_stock";
}

function getDefaultVariation(product) {
  const variations = Array.isArray(product?.variations) ? product.variations : [];
  if (variations.length === 0) {
    return null;
  }

  return variations.find((variation) => normalizeStockStatus(variation) === "in_stock") || variations[0];
}

export function resolveProductCardPricing(product) {
  const basePrice = toFiniteNumber(product?.basePrice) ?? 0;
  const comparePrice = toFiniteNumber(product?.comparePrice);
  const defaultVariation = getDefaultVariation(product);

  if (!defaultVariation) {
    return {
      basePrice,
      comparePrice,
    };
  }

  return {
    basePrice: toFiniteNumber(defaultVariation.price) ?? basePrice,
    comparePrice: toFiniteNumber(defaultVariation.comparePrice) ?? comparePrice,
  };
}
