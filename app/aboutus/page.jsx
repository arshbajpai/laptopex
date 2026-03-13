import Link from "next/link";
import { Inter } from "next/font/google";
import PublicAdminEditLink from "@/components/public/admin/PublicAdminEditLink";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import { resolveCanonicalUrl } from "@/utils/seo";
import { generateAboutSchema } from "@/utils/aboutStructuredData";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { resolveAboutPageDataFromSettings } from "@/config/about-page-defaults";
import { buildMetadataWithGlobalSeo, getGlobalSeoDefaults } from "@/utils/globalSeo";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500", "600", "700", "800"],
});

export const dynamic = "force-static";

async function getAboutPageForRender() {
  try {
    await connectToDatabase();
    const settings = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();
    return {
      ...resolveAboutPageDataFromSettings(settings, { isAdmin: false }),
      settings,
    };
  } catch {
    return {
      ...resolveAboutPageDataFromSettings(null, { isAdmin: false }),
      settings: null,
    };
  }
}

export async function generateMetadata() {
  const resolved = await getAboutPageForRender();
  const seo = resolved?.page?.seo || {};
  const globalDefaults = await getGlobalSeoDefaults();

  return buildMetadataWithGlobalSeo({
    seo,
    pathname: "/aboutus",
    fallbackTitle: "About LaptopEx | Refurbished Laptops in India, 3-Year Warranty & Corporate Supply",
    fallbackDescription:
      "Learn about LaptopEx, India's trusted refurbished laptop company for imported commercial laptops, second hand laptops with warranty, and corporate bulk supply.",
    fallbackOgImage: resolved?.page?.content?.hero?.imageUrl || "",
    globalDefaults,
  });
}

function toList(value) {
  return Array.isArray(value) ? value : [];
}

