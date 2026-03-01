import mongoose from "mongoose";

const ATTRIBUTE_KEYS = ["processor", "ram", "storage", "screenSize", "generation"];
const SEO_KEYS = ["metaTitle", "metaDescription", "canonical"];
const VARIATION_TEXT_KEYS = ["ram", "storage", "sku"];
const STOCK_STATUS_VALUES = ["in_stock", "out_of_stock"];
const PRODUCT_TYPE_VALUES = ["simple", "variable"];

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function normalizeNonNegativeNumber(value, fieldName) {
  const numberValue = Number(value);

  if (!Number.isFinite(numberValue) || numberValue < 0) {
    return { error: `${fieldName} must be a non-negative number.` };
  }

  return { value: numberValue };
}

function normalizeStringField(value, fieldName, allowEmpty = true) {
  if (typeof value !== "string") {
    return { error: `${fieldName} must be a string.` };
  }

  const trimmed = value.trim();

  if (!allowEmpty && !trimmed) {
    return { error: `${fieldName} is required.` };
  }

  return { value: trimmed };
}

function normalizeStringArray(value, fieldName) {
  if (!Array.isArray(value)) {
    return { error: `${fieldName} must be an array.` };
  }

  const normalized = value
    .filter((item) => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);

  return { value: normalized };
}

function normalizeBooleanField(value, fieldName) {
  if (typeof value !== "boolean") {
    return { error: `${fieldName} must be a boolean.` };
  }

  return { value };
}

function normalizeEnumField(value, fieldName, allowedValues) {
  if (typeof value !== "string") {
    return { error: `${fieldName} must be a string.` };
  }

  const normalized = value.trim().toLowerCase();
  if (!allowedValues.includes(normalized)) {
    return { error: `${fieldName} must be one of: ${allowedValues.join(", ")}.` };
  }

  return { value: normalized };
}

function normalizeVariations(variations) {
  if (!Array.isArray(variations)) {
    return { error: "variations must be an array." };
  }

  const normalized = [];

  for (let index = 0; index < variations.length; index += 1) {
    const variation = variations[index];
    if (!isPlainObject(variation)) {
      return { error: `Variation at index ${index} must be an object.` };
    }

    const priceResult = normalizeNonNegativeNumber(
      variation.price,
      `variations[${index}].price`,
    );
    if (priceResult.error) {
      return priceResult;
    }

    const stockResult = normalizeNonNegativeNumber(
      variation.stock,
      `variations[${index}].stock`,
    );
    if (stockResult.error) {
      return stockResult;
    }

    const normalizedVariation = {
      price: priceResult.value,
      stock: stockResult.value,
    };

    if (variation.comparePrice !== undefined && variation.comparePrice !== null) {
      const comparePriceResult = normalizeNonNegativeNumber(
        variation.comparePrice,
        `variations[${index}].comparePrice`,
      );
      if (comparePriceResult.error) {
        return comparePriceResult;
      }

      normalizedVariation.comparePrice = comparePriceResult.value;
    }

    for (const key of VARIATION_TEXT_KEYS) {
      if (variation[key] !== undefined) {
        const textResult = normalizeStringField(
          variation[key],
          `variations[${index}].${key}`,
        );
        if (textResult.error) {
          return textResult;
        }
        normalizedVariation[key] = textResult.value;
      }
    }

    normalized.push(normalizedVariation);
  }

  return { value: normalized };
}

function normalizeAttributes(attributes) {
  if (!isPlainObject(attributes)) {
    return { error: "attributes must be an object." };
  }

  const normalized = {};

  for (const key of ATTRIBUTE_KEYS) {
    if (attributes[key] !== undefined) {
      const result = normalizeStringField(attributes[key], `attributes.${key}`);
      if (result.error) {
        return result;
      }
      normalized[key] = result.value;
    }
  }

  return { value: normalized };
}

function normalizeSeo(seo) {
  if (!isPlainObject(seo)) {
    return { error: "seo must be an object." };
  }

  const normalized = {};

  for (const key of SEO_KEYS) {
    if (seo[key] !== undefined) {
      const result = normalizeStringField(seo[key], `seo.${key}`);
      if (result.error) {
        return result;
      }
      normalized[key] = result.value;
    }
  }

  if (seo.index !== undefined) {
    const indexResult = normalizeBooleanField(seo.index, "seo.index");
    if (indexResult.error) {
      return indexResult;
    }
    normalized.index = indexResult.value;
  }

  return { value: normalized };
}

