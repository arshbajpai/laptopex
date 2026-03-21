export const STATIC_PAGE_DEFINITIONS = [
  {
    slug: "privacy-policy",
    title: "Privacy Policy",
    metaTitle: "Privacy Policy | LaptopEx",
    metaDescription:
      "Read LaptopEx Privacy Policy to understand how we collect, use, and protect your information.",
  },
  {
    slug: "terms-conditions",
    title: "Terms & Conditions",
    metaTitle: "Terms & Conditions | LaptopEx",
    metaDescription:
      "Read LaptopEx Terms & Conditions for website usage, service access, and customer agreement details.",
  },
  {
    slug: "shipping-policy",
    title: "Shipping Policy",
    metaTitle: "Shipping Policy | LaptopEx",
    metaDescription:
      "Read LaptopEx Shipping Policy for delivery timelines, tracking, shipping charges, and service coverage.",
  },
  {
    slug: "returns-exchanges",
    title: "Returns & Exchanges",
    metaTitle: "Returns & Exchanges | LaptopEx",
    metaDescription:
      "Read LaptopEx Returns & Exchanges policy for return window, eligibility, exchanges, refunds, and damaged item handling.",
  },
];

export function getStaticPageDefinitionBySlug(slug) {
  if (typeof slug !== "string" || !slug.trim()) {
    return null;
  }

  const normalizedSlug = slug.trim().toLowerCase();
  return STATIC_PAGE_DEFINITIONS.find((item) => item.slug === normalizedSlug) || null;
}

export function isStaticPolicySlug(slug) {
  return Boolean(getStaticPageDefinitionBySlug(slug));
}

