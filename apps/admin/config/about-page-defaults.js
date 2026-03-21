const DEFAULT_SEO = {
  metaTitle:
    "About LaptopEx | Refurbished Laptops in India, 3-Year Warranty & Corporate Supply",
  metaDescription:
    "Learn about LaptopEx, India's trusted refurbished laptop company for imported commercial laptops, second hand laptops with warranty, and corporate bulk supply.",
  ogTitle: "Certified Refurbished Laptop Provider in India | 3 Year Warranty – LaptopEx",
  ogDescription:
    "Certified refurbished Dell, HP and Lenovo laptops with 3 year warranty \u2714 20 Days Return/Replacement \u2714 Pay after satisfaction \u2714",
  ogImage:
    "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/second-hand-laptop-mobile.webp",
  canonical: "",
  index: true,
};

const DEFAULT_HERO_BADGES = [
  "3 Year On-Site Warranty",
  "20 Days Return Policy",
  "90+ Channel Partners",
];

const DEFAULT_WHY_CHOOSE_ITEMS = [
  {
    title: "Imported Commercial Series Only",
    description:
      "We focus on enterprise-grade laptops sourced from US and UK corporates for long-term performance.",
  },
  {
    title: "3-Year Warranty",
    description:
      "Every eligible device is backed by long coverage so customers can buy confidently.",
  },
  {
    title: "Pay After Satisfaction",
    description:
      "Evaluate the laptop and proceed once you are satisfied with the quality and condition.",
  },
  {
    title: "Pan India Service Support",
    description:
      "Support network across major cities and channel partners to assist businesses and individuals.",
  },
];

const DEFAULT_PROCESS_STEPS = [
  "Bulk sourcing from corporates",
  "42+ quality checks",
  "Genuine parts verification",
  "Data wiping and OS installation",
  "Secure packaging and delivery",
];

const DEFAULT_CORPORATE_POINTS = [
  "Special pricing for startups and SMEs",
  "Bulk discounts for teams and institutions",
  "Dedicated account manager for faster coordination",
  "Fast delivery timelines for urgent deployment",
];

const DEFAULT_PRESENCE_LOCATIONS = ["Delhi", "Noida", "Bangalore", "Gurgaon", "Hyderabad"];

const DEFAULT_SEO_LINKS = [
  { label: "Explore all refurbished laptops", href: "/store" },
  { label: "Buy refurbished Dell laptop", href: "/dell-second-hand-laptop/" },
  { label: "Refurbished HP laptops", href: "/hp-second-hand-laptop/" },
  { label: "Refurbished Lenovo laptops", href: "/lenovo-second-hand-laptop/" },
  { label: "Buying guides and blog resources", href: "/blogs" },
];

export const DEFAULT_ABOUT_PAGE_DATA = {
  content: {
    hero: {
      title: "India's Trusted Refurbished Laptop Company with 3-Year Warranty",
      subtitle:
        "Providing imported commercial-grade refurbished laptops for individuals, startups, and corporates across India.",
      primaryCtaLabel: "Explore Laptops",
      primaryCtaHref: "/store",
      secondaryCtaLabel: "Contact Us",
      secondaryCtaHref: "/contact",
      badges: DEFAULT_HERO_BADGES,
    },
    story: {
      title: "Our Story",
      paragraphs: [
        "LaptopEx started with one clear mission: solve the trust gap in the refurbished laptop market. Buyers often faced uncertainty around quality, warranty, and long-term support.",
        "We chose a focused path by offering imported commercial series laptops from US and UK corporate upgrade cycles. These devices are engineered for heavy usage and business reliability.",
        "Instead of pushing cheap short-term machines, we prioritize stable performance, verified hardware quality, and dependable after-sales support.",
      ],
    },
    whyChoose: {
      title: "Why Choose LaptopEx",
      items: DEFAULT_WHY_CHOOSE_ITEMS,
    },
    process: {
      title: "Our Refurbishment Process",
      steps: DEFAULT_PROCESS_STEPS,
    },
    missionVision: {
      title: "Mission & Vision",
      missionTitle: "Mission",
      missionText: "To make high-performance laptops affordable without compromising quality.",
      visionTitle: "Vision",
      visionText: "To become India's most trusted refurbished laptop brand.",
    },
    corporate: {
      title: "Corporate & Bulk Solutions",
      intro:
        "As a corporate refurbished laptop supplier, we support businesses with scalable procurement, deployment-ready devices, and responsive service workflows.",
      points: DEFAULT_CORPORATE_POINTS,
    },
    presence: {
      title: "India Presence",
      description:
        "Our offices are active across key business hubs in India, and our 90+ channel partners help us deliver and support customers quickly.",
      locations: DEFAULT_PRESENCE_LOCATIONS,
    },
    seoBlock: {
      title: "About Our Laptops",
      paragraph:
        "LaptopEx delivers high-quality refurbished laptops in India for professionals, students, and organizations that need reliable machines at better value. If you are searching for a second hand laptop with warranty, we provide tested devices with long-term coverage and support. As a corporate refurbished laptop supplier, we handle small and bulk requirements with transparent processes. Customers looking to buy refurbished Dell laptop models, HP business notebooks, and Lenovo Think series can find affordable business laptops and used laptops with warranty that are built for daily performance.",
      links: DEFAULT_SEO_LINKS,
    },
    finalCta: {
      title: "Ready to Buy a Reliable Refurbished Laptop?",
      primaryLabel: "Get Free Trial",
      primaryHref: "/store",
      secondaryLabel: "Enquire Now",
      secondaryHref: "/contact",
    },
  },
  seo: DEFAULT_SEO,
};

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

