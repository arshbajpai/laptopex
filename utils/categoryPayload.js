import mongoose from "mongoose";

const SEO_KEYS = ["metaTitle", "metaDescription", "ogTitle", "ogDescription", "ogImage", "canonical"];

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

function normalizeSeo(value) {
  if (!isPlainObject(value)) {
    return { error: "seo must be an object." };
  }

  const normalizedSeo = {};

  for (const key of SEO_KEYS) {
    if (value[key] !== undefined) {
      const stringResult = normalizeString(value[key], `seo.${key}`);
      if (stringResult.error) {
        return stringResult;
      }
      normalizedSeo[key] = stringResult.value;
    }
  }

  if (value.index !== undefined) {
    const boolResult = normalizeBoolean(value.index, "seo.index");
    if (boolResult.error) {
      return boolResult;
    }
    normalizedSeo.index = boolResult.value;
  }

  return { value: normalizedSeo };
}

export function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

export function buildCategoryPayload(body, { partial = false } = {}) {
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

  if (body.description !== undefined) {
    const result = normalizeString(body.description, "description");
    if (result.error) {
      return result;
    }
    payload.description = result.value;
  }

  if (body.image !== undefined) {
    const result = normalizeString(body.image, "image");
    if (result.error) {
      return result;
    }
    payload.image = result.value;
  }

  if (body.slug !== undefined) {
    const result = normalizeString(body.slug, "slug", { required: true });
    if (result.error) {
      return result;
    }
    payload.slug = result.value;
  }

  if (body.isActive !== undefined) {
    const result = normalizeBoolean(body.isActive, "isActive");
    if (result.error) {
      return result;
    }
    payload.isActive = result.value;
  }

  if (body.isFeatured !== undefined) {
    const result = normalizeBoolean(body.isFeatured, "isFeatured");
    if (result.error) {
      return result;
    }
    payload.isFeatured = result.value;
  }

  if (body.seo !== undefined) {
    const result = normalizeSeo(body.seo);
    if (result.error) {
      return result;
    }
    payload.seo = result.value;
  }

  if (body.parentId !== undefined) {
    if (body.parentId === null || body.parentId === "") {
      payload.parentId = null;
    } else {
      const parentId = typeof body.parentId === "string" ? body.parentId.trim() : body.parentId;
      if (!isValidObjectId(parentId)) {
        return { error: "parentId must be a valid ObjectId." };
      }
      payload.parentId = parentId;
    }
  }

  if (body.isDeleted !== undefined) {
    const result = normalizeBoolean(body.isDeleted, "isDeleted");
    if (result.error) {
      return result;
    }
    payload.isDeleted = result.value;
  }

  return { value: payload };
}
