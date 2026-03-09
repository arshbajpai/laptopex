import mongoose from "mongoose";
import slugify from "./slugify";

export const ATTRIBUTE_TYPES = ["product", "variant", "specification"];
export const ATTRIBUTE_INPUT_TYPES = ["dropdown", "text", "number"];
export const ATTRIBUTE_STATUS = ["active", "inactive"];

const LEGACY_PRODUCT_ATTRIBUTE_KEYS = [
  "processor",
  "ram",
  "storage",
  "screenSize",
  "generation",
  "custom",
];

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function normalizeString(value, fieldName, { required = false } = {}) {
  if (typeof value !== "string") {
    return { error: `${fieldName} must be a string.` };
  }

  const trimmed = value.trim();
  if (required && !trimmed) {
    return { error: `${fieldName} is required.` };
  }

  return { value: trimmed };
}

function normalizeBoolean(value, fieldName) {
  if (typeof value !== "boolean") {
    return { error: `${fieldName} must be a boolean.` };
  }

  return { value };
}

function normalizeNumber(value, fieldName) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return { error: `${fieldName} must be a valid number.` };
  }

  return { value: parsed };
}

function normalizeEnum(value, fieldName, values) {
  if (typeof value !== "string") {
    return { error: `${fieldName} must be a string.` };
  }
  const normalized = value.trim().toLowerCase();
  if (!values.includes(normalized)) {
    return { error: `${fieldName} must be one of: ${values.join(", ")}.` };
  }
  return { value: normalized };
}

function normalizeCode(value, fieldName = "code") {
  if (typeof value !== "string") {
    return { error: `${fieldName} must be a string.` };
  }
  const normalized = slugify(value).replace(/-/g, "_");
  if (!normalized) {
    return { error: `${fieldName} is required.` };
  }
  if (!/^[a-z0-9_]{2,64}$/.test(normalized)) {
    return { error: `${fieldName} format is invalid.` };
  }
  return { value: normalized };
}

function normalizeLegacyProductKey(value) {
  if (typeof value !== "string") {
    return { error: "productAttributeKey must be a string." };
  }

  const normalized = value.trim();
  if (!LEGACY_PRODUCT_ATTRIBUTE_KEYS.includes(normalized)) {
    return {
      error: `productAttributeKey must be one of: ${LEGACY_PRODUCT_ATTRIBUTE_KEYS.join(", ")}.`,
    };
  }
  return { value: normalized };
}

function normalizeTerms(value) {
  if (!Array.isArray(value)) {
    return { error: "terms must be an array." };
  }

  const terms = [];
  const seen = new Set();

  for (let index = 0; index < value.length; index += 1) {
    const term = value[index];
    if (!isPlainObject(term)) {
      return { error: `terms[${index}] must be an object.` };
    }

    const nameResult = normalizeString(term.name, `terms[${index}].name`, { required: true });
    if (nameResult.error) {
      return nameResult;
    }

    const slugRaw =
      term.slug !== undefined ? String(term.slug).trim() : slugify(nameResult.value);
    const slug = slugify(slugRaw);
    if (!slug) {
      return { error: `terms[${index}].slug is invalid.` };
    }

    if (seen.has(slug)) {
      continue;
    }
    seen.add(slug);

    const normalizedTerm = {
      name: nameResult.value,
      slug,
    };

    if (term.source !== undefined) {
      if (!isPlainObject(term.source)) {
        return { error: `terms[${index}].source must be an object.` };
      }

      if (term.source.wpTermId !== undefined && term.source.wpTermId !== null) {
        const wpTermResult = normalizeNumber(term.source.wpTermId, `terms[${index}].source.wpTermId`);
        if (wpTermResult.error) {
          return wpTermResult;
        }

        normalizedTerm.source = { wpTermId: wpTermResult.value };
      }
    }

    terms.push(normalizedTerm);
  }

  return { value: terms };
}

function normalizeSource(value) {
  if (!isPlainObject(value)) {
    return { error: "source must be an object." };
  }

  const source = {};

  if (value.platform !== undefined) {
    const platformResult = normalizeString(value.platform, "source.platform");
    if (platformResult.error) {
      return platformResult;
    }
    source.platform = platformResult.value || "legacy-import";
  }

  if (value.wpTaxonomy !== undefined) {
    const taxonomyResult = normalizeString(value.wpTaxonomy, "source.wpTaxonomy");
    if (taxonomyResult.error) {
      return taxonomyResult;
    }
    source.wpTaxonomy = taxonomyResult.value.toLowerCase();
  }

  if (value.wpAttributeId !== undefined && value.wpAttributeId !== null) {
    const idResult = normalizeNumber(value.wpAttributeId, "source.wpAttributeId");
    if (idResult.error) {
      return idResult;
    }
    source.wpAttributeId = idResult.value;
  }

  return { value: source };
}

