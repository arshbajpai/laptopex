/**
 * Verified Google Business Profile facts — the single source of truth.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │  REVIEW THE RATINGS MONTHLY.                                             │
 * │                                                                          │
 * │  `rating.value` and `rating.count` are a snapshot of a number that moves │
 * │  on its own. Bangalore read 133 when the site was first built and reads  │
 * │  132 today. A stale number here is not a cosmetic bug — it is a false    │
 * │  claim printed on an indexed page.                                       │
 * │                                                                          │
 * │  When you check a listing, update `value`, `count` AND `lastVerified`.   │
 * │  A production build prints a warning once `lastVerified` passes          │
 * │  STALE_AFTER_DAYS, so a forgotten number surfaces instead of rotting.    │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * These figures drive VISIBLE COPY ONLY. They are deliberately never emitted as
 * schema.org `aggregateRating`: the reviews live on Google, Google already shows
 * them, and marking up ratings collected on another platform is against their
 * structured-data guidelines.
 *
 * A listing appears here only when it has been confirmed to exist and to be
 * verified. Everything else falls back to a generic LocalBusiness with no
 * rating and no store claims.
 */

const STALE_AFTER_DAYS = 35;

export const GBP_LISTINGS = {
  noida: {
    key: "noida",
    citySlug: "second-hand-laptop-in-noida",
    cityAliases: ["noida", "greater noida"],
    schemaType: "ElectronicsStore",
    name: "LaptopEx - Noida",
    streetAddress: "Ground Floor, Office No. 1, D-29, Sector 3",
    addressLocality: "Noida",
    addressRegion: "Uttar Pradesh",
    postalCode: "201301",
    latitude: 28.5813025,
    longitude: 77.3173432,
    openingHours: "Mo-Sa 10:00-19:00",
    priceRange: "₹19,000 - ₹46,000",
    areaServed: ["Noida", "Greater Noida"],
    telephone: "+91-7303134098",
    profileUrl: "https://share.google/NbidWlY7pnfStyTA0",
    // Sector 3 head office listing.
    rating: { value: "4.6", count: 440, lastVerified: "2026-08-02" },
    ratingSuffix: "Head office & service centre in Sector 3",
  },

  bangalore: {
    key: "bangalore",
    citySlug: "second-hand-laptop-in-bangalore",
    cityAliases: ["bangalore", "bengaluru"],
    schemaType: "ElectronicsStore",
    name: "LaptopEx- Bangalore Head Office",
    streetAddress: "Basement, First Office, 78, 14th Main Road, Sector 6, HSR Layout",
    addressLocality: "Bengaluru",
    addressRegion: "Karnataka",
    postalCode: "560102",
    latitude: 12.9151742,
    longitude: 77.6364232,
    // Not present in the confirmed GBP extract — taken from the store block the
    // site already publishes. Confirm against the listing's own hours.
    openingHours: "Mo-Sa 10:00-19:00",
    // Deliberately generic: no confirmed Bangalore price floor exists yet. Do not
    // copy Noida's band here — the stock and pricing are not the same.
    priceRange: "₹₹",
    areaServed: ["Bengaluru"],
    // NOTE: the GBP lists 089297 10102. The site publishes +91 73031 34098
    // everywhere. Left on the site number pending a decision on which is
    // canonical for Bangalore — see the phone-number report.
    telephone: "+91-7303134098",
    profileUrl:
      "https://www.google.com/maps/place/LaptopEx-+Bangalore+Head+Office/@12.9141027,77.6296504,17z/data=!3m1!4b1!4m6!3m5!1s0x3bae15a2593dedf5:0xcb6c94838b460ca8!8m2!3d12.9141027!4d77.6296504!16s%2Fg%2F11xs8_66lw",
    rating: { value: "4.9", count: 132, lastVerified: "2026-08-05" },
    ratingSuffix: "HSR Layout store",
  },
};

function daysSince(isoDate) {
  const then = Date.parse(isoDate);
  if (Number.isNaN(then)) {
    return Number.POSITIVE_INFINITY;
  }
  return Math.floor((Date.now() - then) / 86400000);
}

/** Listings whose rating snapshot is older than STALE_AFTER_DAYS. */
export function getStaleGbpRatings() {
  return Object.values(GBP_LISTINGS)
    .map((listing) => ({ listing, age: daysSince(listing.rating.lastVerified) }))
    .filter((item) => item.age > STALE_AFTER_DAYS);
}

// Surface stale ratings once per production build rather than letting them rot.
if (process.env.NEXT_PHASE === "phase-production-build") {
  const stale = getStaleGbpRatings();
  if (stale.length > 0) {
    console.warn(
      `\n[gbp-listings] ${stale.length} Google rating(s) not verified in over ${STALE_AFTER_DAYS} days:`,
    );
    stale.forEach(({ listing, age }) => {
      console.warn(
        `  - ${listing.key}: showing ${listing.rating.value} / ${listing.rating.count} reviews, ` +
          `last checked ${age} days ago (${listing.rating.lastVerified})`,
      );
    });
    console.warn(
      "  These numbers are printed on indexed pages. Re-check the listings and update\n" +
        "  config/gbp-listings.js (value, count AND lastVerified).\n",
    );
  }
}

export function getGbpListing(cityKey) {
  return GBP_LISTINGS[String(cityKey || "").toLowerCase()] || null;
}

/** Match a city page to its listing by slug first, then by city name. */
export function getGbpListingForPage(pageSlug, cityName) {
  const slug = String(pageSlug || "").trim();
  const bySlug = Object.values(GBP_LISTINGS).find((item) => item.citySlug === slug);
  if (bySlug) {
    return bySlug;
  }
  const city = String(cityName || "").trim().toLowerCase();
  if (!city) {
    return null;
  }
  return Object.values(GBP_LISTINGS).find((item) => item.cityAliases.includes(city)) || null;
}

/**
 * Visible hero line, e.g. "4.9 · 132 Google reviews · HSR Layout store".
 * No star glyph — the number carries itself, and a decorative star next to a
 * rating we do not host reads as an on-site review widget.
 */
export function gbpRatingLine(cityKey) {
  const listing = getGbpListing(cityKey);
  if (!listing?.rating?.value || !listing?.rating?.count) {
    return "";
  }
  const { value, count } = listing.rating;
  const suffix = listing.ratingSuffix ? ` · ${listing.ratingSuffix}` : "";
  return `${value} · ${count} Google reviews${suffix}`;
}
