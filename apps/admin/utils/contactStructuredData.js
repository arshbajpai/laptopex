import { getSiteUrl } from "@/utils/seo";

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

function buildPostalAddress(address = {}) {
  const streetAddress = normalizeText(address.streetAddress);
  const addressLocality = normalizeText(address.addressLocality);
  const addressRegion = normalizeText(address.addressRegion);
  const postalCode = normalizeText(address.postalCode);
  const addressCountry = normalizeText(address.addressCountry) || "IN";

  if (!streetAddress && !addressLocality && !addressRegion && !postalCode) {
    return null;
  }

  return {
    "@type": "PostalAddress",
    ...(streetAddress ? { streetAddress } : {}),
    ...(addressLocality ? { addressLocality } : {}),
    ...(addressRegion ? { addressRegion } : {}),
    ...(postalCode ? { postalCode } : {}),
    addressCountry,
  };
}

export function generateContactSchema(data = {}) {
  const siteUrl =
    normalizeText(data.siteUrl || getSiteUrl()).replace(/\/+$/, "") || "https://laptopex.com";
  const pageUrl = toAbsoluteUrl(data.pageUrl || "/contact", siteUrl);
  const organizationName = normalizeText(data.organizationName) || "LaptopEx";
  const logoUrl = toAbsoluteUrl(data.logoUrl || "/logo.png", siteUrl);
  const language = normalizeText(data.inLanguage) || "en-IN";
  const contactPageName = normalizeText(data.pageName) || "Contact LaptopEx";
  const contactPageHeadline = normalizeText(data.pageHeadline) || "Contact LaptopEx";
  const contactPageDescription =
    normalizeText(data.pageDescription) ||
    "Get in touch with LaptopEx for refurbished laptop sales, support, or business enquiries.";

  const phone = normalizeText(data.phone) || "+91-7303134098";
  const supportEmail = normalizeText(data.supportEmail) || "support@laptopex.com";
  const salesEmail = normalizeText(data.salesEmail) || "sales@laptopex.com";

  const socialLinks =
    Array.isArray(data.sameAs) && data.sameAs.length > 0
      ? data.sameAs.map((item) => normalizeText(item)).filter(Boolean)
      : pickSocialLinks(data.socialLinks);

  const organizationId = `${siteUrl}#organization`;
  const websiteId = `${siteUrl}#website`;
  const logoId = `${siteUrl}#logo`;
  const pageId = `${pageUrl}#webpage`;
  const breadcrumbId = `${pageUrl}#breadcrumb`;
  const supportContactId = `${pageUrl}#contactpoint-support`;
  const salesContactId = `${pageUrl}#contactpoint-sales`;
  const postalAddressId = `${pageUrl}#postaladdress`;
  const postalAddress = buildPostalAddress(data.postalAddress);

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
        ...(socialLinks.length > 0 ? { sameAs: socialLinks } : {}),
        contactPoint: [{ "@id": supportContactId }, { "@id": salesContactId }],
        ...(postalAddress ? { address: { "@id": postalAddressId } } : {}),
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
      "@type": "ContactPoint",
      "@id": supportContactId,
      telephone: phone,
      contactType: "customer support",
      areaServed: "IN",
      availableLanguage: ["English", "Hindi"],
      email: supportEmail,
    },
    {
      "@type": "ContactPoint",
      "@id": salesContactId,
      telephone: phone,
      contactType: "sales",
      areaServed: "IN",
      availableLanguage: ["English", "Hindi"],
      email: salesEmail,
    },
    {
      "@type": "ContactPage",
      "@id": pageId,
      url: pageUrl,
      name: contactPageName,
      headline: contactPageHeadline,
      description: contactPageDescription,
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
          name: "Contact",
          item: pageUrl,
        },
      ],
    },
  );

  if (postalAddress) {
    graph.push({
      "@type": "PostalAddress",
      "@id": postalAddressId,
      ...postalAddress,
    });
  }

  return {
    "@context": "https://schema.org",
    "@graph": graph,
  };
}
