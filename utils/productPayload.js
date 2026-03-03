import mongoose from "mongoose";

const ATTRIBUTE_KEYS = ["processor", "ram", "storage", "screenSize", "generation"];
const SEO_KEYS = ["metaTitle", "metaDescription", "canonical"];
const VARIATION_TEXT_KEYS = ["ram", "storage", "sku"];
const STOCK_STATUS_VALUES = ["in_stock", "out_of_stock"];
const PRODUCT_TYPE_VALUES = ["simple", "variable"];
const DEFAULT_USP_TITLE = "Reliable Services, Satisfaction Guaranteed!";
const DEFAULT_USP_SERVICES = [
  "1 Year Warranty",
  "20 Days Return or Replacement",
  "Pay After Delivery",
  "All Over India Service Centers",
];
const DEFAULT_OTHER_PRODUCT_LINK_TITLE = "Explore the Other Price Options for";
const DEFAULT_ABOUT_PRODUCT_TITLE = "About This Item";
const DEFAULT_PRODUCT_HIGHLIGHTS_TITLE = "Product Highlights";
const DEFAULT_DETAILED_DESCRIPTION_TITLE = "Detailed Description";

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

    const normalizedVariation = {
      price: priceResult.value,
      stock: 0,
      stockStatus: "in_stock",
    };

    if (variation.stockStatus !== undefined) {
      const stockStatusResult = normalizeEnumField(
        variation.stockStatus,
        `variations[${index}].stockStatus`,
        STOCK_STATUS_VALUES,
      );
      if (stockStatusResult.error) {
        return stockStatusResult;
      }
      normalizedVariation.stockStatus = stockStatusResult.value;
    }

    if (variation.stock !== undefined && variation.stock !== null) {
      const stockResult = normalizeNonNegativeNumber(
        variation.stock,
        `variations[${index}].stock`,
      );
      if (stockResult.error) {
        return stockResult;
      }
      normalizedVariation.stock = stockResult.value;
      if (variation.stockStatus === undefined) {
        normalizedVariation.stockStatus = stockResult.value > 0 ? "in_stock" : "out_of_stock";
      }
    } else {
      normalizedVariation.stock = normalizedVariation.stockStatus === "in_stock" ? 1 : 0;
    }

    // Status is the source of truth for stock availability.
    if (variation.stockStatus !== undefined) {
      normalizedVariation.stock = normalizedVariation.stockStatus === "in_stock" ? 1 : 0;
    }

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

function normalizeUsp(usp) {
  if (!isPlainObject(usp)) {
    return { error: "usp must be an object." };
  }

  const normalized = {};

  if (usp.showOnProductPage !== undefined) {
    const showResult = normalizeBooleanField(usp.showOnProductPage, "usp.showOnProductPage");
    if (showResult.error) {
      return showResult;
    }
    normalized.showOnProductPage = showResult.value;
  }

  if (usp.title !== undefined) {
    const titleResult = normalizeStringField(usp.title, "usp.title");
    if (titleResult.error) {
      return titleResult;
    }
    normalized.title = titleResult.value || DEFAULT_USP_TITLE;
  }

  if (usp.services !== undefined) {
    const servicesResult = normalizeStringArray(usp.services, "usp.services");
    if (servicesResult.error) {
      return servicesResult;
    }

    normalized.services =
      servicesResult.value.length > 0 ? servicesResult.value : [...DEFAULT_USP_SERVICES];
  }

  return { value: normalized };
}

function normalizeOtherProductLink(otherProductLink) {
  if (!isPlainObject(otherProductLink)) {
    return { error: "otherProductLink must be an object." };
  }

  const normalized = {};

  if (otherProductLink.showOnProductPage !== undefined) {
    const showResult = normalizeBooleanField(
      otherProductLink.showOnProductPage,
      "otherProductLink.showOnProductPage",
    );
    if (showResult.error) {
      return showResult;
    }
    normalized.showOnProductPage = showResult.value;
  }

  if (otherProductLink.title !== undefined) {
    const titleResult = normalizeStringField(otherProductLink.title, "otherProductLink.title");
    if (titleResult.error) {
      return titleResult;
    }
    normalized.title = titleResult.value || DEFAULT_OTHER_PRODUCT_LINK_TITLE;
  }

  if (otherProductLink.text !== undefined) {
    const textResult = normalizeStringField(otherProductLink.text, "otherProductLink.text");
    if (textResult.error) {
      return textResult;
    }
    normalized.text = textResult.value;
  }

  if (otherProductLink.url !== undefined) {
    const urlResult = normalizeStringField(otherProductLink.url, "otherProductLink.url");
    if (urlResult.error) {
      return urlResult;
    }
    normalized.url = urlResult.value;
  }

  return { value: normalized };
}

