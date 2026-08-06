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

const WHATSAPP_HREF =
  "https://wa.me/917303134098?text=Hi%20LaptopEx%2C%20I%27d%20like%20to%20talk%20to%20the%20corporate%20team%20about%20bulk%20refurbished%20laptops.";

const CORPORATE_ASSET_BASE_URL =
  normalizeText(process.env.NEXT_PUBLIC_LAPTOPEX_CORPORATE_CDN_URL) ||
  "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/corporate";

const CORPORATE_IMAGE_URLS = {
  hero: `${CORPORATE_ASSET_BASE_URL}/corporate-hero.webp`,
};

const TRIAL_STEPS = [
  { icon: "fa-users", text: "Tell us what you need — team size, roles and budget" },
  {
    icon: "fa-truck-fast",
    text: "We send a trial unit of the model we're recommending — no minimum order, even for a single laptop",
  },
  { icon: "fa-laptop-code", text: "Your team uses it for 7 days, in real working conditions" },
  {
    icon: "fa-circle-check",
    text: "Happy with it? Place your order. If not, hand it back — no cost, no deposit",
  },
];

const REPAIR_STEPS = [
  {
    icon: "fa-headset",
    text: (
      <>
        Raise a ticket on our{" "}
        <a href="/support/" className="font-bold text-[#fb7a00] underline underline-offset-2">
          Support page
        </a>
        , by WhatsApp or by phone — our team contacts you within 6 hours
      </>
    ),
  },
  {
    icon: "fa-magnifying-glass",
    text: "We diagnose the issue and confirm a resolution timeline, usually 24 to 48 hours depending on the problem",
  },
  {
    icon: "fa-truck-fast",
    text: "If it's a major fault needing service-centre repair, a replacement unit reaches you the same or next day — at no extra charge",
  },
  {
    icon: "fa-screwdriver-wrench",
    text: "Complex repairs go to our Noida service centre; your original laptop returns once it's ready",
  },
];

const WFH_BULLETS = [
  "New-hire laptop delivery, straight to the employee's home address",
  "Warranty service coordinated remotely or through a local channel partner",
  "Software and driver issues resolved remotely — no shipping needed",
  "Bulk onboarding for HR and IT teams, with a single point of contact",
];

const ACCOUNT_PERKS = [
  "Bulk pricing and GST invoicing",
  "A dedicated account manager and single point of contact",
  "3-Year On-Site Warranty on every unit",
  "Standardised configurations across the team, so IT isn't supporting six different machines",
  "Alternate laptop support during major repairs — Delhi NCR and Bangalore",
  "Work-from-home delivery and support for remote employees across India",
];

const INTERNAL_LINKS = [
  { href: "/product-category/dell", label: "Dell Corporate Laptops" },
  { href: "/product-category/hp", label: "HP Corporate Laptops" },
  { href: "/product-category/lenovo", label: "Lenovo Corporate Laptops" },
  { href: "/refurbished-vs-new-laptop", label: "Refurbished vs New Laptop" },
  { href: "/best-laptops-for-office-work", label: "Best Laptops for Office Work" },
];

const FAQS = [
  {
    question: "How long is the free trial?",
    answer: "7 days. Your team gets a full working week with the laptop before you decide.",
  },
  {
    question: "Is there a minimum order to get a free trial?",
    answer: "No. We'll send a trial unit even if you're ordering a single laptop.",
  },
  {
    question: "Do we need to pay a deposit or submit documents in advance?",
    answer:
      "Neither. Our executive verifies your GST details and company information at the time of delivery — nothing needs to be submitted beforehand.",
  },
  {
    question: "Which cities is the free trial available in?",
    answer: "Delhi NCR and Bangalore, where our own team operates.",
  },
  {
    question: "Can you deliver to employees working from home in other cities?",
    answer:
      "Yes. Work-from-home delivery and support covers most cities and towns across India, not just our store cities.",
  },
  {
    question: "What happens if a laptop needs major repair — does our team lose a machine?",
    answer:
      "For corporate accounts in Delhi NCR and Bangalore, we send a replacement unit the same or next day at no extra charge, so your team keeps working while the original is repaired.",
  },
  {
    question: "Do you provide GST invoices?",
    answer: "Yes, on every corporate order.",
  },
  {
    question: "Do you support bulk orders for educational institutions?",
    answer:
      "Yes — schools, colleges and training institutes are supported the same way as corporate accounts.",
  },
];

const SERVICE_ITEMS = [
  "Corporate Laptop Supply",
  "Bulk Laptop Deployment",
  "Refurbished Business Laptops",
  "Corporate IT Hardware Solutions",
];

