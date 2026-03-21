import Link from "next/link";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import { fetchFromApi } from "@/utils/serverApi";
import { resolveCanonicalUrl } from "@/utils/seo";
import { buildMetadataWithGlobalSeo, getGlobalSeoDefaults } from "@/utils/globalSeo";
import { generateThankYouSchema } from "@/utils/secondaryPageStructuredData";
import { getFormConfigurationByKey } from "@/utils/formConfigurationServer";

function normalizeDigits(value) {
  return String(value || "").replace(/\D+/g, "");
}

function normalizeText(value) {
  return String(value || "").trim();
}

function resolveFieldLabel(fields, key, fallback) {
  const match = Array.isArray(fields) ? fields.find((field) => field?.key === key) : null;
  return normalizeText(match?.label) || fallback;
}

export async function generateMetadata() {
  const globalDefaults = await getGlobalSeoDefaults();
  return buildMetadataWithGlobalSeo({
    pathname: "/thank-you",
    fallbackTitle: "Thank You | LaptopEx",
    fallbackDescription:
      "Your request has been received successfully. Our laptop expert will contact you shortly.",
    seo: { index: false },
    globalDefaults,
  });
}

export default async function ThankYouPage() {
  const [footerPayload, thankYouConfig] = await Promise.all([
    fetchFromApi("/api/settings/footer"),
    getFormConfigurationByKey("thank-you-page"),
  ]);
  const supportPhone = normalizeDigits(footerPayload?.settings?.supportPhone);
  const fallbackPhone = "917983990134";
  const whatsappPhone = supportPhone || fallbackPhone;
  const heading = normalizeText(thankYouConfig?.content?.heading) || "Thank You!";
  const description =
    normalizeText(thankYouConfig?.content?.description) ||
    "Your request has been received successfully. Our laptop expert will contact you shortly.";
  const subDescription =
    normalizeText(thankYouConfig?.content?.formDescription) ||
    "Meanwhile you can explore our business laptop range.";
  const trustPoints =
    Array.isArray(thankYouConfig?.content?.trustPoints) && thankYouConfig.content.trustPoints.length > 0
      ? thankYouConfig.content.trustPoints
      : [
          "3 Year Warranty",
          "20 Day Easy Return",
          "Imported Business Laptops",
          "Trusted by 1000+ Businesses",
        ];
  const primaryCtaLabel = resolveFieldLabel(thankYouConfig?.fields, "primary_cta", "View Laptops");
  const secondaryCtaLabel = resolveFieldLabel(
    thankYouConfig?.fields,
    "secondary_cta",
    "Chat on WhatsApp",
  );
  const whatsappHref = `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(
    "Hi LaptopEx, I submitted an enquiry. Please assist me.",
  )}`;
  const thankYouSchema = generateThankYouSchema({
    pageUrl: resolveCanonicalUrl({ pathname: "/thank-you" }),
  });

  return (
    <>
      <script
        id="laptopex-thank-you-schema"
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(thankYouSchema) }}
      />
      <WebsiteHeader />
      <main className="min-h-[70vh] bg-[#f6f7f9] px-4 pb-16 pt-[84px]">
        <section className="mx-auto max-w-[840px] rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-10">
          <h1 className="text-3xl font-black text-[#0B3C5D] md:text-4xl">{heading}</h1>
          <p className="mt-4 text-[16px] leading-7 text-slate-700">{description}</p>
          <p className="mt-2 text-[16px] leading-7 text-slate-700">{subDescription}</p>

          <div className="mt-7 grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
            {trustPoints.map((point) => (
              <div key={point} className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#ffd531] text-[#0B3C5D]">
                  <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
                    <path
                      fillRule="evenodd"
                      d="M16.704 5.29a1 1 0 0 1 .006 1.414l-7.2 7.263a1 1 0 0 1-1.42 0L3.29 9.153a1 1 0 1 1 1.42-1.408l4.09 4.127 6.49-6.541a1 1 0 0 1 1.414-.006Z"
                      clipRule="evenodd"
                    />
                  </svg>
                </span>
                <span>{point}</span>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/store"
              className="inline-flex h-11 items-center justify-center rounded-lg bg-[#ffd531] px-5 text-sm font-bold text-slate-950 transition hover:bg-[#ffcd12]"
            >
              {primaryCtaLabel}
            </Link>
            <a
              href={whatsappHref}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#128C7E] px-5 text-sm font-bold text-white transition hover:bg-[#0f7a6e]"
            >
              <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 fill-current" aria-hidden="true">
                <path d="M19.05 4.94A9.86 9.86 0 0 0 12.03 2C6.57 2 2.12 6.45 2.12 11.9c0 1.75.46 3.46 1.33 4.97L2 22l5.25-1.38a9.86 9.86 0 0 0 4.74 1.21h.01c5.46 0 9.9-4.45 9.9-9.9a9.84 9.84 0 0 0-2.85-7Zm-7.04 15.2h-.01a8.2 8.2 0 0 1-4.17-1.14l-.3-.18-3.11.82.83-3.04-.2-.31a8.21 8.21 0 0 1-1.27-4.37c0-4.53 3.69-8.22 8.24-8.22a8.15 8.15 0 0 1 5.82 2.41 8.15 8.15 0 0 1 2.4 5.82c0 4.54-3.69 8.21-8.23 8.21Zm4.5-6.15c-.25-.12-1.48-.73-1.71-.82-.23-.08-.39-.12-.56.13-.16.25-.64.82-.78 1-.14.17-.28.2-.53.07-.25-.12-1.04-.38-1.98-1.2a7.35 7.35 0 0 1-1.38-1.71c-.14-.25-.01-.38.11-.5.11-.11.25-.28.37-.42.12-.14.16-.24.25-.4.08-.16.04-.3-.02-.43-.06-.12-.56-1.34-.77-1.84-.2-.48-.4-.42-.56-.42l-.48-.01c-.17 0-.43.06-.66.3-.23.25-.87.85-.87 2.06 0 1.21.89 2.38 1.01 2.55.12.16 1.75 2.67 4.24 3.74.59.26 1.06.42 1.42.54.6.19 1.15.16 1.58.1.48-.07 1.48-.6 1.69-1.17.21-.58.21-1.07.15-1.17-.06-.1-.23-.16-.48-.28Z" />
              </svg>
              <span>{secondaryCtaLabel}</span>
            </a>
          </div>
        </section>
      </main>
      <WebsiteFooter />
    </>
  );
}