function normalizeAboutProduct(aboutProduct) {
  if (!isPlainObject(aboutProduct)) {
    return { error: "aboutProduct must be an object." };
  }

  const normalized = {};

  if (aboutProduct.showOnProductPage !== undefined) {
    const showResult = normalizeBooleanField(
      aboutProduct.showOnProductPage,
      "aboutProduct.showOnProductPage",
    );
    if (showResult.error) {
      return showResult;
    }
    normalized.showOnProductPage = showResult.value;
  }

  if (aboutProduct.title !== undefined) {
    const titleResult = normalizeStringField(aboutProduct.title, "aboutProduct.title");
    if (titleResult.error) {
      return titleResult;
    }
    normalized.title = titleResult.value || DEFAULT_ABOUT_PRODUCT_TITLE;
  }

  if (aboutProduct.features !== undefined) {
    if (!Array.isArray(aboutProduct.features)) {
      return { error: "aboutProduct.features must be an array." };
    }

    const features = [];

    for (let index = 0; index < aboutProduct.features.length; index += 1) {
      const feature = aboutProduct.features[index];
      if (!isPlainObject(feature)) {
        return { error: `aboutProduct.features[${index}] must be an object.` };
      }

      const labelResult = normalizeStringField(
        feature.label !== undefined ? feature.label : "",
        `aboutProduct.features[${index}].label`,
      );
      if (labelResult.error) {
        return labelResult;
      }

      const valueResult = normalizeStringField(
        feature.value !== undefined ? feature.value : "",
        `aboutProduct.features[${index}].value`,
      );
      if (valueResult.error) {
        return valueResult;
      }

      if (!labelResult.value && !valueResult.value) {
        continue;
      }

      features.push({
        label: labelResult.value,
        value: valueResult.value,
      });
    }

    normalized.features = features;
  }

  return { value: normalized };
}

function normalizeProductHighlights(productHighlights) {
  if (!isPlainObject(productHighlights)) {
    return { error: "productHighlights must be an object." };
  }

  const normalized = {};

  if (productHighlights.showOnProductPage !== undefined) {
    const showResult = normalizeBooleanField(
      productHighlights.showOnProductPage,
      "productHighlights.showOnProductPage",
    );
    if (showResult.error) {
      return showResult;
    }
    normalized.showOnProductPage = showResult.value;
  }

  if (productHighlights.title !== undefined) {
    const titleResult = normalizeStringField(
      productHighlights.title,
      "productHighlights.title",
    );
    if (titleResult.error) {
      return titleResult;
    }
    normalized.title = titleResult.value || DEFAULT_PRODUCT_HIGHLIGHTS_TITLE;
  }

  if (productHighlights.cards !== undefined) {
    if (!Array.isArray(productHighlights.cards)) {
      return { error: "productHighlights.cards must be an array." };
    }

    const cards = [];
    for (let index = 0; index < productHighlights.cards.length; index += 1) {
      const card = productHighlights.cards[index];
      if (!isPlainObject(card)) {
        return { error: `productHighlights.cards[${index}] must be an object.` };
      }

      const titleResult = normalizeStringField(
        card.title !== undefined ? card.title : "",
        `productHighlights.cards[${index}].title`,
      );
      if (titleResult.error) {
        return titleResult;
      }

      const imageResult = normalizeStringField(
        card.image !== undefined ? card.image : "",
        `productHighlights.cards[${index}].image`,
      );
      if (imageResult.error) {
        return imageResult;
      }

      const descriptionResult = normalizeStringField(
        card.description !== undefined ? card.description : "",
        `productHighlights.cards[${index}].description`,
      );
      if (descriptionResult.error) {
        return descriptionResult;
      }

      if (!titleResult.value && !imageResult.value && !descriptionResult.value) {
        continue;
      }

      cards.push({
        title: titleResult.value,
        image: imageResult.value,
        description: descriptionResult.value,
      });
    }

    normalized.cards = cards;
  }

  return { value: normalized };
}

