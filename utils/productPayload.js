import mongoose from "mongoose";

const ATTRIBUTE_KEYS = ["processor", "ram", "storage", "screenSize", "generation"];
const SEO_KEYS = ["metaTitle", "metaDescription", "ogTitle", "ogDescription", "ogImage", "canonical"];
const VARIATION_TEXT_KEYS = ["ram", "storage", "sku", "combinationKey"];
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

function normalizePriceSeoDescription(priceSeoDescription) {
  if (!isPlainObject(priceSeoDescription)) {
    return { error: "priceSeoDescription must be an object." };
  }

  const normalized = {};

  if (priceSeoDescription.showOnProductPage !== undefined) {
    const showResult = normalizeBooleanField(
      priceSeoDescription.showOnProductPage,
      "priceSeoDescription.showOnProductPage",
    );
    if (showResult.error) {
      return showResult;
    }
    normalized.showOnProductPage = showResult.value;
  }

  if (priceSeoDescription.content !== undefined) {
    const contentResult = normalizeStringField(
      priceSeoDescription.content,
      "priceSeoDescription.content",
    );
    if (contentResult.error) {
      return contentResult;
    }
    normalized.content = contentResult.value;
  }

  return { value: normalized };
}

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
      options: [],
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

    if (variation.options !== undefined) {
      if (!Array.isArray(variation.options)) {
        return { error: `variations[${index}].options must be an array.` };
      }

      const options = [];
      const seenCodes = new Set();
      for (let optionIndex = 0; optionIndex < variation.options.length; optionIndex += 1) {
        const option = variation.options[optionIndex];
        if (!isPlainObject(option)) {
          return { error: `variations[${index}].options[${optionIndex}] must be an object.` };
        }

        const codeResult = normalizeCode(
          option.code,
          `variations[${index}].options[${optionIndex}].code`,
        );
        if (codeResult.error) {
          return codeResult;
        }
        if (seenCodes.has(codeResult.value)) {
          continue;
        }
        seenCodes.add(codeResult.value);

        const nameResult = normalizeStringField(
          option.name !== undefined ? option.name : codeResult.value.replaceAll("_", " "),
          `variations[${index}].options[${optionIndex}].name`,
        );
        if (nameResult.error) {
          return nameResult;
        }

        const valueResult = normalizeStringField(
          option.value !== undefined ? option.value : "",
          `variations[${index}].options[${optionIndex}].value`,
        );
        if (valueResult.error) {
          return valueResult;
        }

        if (!valueResult.value) {
          continue;
        }

        options.push({
          code: codeResult.value,
          name: nameResult.value,
          value: valueResult.value,
        });
      }
      normalizedVariation.options = options;
    }

    if (normalizedVariation.options.length > 0) {
      const optionMap = new Map(normalizedVariation.options.map((item) => [item.code, item.value]));
      if (!normalizedVariation.ram && optionMap.has("ram")) {
        normalizedVariation.ram = optionMap.get("ram");
      }
      if (!normalizedVariation.storage) {
        normalizedVariation.storage = optionMap.get("storage") || optionMap.get("ssd") || "";
      }
      if (!normalizedVariation.combinationKey) {
        normalizedVariation.combinationKey = normalizedVariation.options
          .map((item) => `${item.code}:${item.value}`)
          .join("|");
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

function normalizeImageAssets(value, fieldName = "imageAssets") {
  if (!Array.isArray(value)) {
    return { error: `${fieldName} must be an array.` };
  }

  const normalized = [];
  const seen = new Set();

  for (let index = 0; index < value.length; index += 1) {
    const item = value[index];
    if (!isPlainObject(item)) {
      return { error: `${fieldName}[${index}] must be an object.` };
    }

    const urlResult = normalizeStringField(item.url, `${fieldName}[${index}].url`);
    if (urlResult.error) {
      return urlResult;
    }
    if (!urlResult.value) {
      continue;
    }

    if (seen.has(urlResult.value)) {
      continue;
    }
    seen.add(urlResult.value);

    const keyResult = normalizeStringField(
      item.key !== undefined ? item.key : "",
      `${fieldName}[${index}].key`,
    );
    if (keyResult.error) {
      return keyResult;
    }

    const altResult = normalizeStringField(
      item.alt !== undefined ? item.alt : "",
      `${fieldName}[${index}].alt`,
    );
    if (altResult.error) {
      return altResult;
    }

    normalized.push({
      url: urlResult.value,
      key: keyResult.value,
      alt: altResult.value,
    });
  }

  return { value: normalized };
}

function normalizeCode(value, fieldName) {
  if (typeof value !== "string") {
    return { error: `${fieldName} must be a string.` };
  }
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");

  if (!normalized) {
    return { error: `${fieldName} is required.` };
  }
  if (!/^[a-z0-9_]{2,64}$/.test(normalized)) {
    return { error: `${fieldName} format is invalid.` };
  }
  return { value: normalized };
}

function normalizeDynamicAttributeItems(value, fieldName) {
  if (!Array.isArray(value)) {
    return { error: `${fieldName} must be an array.` };
  }

  const normalized = [];
  const seen = new Set();

  for (let index = 0; index < value.length; index += 1) {
    const item = value[index];
    if (!isPlainObject(item)) {
      return { error: `${fieldName}[${index}] must be an object.` };
    }

    const codeResult = normalizeCode(item.code, `${fieldName}[${index}].code`);
    if (codeResult.error) {
      return codeResult;
    }
    const valueResult = normalizeStringField(item.value ?? "", `${fieldName}[${index}].value`);
    if (valueResult.error) {
      return valueResult;
    }
    const nameResult = normalizeStringField(
      item.name !== undefined ? item.name : codeResult.value.replaceAll("_", " "),
      `${fieldName}[${index}].name`,
    );
    if (nameResult.error) {
      return nameResult;
    }

    const key = codeResult.value;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);

    if (!valueResult.value) {
      continue;
    }

    normalized.push({
      attributeId:
        typeof item.attributeId === "string" && mongoose.Types.ObjectId.isValid(item.attributeId)
          ? item.attributeId
          : undefined,
      code: codeResult.value,
      name: nameResult.value,
      value: valueResult.value,
    });
  }

  return { value: normalized };
}

function normalizeVariantAttributeSelections(value) {
  if (!Array.isArray(value)) {
    return { error: "variantAttributes must be an array." };
  }

  const normalized = [];
  const seen = new Set();

  for (let index = 0; index < value.length; index += 1) {
    const item = value[index];
    if (!isPlainObject(item)) {
      return { error: `variantAttributes[${index}] must be an object.` };
    }

    const codeResult = normalizeCode(item.code, `variantAttributes[${index}].code`);
    if (codeResult.error) {
      return codeResult;
    }
    if (seen.has(codeResult.value)) {
      continue;
    }
    seen.add(codeResult.value);

    const nameResult = normalizeStringField(
      item.name !== undefined ? item.name : codeResult.value.replaceAll("_", " "),
      `variantAttributes[${index}].name`,
    );
    if (nameResult.error) {
      return nameResult;
    }

    if (!Array.isArray(item.values)) {
      return { error: `variantAttributes[${index}].values must be an array.` };
    }

    const values = item.values
      .map((entry) => (typeof entry === "string" ? entry.trim() : ""))
      .filter(Boolean);

    if (values.length === 0) {
      continue;
    }

    normalized.push({
      attributeId:
        typeof item.attributeId === "string" && mongoose.Types.ObjectId.isValid(item.attributeId)
          ? item.attributeId
          : undefined,
      code: codeResult.value,
      name: nameResult.value,
      values,
    });
  }

  return { value: normalized };
}

function normalizeFilterAttributeIndex(value, fieldName) {
  if (!Array.isArray(value)) {
    return { error: `${fieldName} must be an array.` };
  }

  const normalized = [];
  const seen = new Set();

  for (let index = 0; index < value.length; index += 1) {
    const item = value[index];
    if (!isPlainObject(item)) {
      return { error: `${fieldName}[${index}] must be an object.` };
    }
    const codeResult = normalizeCode(item.code, `${fieldName}[${index}].code`);
    if (codeResult.error) {
      return codeResult;
    }
    if (seen.has(codeResult.value)) {
      continue;
    }
    seen.add(codeResult.value);

    const nameResult = normalizeStringField(
      item.name !== undefined ? item.name : codeResult.value.replaceAll("_", " "),
      `${fieldName}[${index}].name`,
    );
    if (nameResult.error) {
      return nameResult;
    }

    if (!Array.isArray(item.values)) {
      return { error: `${fieldName}[${index}].values must be an array.` };
    }
    const values = item.values
      .map((entry) => (typeof entry === "string" ? entry.trim() : ""))
      .filter(Boolean);

    if (values.length === 0) {
      continue;
    }

    normalized.push({
      code: codeResult.value,
      name: nameResult.value,
      values,
    });
  }

  return { value: normalized };
}

function collectAttributeCodes(items = []) {
  return new Set(
    (Array.isArray(items) ? items : [])
      .map((item) => normalizeCode(item?.code || "", "code").value)
      .filter(Boolean),
  );
}

function findAttributeCodeOverlap(leftItems, rightItems) {
  const leftCodes = collectAttributeCodes(leftItems);
  const rightCodes = collectAttributeCodes(rightItems);
  const overlap = [];

  leftCodes.forEach((code) => {
    if (rightCodes.has(code)) {
      overlap.push(code);
    }
  });

  return overlap;
}

function validateAttributePartitions({
  productAttributes,
  variantAttributes,
  specificationAttributes,
}) {
  const productVariantOverlap = findAttributeCodeOverlap(productAttributes, variantAttributes);
  if (productVariantOverlap.length > 0) {
    return {
      error:
        `Attribute code "${productVariantOverlap[0]}" cannot be used in both ` +
        "productAttributes and variantAttributes.",
    };
  }

  const productSpecOverlap = findAttributeCodeOverlap(productAttributes, specificationAttributes);
  if (productSpecOverlap.length > 0) {
    return {
      error:
        `Attribute code "${productSpecOverlap[0]}" cannot be used in both ` +
        "productAttributes and specificationAttributes.",
    };
  }

  const variantSpecOverlap = findAttributeCodeOverlap(variantAttributes, specificationAttributes);
  if (variantSpecOverlap.length > 0) {
    return {
      error:
        `Attribute code "${variantSpecOverlap[0]}" cannot be used in both ` +
        "variantAttributes and specificationAttributes.",
    };
  }

  return { value: true };
}

function resolveVariationOptionValue(variation, code) {
  if (!variation || typeof variation !== "object") {
    return "";
  }
  if (code === "ram") {
    return normalizeStringField(variation.ram ?? "", "ram").value || "";
  }
  if (code === "storage" || code === "ssd") {
    return normalizeStringField(variation.storage ?? "", "storage").value || "";
  }
  const options = Array.isArray(variation.options) ? variation.options : [];
  const option = options.find((item) => normalizeCode(item?.code || "", "code").value === code);
  return option?.value ? String(option.value).trim() : "";
}

function validateVariationsAgainstVariantAttributes(variations, variantAttributes) {
  const variantCodes = new Set(
    (Array.isArray(variantAttributes) ? variantAttributes : [])
      .map((item) => item?.code)
      .filter(Boolean),
  );

  if (variantCodes.size === 0 && Array.isArray(variations) && variations.length > 0) {
    return { error: "variantAttributes are required when variations are provided." };
  }

  if (!Array.isArray(variations) || variations.length === 0 || variantCodes.size === 0) {
    return { value: true };
  }

  for (let index = 0; index < variations.length; index += 1) {
    const variation = variations[index];
    const optionCodes = new Set(
      (Array.isArray(variation?.options) ? variation.options : [])
        .map((item) => item?.code)
        .filter(Boolean),
    );

    for (const code of variantCodes) {
      const value = resolveVariationOptionValue(variation, code);
      if (!value) {
        return {
          error: `variations[${index}] is missing value for selected variant attribute "${code}".`,
        };
      }
    }

    for (const optionCode of optionCodes) {
      if (!variantCodes.has(optionCode)) {
        return {
          error:
            `variations[${index}].options contains "${optionCode}" which is not present in variantAttributes.`,
        };
      }
    }
  }

  return { value: true };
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

function normalizeObjectIdArray(value, fieldName) {
  if (!Array.isArray(value)) {
    return { error: `${fieldName} must be an array.` };
  }

  const normalized = [];
  const seen = new Set();

  for (let index = 0; index < value.length; index += 1) {
    const raw = typeof value[index] === "string" ? value[index].trim() : value[index];
    if (!isValidObjectId(raw)) {
      return { error: `${fieldName}[${index}] must be a valid ObjectId.` };
    }
    const key = String(raw);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    normalized.push(key);
  }

  return { value: normalized };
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

  const hasCategoryIds = body.categoryIds !== undefined;
  const hasCategoryId = body.categoryId !== undefined;
  let normalizedCategoryIds = null;
  let normalizedCategoryId = null;

  if (hasCategoryIds) {
    const categoryIdsResult = normalizeObjectIdArray(body.categoryIds, "categoryIds");
    if (categoryIdsResult.error) {
      return categoryIdsResult;
    }
    if (categoryIdsResult.value.length === 0) {
      return { error: "categoryIds must contain at least one category." };
    }
    normalizedCategoryIds = categoryIdsResult.value;
  }

  if (hasCategoryId) {
    normalizedCategoryId =
      typeof body.categoryId === "string" ? body.categoryId.trim() : body.categoryId;
    if (!isValidObjectId(normalizedCategoryId)) {
      return { error: "categoryId must be a valid ObjectId." };
    }
    normalizedCategoryId = String(normalizedCategoryId);
  }

  if (normalizedCategoryIds) {
    if (normalizedCategoryId && !normalizedCategoryIds.includes(normalizedCategoryId)) {
      normalizedCategoryIds = [normalizedCategoryId, ...normalizedCategoryIds];
    }
    payload.categoryIds = normalizedCategoryIds;
    payload.categoryId = normalizedCategoryIds[0];
  } else if (normalizedCategoryId) {
    payload.categoryId = normalizedCategoryId;
    payload.categoryIds = [normalizedCategoryId];
  } else if (!partial) {
    return { error: "categoryIds is required." };
  }

  if (body.attributeSetId !== undefined) {
    const attributeSetId =
      typeof body.attributeSetId === "string" ? body.attributeSetId.trim() : body.attributeSetId;

    if (!attributeSetId) {
      payload.attributeSetId = null;
    } else if (!isValidObjectId(attributeSetId)) {
      return { error: "attributeSetId must be a valid ObjectId." };
    } else {
      payload.attributeSetId = attributeSetId;
    }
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

  if (body.priceSeoDescription !== undefined) {
    const result = normalizePriceSeoDescription(body.priceSeoDescription);
    if (result.error) {
      return result;
    }
    payload.priceSeoDescription = result.value;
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

  if (body.attributes !== undefined) {
    const result = normalizeAttributes(body.attributes);
    if (result.error) {
      return result;
    }
    payload.attributes = result.value;
  }

  if (body.productAttributes !== undefined) {
    const result = normalizeDynamicAttributeItems(body.productAttributes, "productAttributes");
    if (result.error) {
      return result;
    }
    payload.productAttributes = result.value;
  }

  if (body.specificationAttributes !== undefined) {
    const result = normalizeDynamicAttributeItems(
      body.specificationAttributes,
      "specificationAttributes",
    );
    if (result.error) {
      return result;
    }
    payload.specificationAttributes = result.value;
  }

  if (body.schemaAttributeIndex !== undefined) {
    const result = normalizeDynamicAttributeItems(body.schemaAttributeIndex, "schemaAttributeIndex");
    if (result.error) {
      return result;
    }
    payload.schemaAttributeIndex = result.value;
  }

  if (body.variantAttributes !== undefined) {
    const result = normalizeVariantAttributeSelections(body.variantAttributes);
    if (result.error) {
      return result;
    }
    payload.variantAttributes = result.value;
  }

  if (body.filterAttributeIndex !== undefined) {
    const result = normalizeFilterAttributeIndex(body.filterAttributeIndex, "filterAttributeIndex");
    if (result.error) {
      return result;
    }
    payload.filterAttributeIndex = result.value;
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

  if (body.imageAssets !== undefined) {
    const result = normalizeImageAssets(body.imageAssets, "imageAssets");
    if (result.error) {
      return result;
    }
    payload.imageAssets = result.value;
  }

  if (payload.imageAssets !== undefined && payload.images === undefined) {
    payload.images = payload.imageAssets.map((item) => item.url);
  }
  if (payload.images !== undefined && payload.imageAssets === undefined) {
    payload.imageAssets = payload.images.map((url) => ({ url, key: "", alt: "" }));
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

  if (
    payload.productAttributes !== undefined ||
    payload.variantAttributes !== undefined ||
    payload.specificationAttributes !== undefined
  ) {
    const partitionResult = validateAttributePartitions({
      productAttributes: payload.productAttributes || [],
      variantAttributes: payload.variantAttributes || [],
      specificationAttributes: payload.specificationAttributes || [],
    });
    if (partitionResult.error) {
      return partitionResult;
    }
  }

  if (payload.variations !== undefined || payload.variantAttributes !== undefined) {
    const consistencyResult = validateVariationsAgainstVariantAttributes(
      payload.variations || [],
      payload.variantAttributes || [],
    );
    if (consistencyResult.error) {
      return consistencyResult;
    }
  }

  return { value: payload };
}
