import NcrCityLandingTemplate from "@/components/public/lp/NcrCityLandingTemplate";
import { resolveNoidaCityPageContent } from "@/config/noida-page-content";
import { resolveGbpRatingLine } from "@/utils/gbpRatings";

/**
 * CityPage template `city-noida-lp` (admin: "City Template 4 — Noida Style").
 *
 * A thin adapter, not a second design: it turns a CityPage row into the content
 * object `NcrCityLandingTemplate` already renders, so the indexable page at
 * /second-hand-laptop-in-noida/ and the paid-traffic LP at
 * /lp/second-hand-laptop-noida/ stay pixel-identical by construction.
 *
 * Every section is overridable from `cityPage.content`; anything an admin has not
 * touched falls back to the authored defaults in config/noida-page-content.js.
 *
 * Schema is deliberately NOT emitted here — the city route owns the JSON-LD
 * @graph (utils/cityStructuredData), and `emitSchema: false` keeps this template
 * from adding a duplicate FAQPage / LocalBusiness / BreadcrumbList node.
 */
export default async function CityNoidaLandingTemplate({ cityPage }) {
  const content = resolveNoidaCityPageContent(cityPage);
  if (!content) {
    return null;
  }

  // Live Google rating, refreshed daily by scripts/sync-gbp-ratings.cjs. Resolved
  // here rather than in config because the config value is evaluated at module
  // scope and cannot await a DB read. Empty string = no rating known = no pill.
  const ratingText = await resolveGbpRatingLine("noida");

  return (
    <NcrCityLandingTemplate content={{ ...content, hero: { ...content.hero, ratingText } }} />
  );
}