function normalizeDetailedDescription(detailedDescription) {
  if (!isPlainObject(detailedDescription)) {
    return { error: "detailedDescription must be an object." };
  }

  const normalized = {};

  if (detailedDescription.showOnProductPage !== undefined) {
    const showResult = normalizeBooleanField(
      detailedDescription.showOnProductPage,
      "detailedDescription.showOnProductPage",
    );
    if (showResult.error) {
      return showResult;
    }
    normalized.showOnProductPage = showResult.value;
  }

  if (detailedDescription.title !== undefined) {
    const titleResult = normalizeStringField(
      detailedDescription.title,
      "detailedDescription.title",
    );
    if (titleResult.error) {
      return titleResult;
    }
    normalized.title = titleResult.value || DEFAULT_DETAILED_DESCRIPTION_TITLE;
  }

  if (detailedDescription.introTitle !== undefined) {
    const introTitleResult = normalizeStringField(
      detailedDescription.introTitle,
      "detailedDescription.introTitle",
    );
    if (introTitleResult.error) {
      return introTitleResult;
    }
    normalized.introTitle = introTitleResult.value;
  }

  if (detailedDescription.introDescription !== undefined) {
    const introDescriptionResult = normalizeStringField(
      detailedDescription.introDescription,
      "detailedDescription.introDescription",
    );
    if (introDescriptionResult.error) {
      return introDescriptionResult;
    }
    normalized.introDescription = introDescriptionResult.value;
  }

  if (detailedDescription.boxes !== undefined) {
    if (!Array.isArray(detailedDescription.boxes)) {
      return { error: "detailedDescription.boxes must be an array." };
    }

    const boxes = [];

    for (let boxIndex = 0; boxIndex < detailedDescription.boxes.length; boxIndex += 1) {
      const box = detailedDescription.boxes[boxIndex];
      if (!isPlainObject(box)) {
        return { error: `detailedDescription.boxes[${boxIndex}] must be an object.` };
      }

      const labelResult = normalizeStringField(
        box.label !== undefined ? box.label : "",
        `detailedDescription.boxes[${boxIndex}].label`,
      );
      if (labelResult.error) {
        return labelResult;
      }

      if (box.fields !== undefined && !Array.isArray(box.fields)) {
        return { error: `detailedDescription.boxes[${boxIndex}].fields must be an array.` };
      }

      const fields = Array.isArray(box.fields) ? box.fields : [];
      const normalizedFields = [];

      for (let fieldIndex = 0; fieldIndex < fields.length; fieldIndex += 1) {
        const field = fields[fieldIndex];
        if (!isPlainObject(field)) {
          return {
            error: `detailedDescription.boxes[${boxIndex}].fields[${fieldIndex}] must be an object.`,
          };
        }

        const fieldTitleResult = normalizeStringField(
          field.title !== undefined ? field.title : "",
          `detailedDescription.boxes[${boxIndex}].fields[${fieldIndex}].title`,
        );
        if (fieldTitleResult.error) {
          return fieldTitleResult;
        }

        const fieldValueResult = normalizeStringField(
          field.value !== undefined ? field.value : "",
          `detailedDescription.boxes[${boxIndex}].fields[${fieldIndex}].value`,
        );
        if (fieldValueResult.error) {
          return fieldValueResult;
        }

        if (!fieldTitleResult.value && !fieldValueResult.value) {
          continue;
        }

        normalizedFields.push({
          title: fieldTitleResult.value,
          value: fieldValueResult.value,
        });
      }

      if (!labelResult.value && normalizedFields.length === 0) {
        continue;
      }

      boxes.push({
        label: labelResult.value,
        fields: normalizedFields,
      });
    }

    normalized.boxes = boxes;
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

  if (body.slug !== undefined) {
    const result = normalizeStringField(body.slug, "slug", false);
    if (result.error) {
      return result;
    }
    payload.slug = result.value;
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

  if (body.usp !== undefined) {
    const result = normalizeUsp(body.usp);
    if (result.error) {
      return result;
    }
    payload.usp = result.value;
  }

  if (body.otherProductLink !== undefined) {
    const result = normalizeOtherProductLink(body.otherProductLink);
    if (result.error) {
      return result;
    }
    payload.otherProductLink = result.value;
  }

  if (body.aboutProduct !== undefined) {
    const result = normalizeAboutProduct(body.aboutProduct);
    if (result.error) {
      return result;
    }
    payload.aboutProduct = result.value;
  }

  if (body.productHighlights !== undefined) {
    const result = normalizeProductHighlights(body.productHighlights);
    if (result.error) {
      return result;
    }
    payload.productHighlights = result.value;
  }

  if (body.detailedDescription !== undefined) {
    const result = normalizeDetailedDescription(body.detailedDescription);
    if (result.error) {
      return result;
    }
    payload.detailedDescription = result.value;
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

  // Keep legacy numeric stock and status synchronized, while status remains source of truth.
  if (payload.stockStatus !== undefined && payload.stock === undefined) {
    payload.stock = payload.stockStatus === "in_stock" ? 1 : 0;
  } else if (payload.stock !== undefined && payload.stockStatus === undefined) {
    payload.stockStatus = payload.stock > 0 ? "in_stock" : "out_of_stock";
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
