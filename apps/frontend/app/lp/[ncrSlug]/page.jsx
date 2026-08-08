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
import { resolveGbpRatingLine } from "@/utils/gbpRatings";

// One template + one config drives every NCR city landing page. Only slugs listed
// in NCR_LIVE_ROUTE_SLUGS pre-render; anything else 404s (dynamicParams = false).
// Adding a city = author its config object + add its slug there — no new page file.
export const dynamicParams = false;

// ISR, 6 hours. The Gurgaon and Noida LPs render a live Google rating that a
// daily cron refreshes in the `gbpratings` collection; without this the value
// would freeze at build time and only move on deploy, which defeats the point.
// Six hours rather than one because the source job runs daily — finer precision
// buys nothing and costs regenerations. Only 5 pages are affected.
export const revalidate = 21600;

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

export default async function NcrCityLandingPage({ params }) {
  const cityKey = cityKeyFromRouteSlug(params.ncrSlug);
  const content = resolveNcrCityContent(cityKey);
  if (!content) {
    notFound();
  }

  // Live Google rating for the two cities that have their own store. Cities
  // without one (Delhi, Ghaziabad, Faridabad) resolve to "" and render no pill,
  // which is the same behaviour they had before.
  const ratingText = await resolveGbpRatingLine(cityKey);

  return (
    <>
      <WebsiteHeader />
      <NcrCityLandingTemplate content={{ ...content, hero: { ...content.hero, ratingText } }} />
      <WebsiteFooter className="mt-0" />
    </>
  );
}
