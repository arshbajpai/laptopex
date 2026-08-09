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
  gurgaon: {
    key: "gurgaon",
    citySlug: "second-hand-laptop-in-gurgaon",
    cityAliases: ["gurgaon", "gurugram"],
    schemaType: "ElectronicsStore",
    name: "LaptopEx — Refurbished Laptop Experience Center, Gurgaon",
    streetAddress:
      "1X29 First Floor, ILD Trade Centre, Badshahpur Sohna Road, D1 Block, Sector 47",
    addressLocality: "Gurugram",
    // Spelled in full, never "HR".
    addressRegion: "Haryana",
    postalCode: "122018",
    // Verified from the Google Business Profile, 8 Aug 2026. Replaces
    // 28.4211 / 77.0469, which was never confirmed and sat ~750 m off.
    latitude: 28.4250651,
    longitude: 77.0404034,
    openingHours: "Mo-Sa 11:00-19:30",
    // From the curated grid datasets, in-stock card prices, 8 Aug 2026. This is a
    // STATIC copy of a number that moves — utils/livePriceBands.js warns at build
    // time when the live grid floor no longer matches. Review with the rating.
    priceRange: "₹19,000 - ₹45,500",
    areaServed: ["Gurugram", "Manesar"],
    telephone: "+91-7303134098",
    // CID 11805060551357892519 = 0xa3d400068baa07a7. Aligned with Noida and
    // Bangalore now that all three CIDs are confirmed.
    profileUrl: "https://www.google.com/maps?cid=11805060551357892519",
    // Places API (New) resource id — a DIFFERENT identifier from the CID above.
    // CID drives the Maps URLs; placeId drives the ratings fetch in
    // scripts/sync-gbp-ratings.cjs. Both are required.
    placeId: "ChIJD2RMb-QZDTkRpweqiwYA1KM",
    // Owner-managed, verified listing: "LaptopEx- Refurbished Laptop experience
    // Center". Visible copy only — never aggregateRating.
    rating: { value: "4.8", count: 59, lastVerified: "2026-08-08" },
    ratingSuffix: "Experience Center, Sector 47",
  },

  noida: {
    key: "noida",
    citySlug: "second-hand-laptop-in-noida",
    cityAliases: ["noida", "greater noida"],
    schemaType: "ElectronicsStore",
    name: "LaptopEx - Noida",
    // Street portion only. The displayed NAP everywhere else reads
    // "D-29, LaptopEx, Refurbished Laptops Provider., Office Number 1, Noida
    // Sector 3, Noida, Uttar Pradesh 201301" — the business name and category
    // are dropped here because schema.org PostalAddress.streetAddress is the
    // street, and the name already lives in `name` above. Concatenating the
    // four fields below reproduces the displayed address exactly, minus that
    // name. Do not paste the full display string in here.
    streetAddress: "D-29, Office Number 1, Noida Sector 3",
    addressLocality: "Noida",
    addressRegion: "Uttar Pradesh",
    postalCode: "201301",
    latitude: 28.5813025,
    longitude: 77.3173432,
    // Confirmed against the live listing, 9 Aug 2026. Previously published as
    // 10:00-19:00 in four places; the Sector 3 office actually runs 11:00-19:30.
    openingHours: "Mo-Sa 11:00-19:30",
    priceRange: "₹19,000 - ₹46,000",
    areaServed: ["Noida", "Greater Noida"],
    telephone: "+91-7303134098",
    // CID 8089547106213411144 = 0x7043d83b9ba3b948.
    profileUrl: "https://www.google.com/maps?cid=8089547106213411144",
    // Places API (New) resource id — a DIFFERENT identifier from the CID above.
    // CID drives the Maps URLs; placeId drives the ratings fetch in
    // scripts/sync-gbp-ratings.cjs. Both are required.
    placeId: "ChIJwUD-9GIZDTkRSLmjmzvYQ3A",
    // Sector 3 head office listing.
    rating: { value: "4.6", count: 447, lastVerified: "2026-08-08" },
    ratingSuffix: "Head office & service centre in Sector 3",
  },

  bangalore: {
    key: "bangalore",
    citySlug: "second-hand-laptop-in-bangalore",
    cityAliases: ["bangalore", "bengaluru"],
    schemaType: "ElectronicsStore",
    name: "LaptopEx- Bangalore Head Office",
    // "14th Main Rd", matching the Google listing and every displayed copy —
    // previously spelled "Road" here and "Rd" everywhere else.
    streetAddress: "Basement, First Office, 78, 14th Main Rd, Sector 6, HSR Layout",
    addressLocality: "Bengaluru",
    addressRegion: "Karnataka",
    postalCode: "560102",
    latitude: 12.9151742,
    longitude: 77.6364232,
    // Confirmed by the business, 9 Aug 2026. Previously 10:00-19:00, which was
    // never verified — it was copied from the store block the site already
    // published. All three locations now run the same hours.
    openingHours: "Mo-Sa 11:00-19:30",
    // Deliberately generic: no confirmed Bangalore price floor exists yet. Do not
    // copy Noida's band here — the stock and pricing are not the same.
    priceRange: "₹₹",
    areaServed: ["Bengaluru"],
    // NOTE: the GBP lists 089297 10102. The site publishes +91 73031 34098
    // everywhere. Left on the site number pending a decision on which is
    // canonical for Bangalore — see the phone-number report.
    telephone: "+91-7303134098",
    // CID 14658254179882372264 = 0xcb6c94838b460ca8 — the same feature id the
    // previous long maps/place URL carried, just in its stable direct form.
    profileUrl: "https://www.google.com/maps?cid=14658254179882372264",
    // Places API (New) resource id — a DIFFERENT identifier from the CID above.
    // CID drives the Maps URLs; placeId drives the ratings fetch in
    // scripts/sync-gbp-ratings.cjs. Both are required.
    placeId: "ChIJ9e09WaIVrjsRqAxGi4OUbMs",
    rating: { value: "4.9", count: 133, lastVerified: "2026-08-08" },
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