export default async function AboutUsPage() {
  const resolved = await getAboutPageForRender();
  const aboutPage = resolved?.page || {};
  const settings = resolved?.settings || null;
  const content = aboutPage?.content || {};
  const seo = aboutPage?.seo || {};
  const canonicalUrl = resolveCanonicalUrl({
    canonical: seo?.canonical,
    pathname: "/aboutus",
  });
  const aboutSchema = generateAboutSchema({
    organizationName: settings?.siteName,
    logoUrl: settings?.logo,
    socialLinks: settings?.socialLinks,
    supportPhone: settings?.footerSupportPhone || settings?.phone,
    pageUrl: canonicalUrl,
    pageName: "About LaptopEx",
    pageHeadline: "About LaptopEx",
    pageDescription:
      seo?.metaDescription ||
      "Learn about LaptopEx, a trusted provider of refurbished business laptops across India with warranty, quality assurance and customer support.",
  });

  const hero = content?.hero || {};
  const story = content?.story || {};
  const whyChoose = content?.whyChoose || {};
  const processSection = content?.process || {};
  const missionVision = content?.missionVision || {};
  const corporate = content?.corporate || {};
  const presence = content?.presence || {};
  const seoBlock = content?.seoBlock || {};
  const finalCta = content?.finalCta || {};

  return (
    <>
      <script
        id="laptopex-about-schema"
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(aboutSchema) }}
      />
      <WebsiteHeader />
      <PublicAdminEditLink href="/admin/pages/aboutus" label="Edit About Page" />

      <main className={`${inter.className} bg-[#f6f7f9] pt-[64px] text-slate-900`}>
        <section className="bg-white px-4 pb-20 pt-4 md:pt-6">
          <div className="mx-auto max-w-[1200px]">
            <div className="rounded-2xl bg-[linear-gradient(135deg,#0B3C5D,#114d75)] p-8 text-white md:p-12">
              <h1 className="max-w-4xl text-3xl font-extrabold leading-tight md:text-5xl">
                {hero?.title}
              </h1>
              <p className="mt-4 max-w-3xl text-base text-slate-100 md:text-lg">
                {hero?.subtitle}
              </p>

              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  href={hero?.primaryCtaHref || "/store"}
                  className="rounded-lg bg-[#F5A623] px-6 py-3 text-sm font-bold text-slate-950 transition hover:bg-[#f7b748]"
                >
                  {hero?.primaryCtaLabel || "Explore Laptops"}
                </Link>
                <Link
                  href={hero?.secondaryCtaHref || "/contact"}
                  className="rounded-lg border border-white/80 bg-white/10 px-6 py-3 text-sm font-bold text-white transition hover:bg-white/20"
                >
                  {hero?.secondaryCtaLabel || "Contact Us"}
                </Link>
              </div>

              <div className="mt-8 flex flex-wrap gap-3">
                {toList(hero?.badges).map((badge) => (
                  <span
                    key={badge}
                    className="inline-flex rounded-full border border-white/40 bg-white/10 px-4 py-2 text-xs font-semibold tracking-wide text-slate-100"
                  >
                    {badge}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="bg-[#f3f5f7] px-4 py-20">
          <div className="mx-auto max-w-[1200px]">
            <h2 className="text-2xl font-bold text-[#0B3C5D] md:text-4xl">{story?.title}</h2>
            <div className="mt-6 space-y-4 text-[16px] leading-8 text-slate-700">
              {toList(story?.paragraphs).map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-white px-4 py-20">
          <div className="mx-auto max-w-[1200px]">
            <h2 className="text-2xl font-bold text-[#0B3C5D] md:text-4xl">{whyChoose?.title}</h2>
            <div className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-4">
              {toList(whyChoose?.items).map((item, index) => (
                <article
                  key={`${item?.title || "why"}-${index + 1}`}
                  className="rounded-xl border border-slate-200 bg-[#f8fafc] p-6 shadow-sm"
                >
                  <h3 className="text-lg font-bold text-slate-900">{item?.title}</h3>
                  <p className="mt-3 text-sm leading-7 text-slate-700">{item?.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-[#f3f5f7] px-4 py-20">
          <div className="mx-auto max-w-[1200px]">
            <h2 className="text-2xl font-bold text-[#0B3C5D] md:text-4xl">{processSection?.title}</h2>
            <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-5">
              {toList(processSection?.steps).map((step, index) => (
                <article
                  key={`${step}-${index + 1}`}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <p className="text-xs font-bold uppercase tracking-wider text-[#F5A623]">{`Step ${index + 1}`}</p>
                  <h3 className="mt-2 text-base font-semibold leading-6 text-slate-900">{step}</h3>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-white px-4 py-20">
          <div className="mx-auto max-w-[1200px]">
            <h2 className="text-2xl font-bold text-[#0B3C5D] md:text-4xl">
              {missionVision?.title}
            </h2>
            <div className="mt-8 grid gap-5 md:grid-cols-2">
              <article className="rounded-xl border border-slate-200 bg-[#f8fafc] p-7 shadow-sm">
                <h3 className="text-xl font-bold text-slate-900">{missionVision?.missionTitle}</h3>
                <p className="mt-3 text-[16px] leading-8 text-slate-700">
                  {missionVision?.missionText}
                </p>
              </article>
              <article className="rounded-xl border border-slate-200 bg-[#f8fafc] p-7 shadow-sm">
                <h3 className="text-xl font-bold text-slate-900">{missionVision?.visionTitle}</h3>
                <p className="mt-3 text-[16px] leading-8 text-slate-700">
                  {missionVision?.visionText}
                </p>
              </article>
            </div>
          </div>
        </section>

        <section className="bg-[#f3f5f7] px-4 py-20">
          <div className="mx-auto max-w-[1200px]">
            <h2 className="text-2xl font-bold text-[#0B3C5D] md:text-4xl">{corporate?.title}</h2>
            <p className="mt-4 max-w-4xl text-[16px] leading-8 text-slate-700">{corporate?.intro}</p>
            <div className="mt-6 grid gap-3 md:grid-cols-2">
              {toList(corporate?.points).map((point) => (
                <div
                  key={point}
                  className="rounded-lg border border-slate-200 bg-white px-5 py-4 text-sm font-medium text-slate-800 shadow-sm"
                >
                  {point}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-white px-4 py-20">
          <div className="mx-auto max-w-[1200px]">
            <h2 className="text-2xl font-bold text-[#0B3C5D] md:text-4xl">{presence?.title}</h2>
            <p className="mt-4 text-[16px] leading-8 text-slate-700">{presence?.description}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              {toList(presence?.locations).map((location) => (
                <span
                  key={location}
                  className="inline-flex rounded-full border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-800"
                >
                  {location}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-[#f3f5f7] px-4 py-20">
          <div className="mx-auto max-w-[1200px]">
            <h2 className="text-2xl font-bold text-[#0B3C5D] md:text-4xl">{seoBlock?.title}</h2>
            <p className="mt-5 text-[16px] leading-8 text-slate-700">{seoBlock?.paragraph}</p>

            <div className="mt-6 flex flex-wrap gap-3 text-sm font-semibold">
              {toList(seoBlock?.links).map((item, index) => (
                <Link
                  key={`${item?.href || "link"}-${index + 1}`}
                  href={item?.href || "/"}
                  className="text-[#0B3C5D] underline underline-offset-4"
                >
                  {item?.label}
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-[#0B3C5D] px-4 py-20">
          <div className="mx-auto max-w-[1200px] text-center">
            <h2 className="text-3xl font-extrabold leading-tight text-white md:text-5xl">
              {finalCta?.title}
            </h2>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                href={finalCta?.primaryHref || "/store"}
                className="rounded-lg bg-[#F5A623] px-6 py-3 text-sm font-bold text-slate-950 transition hover:bg-[#f7b748]"
              >
                {finalCta?.primaryLabel || "Get Free Trial"}
              </Link>
              <Link
                href={finalCta?.secondaryHref || "/contact"}
                className="rounded-lg border border-white/80 bg-white/10 px-6 py-3 text-sm font-bold text-white transition hover:bg-white/20"
              >
                {finalCta?.secondaryLabel || "Enquire Now"}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <WebsiteFooter />
    </>
  );
}
