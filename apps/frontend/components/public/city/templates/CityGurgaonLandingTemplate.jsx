import NcrCityLandingTemplate from "@/components/public/lp/NcrCityLandingTemplate";
import { resolveGurgaonCityPageContent, PRICE_FLOOR } from "@/config/gurgaon-page-content";
import { resolveLivePriceBands, warnOnPriceFloorDrift } from "@/utils/livePriceBands";
import { resolveGbpRatingLine } from "@/utils/gbpRatings";

/**
 * CityPage template `city-gurgaon-lp` (admin: "City Template 5 — Gurgaon Style").
 *
 * A thin adapter, not a second design: it turns a CityPage row into the content
 * object `NcrCityLandingTemplate` already renders, so the indexable page at
 * /second-hand-laptop-in-gurgaon/ and the paid-traffic LP at
 * /lp/second-hand-laptop-gurgaon/ stay pixel-identical by construction.
 *
 * The one thing it does beyond adapting: the price band table is filled from the
 * live CURATED GRID at render time, because a hardcoded table goes stale the week
 * after it ships. An admin edit to a price cell still wins — the CMS overlay is
 * applied first and only the matched rows are recomputed.
 *
 * Every section is overridable from `cityPage.content`; anything an admin has not
 * touched falls back to the authored defaults in config/gurgaon-page-content.js.
 *
 * Schema is deliberately NOT emitted here — the city route owns the JSON-LD
 * @graph (utils/cityStructuredData), and `emitSchema: false` keeps this template
 * from adding a duplicate FAQPage / LocalBusiness / BreadcrumbList node.
 */
export default async function CityGurgaonLandingTemplate({ cityPage }) {
  const content = resolveGurgaonCityPageContent(cityPage);
  if (!content) {
    return null;
  }

  // The two grids this page renders — and therefore the only products the price
  // table, and the JSON-LD, are allowed to describe.
  const sections = [
    { slug: content.trending?.slug, limit: content.trending?.limit },
    { slug: content.premium?.slug, limit: content.premium?.limit },
  ].filter((section) => section.slug);

  const priceBands = await resolveLivePriceBands(content.priceBands, sections);
  warnOnPriceFloorDrift(priceBands?.live?.floor, PRICE_FLOOR.display);

  // Live Google rating, refreshed daily by scripts/sync-gbp-ratings.cjs. Resolved
  // here rather than in config because the config value is evaluated at module
  // scope and cannot await a DB read. Empty string = no rating known = no pill.
  const ratingText = await resolveGbpRatingLine("gurgaon");

  return (
    <NcrCityLandingTemplate
      content={{ ...content, priceBands, hero: { ...content.hero, ratingText } }}
    />
  );
}
