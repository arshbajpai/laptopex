/**
 * Read the live Google Business Profile rating for a location.
 *
 * Data flow — the API is NEVER called from a page request:
 *
 *   daily cron -> scripts/sync-gbp-ratings.cjs -> Places API (New)
 *              -> gbpratings collection -> this helper -> visible hero pill
 *
 * Resolution order, and the reason for it:
 *
 *   1. Stored live value from `gbpratings`.
 *   2. The `rating` seed in config/gbp-listings.js — first-run only, before the
 *      job has ever succeeded.
 *   3. Nothing. Render no rating line at all.
 *
 * There is deliberately no step 4. No default, no placeholder, no rounded
 * guess. A fabricated 4.7/171 fallback was removed from utils/googleReviews.js
 * for exactly this reason; do not reintroduce the pattern here in any form.
 * An absent rating is fine. An invented one is a false claim on an indexed page.
 *
 * VISIBLE COPY ONLY. Never feed these values into schema.org `aggregateRating`
 * on any page. Google collected these reviews and already displays them.
 */
import { cache } from "react";
import connectToDatabase from "@/lib/mongodb";
import GbpRating from "@/models/GbpRating";
import { getGbpListing } from "@/config/gbp-listings";

// A successful run is daily. Older than this means the job has been failing
// quietly, which is the thing we most want to be told about.
const STALE_AFTER_DAYS = 7;

const loadStoredRatings = cache(async () => {
  try {
    await connectToDatabase();
    const rows = await GbpRating.find({}).select("key rating userRatingCount lastFetchedAt").lean();
    return new Map(rows.map((row) => [row.key, row]));
  } catch (error) {
    // A DB failure must not take a page down — fall back to the seed.
    console.error(`[gbp-ratings] could not read stored ratings: ${error?.message || error}`);
    return new Map();
  }
});

function daysSince(date) {
  const then = date instanceof Date ? date.getTime() : Date.parse(date);
  if (!Number.isFinite(then)) return Number.POSITIVE_INFINITY;
  return Math.floor((Date.now() - then) / 86400000);
}

/**
 * Resolved rating for a city, or null when nothing is known.
 * @returns {{value: string, count: number, source: "live"|"seed"} | null}
 */
export async function resolveGbpRating(cityKey) {
  const key = String(cityKey || "").toLowerCase();
  const listing = getGbpListing(key);

  const stored = (await loadStoredRatings()).get(key);
  if (stored && Number.isFinite(stored.rating) && Number.isFinite(stored.userRatingCount)) {
    const age = daysSince(stored.lastFetchedAt);
    if (age > STALE_AFTER_DAYS) {
      // Loud on purpose: a stale value looks identical to a fresh one on the
      // page, so the only signal that the cron has died is this line.
      console.error(
        `[gbp-ratings] "${key}" was last fetched ${age} days ago ` +
          `(threshold ${STALE_AFTER_DAYS}). The daily sync is probably failing — ` +
          "check scripts/sync-gbp-ratings.cjs and its cron entry.",
      );
    }
    return {
      value: stored.rating.toFixed(1),
      count: stored.userRatingCount,
      source: "live",
    };
  }

  // First run: nothing stored yet. Use the config seed so the page is not blank
  // between deploy and the first successful cron run.
  if (listing?.rating?.value && listing?.rating?.count) {
    return { value: listing.rating.value, count: listing.rating.count, source: "seed" };
  }

  return null;
}

/**
 * Visible hero line, e.g. "4.9 · 63 Google reviews · Experience Center, Sector 47".
 * Returns "" when no rating is known — the template renders no pill at all.
 *
 * No star glyph: the number carries itself, and a decorative star beside a
 * rating we do not host reads as an on-site review widget.
 */
export async function resolveGbpRatingLine(cityKey) {
  const rating = await resolveGbpRating(cityKey);
  if (!rating) {
    return "";
  }
  const listing = getGbpListing(String(cityKey || "").toLowerCase());
  const suffix = listing?.ratingSuffix ? ` · ${listing.ratingSuffix}` : "";
  return `${rating.value} · ${rating.count} Google reviews${suffix}`;
}