// ISO certificate visual — kept from the original "Why Trust LaptopEx" block.
const ISO_CERTIFICATE_URL =
  "https://www.laptopex.com/certificate/laptopex_iso_certificate.pdf";

// The four trust cards, surfaced immediately after the hero. Content and icons
// carried over unchanged from the shared TrustBar (global variant).
const USP_CARDS = [
  {
    icon: "fa-award",
    title: "3-Year On-Site Warranty",
    text: "Every refurbished laptop comes with a comprehensive 3-Year On-Site Warranty, giving you reliable after-sales support and complete peace of mind long after your purchase.",
  },
  {
    icon: "fa-retweet",
    title: "20-Day Return & Replacement",
    text: "Buying a refurbished laptop is now worry-free. If your laptop doesn't meet your expectations, our 20-Day Return & Replacement Policy lets you exchange or return it with ease.",
  },
  {
    icon: "fa-smile-beam",
    title: "Pay After Delivery",
    text: "Not comfortable paying upfront? With Pay After Delivery, available in Delhi NCR and Bangalore, you can inspect and test your laptop before making the payment.",
  },
  {
    icon: "fa-location-dot",
    title: "All Over India Service Center",
    text: "Moved to a new city after buying your refurbished laptop? Our network of 90+ service partners across India means reliable support is never far away, wherever you go.",
  },
];

// Summary cards linking down to the detailed support sections (real fragment
// hrefs, so they work with JS disabled and are shareable URLs).
const ADDITIONAL_SERVICES = [
  {
    icon: "fa-clock",
    title: "7-Day Free Trial Before You Buy",
    text: "Try the exact model on your team's real workload for 7 days before you commit — no cost, no obligation.",
    href: "#free-trial",
  },
  {
    icon: "fa-screwdriver-wrench",
    title: "Alternate Support During Repairs",
    text: "If your service laptop is in for repair, we loan you a replacement so your team never loses a working day.",
    href: "#alternate-support",
  },
  {
    icon: "fa-house-laptop",
    title: "Work From Home Support",
    text: "Delivery, setup, and support for distributed teams — we cover employees working from home across cities.",
    href: "#wfh-support",
  },
  {
    icon: "fa-headset",
    title: "24×7 Remote Support",
    text: "Most software and performance issues are fixed live, remotely, the moment they come up — no waiting for a site visit.",
    href: "#remote-support",
  },
];

const REMOTE_STEPS = [
  {
    icon: "fa-headset",
    text: (
      <>
        <strong className="font-bold text-slate-900">Raise a ticket</strong> &mdash; Report the
        issue via your dedicated account manager, support portal, or WhatsApp &mdash; available
        24&times;7.
      </>
    ),
  },
  {
    icon: "fa-plug",
    text: (
      <>
        <strong className="font-bold text-slate-900">Get connected remotely</strong> &mdash; Our
        technician accesses the machine remotely (with the employee&apos;s consent) to diagnose the
        issue live.
      </>
    ),
  },
  {
    icon: "fa-bolt",
    text: (
      <>
        <strong className="font-bold text-slate-900">Issue resolved on the spot</strong> &mdash;
        Most software, driver, and performance issues are fixed in the same session &mdash; no
        downtime, no waiting.
      </>
    ),
  },
  {
    icon: "fa-arrows-rotate",
    text: (
      <>
        <strong className="font-bold text-slate-900">Escalated if hardware-related</strong> &mdash;
        If the issue needs physical repair, it&apos;s automatically routed to our on-site or
        service-centre team, so nothing falls through the cracks.
      </>
    ),
  },
];

const REMOTE_FEATURES = [
  {
    icon: "fa-clock",
    title: "No fixed hours",
    text: "Support available round the clock, including nights and weekends.",
  },
  {
    icon: "fa-plug",
    title: "No travel required",
    text: "Most issues resolved without dispatching anyone on-site.",
  },
  {
    icon: "fa-shield-halved",
    title: "Secure remote access",
    text: "Every session is consent-based and logged for your records.",
  },
  {
    icon: "fa-arrows-rotate",
    title: "Escalation built-in",
    text: "Seamlessly handed to field/service team if hardware repair is needed.",
  },
];

