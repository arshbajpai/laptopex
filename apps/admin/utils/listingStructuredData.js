import React from "react";
import { getSiteUrl } from "@/utils/seo";

const DEFAULT_SOCIAL_LINKS = [
  "https://www.instagram.com/laptopex/",
  "https://www.facebook.com/laptopex/",
];

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizePath(pathname = "/") {
  const value = normalizeText(pathname);
  if (!value || value === "/") {
    return "/";
  }
  const sanitized = value.replace(/^\/+|\/+$/g, "");
  return sanitized ? `/${sanitized}` : "/";
}

function toAbsoluteUrl(input, siteUrl) {
  const value = normalizeText(input);
  if (!value) {
    return siteUrl;
  }
  if (/^https?:\/\//i.test(value)) {
    return value;
  }
  const path = normalizePath(value);
  return path === "/" ? siteUrl : `${siteUrl}${path}`;
}

function normalizeResultUrls(items, siteUrl) {
  const seen = new Set();
  const urls = [];
  const rows = Array.isArray(items) ? items : [];

  rows.forEach((item) => {
    const raw = normalizeText(item?.url || item?.href || item);
    if (!raw) {
      return;
    }
    const absoluteUrl = toAbsoluteUrl(raw, siteUrl);
    if (!absoluteUrl || seen.has(absoluteUrl)) {
      return;
    }
    seen.add(absoluteUrl);
    urls.push(absoluteUrl);
  });

  return urls;
}

