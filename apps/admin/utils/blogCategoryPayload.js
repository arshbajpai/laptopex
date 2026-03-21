import mongoose from "mongoose";
import slugify from "@/utils/slugify";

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

export function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

export function buildBlogCategoryPayload(body, { partial = false } = {}) {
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

  if (body.description !== undefined) {
    const descriptionResult = normalizeString(body.description, "description");
    if (descriptionResult.error) {
      return descriptionResult;
    }
    payload.description = descriptionResult.value;
  }

  if (body.isActive !== undefined) {
    const isActiveResult = normalizeBoolean(body.isActive, "isActive");
    if (isActiveResult.error) {
      return isActiveResult;
    }
    payload.isActive = isActiveResult.value;
  }

  if (body.isDeleted !== undefined) {
    const isDeletedResult = normalizeBoolean(body.isDeleted, "isDeleted");
    if (isDeletedResult.error) {
      return isDeletedResult;
    }
    payload.isDeleted = isDeletedResult.value;
  }

  return { value: payload };
}

