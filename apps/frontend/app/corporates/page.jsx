import Image from "next/image";
import Link from "next/link";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import CorporateInteractiveSection from "@/components/public/corporates/CorporateInteractiveSection";
import ProductDataSetGridSection from "@/components/public/home/ProductDataSetGridSection";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { resolveCanonicalUrl, getSiteUrl } from "@/utils/seo";
import { buildMetadataWithGlobalSeo, getGlobalSeoDefaults } from "@/utils/globalSeo";
import { fetchFromApi } from "@/utils/serverApi";
import { DEFAULT_HEADER_LOGO_URL } from "@/config/header-settings-defaults";
import { resolveHomePageDataFromSettings } from "@/config/home-page-defaults";
import FaIcon from "@/components/shared/FaIcon";

export const dynamic = "force-dynamic";

const CORPORATE_ASSET_BASE_URL =
  normalizeText(process.env.NEXT_PUBLIC_LAPTOPEX_CORPORATE_CDN_URL) ||
  "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/corporate";

const CORPORATE_IMAGE_URLS = {
  hero: `${CORPORATE_ASSET_BASE_URL}/corporate-hero.webp`,
  meeting: `${CORPORATE_ASSET_BASE_URL}/corporate-meeting.webp`,
  collaboration: `${CORPORATE_ASSET_BASE_URL}/corporate-collaboration.webp`,
  laptopWork: `${CORPORATE_ASSET_BASE_URL}/corporate-laptop-work.webp`,
  presentation: `${CORPORATE_ASSET_BASE_URL}/corporate-presentation.webp`,
};

const TRUST_BADGES = [
  { icon: "fa-shield-halved", label: "3 Year Warranty" },
  { icon: "fa-clock", label: "7 Day Free Trial" },
  { icon: "fa-rotate-left", label: "20 Day Return Policy" },
  { icon: "fa-truck-fast", label: "PAN India Delivery" },
  { icon: "fa-screwdriver-wrench", label: "90+ Service Partners" },
];

const WHY_CHOOSE_CARDS = [
  {
    icon: "fa-laptop-code",
    title: "Enterprise Grade Commercial Laptops",
    text: "Business-class Dell, HP and Lenovo devices tested for corporate productivity workloads.",
  },
  {
    icon: "fa-layer-group",
    title: "Bulk Quantity Availability",
    text: "Ready stock for team rollouts, branch launches and seasonal hiring drives.",
  },
  {
    icon: "fa-indian-rupee-sign",
    title: "Huge Cost Savings",
    text: "Reduce hardware procurement cost significantly without compromising business performance.",
  },
  {
    icon: "fa-headset",
    title: "Dedicated Corporate Support",
    text: "Single-point account support for requirement planning, fulfilment and post-sale handling.",
  },
  {
    icon: "fa-house-laptop",
    title: "Work From Home Support",
    text: "Remote team support model with replacement-ready service process across major cities.",
  },
  {
    icon: "fa-arrows-rotate",
    title: "Quick Replacement Support",
    text: "Alternate laptop replacement process to keep employee productivity uninterrupted.",
  },
];

const INDUSTRIES = [
  "IT Companies",
  "Startups",
  "Call Centers",
  "BPO",
  "Education Institutes",
  "Remote Teams",
  "Digital Agencies",
];

const CORPORATE_SERVICES = [
  "Bulk Laptop Deployment",
  "Custom Laptop Configuration",
  "Corporate Asset Management",
  "Long Term Support",
  "Hardware Upgrade Services",
];

