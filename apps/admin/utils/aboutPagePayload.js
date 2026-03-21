import { normalizeAboutPageData } from "@/config/about-page-defaults";

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function buildAboutPagePayload(body) {
  if (!isPlainObject(body)) {
    return { error: "Request body must be a valid JSON object." };
  }

  const source = isPlainObject(body.aboutPage) ? body.aboutPage : body;
  return {
    value: normalizeAboutPageData(source),
  };
}
