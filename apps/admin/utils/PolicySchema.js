import { getSiteUrl } from "@/utils/seo";

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeSlug(slug = "") {
  const normalized = normalizeText(slug).replace(/^\/+|\/+$/g, "");
  return normalized;
}

export function generatePolicySchema(title, slug, description) {
  const siteUrl = normalizeText(getSiteUrl()).replace(/\/+$/, "") || "https://laptopex.com";
  const safeSlug = normalizeSlug(slug);
  const pageUrl = safeSlug ? `${siteUrl}/${safeSlug}` : siteUrl;
  const pageTitle = normalizeText(title) || "Policy";
  const pageDescription = normalizeText(description) || "";
  const organizationId = `${siteUrl}#organization`;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": organizationId,
        name: "LaptopEx",
        url: siteUrl,
        logo: {
          "@type": "ImageObject",
          url: `${siteUrl}/logo.png`,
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
            item: `${siteUrl}/`,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: pageTitle,
            item: pageUrl,
          },
        ],
      },
      {
        "@type": "WebPage",
        "@id": `${pageUrl}#webpage`,
        url: pageUrl,
        name: `${pageTitle} | LaptopEx`,
        description: pageDescription,
        inLanguage: "en-IN",
        isPartOf: {
          "@id": `${siteUrl}#website`,
        },
        breadcrumb: {
          "@id": `${pageUrl}#breadcrumb`,
        },
      },
    ],
  };
}

