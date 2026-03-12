import fs from "node:fs";
import path from "node:path";
import { getStaticPageDefinitionBySlug, STATIC_PAGE_DEFINITIONS } from "@/config/static-pages-config";
import { DEFAULT_GLOBAL_OG_IMAGE } from "@/config/seo-defaults";

const PAGE_CACHE = new Map();

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function readDefaultHtmlForSlug(slug) {
  try {
    const filePath = path.join(process.cwd(), "content", "static-pages", `${slug}.html`);
    if (!fs.existsSync(filePath)) {
      return "";
    }
    return fs.readFileSync(filePath, "utf8").trim();
  } catch {
    return "";
  }
}

function createDefaultFallbackPage(slug) {
  const definition = getStaticPageDefinitionBySlug(slug);
  if (!definition) {
    return null;
  }

  const content = readDefaultHtmlForSlug(slug);
  if (!content) {
    return {
      title: definition.title,
      slug: definition.slug,
      pageType: "static",
      sections: [],
      seo: {
        metaTitle: definition.metaTitle,
        metaDescription: definition.metaDescription,
        ogTitle: definition.metaTitle,
        ogDescription: definition.metaDescription,
        ogImage: DEFAULT_GLOBAL_OG_IMAGE,
        canonical: `/${definition.slug}`,
        index: true,
      },
      isDeleted: false,
    };
  }

  return {
    title: definition.title,
    slug: definition.slug,
    pageType: "static",
    sections: [
      {
        type: "textBlock",
        data: {
          heading: "",
          content,
        },
      },
    ],
    seo: {
      metaTitle: definition.metaTitle,
      metaDescription: definition.metaDescription,
      ogTitle: definition.metaTitle,
      ogDescription: definition.metaDescription,
      ogImage: DEFAULT_GLOBAL_OG_IMAGE,
      canonical: `/${definition.slug}`,
      index: true,
    },
    isDeleted: false,
  };
}

export function getDefaultStaticPageBySlug(slug) {
  if (typeof slug !== "string" || !slug.trim()) {
    return null;
  }

  const normalizedSlug = slug.trim().toLowerCase();

  if (!PAGE_CACHE.has(normalizedSlug)) {
    PAGE_CACHE.set(normalizedSlug, createDefaultFallbackPage(normalizedSlug));
  }

  const value = PAGE_CACHE.get(normalizedSlug);
  return value ? clone(value) : null;
}

export function getDefaultStaticPageSummaries() {
  return STATIC_PAGE_DEFINITIONS.map((item) => ({
    slug: item.slug,
    title: item.title,
    metaTitle: item.metaTitle,
    metaDescription: item.metaDescription,
    ogTitle: item.metaTitle,
    ogDescription: item.metaDescription,
    ogImage: DEFAULT_GLOBAL_OG_IMAGE,
  }));
}