const FAQS = [
  {
    question: "Do you provide laptops in bulk for companies?",
    answer:
      "Yes. LaptopEx supplies refurbished laptops in bulk for startups, SMEs and enterprise teams across India.",
  },
  {
    question: "Do you provide warranty on corporate laptops?",
    answer:
      "Yes. Corporate orders include warranty support and replacement assistance based on selected models and plans.",
  },
  {
    question: "Can companies test laptops before purchasing?",
    answer:
      "Yes. We provide a 7-day free trial process so your team can validate device suitability before final deployment.",
  },
  {
    question: "Do you provide support for remote employees?",
    answer:
      "Yes. We support remote teams through PAN India service coordination and alternate replacement workflows.",
  },
  {
    question: "How much cost can companies save using refurbished laptops?",
    answer:
      "Most businesses save significantly per device. Use our calculator on this page to estimate total IT procurement savings.",
  },
];

const SERVICE_ITEMS = [
  "Corporate Laptop Supply",
  "Bulk Laptop Deployment",
  "Refurbished Business Laptops",
  "Corporate IT Hardware Solutions",
];

function normalizeText(value) {
  return String(value || "").trim();
}

function toAbsolute(url, siteUrl) {
  const text = normalizeText(url);
  if (!text) {
    return "";
  }
  if (/^https?:\/\//i.test(text)) {
    return text;
  }
  return `${siteUrl}${text.startsWith("/") ? text : `/${text}`}`;
}