// Corporate clients. `logo` = a locally-stored brand asset (sourced from each
// company's site); entries without `logo` fall back to a clean text wordmark
// (no usable logo image was available). Rendered grayscale by default, full
// colour on hover, each card links out to the company.
const CLIENTS = [
  { name: "Jupiter Electric Mobility", url: "https://www.jupiterelectricmobility.com/", logo: "/corporates/clients/jupiter.jpg" },
  { name: "Appzime", url: "https://appzime.com/", logo: "/corporates/clients/appzime.png" },
  { name: "Tangence", url: "https://www.tangence.in/", logo: "/corporates/clients/tangence.png" },
  { name: "Envirotech Ltd", url: "https://www.envirotechltd.com/", logo: "/corporates/clients/envirotech.png" },
  { name: "Trijo Tech", url: "https://trijotech.com/" },
  { name: "SJBJ", url: "https://www.sjbj.in/", logo: "/corporates/clients/sjbj.png" },
  { name: "Sohii", url: "https://sohii.in/", logo: "/corporates/clients/sohii.png" },
  { name: "SS Medworld", url: "https://ssmedworld.com/", logo: "/corporates/clients/ssmedworld.png" },
  { name: "Sulekha", url: "https://www.sulekha.com/", logo: "/corporates/clients/sulekha.png" },
  { name: "ILTI", url: "https://ilti.in/" },
  { name: "GSE India", url: "https://gseindia.in/", logo: "/corporates/clients/gseindia.png" },
  { name: "LP Fintech", url: "https://lpfintech.com/", logo: "/corporates/clients/lpfintech.png" },
  { name: "Crazi Brain Solutions", url: "https://crazibrainsolutions.com/" },
  { name: "Nirjai", url: "https://www.nirjai.com/", logo: "/corporates/clients/nirjai.png" },
  { name: "Shitla Papers", url: "https://shitlapapers.com/", logo: "/corporates/clients/shitla.png" },
  { name: "Parevartan", url: "https://parevartan.com/", logo: "/corporates/clients/parevartan.png" },
  { name: "Liqvid", url: "https://liqvid.com/" },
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
      title: "Popular Corporate Configurations",
      description: "",
      limit: 6,
    },
    testimonials,
  };
}

