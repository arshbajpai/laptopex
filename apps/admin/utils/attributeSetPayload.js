import mongoose from "mongoose";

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

function normalizeAttributeItems(value) {
  if (!Array.isArray(value)) {
    return { error: "attributeItems must be an array." };
  }

  const unique = new Map();

  for (let index = 0; index < value.length; index += 1) {
    const item = value[index];
    if (!isPlainObject(item)) {
      return { error: `attributeItems[${index}] must be an object.` };
    }

    const attributeId =
      typeof item.attributeId === "string" ? item.attributeId.trim() : item.attributeId;

    if (!mongoose.Types.ObjectId.isValid(attributeId)) {
      return { error: `attributeItems[${index}].attributeId must be a valid ObjectId.` };
    }

    const sortOrderValue =
      item.sortOrder === undefined || item.sortOrder === null ? 0 : Number(item.sortOrder);
    if (!Number.isFinite(sortOrderValue) || sortOrderValue < 0) {
      return { error: `attributeItems[${index}].sortOrder must be a non-negative number.` };
    }

    unique.set(String(attributeId), {
      attributeId,
      sortOrder: sortOrderValue,
      addedAt: new Date(),
    });
  }

  const normalized = Array.from(unique.values()).sort((a, b) => a.sortOrder - b.sortOrder);
  return { value: normalized };
}

export function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

export function buildAttributeSetPayload(body, { partial = false } = {}) {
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

  if (body.isDeleted !== undefined) {
    const deletedResult = normalizeBoolean(body.isDeleted, "isDeleted");
    if (deletedResult.error) {
      return deletedResult;
    }
    payload.isDeleted = deletedResult.value;
  }

  if (body.isActive !== undefined) {
    const activeResult = normalizeBoolean(body.isActive, "isActive");
    if (activeResult.error) {
      return activeResult;
    }
    payload.isActive = activeResult.value;
  }

  if (body.attributeItems !== undefined) {
    const itemsResult = normalizeAttributeItems(body.attributeItems);
    if (itemsResult.error) {
      return itemsResult;
    }
    payload.attributes = itemsResult.value;
  }

  return { value: payload };
}