function pickSocialLinks(input) {
  const social = input && typeof input === "object" ? input : {};
  const values = Object.values(social)
    .map((item) => normalizeText(item))
    .filter((item) => /^https?:\/\//i.test(item));
  return Array.from(new Set(values));
}

async function getCorporatePageContext() {
  await connectToDatabase();

  const settingsDoc = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();
  const resolvedHomePage = resolveHomePageDataFromSettings(settingsDoc, { isAdmin: false });
  const homePageDatasets =
    resolvedHomePage?.page?.datasets && typeof resolvedHomePage.page.datasets === "object"
      ? resolvedHomePage.page.datasets
      : {};
  const homeSections =
    resolvedHomePage?.page?.content?.sections &&
    typeof resolvedHomePage.page.content.sections === "object"
      ? resolvedHomePage.page.content.sections
      : {};

  const configuredDataSetSlug = normalizeText(homePageDatasets?.trending) || "recent-added";
  const configuredDataSetLimit = Number.isFinite(Number(homeSections?.trending?.limit))
    ? Math.min(Math.max(Number(homeSections.trending.limit), 1), 20)
    : 8;

  const [reviewsPayload, dataSetPayload, fallbackProductsPayload] = await Promise.all([
    fetchFromApi("/api/google-reviews?limit=3&placement=corporates"),
    fetchFromApi(
      `/api/product-datasets/${configuredDataSetSlug}?limit=${configuredDataSetLimit}`,
    ),
    fetchFromApi(`/api/products?limit=${configuredDataSetLimit}&sort=newest&fields=card`),
  ]);

  const siteUrl = getSiteUrl();
  const logo = normalizeText(settingsDoc?.logo) || DEFAULT_HEADER_LOGO_URL;
  const phone = normalizeText(settingsDoc?.phone) || "+91-7303134098";
  const email = normalizeText(settingsDoc?.email) || "hello@laptopex.com";
  const socialProfiles = pickSocialLinks(settingsDoc?.socialLinks);
  const dataSetProducts = Array.isArray(dataSetPayload?.products) ? dataSetPayload.products : [];
  const fallbackProducts = Array.isArray(fallbackProductsPayload?.products)
    ? fallbackProductsPayload.products
    : [];
  const products = (dataSetProducts.length > 0 ? dataSetProducts : fallbackProducts)
    .map((item) => ({
      slug: normalizeText(item?.slug),
      title: normalizeText(item?.title),
    }))
    .filter((item) => item.slug && item.title)
    .slice(0, configuredDataSetLimit);

  const testimonials = Array.isArray(reviewsPayload?.reviews)
    ? reviewsPayload.reviews
        .map((item) => ({
          id: item?.id || "",
          name: normalizeText(item?.name) || "LaptopEx Customer",
          text: normalizeText(item?.text),
          rating: Number(item?.rating) || 5,
        }))
        .filter((item) => item.text)
        .slice(0, 3)
    : [];

  return {
    siteUrl,
    logo: toAbsolute(logo, siteUrl),
    phone,
    email,
    socialProfiles,
    products: products.map((item, index) => ({
      position: index + 1,
      url: `${siteUrl}/product/${item.slug}`,
      name: item.title,
    })),
    dataSet: {
      slug: configuredDataSetSlug,
      title: "Popular Business Laptops",
      description: "",
      limit: configuredDataSetLimit,
    },
    testimonials,
  };
}

function buildStructuredData(context) {
  const canonical = resolveCanonicalUrl({ pathname: "/corporates" });
  const serviceUrl = `${context.siteUrl}/corporates`;
  const itemListElements = context.products.map((item) => ({
    "@type": "ListItem",
    position: item.position,
    url: item.url,
    name: item.name,
  }));

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${context.siteUrl}#organization`,
        name: "LaptopEx",
        url: context.siteUrl,
        logo: context.logo,
        contactPoint: [
          {
            "@type": "ContactPoint",
            telephone: context.phone,
            email: context.email,
            contactType: "customer support",
            areaServed: "IN",
            availableLanguage: ["en", "hi"],
          },
        ],
        sameAs: context.socialProfiles,
      },
      {
        "@type": "WebSite",
        "@id": `${context.siteUrl}#website`,
        name: "LaptopEx",
        url: context.siteUrl,
        publisher: { "@id": `${context.siteUrl}#organization` },
      },
      {
        "@type": "WebPage",
        "@id": `${serviceUrl}#webpage`,
        url: canonical,
        name: "Refurbished Corporate Laptops for Businesses in India",
        description:
          "Corporate laptop supplier in India for bulk business requirements. Get refurbished laptops for employees with warranty, trial and PAN India support.",
        inLanguage: "en-IN",
        isPartOf: { "@id": `${context.siteUrl}#website` },
        about: { "@id": `${serviceUrl}#service` },
      },
      {
        "@type": "Service",
        "@id": `${serviceUrl}#service`,
        name: "Refurbished Corporate Laptops for Businesses in India",
        serviceType: "Corporate Laptop Supply",
        provider: { "@id": `${context.siteUrl}#organization` },
        areaServed: { "@type": "Country", name: "India" },
        url: serviceUrl,
        hasOfferCatalog: {
          "@type": "OfferCatalog",
          name: "Corporate Services",
          itemListElement: SERVICE_ITEMS.map((item) => ({
            "@type": "Offer",
            itemOffered: {
              "@type": "Service",
              name: item,
            },
          })),
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: context.siteUrl,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Corporates",
            item: canonical,
          },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: FAQS.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: item.answer,
          },
        })),
      },
      ...(itemListElements.length > 0
        ? [
            {
              "@type": "ItemList",
              "@id": `${serviceUrl}#featured-products`,
              name: "Popular Business Laptops",
              itemListElement: itemListElements,
            },
          ]
        : []),
    ],
  };
}

export async function generateMetadata() {
  const globalDefaults = await getGlobalSeoDefaults();
  const metadata = buildMetadataWithGlobalSeo({
    pathname: "/corporates",
    fallbackTitle: "Refurbished Corporate Laptops for Businesses in India | LaptopEx",
    fallbackDescription:
      "Corporate laptop supplier in India for bulk business requirements. Get refurbished laptops for employees with warranty, trial and PAN India support.",
    seo: {
      ogTitle: "Refurbished Corporate Laptops for Businesses in India",
      ogDescription:
        "Enterprise grade refurbished laptops for business teams with bulk pricing and nationwide support.",
      ogImage: CORPORATE_IMAGE_URLS.hero,
    },
    fallbackOgImage: CORPORATE_IMAGE_URLS.hero,
    globalDefaults,
  });

  return {
    ...metadata,
    keywords: [
      "corporate laptop supplier India",
      "bulk laptops for company",
      "refurbished laptops for business",
      "corporate laptop vendor",
      "laptops for employees",
      "corporate laptop pricing",
    ],
  };
}

