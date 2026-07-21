import mongoose from "mongoose";
import { PAGE_TYPES } from "@/config/model-constants";
import { CITY_PAGE_TEMPLATE_IDS } from "@/config/city-page-cms";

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

function normalizeCityNameValue(value) {
  if (String(value || "").trim().toLowerCase() === "banglore") {
    return "Bangalore";
  }
  return value;
}

function normalizeSeo(value) {
  if (!isPlainObject(value)) {
    return { error: "seo must be an object." };
  }

  const normalized = {};

  if (value.metaTitle !== undefined) {
    const result = normalizeString(value.metaTitle, "seo.metaTitle");
    if (result.error) {
      return result;
    }
    normalized.metaTitle = result.value;
  }

  if (value.metaDescription !== undefined) {
    const result = normalizeString(value.metaDescription, "seo.metaDescription");
    if (result.error) {
      return result;
    }
    normalized.metaDescription = result.value;
  }

  if (value.ogTitle !== undefined) {
    const result = normalizeString(value.ogTitle, "seo.ogTitle");
    if (result.error) {
      return result;
    }
    normalized.ogTitle = result.value;
  }

  if (value.ogDescription !== undefined) {
    const result = normalizeString(value.ogDescription, "seo.ogDescription");
    if (result.error) {
      return result;
    }
    normalized.ogDescription = result.value;
  }

  if (value.ogImage !== undefined) {
    const result = normalizeString(value.ogImage, "seo.ogImage");
    if (result.error) {
      return result;
    }
    normalized.ogImage = result.value;
  }

  if (value.canonical !== undefined) {
    const result = normalizeString(value.canonical, "seo.canonical");
    if (result.error) {
      return result;
    }
    normalized.canonical = result.value;
  }

  if (value.index !== undefined) {
    if (typeof value.index !== "boolean") {
      return { error: "seo.index must be a boolean." };
    }
    normalized.index = value.index;
  }

  return { value: normalized };
}

function normalizeSections(value) {
  if (!Array.isArray(value)) {
    return { error: "sections must be an array." };
  }

  const normalized = [];

  for (let index = 0; index < value.length; index += 1) {
    const section = value[index];
    if (!isPlainObject(section)) {
      return { error: `sections[${index}] must be an object.` };
    }

    const typeResult = normalizeString(section.type, `sections[${index}].type`, {
      required: true,
    });
    if (typeResult.error) {
      return typeResult;
    }

    if (!isPlainObject(section.data)) {
      return { error: `sections[${index}].data must be an object.` };
    }

    normalized.push({
      type: typeResult.value,
      data: section.data,
    });
  }

  return { value: normalized };
}

function normalizeFaq(value) {
  if (!Array.isArray(value)) {
    return { error: "faq must be an array." };
  }

  const normalized = [];

  for (let index = 0; index < value.length; index += 1) {
    const item = value[index];
    if (!isPlainObject(item)) {
      return { error: `faq[${index}] must be an object.` };
    }

    const questionResult = normalizeString(item.question ?? "", `faq[${index}].question`);
    if (questionResult.error) {
      return questionResult;
    }

    const answerResult = normalizeString(item.answer ?? "", `faq[${index}].answer`);
    if (answerResult.error) {
      return answerResult;
    }

    normalized.push({
      question: questionResult.value,
      answer: answerResult.value,
    });
  }

  return { value: normalized };
}

export function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

export function parseIncludeDeletedParam(value) {
  if (value === null) {
    return { value: false };
  }

  const normalized = value.toLowerCase();
  if (normalized === "true") {
    return { value: true };
  }
  if (normalized === "false") {
    return { value: false };
  }

  return { error: "includeDeleted must be true or false." };
}