export function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

export function buildProductPayload(body, { partial = false } = {}) {
  if (!isPlainObject(body)) {
    return { error: "Request body must be a valid JSON object." };
  }

  const payload = {};

  if (body.title !== undefined) {
    const result = normalizeStringField(body.title, "title", false);
    if (result.error) {
      return result;
    }
    payload.title = result.value;
  } else if (!partial) {
    return { error: "title is required." };
  }

  if (body.categoryId !== undefined) {
    const categoryId =
      typeof body.categoryId === "string" ? body.categoryId.trim() : body.categoryId;

    if (!isValidObjectId(categoryId)) {
      return { error: "categoryId must be a valid ObjectId." };
    }

    payload.categoryId = categoryId;
  } else if (!partial) {
    return { error: "categoryId is required." };
  }

  if (body.basePrice !== undefined) {
    const result = normalizeNonNegativeNumber(body.basePrice, "basePrice");
    if (result.error) {
      return result;
    }
    payload.basePrice = result.value;
  } else if (!partial) {
    return { error: "basePrice is required." };
  }

  if (body.comparePrice !== undefined && body.comparePrice !== null) {
    const result = normalizeNonNegativeNumber(body.comparePrice, "comparePrice");
    if (result.error) {
      return result;
    }
    payload.comparePrice = result.value;
  }

  if (body.productType !== undefined) {
    const result = normalizeEnumField(body.productType, "productType", PRODUCT_TYPE_VALUES);
    if (result.error) {
      return result;
    }
    payload.productType = result.value;
  }

  if (body.sku !== undefined) {
    const result = normalizeStringField(body.sku, "sku");
    if (result.error) {
      return result;
    }
    payload.sku = result.value;
  }

  if (body.shortDescription !== undefined) {
    const result = normalizeStringField(body.shortDescription, "shortDescription");
    if (result.error) {
      return result;
    }
    payload.shortDescription = result.value;
  }

  if (body.description !== undefined) {
    const result = normalizeStringField(body.description, "description");
    if (result.error) {
      return result;
    }
    payload.description = result.value;
  }

  if (body.brand !== undefined) {
    const result = normalizeStringField(body.brand, "brand");
    if (result.error) {
      return result;
    }
    payload.brand = result.value;
  }

  if (body.attributes !== undefined) {
    const result = normalizeAttributes(body.attributes);
    if (result.error) {
      return result;
    }
    payload.attributes = result.value;
  }

  if (body.variations !== undefined) {
    const result = normalizeVariations(body.variations);
    if (result.error) {
      return result;
    }
    payload.variations = result.value;
  }

  if (body.stock !== undefined) {
    const result = normalizeNonNegativeNumber(body.stock, "stock");
    if (result.error) {
      return result;
    }
    payload.stock = result.value;
  }

  if (body.stockStatus !== undefined) {
    const result = normalizeEnumField(body.stockStatus, "stockStatus", STOCK_STATUS_VALUES);
    if (result.error) {
      return result;
    }
    payload.stockStatus = result.value;
  }

  if (body.images !== undefined) {
    const result = normalizeStringArray(body.images, "images");
    if (result.error) {
      return result;
    }
    payload.images = result.value;
  }

  if (body.tags !== undefined) {
    const result = normalizeStringArray(body.tags, "tags");
    if (result.error) {
      return result;
    }
    payload.tags = result.value;
  }

  if (body.featured !== undefined) {
    const result = normalizeBooleanField(body.featured, "featured");
    if (result.error) {
      return result;
    }
    payload.featured = result.value;
  }

  if (body.bestSeller !== undefined) {
    const result = normalizeBooleanField(body.bestSeller, "bestSeller");
    if (result.error) {
      return result;
    }
    payload.bestSeller = result.value;
  }

  if (body.isActive !== undefined) {
    const result = normalizeBooleanField(body.isActive, "isActive");
    if (result.error) {
      return result;
    }
    payload.isActive = result.value;
  }

  if (body.seo !== undefined) {
    const result = normalizeSeo(body.seo);
    if (result.error) {
      return result;
    }
    payload.seo = result.value;
  }

  return { value: payload };
}
