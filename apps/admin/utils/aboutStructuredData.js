import { getSiteUrl } from "@/utils/seo";

const DEFAULT_DESCRIPTION =
  "LaptopEx is a trusted provider of refurbished business laptops in India offering high quality Dell, HP and Lenovo laptops with warranty and nationwide delivery.";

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

function pickSocialLinks(rawSocialLinks) {
  const source = rawSocialLinks && typeof rawSocialLinks === "object" ? rawSocialLinks : {};
  const entries = Object.entries(source)
    .map(([key, value]) => ({
      key: normalizeText(key).toLowerCase(),
      value: normalizeText(value),
    }))
    .filter((item) => /^https?:\/\//i.test(item.value));

  const instagram = entries.find(
    (item) => item.key.includes("instagram") || /instagram\.com/i.test(item.value),
  );
  const facebook = entries.find(
    (item) =>
      item.key.includes("facebook") || item.key === "fb" || /facebook\.com/i.test(item.value),
  );

  return [instagram?.value, facebook?.value].filter(Boolean);
}

export function generateAboutSchema(data = {}) {
  const siteUrl =
    normalizeText(data.siteUrl || getSiteUrl()).replace(/\/+$/, "") || "https://laptopex.com";
  const pageUrl = toAbsoluteUrl(data.pageUrl || "/aboutus", siteUrl);
  const organizationName = normalizeText(data.organizationName) || "LaptopEx";
  const organizationDescription = normalizeText(data.organizationDescription) || DEFAULT_DESCRIPTION;
  const logoUrl = toAbsoluteUrl(data.logoUrl || "/logo.png", siteUrl);
  const language = normalizeText(data.inLanguage) || "en-IN";
  const contactPhone = normalizeText(data.supportPhone) || "+91-7303134098";
  const pageName = normalizeText(data.pageName) || "About LaptopEx";
  const pageHeadline = normalizeText(data.pageHeadline) || "About LaptopEx";
  const pageDescription =
    normalizeText(data.pageDescription) ||
    "Learn about LaptopEx, a trusted provider of refurbished business laptops across India with warranty, quality assurance and customer support.";

  const socialLinks =
    Array.isArray(data.sameAs) && data.sameAs.length > 0
      ? data.sameAs.map((item) => normalizeText(item)).filter(Boolean)
      : pickSocialLinks(data.socialLinks);

  const organizationId = `${siteUrl}#organization`;
  const websiteId = `${siteUrl}#website`;
  const logoId = `${siteUrl}#logo`;
  const aboutPageId = `${pageUrl}#webpage`;
  const breadcrumbId = `${pageUrl}#breadcrumb`;

  const graph = [];

  if (data.includeBaseEntities !== false) {
    graph.push(
      {
        "@type": "Organization",
        "@id": organizationId,
        name: organizationName,
        url: siteUrl,
        logo: {
          "@type": "ImageObject",
          "@id": logoId,
          url: logoUrl,
        },
        description: organizationDescription,
        ...(socialLinks.length > 0 ? { sameAs: socialLinks } : {}),
        contactPoint: {
          "@type": "ContactPoint",
          telephone: contactPhone,
          contactType: "customer support",
          areaServed: "IN",
          availableLanguage: ["English", "Hindi"],
        },
      },
      {
        "@type": "WebSite",
        "@id": websiteId,
        url: siteUrl,
        name: organizationName,
        publisher: {
          "@id": organizationId,
        },
      },
    );
  }

  graph.push(
    {
      "@type": "AboutPage",
      "@id": aboutPageId,
      url: pageUrl,
      name: pageName,
      headline: pageHeadline,
      description: pageDescription,
      inLanguage: language,
      about: {
        "@id": organizationId,
      },
      isPartOf: {
        "@id": websiteId,
      },
      breadcrumb: {
        "@id": breadcrumbId,
      },
    },
    {
      "@type": "BreadcrumbList",
      "@id": breadcrumbId,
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
          name: "About Us",
          item: pageUrl,
        },
      ],
    },
  );

  return {
    "@context": "https://schema.org",
    "@graph": graph,
  };
}
