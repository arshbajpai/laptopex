import { getSiteUrl } from "@/utils/seo";

const DEFAULT_FAQS = [
  {
    question: "How can I raise a support ticket?",
    answer:
      "You can raise a support ticket by filling the support form on the LaptopEx support page.",
  },
  {
    question: "How can I track my support ticket?",
    answer: "Use the track ticket option on the support page using your ticket ID.",
  },
  {
    question: "How long does LaptopEx support take to respond?",
    answer: "LaptopEx support team usually responds within 24 hours.",
  },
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
    (item) => item.key.includes("facebook") || item.key === "fb" || /facebook\.com/i.test(item.value),
  );
  const youtube = entries.find(
    (item) => item.key.includes("youtube") || item.key === "yt" || /youtube\.com|youtu\.be/i.test(item.value),
  );

  return [instagram?.value, facebook?.value, youtube?.value].filter(Boolean);
}

export function generateSupportSchema(data = {}) {
  const siteUrl = normalizeText(data.siteUrl || getSiteUrl()).replace(/\/+$/, "") || "https://laptopex.com";
  const pageUrl = toAbsoluteUrl(data.pageUrl || "/support", siteUrl);
  const organizationName = normalizeText(data.organizationName) || "LaptopEx";
  const logoUrl = toAbsoluteUrl(data.logoUrl || "/logo.png", siteUrl);
  const phone = normalizeText(data.supportPhone) || "+91-7303134098";
  const email = normalizeText(data.supportEmail) || "support@laptopex.com";
  const language = normalizeText(data.inLanguage) || "en-IN";
  const socialLinks =
    Array.isArray(data.sameAs) && data.sameAs.length > 0
      ? data.sameAs.map((item) => normalizeText(item)).filter(Boolean)
      : pickSocialLinks(data.socialLinks);
  const faqItems = Array.isArray(data.faqItems) && data.faqItems.length > 0 ? data.faqItems : DEFAULT_FAQS;

  const organizationId = `${siteUrl}#organization`;
  const websiteId = `${siteUrl}#website`;
  const breadcrumbId = `${pageUrl}#breadcrumb`;
  const contactPageId = `${pageUrl}#webpage`;
  const contactPointId = `${pageUrl}#contactpoint`;
  const faqId = `${pageUrl}#faq`;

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
          url: logoUrl,
        },
        contactPoint: {
          "@id": contactPointId,
        },
        ...(socialLinks.length > 0 ? { sameAs: socialLinks } : {}),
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
      "@id": contactPointId,
      telephone: phone,
      contactType: "customer support",
      areaServed: "IN",
      availableLanguage: ["English", "Hindi"],
      email,
    },
    {
      "@type": "ContactPage",
      "@id": contactPageId,
      url: pageUrl,
      name: "LaptopEx Support Desk",
      headline: "LaptopEx Support Desk",
      description: "Raise service tickets, track updates and contact LaptopEx customer support.",
      inLanguage: language,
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
          name: "Support",
          item: pageUrl,
        },
      ],
    },
    {
      "@type": "FAQPage",
      "@id": faqId,
      mainEntity: faqItems
        .map((item) => ({
          question: normalizeText(item?.question || item?.name),
          answer: normalizeText(item?.answer || item?.text),
        }))
        .filter((item) => item.question && item.answer)
        .map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: item.answer,
          },
        })),
    },
  );

  return {
    "@context": "https://schema.org",
    "@graph": graph,
  };
}