export function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

export function buildAttributePayload(body, { partial = false } = {}) {
  if (!isPlainObject(body)) {
    return { error: "Request body must be a valid JSON object." };
  }

  const payload = {};

  if (body.name !== undefined) {
    const nameResult = normalizeString(body.name, "name", { required: true });
    if (nameResult.error) {
      return nameResult;
    }
    payload.name = nameResult.value;
  } else if (!partial) {
    return { error: "name is required." };
  }

  if (body.slug !== undefined) {
    const slugResult = normalizeString(body.slug, "slug", { required: true });
    if (slugResult.error) {
      return slugResult;
    }
    payload.slug = slugify(slugResult.value);
  }

  if (body.code !== undefined || body.attributeCode !== undefined) {
    const codeResult = normalizeCode(
      body.code !== undefined ? body.code : body.attributeCode,
      "attributeCode",
    );
    if (codeResult.error) {
      return codeResult;
    }
    payload.code = codeResult.value;
  } else if (!partial) {
    payload.code = slugify(String(body.name || "")).replace(/-/g, "_");
  }

  if (body.description !== undefined) {
    const descriptionResult = normalizeString(body.description, "description");
    if (descriptionResult.error) {
      return descriptionResult;
    }
    payload.description = descriptionResult.value;
  }

  if (body.attributeType !== undefined) {
    const typeResult = normalizeEnum(body.attributeType, "attributeType", ATTRIBUTE_TYPES);
    if (typeResult.error) {
      return typeResult;
    }
    payload.attributeType = typeResult.value;
  }

  if (body.inputType !== undefined) {
    const inputTypeResult = normalizeEnum(body.inputType, "inputType", ATTRIBUTE_INPUT_TYPES);
    if (inputTypeResult.error) {
      return inputTypeResult;
    }
    payload.inputType = inputTypeResult.value;
  }

  if (body.productAttributeKey !== undefined) {
    const keyResult = normalizeLegacyProductKey(body.productAttributeKey);
    if (keyResult.error) {
      return keyResult;
    }
    payload.productAttributeKey = keyResult.value;
  }

  if (body.terms !== undefined) {
    const termsResult = normalizeTerms(body.terms);
    if (termsResult.error) {
      return termsResult;
    }
    payload.terms = termsResult.value;
  }

  if (body.source !== undefined) {
    const sourceResult = normalizeSource(body.source);
    if (sourceResult.error) {
      return sourceResult;
    }
    payload.source = sourceResult.value;
  }

  if (body.sortOrder !== undefined) {
    const sortOrderResult = normalizeNumber(body.sortOrder, "sortOrder");
    if (sortOrderResult.error) {
      return sortOrderResult;
    }
    payload.sortOrder = sortOrderResult.value;
  }

  if (body.useInFilter !== undefined || body.enableFilter !== undefined) {
    const filterResult = normalizeBoolean(
      body.useInFilter !== undefined ? body.useInFilter : body.enableFilter,
      "enableFilter",
    );
    if (filterResult.error) {
      return filterResult;
    }
    payload.useInFilter = filterResult.value;
  }

  if (body.useInSchema !== undefined || body.enableSchema !== undefined) {
    const schemaResult = normalizeBoolean(
      body.useInSchema !== undefined ? body.useInSchema : body.enableSchema,
      "enableSchema",
    );
    if (schemaResult.error) {
      return schemaResult;
    }
    payload.useInSchema = schemaResult.value;
  }

  if (body.status !== undefined) {
    const statusResult = normalizeEnum(body.status, "status", ATTRIBUTE_STATUS);
    if (statusResult.error) {
      return statusResult;
    }
    payload.status = statusResult.value;
    payload.isActive = statusResult.value === "active";
  }

  if (body.isActive !== undefined) {
    const activeResult = normalizeBoolean(body.isActive, "isActive");
    if (activeResult.error) {
      return activeResult;
    }
    payload.isActive = activeResult.value;
    payload.status = activeResult.value ? "active" : "inactive";
  }

  if (body.isDeleted !== undefined) {
    const deletedResult = normalizeBoolean(body.isDeleted, "isDeleted");
    if (deletedResult.error) {
      return deletedResult;
    }
    payload.isDeleted = deletedResult.value;
  }

  return { value: payload };
}
