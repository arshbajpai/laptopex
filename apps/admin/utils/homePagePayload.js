import { normalizeHomePageData } from "@/config/home-page-defaults";

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function buildHomePagePayload(body) {
  if (!isPlainObject(body)) {
    return { error: "Request body must be a valid JSON object." };
  }

  const source = isPlainObject(body.homePage) ? body.homePage : body;
  return {
    value: normalizeHomePageData(source),
  };
}
