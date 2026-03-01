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

function normalizeProductItems(value) {
  if (!Array.isArray(value)) {
    return { error: "productItems must be an array." };
  }

  const unique = new Map();

  for (let index = 0; index < value.length; index += 1) {
    const item = value[index];
    if (!isPlainObject(item)) {
      return { error: `productItems[${index}] must be an object.` };
    }

    const productId =
      typeof item.productId === "string" ? item.productId.trim() : item.productId;

    if (!mongoose.Types.ObjectId.isValid(productId)) {
      return { error: `productItems[${index}].productId must be a valid ObjectId.` };
    }

    const priorityValue =
      item.priority === undefined || item.priority === null ? 0 : Number(item.priority);
    if (!Number.isFinite(priorityValue) || priorityValue < 0) {
      return { error: `productItems[${index}].priority must be a non-negative number.` };
    }

    unique.set(String(productId), {
      productId,
      priority: priorityValue,
      addedAt: new Date(),
    });
  }

  const normalized = Array.from(unique.values()).sort((a, b) => a.priority - b.priority);
  return { value: normalized };
}

export function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

export function buildProductDataSetPayload(body, { partial = false } = {}) {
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

  if (body.productItems !== undefined) {
    const itemsResult = normalizeProductItems(body.productItems);
    if (itemsResult.error) {
      return itemsResult;
    }
    payload.products = itemsResult.value;
  }

  return { value: payload };
}