export function buildPagePayload(body, { partial = false } = {}) {
  if (!isPlainObject(body)) {
    return { error: "Request body must be a valid JSON object." };
  }

  const payload = {};

  if (body.title !== undefined) {
    const result = normalizeString(body.title, "title", { required: true });
    if (result.error) {
      return result;
    }
    payload.title = result.value;
  } else if (!partial) {
    return { error: "title is required." };
  }

  if (body.slug !== undefined) {
    const result = normalizeString(body.slug, "slug");
    if (result.error) {
      return result;
    }
    payload.slug = result.value;
  }

  if (body.pageType !== undefined) {
    if (!PAGE_TYPES.includes(body.pageType)) {
      return { error: `pageType must be one of: ${PAGE_TYPES.join(", ")}.` };
    }
    payload.pageType = body.pageType;
  }

  if (body.sections !== undefined) {
    const result = normalizeSections(body.sections);
    if (result.error) {
      return result;
    }
    payload.sections = result.value;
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

export function buildCityPagePayload(body, { partial = false } = {}) {
  if (!isPlainObject(body)) {
    return { error: "Request body must be a valid JSON object." };
  }

  const payload = {};

  if (body.cityName !== undefined) {
    const result = normalizeString(body.cityName, "cityName", { required: true });
    if (result.error) {
      return result;
    }
    payload.cityName = result.value;
  } else if (!partial) {
    return { error: "cityName is required." };
  }

  if (body.slug !== undefined) {
    const result = normalizeString(body.slug, "slug");
    if (result.error) {
      return result;
    }
    payload.slug = result.value;
  }

  if (body.templateId !== undefined) {
    const result = normalizeString(body.templateId, "templateId", { required: true });
    if (result.error) {
      return result;
    }

    if (!Object.values(CITY_PAGE_TEMPLATE_IDS).includes(result.value)) {
      return {
        error: `templateId must be one of: ${Object.values(CITY_PAGE_TEMPLATE_IDS).join(", ")}.`,
      };
    }

    payload.templateId = result.value;
  } else if (!partial) {
    return { error: "templateId is required." };
  }

  if (body.templateKey !== undefined) {
    const result = normalizeString(body.templateKey, "templateKey");
    if (result.error) {
      return result;
    }
    payload.templateKey = result.value;
  }

  if (body.status !== undefined) {
    const result = normalizeString(body.status, "status", { required: true });
    if (result.error) {
      return result;
    }

    if (!["draft", "public"].includes(result.value)) {
      return { error: "status must be either draft or public." };
    }

    payload.status = result.value;
  }

  if (body.datasets !== undefined) {
    if (!isPlainObject(body.datasets)) {
      return { error: "datasets must be an object." };
    }
    payload.datasets = body.datasets;
  }

  if (body.content !== undefined) {
    if (!isPlainObject(body.content)) {
      return { error: "content must be an object." };
    }
    payload.content = body.content;
  }

  if (body.happyCustomersPriorityCity !== undefined) {
    const result = normalizeString(body.happyCustomersPriorityCity, "happyCustomersPriorityCity");
    if (result.error) {
      return result;
    }
    payload.happyCustomersPriorityCity = normalizeCityNameValue(result.value) || null;
  }

  if (body.bannerImage !== undefined) {
    const result = normalizeString(body.bannerImage, "bannerImage");
    if (result.error) {
      return result;
    }
    payload.bannerImage = result.value;
  }

  if (body.introContent !== undefined) {
    const result = normalizeString(body.introContent, "introContent");
    if (result.error) {
      return result;
    }
    payload.introContent = result.value;
  }

  if (body.sections !== undefined) {
    const result = normalizeSections(body.sections);
    if (result.error) {
      return result;
    }
    payload.sections = result.value;
  }

  if (body.faq !== undefined) {
    const result = normalizeFaq(body.faq);
    if (result.error) {
      return result;
    }
    payload.faq = result.value;
  }

  if (body.seo !== undefined) {
    const result = normalizeSeo(body.seo);
    if (result.error) {
      return result;
    }
    payload.seo = result.value;
  }

  if (body.isDeleted !== undefined) {
    if (typeof body.isDeleted !== "boolean") {
      return { error: "isDeleted must be a boolean." };
    }
    payload.isDeleted = body.isDeleted;
  }

  return { value: payload };
}