function toStringValue(value, fallback = "") {
  return typeof value === "string" ? value.trim() : fallback;
}

function toBooleanValue(value, fallback = true) {
  return typeof value === "boolean" ? value : fallback;
}

function normalizeHref(value, fallback = "/") {
  const href = toStringValue(value, fallback);
  if (!href) {
    return fallback;
  }

  if (/^https?:\/\//i.test(href) || href.startsWith("/") || href.startsWith("#")) {
    return href;
  }

  return `/${href.replace(/^\/+/, "")}`;
}

function normalizeStringList(values, defaults) {
  const source = Array.isArray(values) && values.length > 0 ? values : defaults;
  return source
    .map((item, index) => toStringValue(item, toStringValue(defaults[index], "")))
    .filter(Boolean);
}

function normalizeWhyChooseItems(values, defaults) {
  const source = Array.isArray(values) && values.length > 0 ? values : defaults;
  return source
    .map((item, index) => {
      const fallback = defaults[index] || defaults[0] || {};
      return {
        title: toStringValue(item?.title, toStringValue(fallback?.title, "")),
        description: toStringValue(item?.description, toStringValue(fallback?.description, "")),
      };
    })
    .filter((item) => item.title || item.description);
}

function normalizeSeoLinks(values, defaults) {
  const source = Array.isArray(values) && values.length > 0 ? values : defaults;
  return source
    .map((item, index) => {
      const fallback = defaults[index] || defaults[0] || {};
      return {
        label: toStringValue(item?.label, toStringValue(fallback?.label, "")),
        href: normalizeHref(item?.href, normalizeHref(fallback?.href, "/")),
      };
    })
    .filter((item) => item.label && item.href);
}

function isNonEmptyObject(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length > 0);
}

export function createDefaultAboutPageData() {
  return deepClone(DEFAULT_ABOUT_PAGE_DATA);
}