function buildStructuredData(context) {
  const canonical = resolveCanonicalUrl({ pathname: "/corporates" });
  const serviceUrl = `${context.siteUrl}/corporates`;
  const pageDescription =
    "Bulk refurbished laptops for teams, with a free trial before you buy, GST invoicing, same-day replacement during repairs, and work-from-home delivery across India.";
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
        name: "Refurbished Laptops for Corporate Teams",
        description: pageDescription,
        inLanguage: "en-IN",
        isPartOf: { "@id": `${context.siteUrl}#website` },
        about: { "@id": `${serviceUrl}#service` },
      },
      {
        "@type": "Service",
        "@id": `${serviceUrl}#service`,
        name: "Refurbished Laptops for Corporate Teams",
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
              name: "Popular Corporate Configurations",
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
    fallbackTitle: "Refurbished Laptops for Corporates — Bulk Orders & Free Trial | LaptopEx",
    fallbackDescription:
      "Bulk refurbished laptops for teams, with a free trial before you buy, GST invoicing, same-day replacement during repairs, and work-from-home delivery across India.",
    seo: {
      ogTitle: "Refurbished Laptops for Corporate Teams",
      ogDescription:
        "Bulk refurbished laptops for teams — free trial, GST invoicing, same-day replacement during repairs, and work-from-home delivery across India.",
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

function SectionHeading({ children }) {
  return (
    <>
      <h2 className="text-2xl font-bold text-slate-900 md:text-3xl">{children}</h2>
      <div className="mt-3 h-1 w-14 rounded-full bg-[#ffb300]" />
    </>
  );
}

function CoverageBox({ tone = "amber", icon = "fa-location-dot", children }) {
  const box =
    tone === "green"
      ? "border-[#86efac] bg-[#dcfce7] text-[#166534]"
      : "border-[#f6d365] bg-[#fffbea] text-[#8a3f0a]";
  const iconWrap =
    tone === "green" ? "bg-[#bbf7d0] text-[#16a34a]" : "bg-[#ffedd5] text-[#fb7a00]";
  return (
    <div className={`mt-5 rounded-xl border px-5 py-4 text-[14px] leading-[1.65] ${box}`}>
      <div className="flex items-start gap-4">
        <span
          className={`flex h-9 w-9 flex-none items-center justify-center rounded-lg ${iconWrap}`}
        >
          <FaIcon name={icon} className="text-sm" aria-hidden="true" />
        </span>
        <p>{children}</p>
      </div>
    </div>
  );
}

// One card used by both the top USP strip and the "Additional Services" grid.
// Passing `href` turns it into a summary card with a "Read More" jump link.
function UspCard({ icon, title, text, href }) {
  return (
    <article className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-5 text-center shadow-sm">
      <span className="flex h-[54px] w-[54px] items-center justify-center rounded-2xl bg-[#f7a400]/10">
        <FaIcon name={icon} className="text-xl text-[#f7a400]" aria-hidden="true" />
      </span>
      <h3 className="mt-3 text-base font-bold text-slate-900">{title}</h3>
      <p className="mt-2 text-[13px] leading-[1.55] text-slate-500">{text}</p>
      {href ? (
        <a
          href={href}
          className="mt-auto inline-flex items-center gap-1.5 pt-3 text-sm font-bold text-[#fb7a00] transition hover:gap-2.5"
        >
          Read More
          <FaIcon name="fa-arrow-right" className="text-[11px]" aria-hidden="true" />
        </a>
      ) : null}
    </article>
  );
}

// USP trust cards, moved out of the old "Why Trust LaptopEx" block to sit
// immediately after the hero.
function UspCardsSection() {
  return (
    <section className="bg-slate-50 px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[1200px]">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {USP_CARDS.map((card) => (
            <UspCard key={card.title} icon={card.icon} title={card.title} text={card.text} />
          ))}
        </div>
      </div>
    </section>
  );
}

function AdditionalServicesSection() {
  return (
    <section className="bg-white px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[1200px]">
        <div className="flex flex-col items-center text-center">
          <SectionHeading>Additional Services for Corporate</SectionHeading>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ADDITIONAL_SERVICES.map((card) => (
            <UspCard
              key={card.title}
              icon={card.icon}
              title={card.title}
              text={card.text}
              href={card.href}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

function RemoteSupportSection() {
  return (
    <section id="remote-support" className="scroll-mt-24 bg-white px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[1120px]">
        <div className="grid items-start gap-10 lg:grid-cols-2 lg:gap-12">
          <div className="lg:order-2">
            <Eyebrow>04 &mdash; Round The Clock</Eyebrow>
            <SectionHeading>24&times;7 Remote Support</SectionHeading>
            <p className="mt-5 text-[16px] leading-[1.8] text-[#4b4b4b]">
              Not every issue needs a technician at your desk. Software glitches, driver conflicts,
              network settings, performance slowdowns &mdash; most of these can be fixed the moment
              they come up, without waiting for an on-site visit. Our remote support team is
              available round the clock to jump in and solve it live.
            </p>
            <CoverageBox tone="green" icon="fa-headset">
              <strong>Available to all corporate accounts across India &mdash; no city restriction.</strong>{" "}
              Raise a ticket anytime and a technician connects remotely within minutes.
            </CoverageBox>
            <StepTimeline steps={REMOTE_STEPS} />
          </div>
          <SectionImage
            src="/corporates/remote-support.png"
            alt="24×7 remote support — live diagnostics, driver support and network configuration"
            width={2400}
            height={1792}
            className="lg:order-1"
          />
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {REMOTE_FEATURES.map((feature) => (
            <div
              key={feature.title}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#f7a400]/10 text-[#f7a400]">
                <FaIcon name={feature.icon} className="text-base" aria-hidden="true" />
              </span>
              <h3 className="mt-3 text-[15px] font-bold text-slate-900">{feature.title}</h3>
              <p className="mt-1.5 text-[13.5px] leading-[1.55] text-slate-500">{feature.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// The remainder of the original "Why Trust LaptopEx" block: heading, subhead and
// the ISO 9001:2015 certificate visual (the four USP cards moved to the top).
// "Why Trust LaptopEx" — two columns: the ISO trust block on the left and the
// corporate testimonials on the right (merged from the old standalone reviews
// section), matching the redesign.
function IsoTrustSection({ reviews }) {
  const items =
    reviews.length > 0
      ? reviews
      : [
          {
            id: "fallback-1",
            name: "Corporate Client",
            rating: 5,
            text: "LaptopEx helped us reduce our IT cost significantly while maintaining performance for our employees.",
          },
        ];
  return (
    <section className="bg-slate-50 px-4 py-10 md:py-14">
      <div className="mx-auto grid max-w-[1200px] items-start gap-10 lg:grid-cols-2 lg:gap-12">
        <div>
          <SectionHeading>Why Trust LaptopEx</SectionHeading>
          <p className="mt-4 text-[16px] leading-[1.75] text-[#4b4b4b]">
            Premium Refurbished Laptops. Trusted Warranty. Pay After Delivery.
          </p>
          <a
            href={ISO_CERTIFICATE_URL}
            target="_blank"
            rel="noopener"
            className="relative mt-6 block overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#061221] to-[#0d2440] p-3 shadow-[0_18px_44px_rgba(15,23,42,0.18)]"
            aria-label="View LaptopEx ISO 9001:2015 certificate"
          >
            <div className="relative min-h-[240px] w-full overflow-hidden rounded-xl">
              <Image
                src="/lp/second-hand-laptop-bangalore/iso-certified-badge.webp"
                alt="LaptopEx ISO 9001:2015 certified quality assurance badge"
                fill
                loading="lazy"
                sizes="(max-width: 1024px) 90vw, 560px"
                className="object-cover object-center"
              />
            </div>
            <p className="mt-3 text-center text-sm font-bold text-emerald-300">
              ISO 9001:2015 Certified Company &mdash; Quality Assured, Trust Delivered.
            </p>
          </a>
        </div>

        <div>
          <Eyebrow>What Corporate Clients Say</Eyebrow>
          <div className="grid gap-4">
            {items.map((item) => (
              <article
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <p className="text-[15px] tracking-[2px] text-[#f7a400]">
                  {"★".repeat(Math.max(1, Math.min(5, item.rating || 5)))}
                </p>
                <p className="mt-2.5 text-[15px] leading-[1.7] text-slate-700">{item.text}</p>
                <p className="mt-3 text-sm font-bold text-slate-900">{item.name}</p>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function CorporateHero() {
  return (
    <section
      className="relative flex min-h-[560px] items-center overflow-hidden bg-[#0a0f19] px-4 pb-8 pt-[82px] md:py-[64px]"
      style={{
        backgroundImage:
          "linear-gradient(90deg, rgba(8,15,25,0.78) 0%, rgba(8,15,25,0.55) 48%, rgba(8,15,25,0.62) 100%), linear-gradient(180deg, rgba(6,12,22,0.1) 0%, rgba(6,12,22,0.34) 100%), url(/lp/second-hand-laptop-bangalore/hero-3-year-warranty-bg.png)",
        backgroundSize: "cover",
        backgroundPosition: "center bottom",
        backgroundRepeat: "no-repeat",
      }}
    >
      <div className="relative z-10 mx-auto flex w-full max-w-[1240px] flex-col items-start gap-8 md:flex-row md:items-center">
        <div className="min-w-0 flex-1">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#d4a129]/35 bg-[#d4a129]/[0.13] px-4 py-2 text-xs font-bold uppercase tracking-[1.7px] text-[#f2c84a]">
            LaptopEx for Business
          </div>
          <h1 className="mt-5 max-w-[780px] text-[30px] font-extrabold leading-[36px] text-white [text-shadow:0_3px_18px_rgba(0,0,0,0.72)] md:text-[46px] md:leading-[52px]">
            Refurbished Laptops for Corporate Teams
          </h1>
          <p className="mt-5 max-w-[720px] text-[16px] font-semibold leading-[1.75] text-[#e8edf4] [text-shadow:0_2px_12px_rgba(0,0,0,0.82)] md:text-[19px]">
            Equip your team with business-grade laptops at a fraction of new-device pricing &mdash;
            with a free trial before you commit, and support that covers your people wherever they
            work.
          </p>

          <div className="mt-7 grid grid-cols-2 items-center gap-2.5 sm:flex sm:flex-wrap sm:gap-3.5">
            <a
              href="#corporate-lead-form"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-[8px] bg-[#25d366] px-3 text-[13px] font-bold text-white shadow-[0_6px_20px_rgba(37,211,102,0.35)] transition hover:brightness-105 sm:h-14 sm:gap-2.5 sm:rounded-[10px] sm:px-6 sm:text-base"
            >
              <FaIcon name="fa-briefcase" className="text-lg" aria-hidden="true" />
              Talk to Our Corporate Team
            </a>
            <a
              href={WHATSAPP_HREF}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-[8px] border-2 border-white/35 bg-white/[0.07] px-3 text-[13px] font-semibold text-white transition hover:bg-white/[0.14] sm:h-14 sm:gap-2.5 sm:rounded-[10px] sm:px-6 sm:text-base"
            >
              <FaIcon iconClassName="fa-brands fa-whatsapp" className="text-lg" aria-hidden="true" />
              Chat on WhatsApp
            </a>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[560px] md:flex-[0_0_520px]">
          {/* Transparent product PNG — sits directly on the hero, no photo frame. */}
          <Image
            src="/corporates/hero-corporate-laptop.png"
            alt="Refurbished business laptop displaying a corporate analytics dashboard"
            width={1753}
            height={1123}
            priority
            sizes="(max-width: 768px) 92vw, 520px"
            className="h-auto w-full object-contain drop-shadow-[0_22px_45px_rgba(0,0,0,0.55)]"
          />
        </div>
      </div>
    </section>
  );
}

function WhyChooseSection() {
  return (
    <section className="bg-white px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[860px]">
        <SectionHeading>Why Companies Choose Refurbished</SectionHeading>
        <p className="mt-5 text-[16px] leading-[1.8] text-[#4b4b4b]">
          Every laptop in a company&apos;s fleet is a budget decision that has to survive three years
          of daily use. Commercial-series refurbished machines &mdash; the same Dell Latitude, HP
          EliteBook and Lenovo ThinkPad models corporates buy new &mdash; cost a fraction of new
          pricing while being built for exactly this kind of workload. For a growing team,
          that&apos;s the difference between equipping five people and equipping fifteen.
        </p>
      </div>
    </section>
  );
}

// Small orange kicker above a section heading (e.g. "01 — Try Before You Buy").
function Eyebrow({ children }) {
  return (
    <p className="mb-3 text-xs font-extrabold uppercase tracking-[0.14em] text-[#fb7a00]">
      {children}
    </p>
  );
}

// Framed section image that stays pinned beside the scrolling text column on
// desktop (position: sticky) and simply stacks in normal flow on mobile. Kept as
// a direct grid child so its sticky containing block is the tall grid row.
function SectionImage({ src, alt, width, height, className = "" }) {
  return (
    <div
      className={`overflow-hidden rounded-2xl border border-slate-200 shadow-[0_26px_50px_-30px_rgba(15,33,55,0.45)] lg:sticky lg:top-20 ${className}`}
    >
      <Image
        src={src}
        alt={alt}
        width={width}
        height={height}
        sizes="(max-width: 1024px) 92vw, 560px"
        className="h-auto w-full"
      />
    </div>
  );
}

// Vertical numbered-step timeline: a badge + connecting line, text alongside.
// The final badge turns green to signal completion.
function StepTimeline({ steps }) {
  const last = steps.length - 1;
  return (
    <div className="mt-7 flex flex-col">
      {steps.map((step, i) => (
        <div key={i} className="flex gap-4">
          <div className="flex flex-none flex-col items-center">
            <span
              className={`flex h-[34px] w-[34px] items-center justify-center rounded-[10px] text-[15px] font-extrabold text-white ${
                i === last ? "bg-[#22c55e]" : "bg-[#fb7a00]"
              }`}
            >
              {i + 1}
            </span>
            {i < last ? <span className="mt-1.5 w-0.5 grow bg-slate-200" /> : null}
          </div>
          <p className={`text-[15px] leading-[1.7] text-[#4b4b4b] ${i < last ? "pb-6" : ""}`}>
            {step.text}
          </p>
        </div>
      ))}
    </div>
  );
}

function FreeTrialSection() {
  return (
    <section id="free-trial" className="scroll-mt-24 bg-slate-50 px-4 py-10 md:py-14">
      <div className="mx-auto grid max-w-[1120px] items-start gap-10 lg:grid-cols-2 lg:gap-12">
        <div>
          <Eyebrow>01 &mdash; Try Before You Buy</Eyebrow>
          <SectionHeading>7-Day Free Trial Before You Buy</SectionHeading>
          <p className="mt-5 text-[16px] leading-[1.8] text-[#4b4b4b]">
            Buying refurbished for a team is a trust decision, and no spec sheet tells you how a
            machine behaves under your team&apos;s real workload. So instead of asking you to take
            our word for it, we send a trial unit and let your team use it first.
          </p>
          <CoverageBox tone="amber">
            <strong>Free trials are available for corporate accounts in Delhi NCR and Bangalore.</strong>{" "}
            All we need is your GST details and company information, which our executive verifies on
            the spot &mdash; no deposit, no paperwork in advance.
          </CoverageBox>
          <StepTimeline steps={TRIAL_STEPS} />
        </div>
        <SectionImage
          src="/corporates/7-days-free-trial.png"
          alt="7 days free trial for business — laptop dashboard with a day 1 to day 7 timeline"
          width={1536}
          height={1024}
        />
      </div>
    </section>
  );
}

function AltSupportSection() {
  return (
    <section id="alternate-support" className="scroll-mt-24 bg-white px-4 py-10 md:py-14">
      <div className="mx-auto grid max-w-[1120px] items-start gap-10 lg:grid-cols-2 lg:gap-12">
        <div className="lg:order-2">
          <Eyebrow>02 &mdash; No Downtime</Eyebrow>
          <SectionHeading>Alternate Support During Repairs</SectionHeading>
          <p className="mt-5 text-[16px] leading-[1.8] text-[#4b4b4b]">
            A laptop sitting in a service centre for five days is five days of someone&apos;s work
            stopped. For corporate accounts in the cities where our own service team operates, we
            hand over a working replacement instead of asking you to wait.
          </p>
          <CoverageBox tone="amber">
            <strong>Available to corporate accounts in Delhi NCR and Bangalore</strong>, where
            LaptopEx operates its own support team. Not available for individual purchases or in
            other cities &mdash; customers elsewhere are supported through our channel-partner
            network, but without a replacement unit.
          </CoverageBox>
          <StepTimeline steps={REPAIR_STEPS} />
        </div>
        <SectionImage
          src="/corporates/alternate-support.png"
          alt="LaptopEx engineer handing over a replacement laptop — business continuity, no downtime"
          width={1448}
          height={1086}
          className="lg:order-1"
        />
      </div>
    </section>
  );
}

function WorkFromHomeSection() {
  return (
    <section id="wfh-support" className="scroll-mt-24 bg-slate-50 px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[1120px]">
        <div className="grid items-start gap-10 lg:grid-cols-2 lg:gap-12">
          <div>
            <Eyebrow>03 &mdash; Distributed Teams</Eyebrow>
            <SectionHeading>Work From Home Support</SectionHeading>
            <p className="mt-5 text-[16px] leading-[1.8] text-[#4b4b4b]">
              Equipping a distributed team is mostly a logistics problem. A new hire joins in one
              city, IT sits in another, and the laptop has to arrive configured and working on day
              one. Then months later it needs service, and nobody wants to ship it across the country
              and back. We handle both ends.
            </p>
            <CoverageBox tone="green" icon="fa-truck-fast">
              <strong>We currently support most cities and towns across India &mdash; this
              isn&apos;t limited to our store cities.</strong>{" "}
              Coverage in villages and remote rural areas is still expanding. Delivery timing depends
              on the location, and our team confirms exact timing when you order.
            </CoverageBox>
          </div>
          <SectionImage
            src="/corporates/work-from-home.png"
            alt="Remote employee working from home on a LaptopEx machine, supported by an all-India network"
            width={2760}
            height={1504}
          />
        </div>

        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {WFH_BULLETS.map((item) => (
            <div
              key={item}
              className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-[14px] leading-[1.55] text-[#4b4b4b] shadow-sm"
            >
              <span className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full border border-[#22c55e] bg-white text-[#22c55e]">
                <FaIcon name="fa-check" className="text-[10px]" aria-hidden="true" />
              </span>
              <span>{item}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function AccountPerksSection() {
  return (
    <section className="bg-white px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[1000px]">
        <div className="mx-auto max-w-[860px] text-center">
          <div className="flex flex-col items-center">
            <SectionHeading>What Comes With a Corporate Account</SectionHeading>
          </div>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {ACCOUNT_PERKS.map((item) => (
            <div
              key={item}
              className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-5 text-[15px] leading-[1.6] font-medium text-slate-800 shadow-sm"
            >
              <span className="mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#f7a400]/15 text-[#f7a400]">
                <FaIcon name="fa-circle-check" className="text-sm" aria-hidden="true" />
              </span>
              <span>{item}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// Static, crawlable client logo wall (no marquee/carousel). Uniform cards,
// grayscale-by-default logos that pop to colour on hover with the company name
// fading in; each card is a link. Last row (17 items) left-aligns naturally.
function ClientLogosSection() {
  return (
    <section className="bg-slate-50 px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[1200px]">
        <div className="flex flex-col items-center text-center">
          <SectionHeading>Trusted by Growing Businesses Across India</SectionHeading>
          <p className="mt-4 text-[15px] leading-[1.7] text-[#4b4b4b]">
            17+ companies equip their teams with LaptopEx refurbished laptops.
          </p>
        </div>

        <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4 md:gap-4 lg:grid-cols-6">
          {CLIENTS.map((client) => (
            <li key={client.name}>
              <a
                href={client.url}
                target="_blank"
                rel="noopener noreferrer"
                title={client.name}
                className="group relative flex h-24 w-full items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white px-3 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
              >
                {client.logo ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={client.logo}
                      alt={`${client.name} logo`}
                      loading="lazy"
                      className="max-h-[46px] max-w-[82%] object-contain opacity-70 grayscale transition duration-200 group-hover:opacity-100 group-hover:grayscale-0"
                    />
                    <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-white via-white/95 to-transparent px-2 pb-1.5 pt-6 text-center text-[11px] font-semibold text-slate-600 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                      {client.name}
                    </span>
                  </>
                ) : (
                  <span className="text-center text-[13px] font-bold uppercase leading-tight tracking-tight text-slate-400 transition-colors duration-200 group-hover:text-slate-800 sm:text-sm">
                    {client.name}
                  </span>
                )}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function InternalLinksStrip() {
  return (
    <section className="bg-white px-4 pb-12">
      <div className="mx-auto max-w-[1120px] rounded-2xl border border-slate-200 bg-slate-50 p-6">
        <h2 className="text-base font-extrabold text-slate-900">Explore Corporate Laptops</h2>
        <div className="mt-4 flex flex-wrap gap-2 text-sm">
          {INTERNAL_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-full border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
            >
              {link.label}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

function CorporateFaqSection() {
  return (
    <section id="faq" className="bg-[#f3f5f8] px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[960px]">
        <div className="mb-6 text-center">
          <p className="mb-3.5 text-xs font-extrabold uppercase tracking-[2.2px] text-[#22b34e]">
            Got Questions?
          </p>
          <h2 className="text-2xl font-bold text-[#070d25] md:text-[30px]">About Corporate Orders</h2>
        </div>

        <div className="grid gap-3.5">
          {FAQS.map((item) => (
            <details
              key={item.question}
              className="group overflow-hidden rounded-lg border border-[#d8dde6] bg-white"
            >
              <summary className="flex min-h-[64px] cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-[17px] font-bold text-[#070d25] md:px-7">
                {item.question}
                <span className="flex-none text-2xl font-normal leading-none text-[#22b34e] group-open:hidden">
                  +
                </span>
                <span className="hidden flex-none text-2xl font-normal leading-none text-[#22b34e] group-open:inline">
                  -
                </span>
              </summary>
              <div className="border-t border-[#e5e7eb] px-5 pb-6 pt-4 text-[15px] leading-[1.75] text-[#4b5563] md:px-7">
                {item.answer}
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function ClosingCtaSection() {
  return (
    <section className="bg-[#f3f5f8] px-4 pb-10 md:pb-14">
      <div className="mx-auto max-w-[940px] rounded-xl border border-[#86efac] bg-[#dcfce7] px-6 py-6 text-[#166534]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-[600px] text-[15px] font-semibold leading-[1.55] md:text-base">
            Tell us your team size and budget, and we&apos;ll put together a configuration and quote.
          </p>
          <a
            href="#corporate-lead-form"
            className="inline-flex h-11 flex-none items-center justify-center gap-2 rounded-md bg-[#22c55e] px-5 text-sm font-extrabold text-white shadow-[0_8px_18px_rgba(34,197,94,0.2)] transition hover:bg-[#16a34a]"
          >
            <FaIcon name="fa-briefcase" className="text-base" aria-hidden="true" />
            Talk to Our Corporate Team
          </a>
        </div>
      </div>
    </section>
  );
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
      {/* Smooth scroll for the in-page "Read More" jump links; real fragment
          hrefs still work with JS disabled. */}
      <style dangerouslySetInnerHTML={{ __html: "html{scroll-behavior:smooth}" }} />

      <WebsiteHeader />

      <main className="bg-white">
        <CorporateHero />

        {/* Trust cards + services + products pulled up right after the hero to
            cut scroll-to-conversion friction. */}
        <UspCardsSection />
        <AdditionalServicesSection />

        <section className="bg-white px-4 pt-4">
          <ProductDataSetGridSection
            dataSetSlug={context.dataSet.slug}
            title={context.dataSet.title}
            description={context.dataSet.description}
            limit={context.dataSet.limit}
          />
        </section>

        <WhyChooseSection />
        <FreeTrialSection />
        <AltSupportSection />
        <WorkFromHomeSection />
        <RemoteSupportSection />
        <AccountPerksSection />
        <IsoTrustSection reviews={reviews} />

        <section className="bg-white px-4 py-10 md:py-14">
          <div className="mx-auto grid max-w-[1200px] items-start gap-6 lg:grid-cols-2">
            <CorporateInteractiveSection />
          </div>
        </section>

        <ClientLogosSection />
        <InternalLinksStrip />
        <CorporateFaqSection />
        <ClosingCtaSection />
      </main>

      <WebsiteFooter />
    </>
  );
}
