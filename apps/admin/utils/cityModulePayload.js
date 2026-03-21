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

function normalizeHref(value) {
  const stringResult = normalizeString(value, "href", { required: true });
  if (stringResult.error) {
    return stringResult;
  }

  const href = stringResult.value;
  if (/^https?:\/\//i.test(href)) {
    return { value: href };
  }

  return { value: `/${href.replace(/^\/+/, "")}` };
}

export function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

export function buildCityModulePayload(body, { partial = false } = {}) {
  if (!isPlainObject(body)) {
    return { error: "Request body must be a valid JSON object." };
  }

  const payload = {};

  if (body.cityName !== undefined) {
    const nameResult = normalizeString(body.cityName, "cityName", { required: true });
    if (nameResult.error) {
      return nameResult;
    }
    payload.cityName = nameResult.value;
  } else if (!partial) {
    return { error: "cityName is required." };
  }

  if (body.href !== undefined) {
    const hrefResult = normalizeHref(body.href);
    if (hrefResult.error) {
      return hrefResult;
    }
    payload.href = hrefResult.value;
  } else if (!partial) {
    return { error: "href is required." };
  }

  if (body.isActive !== undefined) {
    const activeResult = normalizeBoolean(body.isActive, "isActive");
    if (activeResult.error) {
      return activeResult;
    }
    payload.isActive = activeResult.value;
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