function buildBaseEntities({ siteUrl, organizationName, logoUrl, sameAs, language = "en-IN" }) {
  const organizationId = `${siteUrl}#organization`;
  const websiteId = `${siteUrl}#website`;

  return {
    organizationId,
    websiteId,
    entities: [
      {
        "@type": "Organization",
        "@id": organizationId,
        name: organizationName,
        url: `${siteUrl}/`,
        logo: {
          "@type": "ImageObject",
          "@id": `${siteUrl}#logo`,
          url: logoUrl,
        },
        sameAs,
      },
      {
        "@type": "WebSite",
        "@id": websiteId,
        url: `${siteUrl}/`,
        name: organizationName,
        publisher: {
          "@id": organizationId,
        },
        inLanguage: language,
        potentialAction: {
          "@type": "SearchAction",
          target: `${siteUrl}/search?q={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };
}

function buildBreadcrumbList({ id, items }) {
  return {
    "@type": "BreadcrumbList",
    "@id": id,
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.item,
    })),
  };
}

function buildItemList({ id, urls }) {
  return {
    "@type": "ItemList",
    "@id": id,
    itemListOrder: "https://schema.org/ItemListOrderAscending",
    numberOfItems: urls.length,
    itemListElement: urls.map((url, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url,
    })),
  };
}

function resolveSiteContext(data = {}) {
  const siteUrl = normalizeText(data.siteUrl || getSiteUrl()).replace(/\/+$/, "");
  const organizationName = normalizeText(data.organizationName) || "LaptopEx";
  const logoUrl = toAbsoluteUrl(data.logoUrl || "/logo.png", siteUrl);
  const sameAsInput = Array.isArray(data.sameAs) ? data.sameAs : DEFAULT_SOCIAL_LINKS;
  const sameAs = sameAsInput
    .map((item) => normalizeText(item))
    .filter((item) => /^https?:\/\//i.test(item));
  const language = normalizeText(data.inLanguage) || "en-IN";

  return { siteUrl, organizationName, logoUrl, sameAs, language };
}

export function generateCategorySchema(data = {}) {
  const { siteUrl, organizationName, logoUrl, sameAs, language } = resolveSiteContext(data);
  const pageUrl = toAbsoluteUrl(data.url || data.path || `/${normalizeText(data.slug)}`, siteUrl);
  const title = normalizeText(data.title) || "Category";
  const description = normalizeText(data.description) || "";
  const resultUrls = normalizeResultUrls(data.products, siteUrl);
  const collectionId = `${pageUrl}#collectionpage`;
  const breadcrumbId = `${pageUrl}#breadcrumb`;
  const itemListId = `${pageUrl}#itemlist`;
  const { organizationId, websiteId, entities } = buildBaseEntities({
    siteUrl,
    organizationName,
    logoUrl,
    sameAs,
    language,
  });

  const breadcrumb = buildBreadcrumbList({
    id: breadcrumbId,
    items: [
      { name: "Home", item: `${siteUrl}/` },
      { name: title, item: pageUrl },
    ],
  });

  const itemList = buildItemList({ id: itemListId, urls: resultUrls });

  const collectionPage = {
    "@type": "CollectionPage",
    "@id": collectionId,
    url: pageUrl,
    name: title,
    headline: title,
    description,
    isPartOf: { "@id": websiteId },
    breadcrumb: { "@id": breadcrumbId },
    mainEntity: { "@id": itemListId },
    inLanguage: language,
    about: { "@id": organizationId },
  };

  return {
    "@context": "https://schema.org",
    "@graph": [...entities, breadcrumb, itemList, collectionPage],
  };
}

export function generateStoreSchema(data = {}) {
  const mergedData = {
    ...data,
    title: normalizeText(data.title) || "LaptopEx Store",
    description:
      normalizeText(data.description) ||
      "Browse all available refurbished and second hand business laptops with filters for brand, processor, RAM, storage and price.",
    path: normalizeText(data.path) || "/store",
  };

  const schema = generateCategorySchema(mergedData);
  const pageUrl = toAbsoluteUrl(mergedData.url || mergedData.path, resolveSiteContext(mergedData).siteUrl);
  const graph = Array.isArray(schema?.["@graph"]) ? schema["@graph"] : [];

  const breadcrumb = graph.find((item) => item?.["@type"] === "BreadcrumbList");
  if (breadcrumb && Array.isArray(breadcrumb.itemListElement)) {
    breadcrumb.itemListElement = [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: `${resolveSiteContext(mergedData).siteUrl}/`,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Store",
        item: pageUrl,
      },
    ];
  }

  const collectionPage = graph.find((item) => item?.["@type"] === "CollectionPage");
  if (collectionPage) {
    collectionPage.name = "LaptopEx Store";
    collectionPage.headline = "LaptopEx Store";
  }

  return schema;
}

export function generateSearchPageSchema(data = {}) {
  const { siteUrl, organizationName, logoUrl, sameAs, language } = resolveSiteContext(data);
  const pageUrl = toAbsoluteUrl(data.url || "/search", siteUrl);
  const webpageId = `${pageUrl}#webpage`;
  const breadcrumbId = `${pageUrl}#breadcrumb`;
  const { websiteId, entities } = buildBaseEntities({
    siteUrl,
    organizationName,
    logoUrl,
    sameAs,
    language,
  });

  const breadcrumb = buildBreadcrumbList({
    id: breadcrumbId,
    items: [
      { name: "Home", item: `${siteUrl}/` },
      { name: "Search", item: pageUrl },
    ],
  });

  const pageSchema = {
    "@type": "WebPage",
    "@id": webpageId,
    url: pageUrl,
    name: "Search | LaptopEx",
    headline: "Search LaptopEx",
    description: "Search products, blogs and guides on LaptopEx using internal search.",
    about: "LaptopEx site search",
    breadcrumb: { "@id": breadcrumbId },
    isPartOf: { "@id": websiteId },
    inLanguage: language,
  };

  return {
    "@context": "https://schema.org",
    "@graph": [...entities, breadcrumb, pageSchema],
  };
}

export function generateSearchResultsSchema(data = {}) {
  const { siteUrl, organizationName, logoUrl, sameAs, language } = resolveSiteContext(data);
  const query = normalizeText(data.query);
  const encodedQuery = encodeURIComponent(query);
  const pageUrl = toAbsoluteUrl(data.url || `/search?q=${encodedQuery}`, siteUrl);
  const pageId = `${pageUrl}#searchresultspage`;
  const itemListId = `${pageUrl}#itemlist`;
  const breadcrumbId = `${pageUrl}#breadcrumb`;
  const resultUrls = normalizeResultUrls(data.results, siteUrl);
  const { websiteId, entities } = buildBaseEntities({
    siteUrl,
    organizationName,
    logoUrl,
    sameAs,
    language,
  });

  const breadcrumb = buildBreadcrumbList({
    id: breadcrumbId,
    items: [
      { name: "Home", item: `${siteUrl}/` },
      { name: "Search", item: `${siteUrl}/search` },
      { name: query ? `Search results for ${query}` : "Search results", item: pageUrl },
    ],
  });

  const itemList = buildItemList({ id: itemListId, urls: resultUrls });

  const pageSchema = {
    "@type": "SearchResultsPage",
    "@id": pageId,
    name: query ? `Search results for ${query}` : "Search results",
    headline: query ? `Search results for ${query}` : "Search results",
    url: pageUrl,
    mainEntity: { "@id": itemListId },
    breadcrumb: { "@id": breadcrumbId },
    isPartOf: { "@id": websiteId },
    inLanguage: language,
  };

  return {
    "@context": "https://schema.org",
    "@graph": [...entities, breadcrumb, itemList, pageSchema],
  };
}

export function generateSchemaScript(schema, id = "laptopex-page-schema") {
  if (!schema) {
    return null;
  }
  return React.createElement("script", {
    id,
    type: "application/ld+json",
    dangerouslySetInnerHTML: { __html: JSON.stringify(schema) },
  });
}