export function normalizeAboutPageData(value) {
  const defaults = createDefaultAboutPageData();
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};

  return {
    content: {
      hero: {
        title: toStringValue(source?.content?.hero?.title, defaults.content.hero.title),
        subtitle: toStringValue(source?.content?.hero?.subtitle, defaults.content.hero.subtitle),
        primaryCtaLabel: toStringValue(
          source?.content?.hero?.primaryCtaLabel,
          defaults.content.hero.primaryCtaLabel,
        ),
        primaryCtaHref: normalizeHref(
          source?.content?.hero?.primaryCtaHref,
          defaults.content.hero.primaryCtaHref,
        ),
        secondaryCtaLabel: toStringValue(
          source?.content?.hero?.secondaryCtaLabel,
          defaults.content.hero.secondaryCtaLabel,
        ),
        secondaryCtaHref: normalizeHref(
          source?.content?.hero?.secondaryCtaHref,
          defaults.content.hero.secondaryCtaHref,
        ),
        badges: normalizeStringList(source?.content?.hero?.badges, defaults.content.hero.badges),
      },
      story: {
        title: toStringValue(source?.content?.story?.title, defaults.content.story.title),
        paragraphs: normalizeStringList(
          source?.content?.story?.paragraphs,
          defaults.content.story.paragraphs,
        ),
      },
      whyChoose: {
        title: toStringValue(source?.content?.whyChoose?.title, defaults.content.whyChoose.title),
        items: normalizeWhyChooseItems(
          source?.content?.whyChoose?.items,
          defaults.content.whyChoose.items,
        ),
      },
      process: {
        title: toStringValue(source?.content?.process?.title, defaults.content.process.title),
        steps: normalizeStringList(source?.content?.process?.steps, defaults.content.process.steps),
      },
      missionVision: {
        title: toStringValue(
          source?.content?.missionVision?.title,
          defaults.content.missionVision.title,
        ),
        missionTitle: toStringValue(
          source?.content?.missionVision?.missionTitle,
          defaults.content.missionVision.missionTitle,
        ),
        missionText: toStringValue(
          source?.content?.missionVision?.missionText,
          defaults.content.missionVision.missionText,
        ),
        visionTitle: toStringValue(
          source?.content?.missionVision?.visionTitle,
          defaults.content.missionVision.visionTitle,
        ),
        visionText: toStringValue(
          source?.content?.missionVision?.visionText,
          defaults.content.missionVision.visionText,
        ),
      },
      corporate: {
        title: toStringValue(source?.content?.corporate?.title, defaults.content.corporate.title),
        intro: toStringValue(source?.content?.corporate?.intro, defaults.content.corporate.intro),
        points: normalizeStringList(
          source?.content?.corporate?.points,
          defaults.content.corporate.points,
        ),
      },
      presence: {
        title: toStringValue(source?.content?.presence?.title, defaults.content.presence.title),
        description: toStringValue(
          source?.content?.presence?.description,
          defaults.content.presence.description,
        ),
        locations: normalizeStringList(
          source?.content?.presence?.locations,
          defaults.content.presence.locations,
        ),
      },
      seoBlock: {
        title: toStringValue(source?.content?.seoBlock?.title, defaults.content.seoBlock.title),
        paragraph: toStringValue(
          source?.content?.seoBlock?.paragraph,
          defaults.content.seoBlock.paragraph,
        ),
        links: normalizeSeoLinks(source?.content?.seoBlock?.links, defaults.content.seoBlock.links),
      },
      finalCta: {
        title: toStringValue(source?.content?.finalCta?.title, defaults.content.finalCta.title),
        primaryLabel: toStringValue(
          source?.content?.finalCta?.primaryLabel,
          defaults.content.finalCta.primaryLabel,
        ),
        primaryHref: normalizeHref(
          source?.content?.finalCta?.primaryHref,
          defaults.content.finalCta.primaryHref,
        ),
        secondaryLabel: toStringValue(
          source?.content?.finalCta?.secondaryLabel,
          defaults.content.finalCta.secondaryLabel,
        ),
        secondaryHref: normalizeHref(
          source?.content?.finalCta?.secondaryHref,
          defaults.content.finalCta.secondaryHref,
        ),
      },
    },
    seo: {
      metaTitle: toStringValue(source?.seo?.metaTitle, defaults.seo.metaTitle),
      metaDescription: toStringValue(source?.seo?.metaDescription, defaults.seo.metaDescription),
      ogTitle: toStringValue(source?.seo?.ogTitle, defaults.seo.ogTitle),
      ogDescription: toStringValue(source?.seo?.ogDescription, defaults.seo.ogDescription),
      ogImage: toStringValue(source?.seo?.ogImage, defaults.seo.ogImage),
      canonical: toStringValue(source?.seo?.canonical, defaults.seo.canonical),
      index: toBooleanValue(source?.seo?.index, defaults.seo.index),
    },
  };
}

export function resolveAboutPageDataFromSettings(settings, { isAdmin = false } = {}) {
  const publishedExists = isNonEmptyObject(settings?.aboutPagePublished);
  const draftExists = isNonEmptyObject(settings?.aboutPageDraft);

  const published = normalizeAboutPageData(
    publishedExists ? settings.aboutPagePublished : DEFAULT_ABOUT_PAGE_DATA,
  );
  const draft = normalizeAboutPageData(draftExists ? settings.aboutPageDraft : published);

  if (isAdmin && draftExists) {
    return {
      source: "draft",
      page: draft,
      hasPublished: publishedExists,
      published,
      draft,
    };
  }

  return {
    source: publishedExists ? "published" : "default",
    page: published,
    hasPublished: publishedExists,
    published,
    draft,
  };
}
