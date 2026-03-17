import mongoose from "mongoose";
import slugify from "@/utils/slugify";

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

function normalizeStringArray(value, fieldName) {
  if (!Array.isArray(value)) {
    return { error: `${fieldName} must be an array.` };
  }

  return {
    value: value
      .filter((item) => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean),
  };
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

function normalizeDate(value, fieldName) {
  if (value === null || value === "") {
    return { value: null };
  }

  if (typeof value !== "string" && !(value instanceof Date)) {
    return { error: `${fieldName} must be a valid date.` };
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return { error: `${fieldName} must be a valid date.` };
  }

  return { value: parsed };
}

export function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

export function buildBlogPayload(body, { partial = false } = {}) {
  if (!isPlainObject(body)) {
    return { error: "Request body must be a valid JSON object." };
  }

  const payload = {};

  if (body.title !== undefined) {
    const titleResult = normalizeString(body.title, "title", { required: true });
    if (titleResult.error) {
      return titleResult;
    }
    payload.title = titleResult.value;
  } else if (!partial) {
    return { error: "title is required." };
  }

  if (body.slug !== undefined) {
    const slugResult = normalizeString(body.slug, "slug", { required: true });
    if (slugResult.error) {
      return slugResult;
    }
    payload.slug = slugResult.value;
  }

  if (body.excerpt !== undefined) {
    const excerptResult = normalizeString(body.excerpt, "excerpt");
    if (excerptResult.error) {
      return excerptResult;
    }
    payload.excerpt = excerptResult.value;
  }

  if (body.content !== undefined) {
    const contentResult = normalizeString(body.content, "content");
    if (contentResult.error) {
      return contentResult;
    }
    payload.content = contentResult.value;
  }

  if (body.featuredImage !== undefined) {
    const featuredImageResult = normalizeString(body.featuredImage, "featuredImage");
    if (featuredImageResult.error) {
      return featuredImageResult;
    }
    payload.featuredImage = featuredImageResult.value;
  }

  if (body.author !== undefined) {
    const authorResult = normalizeString(body.author, "author");
    if (authorResult.error) {
      return authorResult;
    }
    payload.author = authorResult.value;
  }

  if (body.category !== undefined) {
    const categoryResult = normalizeString(body.category, "category");
    if (categoryResult.error) {
      return categoryResult;
    }
    payload.category = categoryResult.value;

    if (!body.categorySlug) {
      payload.categorySlug = slugify(categoryResult.value);
    }
  }

  if (body.categorySlug !== undefined) {
    const categorySlugResult = normalizeString(body.categorySlug, "categorySlug");
    if (categorySlugResult.error) {
      return categorySlugResult;
    }
    payload.categorySlug = slugify(categorySlugResult.value);
  }

  if (body.categories !== undefined) {
    const categoriesResult = normalizeStringArray(body.categories, "categories");
    if (categoriesResult.error) {
      return categoriesResult;
    }
    payload.categories = categoriesResult.value;
  }

  if (body.categorySlugs !== undefined) {
    const categorySlugsResult = normalizeStringArray(body.categorySlugs, "categorySlugs");
    if (categorySlugsResult.error) {
      return categorySlugsResult;
    }
    payload.categorySlugs = categorySlugsResult.value.map((item) => slugify(item)).filter(Boolean);
  }

  if (body.tags !== undefined) {
    const tagsResult = normalizeStringArray(body.tags, "tags");
    if (tagsResult.error) {
      return tagsResult;
    }
    payload.tags = tagsResult.value;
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

  if (body.publishedAt !== undefined) {
    const publishedAtResult = normalizeDate(body.publishedAt, "publishedAt");
    if (publishedAtResult.error) {
      return publishedAtResult;
    }
    payload.publishedAt = publishedAtResult.value;
  }

  if (body.seo !== undefined) {
    const seoResult = normalizeSeo(body.seo);
    if (seoResult.error) {
      return seoResult;
    }
    payload.seo = seoResult.value;
  }

  return { value: payload };
}
