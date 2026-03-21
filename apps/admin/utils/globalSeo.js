import { cache } from "react";
import connectToDatabase from "@/lib/mongodb";
import SeoSettings from "@/models/SeoSettings";
import { createDefaultGlobalSeo } from "@/config/seo-defaults";
import { buildAbsoluteUrl, resolveCanonicalUrl } from "@/utils/seo";

function normalizeText(value) {
  return String(value || "").trim();
}

function toAbsoluteImageUrl(value) {
  const normalized = normalizeText(value);
  if (!normalized) {
    return "";
  }

  if (/^https?:\/\//i.test(normalized)) {
    return normalized;
  }

  const pathname = normalized.startsWith("/")
    ? normalized
    : `/${normalized.replace(/^\/+/, "")}`;
  return buildAbsoluteUrl(pathname);
}

export function normalizeGlobalSeoDefaults(input) {
  const source = input && typeof input === "object" ? input : {};
  const defaults = createDefaultGlobalSeo();
  return {
    defaultMetaTitle: normalizeText(source.defaultMetaTitle) || defaults.defaultMetaTitle,
    defaultMetaDescription:
      normalizeText(source.defaultMetaDescription) || defaults.defaultMetaDescription,
    defaultOgTitle: normalizeText(source.defaultOgTitle) || defaults.defaultOgTitle,
    defaultOgDescription:
      normalizeText(source.defaultOgDescription) || defaults.defaultOgDescription,
    defaultOgImage: toAbsoluteImageUrl(source.defaultOgImage) || toAbsoluteImageUrl(defaults.defaultOgImage),
  };
}

const getGlobalSeoDefaultsCached = cache(async () => {
  try {
    await connectToDatabase();
    const settings = await SeoSettings.findOne({}).sort({ updatedAt: -1 }).lean();
    return normalizeGlobalSeoDefaults(settings);
  } catch {
    return normalizeGlobalSeoDefaults({});
  }
});

export async function getGlobalSeoDefaults() {
  return getGlobalSeoDefaultsCached();
}

export function buildMetadataWithGlobalSeo({
  seo = {},
  pathname = "/",
  fallbackTitle = "",
  fallbackDescription = "",
  fallbackOgImage = "",
  globalDefaults = createDefaultGlobalSeo(),
} = {}) {
  const canonical = resolveCanonicalUrl({
    canonical: seo?.canonical,
    pathname,
  });
  const title = normalizeText(seo?.metaTitle) || normalizeText(fallbackTitle) || globalDefaults.defaultMetaTitle;
  const description =
    normalizeText(seo?.metaDescription) ||
    normalizeText(fallbackDescription) ||
    globalDefaults.defaultMetaDescription;

  const ogTitle = normalizeText(seo?.ogTitle) || title || globalDefaults.defaultOgTitle;
  const ogDescription = normalizeText(seo?.ogDescription) || description || globalDefaults.defaultOgDescription;
  const ogImage =
    toAbsoluteImageUrl(seo?.ogImage) ||
    toAbsoluteImageUrl(fallbackOgImage) ||
    toAbsoluteImageUrl(globalDefaults.defaultOgImage);

  return {
    title,
    description,
    alternates: {
      canonical,
    },
    robots: seo?.index === false ? { index: false, follow: false } : { index: true, follow: true },
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      url: canonical,
      type: "website",
      ...(ogImage ? { images: [{ url: ogImage }] } : {}),
    },
  };
}
