import { getSiteUrl } from "@/utils/seo";

const DEFAULT_SAME_AS = [
  "https://www.instagram.com/laptopex/",
  "https://www.facebook.com/laptopex/",
];

function normalizeText(value) {
  return String(value || "").trim();
}

function toAbsoluteUrl(input, siteUrl) {
  const value = normalizeText(input);
  if (!value) {
    return siteUrl;
  }

  if (/^https?:\/\//i.test(value)) {
    return value;
  }

  const normalizedPath = value.startsWith("/") ? value : `/${value.replace(/^\/+/, "")}`;
  return `${siteUrl}${normalizedPath}`;
}

function resolveSiteContext(data = {}) {
  const siteUrl = normalizeText(data.siteUrl || getSiteUrl()).replace(/\/+$/, "") || "https://laptopex.com";
  const organizationName = normalizeText(data.organizationName) || "LaptopEx";
  const logoUrl = toAbsoluteUrl(data.logoUrl || "/logo.png", siteUrl);
  const sameAs = Array.isArray(data.sameAs) && data.sameAs.length > 0 ? data.sameAs : DEFAULT_SAME_AS;

  return {
    siteUrl,
    organizationName,
    logoUrl,
    sameAs: sameAs.map((item) => normalizeText(item)).filter(Boolean),
    language: normalizeText(data.language) || "en-IN",
  };
}

function createBaseGraph(context) {
  return [
    {
      "@type": "Organization",
      "@id": `${context.siteUrl}#organization`,
      name: context.organizationName,
      url: context.siteUrl,
      logo: {
        "@type": "ImageObject",
        "@id": `${context.siteUrl}#logo`,
        url: context.logoUrl,
      },
      ...(context.sameAs.length > 0 ? { sameAs: context.sameAs } : {}),
    },
    {
      "@type": "WebSite",
      "@id": `${context.siteUrl}#website`,
      url: context.siteUrl,
      name: context.organizationName,
      publisher: {
        "@id": `${context.siteUrl}#organization`,
      },
    },
  ];
}

function toItemListElement(items = [], siteUrl = "") {
  return (Array.isArray(items) ? items : [])
    .map((item) => {
      if (!item) {
        return "";
      }
      if (typeof item === "string") {
        return toAbsoluteUrl(item, siteUrl);
      }
      return toAbsoluteUrl(item.url || item.href || "", siteUrl);
    })
    .filter(Boolean)
    .map((url, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url,
    }));
}

export function generateBlogListingSchema(data = {}) {
  const context = resolveSiteContext(data);
  const pageUrl = toAbsoluteUrl(data.pageUrl || "/blogs", context.siteUrl);
  const itemListElement = toItemListElement(data.blogUrls || [], context.siteUrl);

  return {
    "@context": "https://schema.org",
    "@graph": [
      ...createBaseGraph(context),
      {
        "@type": "CollectionPage",
        "@id": `${pageUrl}#webpage`,
        url: pageUrl,
        name: normalizeText(data.name) || "LaptopEx Blog",
        headline: normalizeText(data.headline) || "LaptopEx Blog",
        description:
          normalizeText(data.description) ||
          "Read guides and insights about refurbished laptops, buying tips and technology updates.",
        isPartOf: {
          "@id": `${context.siteUrl}#website`,
        },
        inLanguage: context.language,
        mainEntity: {
          "@id": `${pageUrl}#itemlist`,
        },
        breadcrumb: {
          "@id": `${pageUrl}#breadcrumb`,
        },
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${pageUrl}#breadcrumb`,
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: `${context.siteUrl}/`,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Blog",
            item: pageUrl,
          },
        ],
      },
      {
        "@type": "ItemList",
        "@id": `${pageUrl}#itemlist`,
        numberOfItems: itemListElement.length,
        itemListOrder: "https://schema.org/ItemListOrderAscending",
        itemListElement,
      },
    ],
  };
}

export function generateAuthorSchema(authorData = {}) {
  const context = resolveSiteContext(authorData);
  const slug = normalizeText(authorData.slug);
  const pageUrl = toAbsoluteUrl(authorData.pageUrl || `/author/${slug}`, context.siteUrl);
  const authorName = normalizeText(authorData.authorName) || "LaptopEx";
  const itemListElement = toItemListElement(authorData.blogUrls || [], context.siteUrl);

  return {
    "@context": "https://schema.org",
    "@graph": [
      ...createBaseGraph(context),
      {
        "@type": "Person",
        "@id": `${pageUrl}#person`,
        name: authorName,
        url: pageUrl,
      },
      {
        "@type": "ProfilePage",
        "@id": `${pageUrl}#webpage`,
        url: pageUrl,
        name: `${authorName} | LaptopEx`,
        inLanguage: context.language,
        isPartOf: {
          "@id": `${context.siteUrl}#website`,
        },
        mainEntity: {
          "@id": `${pageUrl}#person`,
        },
        breadcrumb: {
          "@id": `${pageUrl}#breadcrumb`,
        },
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${pageUrl}#breadcrumb`,
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: `${context.siteUrl}/`,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: authorName,
            item: pageUrl,
          },
        ],
      },
      {
        "@type": "ItemList",
        "@id": `${pageUrl}#itemlist`,
        numberOfItems: itemListElement.length,
        itemListOrder: "https://schema.org/ItemListOrderAscending",
        itemListElement,
      },
    ],
  };
}

export function generateCheckoutSchema(data = {}) {
  const context = resolveSiteContext(data);
  const pageUrl = toAbsoluteUrl(data.pageUrl || "/checkout", context.siteUrl);

  return {
    "@context": "https://schema.org",
    "@graph": [
      ...createBaseGraph(context),
      {
        "@type": "WebPage",
        "@id": `${pageUrl}#webpage`,
        url: pageUrl,
        name: normalizeText(data.name) || "Checkout | LaptopEx",
        description:
          normalizeText(data.description) || "Complete your order securely on LaptopEx checkout.",
        inLanguage: context.language,
        isPartOf: {
          "@id": `${context.siteUrl}#website`,
        },
        breadcrumb: {
          "@id": `${pageUrl}#breadcrumb`,
        },
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${pageUrl}#breadcrumb`,
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: `${context.siteUrl}/`,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Checkout",
            item: pageUrl,
          },
        ],
      },
    ],
  };
}

export function generateThankYouSchema(orderData = {}) {
  const context = resolveSiteContext(orderData);
  const pageUrl = toAbsoluteUrl(orderData.pageUrl || "/thank-you", context.siteUrl);
  const orderId = normalizeText(orderData.orderId);

  return {
    "@context": "https://schema.org",
    "@graph": [
      ...createBaseGraph(context),
      {
        "@type": "WebPage",
        "@id": `${pageUrl}#webpage`,
        url: pageUrl,
        name: normalizeText(orderData.name) || "Order Confirmation | LaptopEx",
        description:
          normalizeText(orderData.description) ||
          "Thank you for your enquiry or order. LaptopEx will contact you shortly.",
        inLanguage: context.language,
        isPartOf: {
          "@id": `${context.siteUrl}#website`,
        },
        breadcrumb: {
          "@id": `${pageUrl}#breadcrumb`,
        },
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${pageUrl}#breadcrumb`,
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: `${context.siteUrl}/`,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Thank You",
            item: pageUrl,
          },
        ],
      },
      {
        "@type": "Order",
        "@id": `${pageUrl}#order`,
        ...(orderId ? { orderNumber: orderId } : {}),
        orderStatus: "https://schema.org/OrderProcessing",
        seller: {
          "@id": `${context.siteUrl}#organization`,
        },
      },
    ],
  };
}