export default async function CorporatesPage() {
  const context = await getCorporatePageContext();
  const schema = buildStructuredData(context);
  const reviews = context.testimonials;

  return (
    <>
      <script
        id="laptopex-corporates-schema"
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
      />

      <WebsiteHeader />

      <main className="bg-slate-50 px-4 pb-16 pt-[calc(64px+1.5rem)] font-['Lato',sans-serif] md:pt-[calc(64px+2rem)]">
        <div className="mx-auto max-w-[1200px] space-y-8">
          <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className="grid gap-0 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
              <div className="p-6 md:p-10">
                <p className="inline-flex items-center rounded-full bg-[#ffd531]/25 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-slate-900">
                  Corporate Solutions
                </p>
                <h1 className="mt-4 text-3xl font-bold leading-tight text-slate-900 md:text-5xl">
                  Refurbished Corporate Laptops for Businesses in India
                </h1>
                <p className="mt-4 text-base leading-7 text-slate-600 md:text-lg">
                  Enterprise grade refurbished laptops for companies with 3 year warranty, 7 day free
                  trial and nationwide support.
                </p>

                <ul className="mt-6 grid gap-2 text-sm text-slate-700 md:grid-cols-2">
                  {[
                    "7 Day Free Trial",
                    "3 Year Warranty",
                    "PAN India Support",
                    "Alternate Laptop Replacement",
                    "Bulk Corporate Discounts",
                  ].map((item) => (
                    <li key={item} className="inline-flex items-center gap-2">
                      <FaIcon iconClassName="fa-solid fa-circle-check" className="text-[#ffd531]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <a
                    href="#corporate-lead-form"
                    className="inline-flex h-11 items-center rounded-xl bg-[#ffd531] px-6 text-sm font-semibold text-slate-900 transition hover:bg-[#e6bf2d]"
                  >
                    Request Corporate Quote
                  </a>
                  <a
                    href="#corporate-lead-form"
                    className="inline-flex h-11 items-center rounded-xl border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-800 transition hover:bg-slate-100"
                  >
                    Schedule Demo
                  </a>
                </div>
              </div>

              <div className="relative min-h-[300px] lg:min-h-full">
                <Image
                  src={CORPORATE_IMAGE_URLS.hero}
                  alt="Corporate team using refurbished business laptops"
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 45vw"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </section>

          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {TRUST_BADGES.map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border border-slate-200 bg-white px-4 py-4 text-center shadow-sm"
              >
                  <FaIcon iconClassName={`fa-solid ${item.icon}`} className="text-lg text-[#ffd531]" />
                <p className="mt-2 text-sm font-semibold text-slate-800">{item.label}</p>
              </div>
            ))}
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
            <h2 className="text-2xl font-bold text-slate-900 md:text-3xl">
              Why Companies Choose LaptopEx
            </h2>
            <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {WHY_CHOOSE_CARDS.map((item) => (
                <article
                  key={item.title}
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-5 shadow-sm"
                >
                  <FaIcon iconClassName={`fa-solid ${item.icon}`} className="text-xl text-[#ffd531]" />
                  <h3 className="mt-3 text-lg font-semibold text-slate-900">{item.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{item.text}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="grid gap-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:grid-cols-2 md:p-8">
            <div className="relative min-h-[280px] overflow-hidden rounded-2xl">
              <Image
                src={CORPORATE_IMAGE_URLS.meeting}
                alt="Corporate meeting for laptop deployment planning"
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover"
              />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-slate-900 md:text-3xl">
                Designed for Corporate IT Requirements
              </h2>
              <p className="mt-3 text-sm leading-7 text-slate-600">
                LaptopEx provides reliable refurbished commercial laptops designed for business
                environments. Companies across India use LaptopEx laptops for office teams, remote
                employees and startups.
              </p>
              <ul className="mt-5 grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
                {[
                  "Pre tested commercial laptops",
                  "Bulk laptop supply",
                  "PAN India delivery",
                  "Dedicated account manager",
                  "Corporate GST billing",
                  "Ready to deploy devices",
                ].map((item) => (
                  <li key={item} className="inline-flex items-center gap-2">
                    <FaIcon iconClassName="fa-solid fa-check" className="text-[#ffd531]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section className="grid gap-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:grid-cols-[1.05fr_0.95fr] md:p-8">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 md:text-3xl">
                Work From Home Support Across India
              </h2>
              <p className="mt-3 text-sm leading-7 text-slate-600">
                LaptopEx provides support across India through our service network. Even if employees
                are working remotely, they receive quick support and replacement.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                {["Noida", "Delhi", "Gurgaon", "Bangalore", "Hyderabad", "Pune", "Mumbai"].map(
                  (city) => (
                    <span
                      key={city}
                      className="rounded-full border border-[#ffd531]/60 bg-[#fff8d4] px-3 py-1 text-xs font-semibold text-slate-900"
                    >
                      {city}
                    </span>
                  ),
                )}
              </div>
            </div>
            <div className="relative min-h-[280px] overflow-hidden rounded-2xl">
              <Image
                src={CORPORATE_IMAGE_URLS.collaboration}
                alt="Remote team collaboration with business laptops"
                fill
                sizes="(max-width: 1024px) 100vw, 45vw"
                className="object-cover"
              />
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
            <h2 className="text-2xl font-bold text-slate-900 md:text-3xl">Industries We Serve</h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {INDUSTRIES.map((item) => (
                <div
                  key={item}
                  className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800"
                >
                  {item}
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
            <h2 className="text-2xl font-bold text-slate-900 md:text-3xl">Corporate Services</h2>
            <div className="mt-5 grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
              <div className="relative min-h-[260px] overflow-hidden rounded-2xl border border-slate-200">
                <Image
                  src={CORPORATE_IMAGE_URLS.laptopWork}
                  alt="Corporate employees working on business laptops"
                  fill
                  sizes="(max-width: 1024px) 100vw, 42vw"
                  className="object-cover"
                />
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {CORPORATE_SERVICES.map((item) => (
                  <article
                    key={item}
                    className="rounded-2xl border border-slate-200 bg-slate-50 p-5 shadow-sm"
                  >
                    <FaIcon iconClassName="fa-solid fa-briefcase" className="text-lg text-[#ffd531]" />
                    <h3 className="mt-3 text-base font-semibold text-slate-900">{item}</h3>
                  </article>
                ))}
              </div>
            </div>
          </section>

          <CorporateInteractiveSection />

          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
            <h2 className="text-2xl font-bold text-slate-900 md:text-3xl">Testimonials</h2>
            <div className="mt-5 grid gap-4 md:grid-cols-3">
              {(reviews.length > 0
                ? reviews
                : [
                    {
                      id: "fallback-1",
                      name: "Corporate Client",
                      rating: 5,
                      text: "LaptopEx helped us reduce our IT cost significantly while maintaining performance for our employees.",
                    },
                  ]
              ).map((item) => (
                <article
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-5 shadow-sm"
                >
                  <p className="text-[#ffd531]">
                    {"\u2605".repeat(Math.max(1, Math.min(5, item.rating || 5)))}
                  </p>
                  <p className="mt-3 text-sm leading-6 text-slate-700">{item.text}</p>
                  <p className="mt-3 text-sm font-semibold text-slate-900">{item.name}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className="grid gap-0 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
              <div className="p-6 md:p-8">
                <h2 className="text-2xl font-bold text-slate-900 md:text-3xl">
                  Looking for Reliable Corporate Laptops?
                </h2>
                <p className="mt-3 text-sm leading-7 text-slate-600">
                  Get enterprise grade refurbished laptops with warranty and nationwide support.
                </p>
                <a
                  href="#corporate-lead-form"
                  className="mt-6 inline-flex h-11 items-center rounded-xl bg-[#ffd531] px-6 text-sm font-semibold text-slate-900 transition hover:bg-[#e6bf2d]"
                >
                  Get Corporate Quote
                </a>
              </div>
              <div className="relative min-h-[240px]">
                <Image
                  src={CORPORATE_IMAGE_URLS.presentation}
                  alt="Business presentation for corporate laptop procurement"
                  fill
                  sizes="(max-width: 1024px) 100vw, 45vw"
                  className="object-cover"
                />
              </div>
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
            <h2 className="text-2xl font-bold text-slate-900 md:text-3xl">
              Corporate Laptop Supplier in India
            </h2>
            <p className="mt-3 text-sm leading-7 text-slate-600">
              LaptopEx is a trusted supplier of refurbished corporate laptops in India. Companies
              choose refurbished business laptops to reduce IT hardware costs while maintaining
              reliability and performance.
            </p>
            <p className="mt-3 text-sm leading-7 text-slate-600">
              Our commercial series laptops from Dell, HP and Lenovo are built for business
              environments and long working hours. LaptopEx ensures strict quality testing and provides
              long term warranty and nationwide support.
            </p>

            <div className="mt-5 grid gap-3 md:grid-cols-2">
              <article className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="text-lg font-semibold text-slate-900">Corporate Laptop Supplier India</h3>
                <p className="mt-2 text-sm text-slate-600">
                  Bulk-ready inventory and verified refurbished commercial laptops for growing teams.
                </p>
              </article>
              <article className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="text-lg font-semibold text-slate-900">Bulk Laptops for Companies</h3>
                <p className="mt-2 text-sm text-slate-600">
                  Centralized procurement support for onboarding, branch expansion and remote hiring.
                </p>
              </article>
              <article className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="text-lg font-semibold text-slate-900">
                  Refurbished Laptops for Business
                </h3>
                <p className="mt-2 text-sm text-slate-600">
                  Enterprise grade quality checks with warranty, trial and replacement-ready support.
                </p>
              </article>
              <article className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="text-lg font-semibold text-slate-900">
                  Corporate Laptop Support Across India
                </h3>
                <p className="mt-2 text-sm text-slate-600">
                  PAN India service coordination for office and work-from-home employee setups.
                </p>
              </article>
            </div>

            <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <h3 className="text-lg font-semibold text-slate-900">Internal Resources</h3>
              <div className="mt-3 flex flex-wrap gap-2 text-sm">
                <Link
                  href="/product-category/dell"
                  className="rounded-full border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Dell Corporate Laptops
                </Link>
                <Link
                  href="/product-category/hp"
                  className="rounded-full border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
                >
                  HP Corporate Laptops
                </Link>
                <Link
                  href="/product-category/lenovo"
                  className="rounded-full border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Lenovo Corporate Laptops
                </Link>
                <Link
                  href="/refurbished-vs-new-laptop"
                  className="rounded-full border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Refurbished vs New Laptop
                </Link>
                <Link
                  href="/best-laptops-for-office-work"
                  className="rounded-full border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Best Laptops for Office Work
                </Link>
              </div>
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
            <h2 className="text-2xl font-bold text-slate-900 md:text-3xl">
              Frequently Asked Questions
            </h2>
            <div className="mt-5 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-slate-50">
              {FAQS.map((item) => (
                <article key={item.question} className="p-4 md:p-5">
                  <h3 className="text-base font-semibold text-slate-900">{item.question}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{item.answer}</p>
                </article>
              ))}
            </div>
          </section>

          <ProductDataSetGridSection
            dataSetSlug={context.dataSet.slug}
            title={context.dataSet.title}
            description={context.dataSet.description}
            limit={context.dataSet.limit}
          />
        </div>
      </main>

      <WebsiteFooter />
    </>
  );
}
