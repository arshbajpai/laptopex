import { notFound } from "next/navigation";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import NcrCityLandingTemplate from "@/components/public/lp/NcrCityLandingTemplate";
import NcrLocationSwitcher from "@/components/public/lp/NcrLocationSwitcher";
import { resolveNcrCityContent, NCR_CITY_KEYS } from "@/config/ncr-lp-content";
import { resolveCanonicalUrl } from "@/utils/seo";

// Deterministic, statically-cacheable per-city variants of the geo page — one URL =
// one city. These are the targets of the "Change location" control, so switching
// city is a normal (cache-safe) navigation with no IP work and no layout shift.
export const dynamicParams = false;

// Canonical for every override variant points at the geo hub so the variants never
// compete for indexing (they are noindex regardless).
const HUB_CANONICAL = resolveCanonicalUrl({ pathname: "/lp/second-hand-laptop-delhi-ncr" });

export function generateStaticParams() {
  return NCR_CITY_KEYS.map((city) => ({ city }));
}

export function generateMetadata({ params }) {
  const content = resolveNcrCityContent(params.city);
  if (!content) {
    return {};
  }
  return {
    title: content.metaTitle,
    description: content.metaDescription,
    alternates: { canonical: HUB_CANONICAL },
    robots: { index: false, follow: true },
  };
}

export default function DelhiNcrCityVariantPage({ params }) {
  const content = resolveNcrCityContent(params.city);
  if (!content) {
    notFound();
  }

  return (
    <>
      <WebsiteHeader />
      <NcrLocationSwitcher currentCityKey={params.city} currentCityName={content.cityName} />
      <NcrCityLandingTemplate content={content} />
      <WebsiteFooter className="mt-0" />
    </>
  );
}
