import { notFound } from "next/navigation";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import NcrCityLandingTemplate from "@/components/public/lp/NcrCityLandingTemplate";
import {
  resolveNcrCityContent,
  cityKeyFromRouteSlug,
  NCR_LIVE_ROUTE_SLUGS,
} from "@/config/ncr-lp-content";
import { resolveCanonicalUrl } from "@/utils/seo";

// One template + one config drives every NCR city landing page. Only slugs listed
// in NCR_LIVE_ROUTE_SLUGS pre-render; anything else 404s (dynamicParams = false).
// Adding a city = author its config object + add its slug there — no new page file.
export const dynamicParams = false;

export function generateStaticParams() {
  return NCR_LIVE_ROUTE_SLUGS.map((ncrSlug) => ({ ncrSlug }));
}

export function generateMetadata({ params }) {
  const content = resolveNcrCityContent(cityKeyFromRouteSlug(params.ncrSlug));
  if (!content) {
    return {};
  }
  const canonical = resolveCanonicalUrl({ pathname: content.canonicalPath });
  return {
    title: content.metaTitle,
    description: content.metaDescription,
    alternates: { canonical },
    // Paid-traffic page: noindex prevents cannibalising the generic city page.
    // Does not affect Google Ads / Quality Score.
    robots: { index: false, follow: true },
    openGraph: {
      title: content.metaTitle,
      description: content.metaDescription,
      url: canonical,
      type: "website",
    },
  };
}

export default function NcrCityLandingPage({ params }) {
  const content = resolveNcrCityContent(cityKeyFromRouteSlug(params.ncrSlug));
  if (!content) {
    notFound();
  }

  return (
    <>
      <WebsiteHeader />
      <NcrCityLandingTemplate content={content} />
      <WebsiteFooter className="mt-0" />
    </>
  );
}
