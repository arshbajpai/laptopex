/**
 * Content configuration for the Delhi NCR PPC landing pages.
 *
 * One template (`components/public/lp/NcrCityLandingTemplate.jsx`) renders every
 * city from the object returned by `resolveNcrCityContent(cityKey)`. Adding a new
 * NCR city is a config edit here (plus adding its route slug to
 * `NCR_LIVE_ROUTE_SLUGS`) — never a new page component.
 *
 * Five city pages plus one region-wide page (`delhi-ncr`), no geo-detection page:
 * location-based ad routing is handled in Google Ads (Location Feed + Ad
 * Customizers), not in code.
 *
 * Store display (S7) — real stores exist only in Gurgaon and Noida:
 *   - gurgaon / noida  -> own store + LocalBusiness schema keyed to that city.
 *   - delhi / faridabad -> BOTH Gurgaon + Noida shown as "nearest stores".
 *   - ghaziabad        -> Noida shown as the "nearest store".
 *   - delhi-ncr        -> BOTH stores, but framed as "our two NCR stores" via
 *                         `storeCopy`, never as "nearest". Gurgaon and Noida sit
 *                         inside the region this page is about, so the standard
 *                         office-less line ("we don't have a walk-in store in X
 *                         yet") would be a false statement. It still emits no
 *                         LocalBusiness: "Delhi NCR" is not the locality of
 *                         either store, and a node keyed to it would publish a
 *                         Gurgaon address under a region name.
 *   Office-less cities NEVER emit a LocalBusiness schema claiming presence there;
 *   the nearest-store info is display-only content (no false local-business claim).
 *
 * VERIFY-WITH-BUSINESS (flagged in the handoff report):
 *   - Local area lists are the brief's proposed lists — confirm before publishing.
 *   - Delivery timings are intentionally soft ("check your area on WhatsApp").
 *   - Gurgaon/Noida office addresses + geo coordinates need a final check (the
 *     coordinates feed the LocalBusiness schema).
 */

import { gbpRatingLine } from "@/config/gbp-listings";

const BASE_PHONE_DISPLAY = "+91 73031 34098";
const BASE_PHONE_TEL = "tel:+917303134098";
const BASE_WHATSAPP = "917303134098";
const SCHEMA_TELEPHONE = "+917303134098";
// Hours are per-store, not shared. A single constant published 10:00–19:00 for
// both locations, which was wrong for Gurgaon in three places at once: the store
// card, the FAQ answer, and the openingHoursSpecification in the JSON-LD.
// Confirmed against the live listing, 9 Aug 2026 — same hours as Gurgaon.
const NOIDA_HOURS = "Mon–Sat: 11:00 AM – 7:30 PM";
const GURGAON_HOURS = "Mon–Sat: 11:00 AM – 7:30 PM";

export const NCR_BUDGET_OPTIONS = [
  "Under ₹20,000",
  "₹20,000 – 30,000",
  "₹30,000 – 45,000",
  "Above ₹45,000",
  "Bulk / Corporate order",
];

function waHref(number, text) {
  return `https://wa.me/918826297962?text=${encodeURIComponent(text)}`;
}

// City-neutral hero product cutouts (reused across every NCR page — no fabricated
// city skylines). These assets already ship with the Bangalore LP.
const HERO_SLIDES = [
  {
    src: "/lp/second-hand-laptop-bangalore/hero-dell-latitude-waterfall-cutout.webp",
    alt: "Refurbished Dell Latitude business laptop with 3-year warranty",
  },
  {
    src: "/lp/second-hand-laptop-bangalore/hero-lenovo-thinkpad-windows-cutout.webp",
    alt: "Refurbished Lenovo ThinkPad laptop with warranty",
  },
  {
    src: "/lp/second-hand-laptop-bangalore/hero-dell-business-laptop-city-cutout.webp",
    alt: "Refurbished Dell business laptop with LaptopEx warranty",
  },
];

const HERO_BADGES = [
  "3-Year On-Site Warranty",
  "20-Day Return, No Questions",
  "Pay After You Check It",
];

// Hero rating line. Emitted ONLY for a city whose Google Business Profile rating
// we can point at — `heroRatingText` on that city's CITY_DATA entry. Every other
// city renders no rating badge at all. The previous shared "4.9 Google Rating ·
// 20,000+ Happy Customers" line was not backed by any verifiable profile and has
// been removed rather than restated.

export const TRUST_STRIP = [
  { icon: "fa-certificate", label: "ISO 9001:2015 Certified" },
  { icon: "fa-screwdriver-wrench", label: "90+ Service Centers" },
  { icon: "fa-users", label: "20,000+ Customers" },
  { icon: "fa-indian-rupee-sign", label: "Zero Advance Payment" },
];

// The two real, physical LaptopEx stores. Referenced by their own city pages (own
// store + schema) and displayed as "nearest store" content on office-less pages.
const STORE_LOCATIONS = {
  gurgaon: {
    key: "gurgaon",
    name: "LaptopEx Experience Center — Sector 47, Gurgaon",
    addressLines: [
      "1X29 First Floor, ILD Trade Centre,",
      "Badshahpur Sohna Road, D1 Block, Sector 47,",
      "Gurugram, Haryana 122018",
    ],
    phone: BASE_PHONE_DISPLAY,
    phoneHref: BASE_PHONE_TEL,
    hours: GURGAON_HOURS,
    // One line on transport, in the store block only. The metro is 9 km away and
    // is never a selling point on this page — see the Noida page for the
    // opposite case.
    transportNote:
      "Rapid Metro Sector 55–56 is about 9 km away; most visitors drive or take a cab — parking is available at ILD Trade Centre.",
    mapOverlayTitle: "LaptopEx Experience Center — Sector 47, Gurgaon",
    mapOverlayAddress: "1X29, ILD Trade Centre, Sector 47, Gurugram 122018",
    // Query the BUSINESS by name, not the address — an address-only query drops a
    // generic pin with no info card. Same fix already applied to Noida. z=17 keeps
    // it framed on the unit rather than the sector.
    mapEmbedUrl:
      "https://www.google.com/maps?q=LaptopEx-%20Refurbished%20Laptop%20experience%20Center%2C%20ILD%20Trade%20Centre%2C%20Sector%2047%2C%20Gurugram%20122018&z=17&hl=en&output=embed",
    // Visible "Open in Maps" button. CID 11805060551357892519 =
    // 0xa3d400068baa07a7 — direct and stable, and the same URL the sitewide
    // footer and `schema.gmbUrl` use, so a visitor and a crawler both land on
    // the identical listing from anywhere on the site.
    mapHref: "https://www.google.com/maps?cid=11805060551357892519",
    directionsHref: waHref(
      BASE_WHATSAPP,
      "Hi LaptopEx, please share directions to your Gurgaon (Sector 47) store.",
    ),
    schema: {
      type: "ElectronicsStore",
      addressLocality: "Gurugram",
      addressRegion: "Haryana",
      postalCode: "122018",
      // Verified from the Google Business Profile, 8 Aug 2026.
      latitude: 28.4250651,
      longitude: 77.0404034,
      openingHours: { opens: "11:00", closes: "19:30" },
      priceRange: "₹19,000 - ₹45,500",
      gmbUrl: "https://www.google.com/maps?cid=11805060551357892519",
      areaServed: ["Gurugram", "Manesar"],
    },
  },
  noida: {
    key: "noida",
    name: "LaptopEx — Head Office, Sector 3, Noida",
    addressLines: [
      "D-29, LaptopEx, Refurbished Laptops Provider.,",
      "Office Number 1, Noida Sector 3,",
      "Noida, Uttar Pradesh 201301",
    ],
    phone: BASE_PHONE_DISPLAY,
    phoneHref: BASE_PHONE_TEL,
    hours: NOIDA_HOURS,
    // The mirror image of Gurgaon's note: here the metro IS the selling point, so
    // the line leads with it. Renders on every page that shows the Noida store
    // card — its own LP plus Delhi, Ghaziabad, Faridabad and the NCR page — which
    // is right, because this is a fact about the store, not about a page.
    //
    // CONFLICT TO RESOLVE: config/noida-page-content.js already publishes
    // "We are 150 metres from Sector 16 metro". Two distances for one office.
    transportNote:
      "Sector 16 Metro Station is just 200 metres away — an easy 2-minute walk. No cab or parking hassle needed.",
    mapOverlayTitle: "LaptopEx — Head Office, Sector 3, Noida",
    mapOverlayAddress: "D-29, Office Number 1, Noida Sector 3, Noida, Uttar Pradesh 201301",
    // Query the business by NAME plus address, not the address alone — "D-29
    // Sector 3 Noida" only dropped a generic address pin and never surfaced the
    // LaptopEx listing. z=16 keeps it framed on the office rather than the city.
    mapEmbedUrl:
      "https://www.google.com/maps?q=LaptopEx%2C%20D-29%2C%20Sector%203%2C%20Noida%2C%20Uttar%20Pradesh%20201301&z=16&hl=en&output=embed",
    // CID 8089547106213411144 = 0x7043d83b9ba3b948 — same link as the sitewide
    // footer, so a visitor lands on the identical listing from either place.
    mapHref: "https://www.google.com/maps?cid=8089547106213411144",
    directionsHref: waHref(
      BASE_WHATSAPP,
      "Hi LaptopEx, please share directions to your Noida (Sector 3) head office.",
    ),
    schema: {
      type: "ElectronicsStore",
      addressLocality: "Noida",
      addressRegion: "Uttar Pradesh",
      postalCode: "201301",
      latitude: 28.5813025,
      longitude: 77.3173432,
      openingHours: { opens: "11:00", closes: "19:30" },
      priceRange: "₹19,000 - ₹46,000",
      // Verified Google Business Profile for THIS location (4.6 / 440 reviews),
      // as supplied by the business. Knowledge Graph feature id: /g/11ft5r6kzl.
      gmbUrl: "https://www.google.com/maps?cid=8089547106213411144",
      areaServed: ["Noida", "Greater Noida"],
    },
  },
};

// `overrides` is an options bag rather than positional args: three of these are
// already in use and a fourth positional boolean is how call sites start getting
// silently mis-ordered.
//   heading  — the default names the city, right on a city page, clumsy on a region page
//   intro    — lead paragraph under the heading
//   cardText — per-card body copy, keyed by the card's stable `key` (never its
//              title, which is display copy and can be reworded). Titles, icons,
//              links and order are NOT overridable: those are the section's shape.
//   showLinks — false renders the four as plain, non-clickable cards. `href` and
//              `linkLabel` stay authored below so turning links back on is a
//              one-line change, not a re-authoring job.
function uspCards(city, overrides = {}) {
  const cardText = overrides.cardText || {};
  return {
    eyebrow: "Why It's Safe To Buy From Us",
    showLinks: overrides.showLinks !== false,
    heading: overrides.heading || `Four reasons ${city} buyers trust LaptopEx`,
    intro:
      overrides.intro ||
      "A refurbished laptop should come with more than a lower price. Here is exactly what you get, and what each promise means in practice.",
    cards: [
      {
        key: "warranty",
        icon: "fa-award",
        title: "3-Year On-Site Warranty",
        text:
          cardText.warranty ||
          `On-site means our engineer comes to you — you never have to pack or ship the laptop. The warranty is honoured across ${city} and through our 90+ partner network nationwide.`,
        href: "/3-year-warranty/",
        linkLabel: "How the warranty works",
      },
      {
        key: "returns",
        icon: "fa-retweet",
        title: "20-Day Return & Replacement",
        text:
          cardText.returns ||
          "Changed your mind? Return or replace within 20 days, no questions asked. We arrange the pickup and process the refund once the laptop reaches us — nothing to argue about.",
        href: "/20-day-return-policy/",
        linkLabel: "Read the return policy",
      },
      {
        key: "payAfterDelivery",
        icon: "fa-hand-holding-dollar",
        title: "Pay After Delivery",
        text:
          cardText.payAfterDelivery ||
          "Our executive brings the laptop to you. You test performance, battery, screen and ports yourself, then pay only if you're satisfied. Not for you? Hand it straight back — no charge.",
        href: "/pay-after-delivery/",
        linkLabel: "See how Pay After Delivery works",
      },
      {
        key: "serviceNetwork",
        icon: "fa-location-dot",
        title: "All-India Service Network",
        text:
          cardText.serviceNetwork ||
          "90+ authorised service partners across the country. If you relocate for work, your warranty and support follow you — support is never far from wherever you land.",
        href: "/all-india-service-center/",
        linkLabel: "Find the service network",
      },
    ],
  };
}

function howItWorks(city, headingOverride) {
  return {
    // Overridable so a page can name the process the four steps actually
    // describe, instead of the generic label.
    heading: headingOverride || "How It Works",
    subtitle: "Simple. Transparent. Hassle-Free.",
    steps: [
      {
        number: 1,
        icon: "/lp/second-hand-laptop-bangalore/icon-choose-laptop-v2.webp",
        title: "Choose Your Laptop",
        text: "Pick a model online, over the phone, or on WhatsApp — Dell, HP and Lenovo business laptops, matched to your budget.",
      },
      {
        number: 2,
        icon: "/lp/second-hand-laptop-bangalore/icon-home-trial-v2.webp",
        title: "Free Demo At Your Doorstep",
        text: `Our executive brings the laptop to your home or office anywhere in ${city}. Check it yourself, right there, before deciding.`,
      },
      {
        number: 3,
        icon: "/lp/second-hand-laptop-bangalore/icon-pay-satisfaction-v2.webp",
        title: "Pay Only If Satisfied",
        text: "Happy with it? Pay on the spot. Not satisfied? Hand it straight back to our executive — no questions, no charges.",
      },
      {
        number: 4,
        icon: "/lp/second-hand-laptop-bangalore/icon-return-box-v2.webp",
        title: "20-Day Return",
        text: "Used it for a few days and changed your mind? Return it any time within 20 days for a full refund — no questions asked.",
      },
    ],
    warrantyTitlePrefix: "3-Year",
    warrantyTitleRest: "On-Site Warranty",
    warrantyText: "Service at your doorstep, not just in a store.",
    serviceTitlePrefix: "All Over India",
    serviceTitleRest: "Service Center",
    serviceText: "Wherever you are, our support network isn't far.",
  };
}

const CHECKLIST = {
  eyebrow: "Buyer's Guide",
  heading: "Before You Buy — A Quick Checklist",
  intro:
    "Buying a used laptop can feel risky the first time. Here's what's genuinely worth checking before you pay for any second hand laptop:",
  items: [
    {
      icon: "fa-chart-line",
      title: "Performance",
      text: "Open a few apps together and check everything runs smoothly, without lag.",
    },
    {
      icon: "fa-battery-half",
      title: "Battery Health",
      text: "Ask for the battery health percentage, not just “it's working.”",
    },
    {
      icon: "fa-display",
      title: "Screen & Keyboard",
      text: "Look for dead pixels or backlight bleed, and test every key.",
    },
    {
      icon: "fa-plug",
      title: "Ports",
      text: "Test the USB ports, the charging port and the audio jack.",
    },
    {
      icon: "fa-shield-halved",
      title: "Warranty In Writing",
      text: "Always get the warranty terms in writing before you pay.",
    },
  ],
  closing:
    "Run through this list yourself when your laptop arrives — every laptop we deliver already passes it.",
};

function brands(city, showLinks) {
  return {
    // false renders the three as plain cards. `href` and `linkLabel` stay
    // authored below so turning links back on is a one-line change.
    showLinks: showLinks !== false,
    eyebrow: "By Brand",
    heading: `Best Refurbished Laptop Brands In ${city}`,
    intro:
      "Find the brand you trust. Dell, HP and Lenovo business laptops — all certified refurbished, tested and backed by LaptopEx support.",
    rows: [
      {
        key: "dell",
        logoLabel: "Dell",
        logoClassName: "bg-[#0f84cf] text-[18px]",
        title: "Refurbished Dell Laptops",
        text: `Dell Latitude laptops are a top pick for ${city} professionals, students and businesses — built for long working hours and everyday reliability. Every unit is tested for battery health, keyboard, display and ports, and backed by our 3-Year On-Site Warranty.`,
        href: "/dell-second-hand-laptop/",
        linkLabel: "Shop Dell Laptops",
      },
      {
        key: "hp",
        logoLabel: "hp",
        logoClassName: "bg-[#079bd6] text-[34px] lowercase",
        title: "Refurbished HP Laptops",
        text: `Need something dependable for daily work? HP EliteBook and ProBook models are trusted across ${city} for performance, durability and security. Every HP laptop is refurbished, quality-tested and covered by our 3-Year On-Site Warranty.`,
        href: "/hp-second-hand-laptop/",
        linkLabel: "Shop HP Laptops",
      },
      {
        key: "lenovo",
        logoLabel: "Lenovo",
        logoClassName: "bg-[#ed1c24] text-[13px]",
        title: "Refurbished Lenovo Laptops",
        text: `Upgrading from an old laptop that's finally given up? A Lenovo ThinkPad is one of the smartest steps up — famous for its keyboard and rugged build. Every unit is refurbished, tested and covered by our 3-Year On-Site Warranty.`,
        href: "/lenovo-second-hand-laptop/",
        linkLabel: "Shop Lenovo Laptops",
      },
    ],
  };
}

// Fallback prose for any future city added before its unique copy is written.
function defaultLocalContext(city) {
  return {
    eyebrow: "Local Context",
    heading: `Why ${city} Professionals Choose LaptopEx`,
    paragraphs: [
      `From startups to established firms, LaptopEx helps teams across ${city} equip their people with reliable, high-performance laptops — without overspending.`,
      `Whether you're setting up a new office, growing a team or kitting out remote staff, LaptopEx supplies refurbished business laptops in ${city} built for real work, at a fraction of new-device pricing.`,
      "Premium configurations for growing teams, students, institutions and corporate offices. Bulk ordering, GST billing and dedicated business support come standard, so procurement stays simple.",
    ],
    stats: [
      { icon: "fa-display", color: "#22b34e", title: "Startups & Freelancers" },
      { icon: "fa-building", color: "#2b88c8", title: "IT Offices & Campuses" },
      { icon: "fa-chart-line", color: "#8e44ad", title: "Daily Production Use" },
      { icon: "fa-users", color: "#e67e22", title: "Bulk Corporate Orders" },
    ],
  };
}

// ---------------------------------------------------------------------------
// Delivery-zone tiers for the office cities (Gurgaon, Noida). Two tiers only for
// now (6-Hour + Same Day). Distance is OPTIONAL per area: 6-Hour areas carry real
// driving-distance km; Same-Day areas currently carry names only — their km slot in
// here as `distance` values once collected (no km is ever invented).
// ---------------------------------------------------------------------------
// Ops-confirmed road distances from the Sector 47 Experience Center (8 Aug 2026).
// The previous list put Cyber City, Udyog Vihar, MG Road, DLF and Golf Course
// Road in Same-Day when they are all inside the 15 km / 6-hour radius, and put
// Manesar in Same-Day when it is genuinely next-day.
//
// HELD BACK, NOT DISPROVEN — do not delete this note:
//   Sector 49 (2.1 km), Sector 48 (2.2 km), Sector 50 (3.4 km),
//   Sector 65 (5.5 km), Sector 40 (5.8 km), Sector 67 (6.0 km)
// were on the previous published list. All six fall well inside the 15 km
// radius and are plausibly 6-hour, but they were outside the scope of the
// August 2026 measurement exercise. They are held back rather than published
// unverified. Business to confirm the distances and re-add.
// (Sector 48 survives below as part of "Candor TechSpace & Sector 48", measured
// at 1.2 km — note this disagrees with the old 2.2 km figure, which is exactly
// why the other five are not being trusted.)
const GURGAON_SIX_HOUR = [
  { name: "Candor TechSpace & Sector 48", distance: "1.2 km" },
  { name: "Sector 44", distance: "6.0 km" },
  { name: "Golf Course Extension Road", distance: "6.1–6.3 km" },
  { name: "Sector 56", distance: "8.5–8.7 km" },
  { name: "Sushant Lok Phase 1", distance: "8.7–8.9 km" },
  { name: "Sector 76 (New Gurgaon)", distance: "9.8 km" },
  { name: "DLF Phase 5", distance: "9.2–11.0 km" },
  { name: "Golf Course Road & Sector 43", distance: "9.7–11.0 km" },
  { name: "DLF Phase 1", distance: "10.8–11.0 km" },
  { name: "MG Road", distance: "10.4–11.6 km" },
  { name: "Palam Vihar", distance: "12.9–13.7 km" },
  { name: "Udyog Vihar Phase 1", distance: "14.1–14.8 km" },
  { name: "DLF Cyber City", distance: "13.9–15.3 km" },
];
const GURGAON_SAME_DAY = [
  { name: "Sector 113 / Bajghera", distance: "15.3–16.0 km" },
  { name: "Sector 95", distance: "16.9–20.1 km" },
  { name: "Outer Sohna Road" },
];
const GURGAON_NEXT_DAY = [
  { name: "IMT Manesar", distance: "17.5–17.9 km" },
  { name: "Townships beyond Manesar", distance: "22.7–25.0 km" },
];

// Noida runs three tiers, not two — Greater Noida is genuinely next-day and was
// previously (wrongly) lumped into Same-Day. Sector list per the ops-confirmed
// brief; real driving-distance km are carried over only where they were actually
// measured, and never invented for the rest.
const NOIDA_SIX_HOUR = [
  { name: "Sector 4", distance: "1.0 km" },
  { name: "Sector 15", distance: "1.0 km" },
  { name: "Sector 16", distance: "1.0 km" },
  { name: "Sector 18", distance: "2.2 km" },
  { name: "Sector 27", distance: "2.2 km" },
  { name: "Film City", distance: "2.4 km" },
  { name: "Sector 12", distance: "3.4 km" },
  { name: "Sector 22", distance: "4.8 km" },
  { name: "Sector 2" },
  { name: "Sector 58" },
  { name: "Sector 62" },
  { name: "Sector 63" },
];
const NOIDA_SAME_DAY = [
  "Sector 41", "Sector 50", "Sector 51", "Sector 71", "Sector 82",
  "Sector 125", "Sector 137", "Sector 168", "Gaur City", "Noida Extension",
].map((name) => ({ name })); // TODO: add `distance` once Same-Day km are provided
const NOIDA_NEXT_DAY = [
  "All Greater Noida sectors", "Knowledge Park", "Alpha", "Beta", "Gamma",
  "Institutional belt",
].map((name) => ({ name }));

function buildDeliveryZones(city, delivery) {
  if (!delivery) {
    return null;
  }
  const tiers = [
    {
      id: "six-hour",
      label: "6-Hour",
      // Part 1.4: the cutoff must never be separated from the 6-hour claim. It
      // rides on the <h3> next to the badge rather than the small print at the
      // bottom. Per-city so Noida, which has no cutoff, is untouched.
      heading: delivery.sixHourHeading || "6-Hour Delivery",
      badgeClassName: "bg-[#22b34e] text-white",
      pillClassName: "border-[#bbdec9] bg-[#eefaf2] text-[#12843a]",
      areas: delivery.sixHour,
      visibleCount: 6,
    },
    {
      id: "same-day",
      label: "Same Day",
      heading: "Same-Day Delivery",
      badgeClassName: "bg-[#f7a400] text-[#111827]",
      pillClassName: "border-[#f0d38a] bg-[#fff8e7] text-[#8a5a00]",
      areas: delivery.sameDay,
      visibleCount: 6,
    },
  ];

  if (delivery.nextDay?.length) {
    tiers.push({
      id: "next-day",
      label: "Next Day",
      heading: "Next-Day Delivery",
      badgeClassName: "bg-[#2b88c8] text-white",
      pillClassName: "border-[#bcd8ec] bg-[#eff7fd] text-[#1d5f8c]",
      areas: delivery.nextDay,
      visibleCount: 6,
    });
  }

  return {
    tiers,
    // Reassuring, inviting — never "we don't serve there".
    restMessage:
      delivery.restMessage ||
      `Don't see your area listed? We deliver across all of ${city} and beyond — message us your location on WhatsApp and we'll confirm the exact delivery time for you.`,
    restCtaLabel: "Confirm My Delivery Time",
    restCtaHref: waHref(
      BASE_WHATSAPP,
      `Hi LaptopEx, I'm in ${city} — please confirm the delivery time for my area.`,
    ),
    timingNote:
      delivery.timingNote ||
      "Distances are to the nearest point of each area, so your exact address may vary. Delivery timing also depends on model availability and live traffic — we'll confirm the precise timing when you order.",
  };
}

// ---------------------------------------------------------------------------
// Per-city data. `ownStore` => this city has a physical store (LocalBusiness
// schema). `nearestStores` => office-less city; list the real stores to display.
// ---------------------------------------------------------------------------
const CITY_DATA = {
  gurgaon: {
    cityName: "Gurgaon",
    cityNameAlt: ["Gurugram"],
    routeSlug: "second-hand-laptop-gurgaon",
    // Self-referencing on purpose, matching Noida. This route is noindex for paid
    // traffic; pointing a noindex page's canonical at an indexable one is a
    // contradictory pair of signals, and the worst case is the target inheriting
    // the noindex.
    canonicalPath: "/lp/second-hand-laptop-gurgaon",
    metaTitle: "Refurbished & Second Hand Laptops in Gurgaon | 3-Year Warranty – LaptopEx",
    metaDescription:
      "Buy certified refurbished laptops in Gurgaon with a 3-year on-site warranty, 20-day return and pay-after-delivery. Free doorstep demo across Cyber City, Sohna Road, DLF & more.",
    localAreas: [
      "Cyber City",
      "Golf Course Road",
      "Sohna Road",
      "Udyog Vihar",
      "MG Road",
      "DLF Phase 1–5",
      "Sector 14",
      "Sector 29",
      "Palam Vihar",
      "Manesar",
    ],
    happyCustomersPriorityCity: "Gurgaon",
    ownStore: "gurgaon",
    // Verified, owner-managed Google Business Profile: 4.8 from 59 reviews.
    heroRatingText: gbpRatingLine("gurgaon"),
    delivery: {
      sixHour: GURGAON_SIX_HOUR,
      sameDay: GURGAON_SAME_DAY,
      nextDay: GURGAON_NEXT_DAY,
      sixHourHeading: "6-Hour Delivery — order before 2:00 PM",
      restMessage:
        "Order before 2:00 PM and we deliver within 6 hours anywhere inside 15 km of Sector 47. After 2:00 PM, or beyond 15 km, it becomes a same-day delivery. Don't see your area? Message us and we'll confirm the exact timing.",
      timingNote:
        "Distances are road distances from our Sector 47 Experience Center to the nearest point of each area, so your exact address may vary. On Sundays we are closed and only pre-scheduled deliveries go out — there is no same-day dispatch. If you need a laptop for Monday morning, order by Saturday afternoon.",
    },
  },

  noida: {
    cityName: "Noida",
    cityNameAlt: ["Greater Noida"],
    routeSlug: "second-hand-laptop-noida",
    // Self-referencing on purpose. The indexable Noida page now exists at
    // /second-hand-laptop-in-noida/, but this route is noindex for paid traffic and
    // pointing a noindex page's canonical at an indexable one is a mixed signal.
    canonicalPath: "/lp/second-hand-laptop-noida",
    metaTitle: "Refurbished & Second Hand Laptops in Noida | 3-Year Warranty – LaptopEx",
    metaDescription:
      "Second hand & refurbished laptops in Noida with 3-year on-site warranty, 20-day return, and pay-after-delivery. Visit our Sector 3 store or get free doorstep demo.",
    localAreas: [
      "Sector 62",
      "Sector 63",
      "Sector 18",
      "Sector 15",
      "Sector 16",
      "Film City",
      "Noida Extension",
      "Greater Noida",
      "Sector 125",
      "Sector 137",
    ],
    happyCustomersPriorityCity: "Noida",
    ownStore: "noida",
    // The only NCR city with a verified Google Business Profile behind it. The
    // figures live in config/gbp-listings.js so Noida and Bangalore read from one
    // mechanism and a stale rating surfaces at build time instead of rotting here.
    heroRatingText: gbpRatingLine("noida"),
    delivery: { sixHour: NOIDA_SIX_HOUR, sameDay: NOIDA_SAME_DAY, nextDay: NOIDA_NEXT_DAY },
  },

  delhi: {
    cityName: "Delhi",
    cityNameAlt: ["New Delhi"],
    routeSlug: "second-hand-laptop-delhi",
    canonicalPath: "/lp/second-hand-laptop-delhi",
    metaTitle: "Refurbished & Second Hand Laptops in Delhi | 3-Year Warranty – LaptopEx",
    metaDescription:
      "Second hand & refurbished laptops delivered across Delhi with 3-year on-site warranty, 20-day return, and pay-after-delivery. Free doorstep demo, no store visit needed.",
    localAreas: [
      "Mayur Vihar",
      "Laxmi Nagar",
      "Nehru Place",
      "Dwarka",
      "Rohini",
      "Pitampura",
      "Karol Bagh",
      "Saket",
      "Janakpuri",
      "Preet Vihar",
    ],
    happyCustomersPriorityCity: "Delhi",
    nearestStores: ["gurgaon", "noida"],
  },

  ghaziabad: {
    cityName: "Ghaziabad",
    cityNameAlt: [],
    routeSlug: "second-hand-laptop-ghaziabad",
    canonicalPath: "/lp/second-hand-laptop-ghaziabad",
    metaTitle: "Refurbished & Second Hand Laptops in Ghaziabad | 3-Year Warranty – LaptopEx",
    metaDescription:
      "Second hand & refurbished laptops delivered across Ghaziabad with 3-year on-site warranty, 20-day return, pay-after-delivery. Nearest store in Noida Sector 3.",
    localAreas: [
      "Indirapuram",
      "Vaishali",
      "Vasundhara",
      "Kaushambi",
      "Raj Nagar Extension",
      "Crossings Republik",
      "Mohan Nagar",
    ],
    happyCustomersPriorityCity: "Ghaziabad",
    nearestStores: ["noida"],
  },

  faridabad: {
    cityName: "Faridabad",
    cityNameAlt: [],
    routeSlug: "second-hand-laptop-faridabad",
    canonicalPath: "/lp/second-hand-laptop-faridabad",
    metaTitle: "Refurbished & Second Hand Laptops in Faridabad | 3-Year Warranty – LaptopEx",
    metaDescription:
      "Second hand & refurbished laptops delivered across Faridabad with 3-year on-site warranty, 20-day return, and pay-after-delivery. Free doorstep demo, no store visit needed.",
    localAreas: [
      "Sector 15",
      "Sector 21",
      "NIT Faridabad",
      "Ballabgarh",
      "Greater Faridabad (Neharpar)",
      "Sector 81",
    ],
    happyCustomersPriorityCity: "Faridabad",
    nearestStores: ["gurgaon", "noida"],
  },

  // A REGION, not a city — the only entry here that is. It fronts the Google Ads
  // campaigns that target Delhi NCR as one geo instead of one city each, so every
  // line of copy has to hold true for a buyer in Dwarka and one in Ballabgarh at
  // the same time. That rules out the per-city delivery-tier block (tiers are
  // measured from a specific store) and the LocalBusiness node (see the header
  // note), and it is why this entry carries a `storeCopy` override.
  //
  // The route slug leads with `refurbished-` rather than `second-hand-` on
  // purpose: it serves the refurbished-intent ad groups, and the different prefix
  // keeps it visibly distinct from the five city pages in reports and in the URL.
  "delhi-ncr": {
    cityName: "Delhi NCR",
    cityNameAlt: ["National Capital Region", "NCR"],
    routeSlug: "refurbished-laptop-delhi-ncr",
    // Self-referencing, same as every other page on this route: it is noindex for
    // paid traffic, and pointing a noindex canonical at an indexable URL is a
    // contradictory pair of signals whose worst case is the target inheriting the
    // noindex.
    canonicalPath: "/lp/refurbished-laptop-delhi-ncr",
    metaTitle: "Refurbished Laptops in Delhi NCR | 3-Year Warranty – LaptopEx",
    metaDescription:
      "Certified refurbished laptops across Delhi, Noida, Gurgaon, Ghaziabad and Faridabad — 3-year on-site warranty, 20-day return, pay after delivery. Free doorstep demo.",
    // "Second Hand Laptops in Delhi NCR" would contradict the page's own title on
    // the one page whose slug and meta both lead with "refurbished".
    breadcrumbLabel: "Refurbished Laptops in Delhi NCR",
    // "2nd Hand" rather than the sitewide "Second Hand": this page fronts the ad
    // groups bidding on that spelling, and the H1 is where the match matters. The
    // long form still appears throughout the body, so both variants are covered.
    heroTitleLine1: "Buy Refurbished / 2nd Hand Laptops",
    heroTitleSize: "compact",
    // Replaces the default warranty restatement. The warranty is not lost — it is
    // the first badge in the row immediately below this line.
    heroSubline: "— Where Service Meets Satisfaction",
    // Shares the gold pill styling with the Google-rating line, but is an OFFER,
    // not review data. Kept in its own field for exactly that reason: nothing an
    // admin types here can ever surface as a rating or reach schema.org.
    heroNotePill: "7 Days Free Trial for corporates in NCR",
    // Noida leads because the head office is there. This is the one page where
    // the coverage line earns its space — a city page already answers "do you
    // cover me?" in its H1.
    // Bangalore is intentionally last and intentionally outside NCR: the label is
    // "Serving", not "Serving in NCR", and we do run a Bangalore operation with
    // its own landing page. Anything added here must be a city we actually
    // deliver to — the line reads as a promise.
    heroServingCities: ["Noida", "Gurgaon", "Delhi", "Ghaziabad", "Faridabad", "Bangalore"],
    // This hero is taller than the fold on most laptops — the H1, the badge row,
    // the offer pill, the coverage line and the CTAs all stack above the slider —
    // so the trust strip below it was only ever found by scrolling. Pinned, it is
    // on screen from first paint. Same treatment the Bangalore LP now uses.
    stickyTrustStrip: true,
    uspHeading: "Four Reasons Buyers Trust LaptopEx",
    uspIntro: "Refurbished laptops at low prices — real promises, clearly explained.",
    // Tighter rewrite of the four card bodies. The city is spelled out rather than
    // interpolated because this override belongs to this page alone.
    uspCardText: {
      warranty:
        "Our engineer comes to you — no packing or shipping needed. Honoured across Delhi NCR and our 90+ partner network nationwide.",
      returns:
        "Changed your mind? Return or replace within 20 days, no questions asked. We arrange the pickup and process your refund immediately.",
      payAfterDelivery:
        "Our executive brings the laptop to you — take your time, check it properly. Pay only if you're satisfied; not for you, hand it straight back.",
      serviceNetwork:
        "90+ authorised service partners across the country. If you relocate for work, your warranty and support follow you, wherever you land.",
    },
    // Paid landing page: the four cards stop being exits to /3-year-warranty/,
    // /20-day-return-policy/ and friends. The promises are stated in full on the
    // card, so nothing is lost by not linking out.
    uspShowCardLinks: false,
    brandsShowLinks: false,
    // "Other cities" is wrong here — this page covers NCR, and five of the six
    // tiles are inside it. The heading now names what the tiles are actually
    // promising and reads straight into the city list below it.
    otherLocationsHeading: "Pay After Delivery & Corporate Services Available In",
    // "20K+" matches the 20,000+ figure already in TRUST_STRIP and the sourcing
    // stats, so the three do not quote different numbers on one page.
    happyCustomersCtaLabel: "View 20K+ Happy Customer Instagram",
    happyCustomersCtaIcon: true,
    trendingTitle: "Refurbished Laptops Everyone's Buying",
    howItWorksHeading: "How Pay After Delivery Works",
    // The sourcing section above this CTA is slate-50, so the default near-black
    // band would put a navy card on near-black directly under a tinted section —
    // two darks with nothing between them. Plain white lets the card read as a
    // card again.
    midCtaBackdrop: "plain",
    // Answers the objection the guarantees create: how can a used laptop carry a
    // 3-year warranty? Sits after the premium grid, before the lead form.
    sourcing: {
      eyebrow: "Our Sourcing Process",
      heading: "Why we can promise 3-year warranty and 20-day return",
      subheading:
        "We don't buy faulty laptops from the open market and repair them. We import quality from the source.",
      cards: [
        {
          icon: "fa-plane-departure",
          title: "Sourced from US and UK",
          text: "Genuine corporate laptops, imported directly",
        },
        {
          icon: "fa-clipboard-check",
          title: "Multi-stage inspection",
          text: "Every unit tested at multiple checkpoints",
        },
        {
          icon: "fa-award",
          title: "Premium units only",
          text: "Only the best pass through to you",
        },
      ],
      statement:
        "Unlike others, we don't buy laptops from the open market and repair them to sell. We buy directly from corporates in the US and UK — genuine units, not patched-up ones.",
      statsEyebrow: "What We've Achieved",
      // VERIFY-WITH-BUSINESS:
      //   - "20,000+" matches the sitewide TRUST_STRIP, so it is consistent.
      //   - "500+ Corporate clients" is a new claim with nothing else on the site
      //     behind it.
      //   - "4.6" is the verified Noida Google Business Profile figure (448
      //     reviews), which is what a visitor sees if they open the profile from
      //     the store cards further down this page. It replaced a "4.9" that
      //     matched neither profile we hold — Gurgaon is 4.8 (59) — and repeated
      //     an unsourced claim previously deleted from this file (see the note
      //     above TRUST_STRIP).
      //     It is HARDCODED, so it goes stale when the real rating moves. The
      //     live value is available from gbpRatingLine("noida"), fed by the daily
      //     cron; switch to it if this number starts drifting.
      stats: [
        { value: "20,000+", label: "Happy customers" },
        { value: "500+", label: "Corporate clients" },
        { value: "4.6", label: "Google reviews", icon: "fa-star" },
      ],
    },
    // Corporate highlight strip, sits directly under the USP cards. Every line
    // here is a commitment the business desk has to be able to honour — this is
    // the same class of claim as the hero's free-trial pill, not marketing
    // filler. VERIFY-WITH-BUSINESS before this goes to a corporate campaign.
    businessBenefits: {
      heading: "Extra Benefits for Business Buyers",
      items: [
        { title: "7-Day Free Trial", text: "Try before you commit" },
        { title: "Backup Laptop Support", text: "No downtime for your team" },
        { title: "Corporate Bulk Discounts", text: "Extra savings on volume orders" },
        { title: "24×7 Remote Support", text: "Help whenever your team needs it" },
      ],
    },
    // Same backdrop the /all-india-service-center/ hero uses, gradients and all,
    // so the two heroes stay visually identical rather than drifting apart. The
    // two linear-gradients are load-bearing, not decoration: without them the
    // white H1 and sub-headline sit on bare artwork and lose contrast.
    // NOTE: hero-3-year-warranty-bg.png is a 1.6 MB PNG. It is the same file the
    // service-center page already ships, so this adds no new asset — but on a
    // paid landing page it is the heaviest thing above the fold. Converting it to
    // WebP would cut it by roughly 80% and both pages would benefit.
    heroBackgroundImage:
      "linear-gradient(90deg, rgba(8,15,25,0.74) 0%, rgba(8,15,25,0.5) 48%, rgba(8,15,25,0.58) 100%), linear-gradient(180deg, rgba(6,12,22,0.1) 0%, rgba(6,12,22,0.34) 100%), url(/lp/second-hand-laptop-bangalore/hero-3-year-warranty-bg.png)",
    // Empty on purpose: the area-chip box is dropped and the "Also Serving in
    // Other Cities" card section takes that slot instead (see `sectionOrder`).
    // On a region page the chips were largely restating the city cards anyway.
    // Re-populating this array is all it takes to bring the chip box back.
    localAreas: [],
    // Default order runs `usp -> otherLocations -> …` and ends the delivery block
    // with the area chips. Here the city cards are moved out of the top third and
    // placed directly after `delivery`, where the chips used to sit. Every other
    // key keeps its default position; the sections this page does not define
    // (workshop, priceBands, configGuide, safety) render nothing either way.
    sectionOrder: [
      "trustStrip",
      "usp",
      "businessBenefits",
      "trendingGrid",
      "howItWorks",
      "premiumGrid",
      "sourcing",
      "midCta",
      "delivery",
      "happyCustomers",
      "otherLocations",
      "checklist",
      "localContext",
      "brands",
      "faq",
      "closingCta",
    ],
    // The customer feed ranks on an EXACT city match, so a region name would rank
    // nothing at all and the section would fall back to default order. Delhi is
    // the single largest source of NCR customers, so it is the useful proxy.
    happyCustomersPriorityCity: "Delhi",
    nearestStores: ["gurgaon", "noida"],
    storeCopy: {
      eyebrow: "Visit Or Get It Delivered",
      // Heading, intro and the coverage strip are all deliberately empty: the
      // section opens straight into the two store cards. `nearestLabel` carries
      // the heading role, and the eyebrow above it names the section.
      // The two store cards already state where both stores are, so the intro was
      // saying it twice; delivery timing is answered in the FAQ instead.
      heading: "",
      intro: "",
      coverageLine: "",
      nearestLabel: "Our two LaptopEx stores in NCR",
    },
  },
};

// Unique, per-city local-context prose (S10) and FAQ arrays (S12) — the SEO core.
const CITY_LOCAL_CONTEXT = {
  gurgaon: {
    eyebrow: "Local Context",
    heading: "Why Gurgaon Businesses Choose LaptopEx",
    paragraphs: [
      "Gurgaon runs on laptops — corporate floors in Cyber City, agencies on Sohna Road, and lean startups scaling out of Udyog Vihar. LaptopEx keeps those teams equipped without blowing the IT budget.",
      "When a vendor team in DLF Cyber City needs ten machines by Monday, or a founder off Golf Course Road is kitting out a first hire, buying new rarely makes sense. Our refurbished Dell, HP and Lenovo business laptops land at a fraction of new-device pricing, tested and ready for daily production work — with a free doorstep demo anywhere from Manesar to MG Road so procurement never has to gamble.",
      "Bulk orders for MNC vendor teams and startups come with GST billing, staggered delivery and dedicated business support. Pay After Delivery means finance signs off only after the machines are inspected in your own office — no advance, no risk on a purchase order.",
    ],
    stats: [
      { icon: "fa-building", color: "#2b88c8", title: "Cyber City & Udyog Vihar Offices" },
      { icon: "fa-rocket", color: "#22b34e", title: "Startups & Vendor Teams" },
      { icon: "fa-file-invoice", color: "#8e44ad", title: "GST Bulk Procurement" },
      { icon: "fa-headset", color: "#e67e22", title: "Dedicated Business Support" },
    ],
  },
  noida: {
    eyebrow: "Local Context",
    heading: "Why Noida Chooses LaptopEx",
    paragraphs: [
      "Noida's Sector 62 and Sector 63 house some of the region's busiest IT and BPO campuses — and every one of them runs on a laptop refresh cycle that doesn't wait for new-unit lead times. When a 40-seat floor needs machines by Monday, teams here don't have the runway for a two-week import wait. That's the gap LaptopEx's Noida operation was built to close: certified refurbished business laptops, ready same-week, backed by a warranty that survives IT-audit scrutiny.",
      "This is also a college-heavy market — Noida and Greater Noida host a dense cluster of engineering and design institutes, and a large share of our Noida customers are students buying their first serious machine on a fixed budget. For that buyer, the 20-day return policy matters as much as the price: a laptop that turns out to be the wrong spec for their coursework can go back, no argument, no restocking fee.",
      "Film City brings a third, distinct customer: editors and production teams who need specific configurations — high RAM, discrete graphics, fast storage — on short notice for a shoot or a deadline. We keep configuration variety in stock for exactly this reason, and our Sector 3 team can talk specs, not just price.",
      "Because our head office is physically in Sector 3, Noida also gets our fastest support response of any city we serve — most on-site warranty visits here are same-day.",
    ],
    stats: [
      { icon: "fa-building", color: "#2b88c8", title: "Sector 62/63 IT & BPO" },
      { icon: "fa-graduation-cap", color: "#22b34e", title: "Students & Institutes" },
      { icon: "fa-film", color: "#8e44ad", title: "Film City Production" },
      { icon: "fa-bolt", color: "#e67e22", title: "Same-Day HO Support" },
    ],
  },
  delhi: {
    eyebrow: "Local Context",
    heading: "Why Delhi Chooses LaptopEx",
    paragraphs: [
      "Nehru Place has been Delhi's laptop and computer-hardware market for decades — and it's exactly the market where “refurbished” and “second hand” get used loosely, with no consistent grading or warranty behind either word. That ambiguity is the single biggest reason Delhi buyers hesitate before a used-laptop purchase. LaptopEx's answer to that is structural, not just marketing: every unit carries a written 3-year on-site warranty and a 20-day return window, terms you can hold us to, not verbal assurances at a shop counter.",
      "Delhi doesn't have a LaptopEx store of its own — we serve the city entirely through doorstep delivery, with our nearest physical locations in Gurgaon and Noida. For most Delhi buyers this is actually the more convenient option: instead of navigating to Nehru Place or Karol Bagh and comparing units across multiple shop counters, our executive brings the laptop to your home or office anywhere in Delhi — Dwarka, Rohini, Mayur Vihar, Saket, wherever you are — and you test it there before paying.",
      "A large share of our Delhi customers are small businesses and freelancers around Karol Bagh and Preet Vihar who need a reliable second or third machine without new-unit pricing, and students across the university belt who need their first serious laptop within a fixed budget. Both groups get the same core protection: pay only after you've checked the laptop yourself.",
      "If you'd rather see the laptops in person before booking a home demo, our Gurgaon and Noida stores are both a short drive from most parts of Delhi — full addresses and directions are below.",
    ],
    stats: [
      { icon: "fa-store-slash", color: "#2b88c8", title: "Beyond the Nehru Place Hunt" },
      { icon: "fa-truck-fast", color: "#22b34e", title: "Doorstep Across Delhi" },
      { icon: "fa-briefcase", color: "#8e44ad", title: "Small Business & Freelance" },
      { icon: "fa-graduation-cap", color: "#e67e22", title: "The University Belt" },
    ],
  },
  ghaziabad: {
    eyebrow: "Local Context",
    heading: "Why Ghaziabad Chooses LaptopEx",
    paragraphs: [
      "Indirapuram and Vaishali have grown into a commuter belt for people working in Noida and Delhi, and that commute shapes how our Ghaziabad customers shop — they want a laptop sorted quickly, without a weekend trip across the city, and they're comparing value carefully because rent and commute costs already eat into the budget that would otherwise go toward a brand-new machine.",
      "That's exactly the case for refurbished: a 3-year-warrantied, properly graded refurbished business laptop covers the same work — spreadsheets, video calls, light development, coursework — as a new mid-range laptop, at a meaningfully lower price. We deliver directly to Indirapuram, Vaishali, Vasundhara, Kaushambi, Raj Nagar Extension, Crossings Republik, and Mohan Nagar, so there's no need to travel for it.",
      "Ghaziabad doesn't have its own LaptopEx store, but our Noida Sector 3 office is close enough that most of our Ghaziabad customers get same-window doorstep service — often within hours of booking, not days. If you'd rather see the laptop in person, the Noida store is a straightforward drive from most of Ghaziabad.",
      "Raj Nagar Extension and Crossings Republik in particular have a lot of first-time working professionals setting up their first home office — for that buyer, the pay-after-delivery model removes the biggest risk: you're never paying before you've actually used the machine.",
    ],
    stats: [
      { icon: "fa-train", color: "#2b88c8", title: "Noida/Delhi Commuter Belt" },
      { icon: "fa-city", color: "#22b34e", title: "Indirapuram & Vaishali" },
      { icon: "fa-house-laptop", color: "#8e44ad", title: "First Home Offices" },
      { icon: "fa-bolt", color: "#e67e22", title: "Noida-Fast Doorstep" },
    ],
  },
  faridabad: {
    eyebrow: "Local Context",
    heading: "Why Faridabad Chooses LaptopEx",
    paragraphs: [
      "Faridabad's manufacturing and SME belt runs on lean equipment budgets — a factory office or a small trading firm buying laptops for its accounts and dispatch team isn't looking to match corporate-new-laptop pricing, but does need machines that won't fail mid-month. That's the exact gap refurbished business laptops fill: enterprise-grade hardware (the kind originally built for corporate fleets, not consumer throwaway laptops) at a fraction of new pricing, with a warranty that actually backs it.",
      "We deliver directly across Sector 15, Sector 21, NIT Faridabad, Ballabgarh, Greater Faridabad (Neharpar), and Sector 81 — for a first-time buyer in this market, that means comparing laptops at home rather than trekking to a Delhi or Gurgaon showroom and hoping the unit they're shown matches what actually gets delivered.",
      "Faridabad doesn't have its own LaptopEx store, but it sits close to both our Gurgaon and Noida locations, and most Faridabad orders get same-window doorstep delivery. NIT Faridabad and the newer Greater Faridabad (Neharpar) developments also bring a steady stream of students and young professionals setting up their first laptop on a tight budget — for them, the 20-day no-questions return matters as much as the initial price.",
      "If you'd rather look at units in person before booking delivery, both our Gurgaon (Sector 47) and Noida (Sector 3) stores are accessible from Faridabad — addresses and directions are below.",
    ],
    stats: [
      { icon: "fa-industry", color: "#2b88c8", title: "Manufacturing & SME Belt" },
      { icon: "fa-graduation-cap", color: "#22b34e", title: "NIT & Neharpar" },
      { icon: "fa-file-invoice", color: "#8e44ad", title: "Bulk Office Orders" },
      { icon: "fa-location-dot", color: "#e67e22", title: "Gurgaon & Noida Nearby" },
    ],
  },
  "delhi-ncr": {
    eyebrow: "Local Context",
    heading: "Why Delhi NCR Chooses LaptopEx",
    paragraphs: [
      "NCR works as one city and buys like five. Someone living in Indirapuram works in Sector 62, a Gurgaon agency hires from Dwarka, and a Faridabad factory office runs on machines set up by a technician based in Noida. A laptop purchase that only holds good inside one municipal boundary is not much use here — which is why our delivery, our warranty and our service are organised across the whole region rather than city by city.",
      "That matters most for the part buyers usually discover later: the warranty. A 3-year on-site warranty is only worth something if the engineer still turns up after you move from a Laxmi Nagar flat to Noida Extension, or when your company shifts its office from Okhla to Sohna Road. Ours does — same terms, same number, no re-registration, and the 90+ partner network takes over if you leave NCR entirely.",
      "Buying used in NCR has traditionally meant Nehru Place, Gaffar Market or a neighbourhood shop counter, where “refurbished” and “second hand” get used interchangeably and neither comes with anything in writing. Every LaptopEx unit is graded before it is listed and sold on printed terms instead: a 3-year on-site warranty, a 20-day no-questions return, and payment only after you have checked the machine yourself.",
      "The buyers are a wide mix — Cyber City and Sector 62 offices ordering in bulk with GST billing, students across the university and institute belt working to a fixed budget, and a large, growing group setting up a first home office in Raj Nagar Extension, Greater Noida or Neharpar. All of them get the same protection, and none of them have to travel across NCR to get it.",
    ],
    stats: [
      { icon: "fa-city", color: "#2b88c8", title: "All Five NCR Cities" },
      { icon: "fa-truck-fast", color: "#22b34e", title: "Doorstep Across NCR" },
      { icon: "fa-file-invoice", color: "#8e44ad", title: "GST Bulk Procurement" },
      { icon: "fa-house-laptop", color: "#e67e22", title: "Students & Home Offices" },
    ],
  },
};

const CITY_FAQS = {
  gurgaon: [
    {
      question: "What is the difference between a refurbished laptop and a second hand laptop?",
      answer:
        "A refurbished laptop is professionally inspected, tested and restored before sale, and comes with a warranty. A plain second hand laptop is usually sold as-is, with no quality checks and no cover — which is where most Gurgaon buyers get burned.",
    },
    {
      question: "Where can I buy a reliable refurbished laptop in Gurgaon?",
      answer:
        "LaptopEx sells certified refurbished Dell, HP and Lenovo laptops in Gurgaon. Order online or on WhatsApp for a free doorstep demo, or visit our Sector 47 office at the ILD Trade Center if you'd rather see the machines in person first.",
    },
    {
      question: "Do you deliver across Gurgaon?",
      answer:
        "Yes. Order before 2:00 PM and we deliver within 6 hours anywhere inside 15 km of our Sector 47 store — Cyber City, Udyog Vihar, Golf Course Road, Sohna Road, MG Road, DLF Phases 1–5, Sushant Lok and up to Sector 76. After 2:00 PM, or beyond 15 km, it is same-day. IMT Manesar and the townships beyond it are next working day. Sunday is pre-scheduled deliveries only.",
    },
    {
      question: "Can I check the laptop before paying?",
      answer:
        "Yes. With Pay After Delivery our executive brings the laptop to your home or office in Gurgaon. You test performance, battery, screen and ports yourself, and only pay once you're satisfied.",
    },
    {
      question: "How exactly does Pay After Delivery work?",
      answer:
        "You place an order, our executive brings the laptop to you, and you check it right there — performance, battery, screen, everything. Happy with it? Pay on the spot. Not happy? Hand it straight back and pay nothing. It's an in-person open-box delivery: no advance, no risk.",
    },
    {
      question: "What does the 3-year on-site warranty cover?",
      answer:
        "It covers hardware faults for three years, serviced on-site — our engineer comes to your Gurgaon address, so you never have to pack or ship the laptop. Support is also honoured through our 90+ partner network if you relocate.",
    },
    {
      question: "What's the return process within 20 days?",
      answer:
        "Changed your mind within 20 days? Tell us and we arrange a free pickup from your Gurgaon location. Once the laptop reaches us and passes a quick check, we process your full refund — no questions asked.",
    },
    {
      question: "Which laptop is best for professionals and startups in Gurgaon?",
      answer:
        "For corporate and startup work we usually recommend Dell Latitude or HP EliteBook i5/i7 configurations for the balance of performance and battery life; Lenovo ThinkPads suit heavy typing and travel. Tell our team your workload and budget and we'll match the configuration.",
    },
    {
      question: "Can I buy refurbished laptops in bulk for my company in Gurgaon?",
      answer:
        "Yes. We regularly supply bulk orders to MNC vendor teams and startups across Cyber City and Udyog Vihar, with GST billing, staggered delivery and dedicated business support. Choose the Bulk / Corporate option on the form and our business desk will call you.",
    },
    {
      question: "Do you have a store in Gurgaon?",
      answer:
        "Yes — our Gurgaon Experience Center is at 1X29, First Floor, ILD Trade Centre, Sector 47. Walk in Monday to Saturday, 11:00 AM to 7:30 PM; we are closed on Sunday. No appointment needed. Or we'll bring the laptop to you for a free demo.",
    },
  ],
  noida: [
    {
      question: "What's the difference between refurbished and second hand laptops?",
      answer:
        "Refurbished means the laptop has gone through a formal inspection, cleaning, and functional-testing process before resale — battery, screen, keyboard, ports, and performance are all checked and any faulty parts replaced. A “second hand” laptop sold without that process could have unverified issues. Every LaptopEx unit sold in Noida goes through our A++ grading before it's listed.",
    },
    {
      question: "Where can I buy a reliable refurbished laptop in Noida?",
      answer:
        "Our Sector 3 office (Ground Floor, Office No. 1, D-29) stocks and sells refurbished laptops directly — walk in for a hands-on look, or request a doorstep demo anywhere in Noida.",
    },
    {
      question: "Do you deliver across Noida?",
      answer:
        "Yes, across all of Noida and Greater Noida. Sectors within about ten kilometres of our Sector 3 head office — 2, 4, 12, 15, 16, 18, 22, 27, 58, 62, 63 and Film City — usually get a six-hour delivery. The rest of Noida, including the Expressway sectors, Gaur City and Noida Extension, is same-day. Greater Noida is next-day across all sectors. Message us your area on WhatsApp and we'll confirm the exact timing before you order.",
    },
    {
      question: "Can I check the laptop before paying?",
      answer:
        "Yes. Whether you visit our Sector 3 store or request doorstep delivery, you test the laptop — boot it, check the screen, keyboard, ports, and battery — before any payment changes hands.",
    },
    {
      question: "How does Pay After Delivery work?",
      answer:
        "Book online or on WhatsApp, our executive brings the laptop to your address or you visit Sector 3, you inspect it fully, and you pay only if you're satisfied. If not, you simply hand it back — no charge.",
    },
    {
      question: "What does the 3-year on-site warranty cover?",
      answer:
        "Hardware faults are fixed at your location — you don't ship the laptop anywhere. It covers Noida and Greater Noida directly through our local team, with backup from our 90+ service center network if you relocate.",
    },
    {
      question: "What's the return process within 20 days?",
      answer:
        "If the laptop doesn't work out, contact us within 20 days of delivery for a full refund or replacement — no questions asked, no restocking fee.",
    },
    {
      question: "Which laptop is best for students in Noida?",
      answer:
        "Most students at Noida/Greater Noida institutes do fine on an i5, 8GB RAM, SSD-storage business laptop (Dell Latitude or HP EliteBook range) — enough for coding, design software, and coursework without overpaying for specs they won't use. Our team can match a laptop to your course requirements.",
    },
    {
      question: "Can I buy in bulk for my company in Noida?",
      answer:
        "Yes — we regularly supply Sector 62/63 offices and BPO floors with bulk refurbished laptop orders, with volume pricing and a single-point warranty contact. WhatsApp us your requirement for a quote.",
    },
    {
      question: "Do you have a store in Noida?",
      answer:
        "Yes — our head office and store is at D-29, Office Number 1, Noida Sector 3, open Mon–Sat, 11 AM – 7:30 PM. Walk-ins welcome.",
    },
  ],
  delhi: [
    {
      question: "What's the difference between refurbished and second hand laptops?",
      answer:
        "Refurbished means professionally tested and graded before resale — battery health, screen, keyboard, and ports all checked, faulty parts replaced. Delhi's Nehru Place market often sells “second hand” units with no such process. Every LaptopEx laptop is A++ graded before listing, regardless of which term you search for.",
    },
    {
      question: "Where can I buy a reliable refurbished laptop in Delhi, without the Nehru Place hunt?",
      answer:
        "We deliver directly to your address anywhere in Delhi — no need to compare shop counters. Book online or on WhatsApp and we bring the laptop to you.",
    },
    {
      question: "Do you deliver across Delhi?",
      answer:
        "Yes — we regularly deliver to Dwarka, Rohini, Pitampura, Karol Bagh, Saket, Janakpuri, Mayur Vihar, Laxmi Nagar, Nehru Place, and Preet Vihar. Message your area on WhatsApp to confirm timing.",
    },
    {
      question: "Can I check the laptop before paying, even without a Delhi store?",
      answer:
        "Yes — that's the core of our doorstep model. Our executive brings the laptop to you, you test it fully, and you pay only if satisfied.",
    },
    {
      question: "How does Pay After Delivery work in Delhi?",
      answer:
        "Book your laptop, our executive delivers it to your Delhi address, you check performance, screen, keyboard, and battery on the spot, and you pay only if it meets your expectations. Not satisfied — hand it back, no charge.",
    },
    {
      question: "What does the 3-year on-site warranty cover in Delhi?",
      answer:
        "Any hardware fault is fixed at your location in Delhi — you never need to ship the laptop out or travel to a service center for standard repairs.",
    },
    {
      question: "What's the 20-day return process?",
      answer:
        "Contact us within 20 days of delivery for any reason — full refund or replacement, no questions asked.",
    },
    {
      question: "Do you have a physical store in Delhi?",
      answer:
        "Not yet — we serve Delhi through doorstep delivery. Our nearest stores are in Gurgaon (ILD Trade Center, Sector 47) and Noida (Sector 3), both open for walk-ins if you'd prefer to see laptops in person first.",
    },
    {
      question: "Which laptop suits Nehru Place-style bulk/reseller buyers?",
      answer:
        "We do supply in bulk with volume pricing and a single warranty point of contact — better suited to businesses than the mixed-quality bulk lots common in the Nehru Place market. WhatsApp your requirement.",
    },
    {
      question: "Which laptop is best for students in Delhi?",
      answer:
        "An i5/8GB/SSD business laptop (Dell Latitude, HP EliteBook range) covers most university coursework without overspending. Tell us your course and budget on WhatsApp for a specific recommendation.",
    },
  ],
  ghaziabad: [
    {
      question: "What's the difference between refurbished and second hand laptops?",
      answer:
        "Refurbished laptops are professionally tested and graded — battery, screen, keyboard, ports checked and faulty parts replaced — before resale. A second hand laptop bought without that process carries unknown risk. Every LaptopEx unit is A++ graded first.",
    },
    {
      question: "Where can I buy a reliable refurbished laptop in Ghaziabad?",
      answer:
        "We deliver directly to your address across Ghaziabad — no need to travel. Our nearest physical store is in Noida (Sector 3) if you'd prefer to see laptops in person first.",
    },
    {
      question: "Do you deliver across Ghaziabad?",
      answer:
        "Yes — Indirapuram, Vaishali, Vasundhara, Kaushambi, Raj Nagar Extension, Crossings Republik, and Mohan Nagar are all covered. Message your area on WhatsApp to confirm delivery timing.",
    },
    {
      question: "Can I check the laptop before paying?",
      answer:
        "Yes — our executive brings it to your Ghaziabad address, you test it fully (performance, screen, keyboard, battery), and you pay only if satisfied.",
    },
    {
      question: "How does Pay After Delivery work?",
      answer:
        "Book online or on WhatsApp, we deliver to your address in Ghaziabad, you inspect the laptop, and payment happens only after you're satisfied. Not happy — return it, no charge.",
    },
    {
      question: "What does the 3-year on-site warranty cover in Ghaziabad?",
      answer:
        "Hardware issues get fixed at your location — no need to travel to a service center for standard repairs, backed by our Noida team and our wider 90+ center network.",
    },
    {
      question: "What's the 20-day return process?",
      answer:
        "Contact us within 20 days of delivery for any reason — full refund or replacement, no questions asked, no restocking fee.",
    },
    {
      question: "Do you have a store in Ghaziabad?",
      answer:
        "Not yet — we serve Ghaziabad through doorstep delivery from our nearest store in Noida, Sector 3, a short drive from most of Ghaziabad.",
    },
    {
      question: "Can I order in bulk for my office in Ghaziabad?",
      answer:
        "Yes — we supply bulk orders with volume pricing for offices in Indirapuram, Vasundhara, and nearby business areas. WhatsApp your requirement for a quote.",
    },
    {
      question: "Which laptop is best for a first home office setup in Ghaziabad?",
      answer:
        "An i5/8GB/SSD business laptop (Dell Latitude or HP EliteBook range) handles video calls, spreadsheets, and general office work reliably. Tell us your budget on WhatsApp and we'll recommend a specific model.",
    },
  ],
  faridabad: [
    {
      question: "What's the difference between refurbished and second hand laptops?",
      answer:
        "Refurbished means the laptop is professionally tested, graded, and had any faulty parts replaced before resale. A second hand laptop without that process is a gamble. Every LaptopEx unit is A++ graded first, regardless of the term you searched.",
    },
    {
      question: "Where can I buy a reliable refurbished laptop in Faridabad?",
      answer:
        "We deliver directly to your address across Faridabad — no travel needed. Our nearest stores are in Gurgaon and Noida if you'd like to see laptops in person first.",
    },
    {
      question: "Do you deliver across Faridabad?",
      answer:
        "Yes — Sector 15, Sector 21, NIT Faridabad, Ballabgarh, Greater Faridabad (Neharpar), and Sector 81 are all covered. Confirm your area's timing on WhatsApp.",
    },
    {
      question: "Can I check the laptop before paying?",
      answer:
        "Yes — our executive brings it to your Faridabad address, you test performance, screen, keyboard, and battery, and you pay only if satisfied.",
    },
    {
      question: "How does Pay After Delivery work?",
      answer:
        "Book online or on WhatsApp, we deliver to your Faridabad address, you inspect the laptop fully, and you pay only once you're satisfied. Not happy — return it, no charge.",
    },
    {
      question: "What does the 3-year on-site warranty cover in Faridabad?",
      answer:
        "Hardware faults are fixed at your location — no shipping the laptop out, backed by our Gurgaon/Noida teams and our wider 90+ service center network.",
    },
    {
      question: "What's the 20-day return process?",
      answer:
        "Contact us within 20 days of delivery for any reason — full refund or replacement, no questions asked.",
    },
    {
      question: "Do you have a store in Faridabad?",
      answer:
        "Not yet — we serve Faridabad through doorstep delivery, with our nearest stores in Gurgaon (Sector 47) and Noida (Sector 3), both accessible from Faridabad if you'd prefer to visit.",
    },
    {
      question: "Can I order in bulk for my Faridabad office/factory floor?",
      answer:
        "Yes — we regularly supply bulk orders to Faridabad's SME and manufacturing offices, with volume pricing and one warranty point of contact. WhatsApp your requirement.",
    },
    {
      question: "Which laptop is best for a Faridabad small business on a budget?",
      answer:
        "An i5/8GB/SSD business laptop (Dell Latitude or HP EliteBook range) handles accounts, billing, and office software reliably without new-unit pricing. Tell us your team size and budget on WhatsApp for a bulk recommendation.",
    },
  ],
  "delhi-ncr": [
    {
      question: "What's the difference between refurbished and second hand laptops?",
      answer:
        "Refurbished means the laptop has been through a formal process before resale — battery health, screen, keyboard, ports and performance all tested, and any faulty parts replaced. A “second hand” laptop sold without that process carries whatever faults it arrived with. Across NCR the two words get used interchangeably, especially in the older hardware markets, so the thing worth checking is not the label but whether a written warranty comes with it. Every LaptopEx unit is A++ graded before it is listed.",
    },
    {
      question: "Which parts of Delhi NCR do you deliver to?",
      answer:
        "Delhi, Noida, Greater Noida, Gurgaon, Ghaziabad and Faridabad are all covered. From our Sector 47 store in Gurgaon, orders placed before 2:00 PM reach most addresses within 15 km in about six hours, and the sectors close to our Sector 3 office in Noida run to a similar window. Most of the rest of NCR is same-day. Greater Noida and the townships past Manesar are next working day, and Sundays are pre-scheduled deliveries only. Message us your area on WhatsApp and we will confirm the exact timing before you order.",
    },
    {
      question: "Do you have a store in Delhi NCR?",
      answer:
        "Yes — two, and both are inside NCR. Our Experience Center is at 1X29, First Floor, ILD Trade Centre, Sector 47, Gurugram, and our head office and store is at D-29, Office Number 1, Noida Sector 3. Both are open Monday to Saturday, 11:00 AM to 7:30 PM, closed Sunday, and no appointment is needed. If neither is a convenient trip, we will bring the laptop to you instead.",
    },
    {
      question: "Can I check the laptop before paying?",
      answer:
        "Yes, and it is the whole point of how we sell. Whether you walk into the Gurgaon or Noida store or book a doorstep demo, you test the laptop — boot it, run something on it, check the screen, keyboard, ports and battery — before any money changes hands.",
    },
    {
      question: "How does Pay After Delivery work?",
      answer:
        "Book online or on WhatsApp, our executive brings the laptop to your address anywhere in NCR, and you inspect it right there. Happy with it? Pay on the spot. Not happy? Hand it straight back to the executive — no advance was taken, so there is nothing to refund and nothing to argue about.",
    },
    {
      question: "Does the 3-year on-site warranty work everywhere in NCR?",
      answer:
        "Yes. On-site means our engineer comes to your address, so you never pack or ship the laptop, and it covers hardware faults for three years anywhere in NCR — our Gurgaon and Noida teams serve the region directly. If you move to another city, the warranty moves with you through our 90+ partner service network; there is nothing to re-register.",
    },
    {
      question: "What's the 20-day return process?",
      answer:
        "Tell us within 20 days of delivery, for any reason at all. We arrange a free pickup from your NCR address, and once the laptop reaches us and passes a quick check we process a full refund or a replacement. No questions, no restocking fee.",
    },
    {
      question: "Who can get the 7-day free trial?",
      answer:
        "The 7-day free trial is for corporate and business buyers only — it is not offered on individual orders. If you are buying for a team, we place the laptops with you for seven days so your own people can put them through real work before you commit to anything. Individual buyers are covered by the free doorstep demo and the 20-day return instead, which do the same job for a single machine.",
    },
    {
      question: "What else do corporate buyers get?",
      answer:
        "Alongside the 7-day trial, corporate accounts get backup laptop support so a failed unit never costs your team a working day, bulk discounts that scale with order volume, and 24×7 remote support. Billing is GST-compliant, delivery can be staggered across locations, and you get a single point of contact for warranty rather than raising a ticket per machine.",
    },
    {
      question: "Can I order in bulk for my office in NCR?",
      answer:
        "Yes. We regularly supply corporate floors, vendor teams and startups across Cyber City, Udyog Vihar and Sectors 62/63, as well as SME and manufacturing offices in Faridabad, with GST billing, staggered delivery and a single warranty point of contact. Choose the Bulk / Corporate option on the form and our business desk will call you.",
    },
    {
      question: "Which laptop is best for students in Delhi NCR?",
      answer:
        "For most coursework across the NCR university and institute belt, an i5 with 8GB RAM and SSD storage in a business range like the Dell Latitude or HP EliteBook is enough — it handles coding, design software and everyday study without paying for specs that go unused. Tell our team your course and budget and we will match the configuration.",
    },
    {
      question: "Does the price change depending on which NCR city I'm in?",
      answer:
        "No. The quoted price is the same whether the laptop goes to Dwarka, Sector 63 or Ballabgarh, and the doorstep demo and delivery are free across NCR. What varies by area is the delivery window, not the cost.",
    },
  ],
};

function buildStore(key, city, data) {
  const common = {
    coverageLine: `Same-day delivery available across most of ${city}. Message us with your area to confirm timing.`,
    whatsappCheckLabel: "Check delivery time for your area",
    whatsappCheckHref: waHref(
      BASE_WHATSAPP,
      `Hi LaptopEx, can you confirm delivery time for my area in ${city}?`,
    ),
  };

  if (data.ownStore) {
    return {
      ...common,
      hasOffice: true,
      mode: "own",
      eyebrow: "Visit Or Get It Delivered",
      heading: `Visit Our ${city} Store`,
      intro: `Order online or on WhatsApp and we'll deliver across ${city} — check the laptop with our executive before you pay. Prefer to see it first? Our store is open for walk-ins.`,
      stores: [STORE_LOCATIONS[data.ownStore]],
      nearestLabel: "",
    };
  }

  const stores = (data.nearestStores || []).map((storeKey) => STORE_LOCATIONS[storeKey]);
  return {
    ...common,
    hasOffice: false,
    mode: "nearest",
    eyebrow: "Doorstep Delivery",
    heading: `We Deliver Across ${city}`,
    intro: `We don't have a walk-in store in ${city} yet — and we won't pretend otherwise. Our executive brings the laptop to your home or office: check performance, battery, screen and ports, and pay only if you're satisfied.`,
    stores,
    nearestLabel: stores.length > 1 ? "Your nearest LaptopEx stores" : "Your nearest LaptopEx store",
    // Strings only, applied last so a page can correct the wording without
    // touching the store list or the LocalBusiness gate above it. It exists for
    // the `delhi-ncr` region page, where the default line ("we don't have a
    // walk-in store in Delhi NCR yet") is simply untrue — both stores are in NCR.
    // Never use this to imply a store in a city that has none.
    ...(data.storeCopy || {}),
  };
}

/**
 * Build the fully-resolved content object the template renders.
 * @param {string} cityKey one of the CITY_DATA keys
 * @returns resolved content or null if the key is unknown
 */
export function resolveNcrCityContent(cityKey) {
  const key = String(cityKey || "").toLowerCase();
  const data = CITY_DATA[key];
  if (!data) {
    return null;
  }

  const city = data.cityName;
  const hasOffice = Boolean(data.ownStore);
  // The sub-headline under the H1. Defaults to restating the warranty; a page can
  // override it with a positioning line instead, which costs nothing because the
  // badge row directly below already carries "3-Year On-Site Warranty".
  const warrantyLine =
    data.heroSubline ||
    (hasOffice ? "— 3-Year On-Site Warranty" : "— 3-Year On-Site Warranty, Delivered to Your Door");

  const ownStore = hasOffice ? STORE_LOCATIONS[data.ownStore] : null;

  return {
    cityKey: key,
    cityName: city,
    cityNameAlt: data.cityNameAlt || [],
    routeSlug: data.routeSlug,
    canonicalPath: data.canonicalPath,
    // URL the JSON-LD keys itself to. Overridden by pages served outside /lp/.
    schemaPageUrl: `/lp/${data.routeSlug}/`,
    // Cross-links to the other NCR /lp/ pages. Off for indexable pages, which
    // should not spend crawl budget pointing at noindex paid-traffic routes.
    showOtherLocations: true,
    // Empty => the banner's own default heading.
    otherLocationsHeading: data.otherLocationsHeading || "",
    // Per-page section sequence. Empty => DEFAULT_SECTION_ORDER in the template.
    sectionOrder: data.sectionOrder || [],
    metaTitle: data.metaTitle,
    metaDescription: data.metaDescription,
    phone: {
      display: BASE_PHONE_DISPLAY,
      telHref: BASE_PHONE_TEL,
      whatsapp: BASE_WHATSAPP,
    },
    hero: {
      // Overridable so one page can target a different keyword variant in its H1
      // without changing the other five.
      titleLine1: data.heroTitleLine1 || "Buy Refurbished & Second Hand Laptops",
      // Key into HERO_TITLE_SIZES in the template — "default" or "compact".
      titleSize: data.heroTitleSize || "default",
      cityLabel: `in ${city}`,
      warrantyLine,
      ratingText: data.heroRatingText || "",
      // Free-text pill beside the rating. Never feeds schema.org.
      notePill: data.heroNotePill || "",
      // Full CSS background-image value, gradients included. Empty => the
      // template's default brand-glow backdrop.
      backgroundImage: data.heroBackgroundImage || "",
      // Cities named in the hero coverage line. Empty => no line rendered. Only
      // list places we actually deliver to — this reads as a promise.
      servingCities: data.heroServingCities || [],
      badges: HERO_BADGES,
      // "" => the hero rating badge is not rendered at all.
      slides: HERO_SLIDES,
      whatsappLabel: "Chat on WhatsApp",
      whatsappHref: waHref(BASE_WHATSAPP, `Hi LaptopEx, I want to buy a second hand laptop in ${city}.`),
      phoneLinePrefix: "Or call us directly at",
    },
    leadFormSource: `ncr-lp-${key}`,
    trustStrip: TRUST_STRIP,
    // Off unless a page asks for it, so the five city pages keep rendering the
    // strip exactly where they always have. On => the strip rides the bottom of
    // the viewport for as long as the hero is on screen (desktop only; see the
    // template).
    stickyTrustStrip: data.stickyTrustStrip === true,
    usp: uspCards(city, {
      heading: data.uspHeading,
      intro: data.uspIntro,
      cardText: data.uspCardText,
      showLinks: data.uspShowCardLinks,
    }),
    trending: {
      slug: "high-performance",
      // Overridable: the default names the city, which reads naturally on a city
      // page and redundantly on a region page that has already said it twice.
      title: data.trendingTitle || `Top Trending Second Hand Laptops In ${city}`,
      description: "",
      limit: 8,
    },
    premium: {
      slug: "3-year-warranty",
      title: "Premium A++ Quality Laptops — 3 Year Warranty",
      description:
        "LaptopEx frequently offers strong deals on Dell, HP and Lenovo corporate laptops — real savings over new, without giving up performance or reliability. Stock changes often, so popular configurations don't stay listed for long.",
      limit: 8,
    },
    howItWorks: howItWorks(city, data.howItWorksHeading),
    midCta: {
      // Key into MID_CTA_BACKDROPS in the template — "dark" or "plain".
      backdrop: data.midCtaBackdrop || "dark",
      heading: "Not sure which laptop you need?",
      text: `Tell us your budget and how you'll use it — our team will recommend the right refurbished laptop and bring it to your doorstep anywhere in ${city}.`,
    },
    store: buildStore(key, city, data),
    deliveryZones: buildDeliveryZones(city, data.delivery),
    localAreas: data.localAreas,
    areasHeading: hasOffice ? `Delivery areas across ${city}` : `Areas we deliver to in ${city}`,
    happyCustomersPriorityCity: data.happyCustomersPriorityCity || "",
    // Empty => the feed component's own "View More Instagram" default.
    happyCustomersCtaLabel: data.happyCustomersCtaLabel || "",
    // Instagram glyph before that label. Off by default, so the five city pages
    // keep the plain button they ship today.
    happyCustomersCtaIcon: data.happyCustomersCtaIcon === true,
    // Optional corporate highlight strip. Absent => the section renders nothing.
    businessBenefits: data.businessBenefits || null,
    // Optional dark sourcing-story panel. Absent => the section renders nothing.
    sourcing: data.sourcing || null,
    checklist: CHECKLIST,
    localContext: CITY_LOCAL_CONTEXT[key] || defaultLocalContext(city),
    brands: brands(city, data.brandsShowLinks),
    faqEyebrow: "Got Questions?",
    faqHeading: `Frequently Asked Questions — Refurbished Laptops in ${city}`,
    faqs: CITY_FAQS[key] || [],
    schema: {
      breadcrumb: [
        { name: "Home", item: "/" },
        {
          // Overridable so a page whose slug and title lead with "refurbished"
          // does not contradict itself in its own breadcrumb.
          name: data.breadcrumbLabel || `Second Hand Laptops in ${city}`,
          item: `/lp/${data.routeSlug}/`,
        },
      ],
      // LocalBusiness ONLY for cities with a real store, keyed to that real store's
      // actual city. Office-less pages display nearest-store info but make no schema
      // claim of a location there.
      localBusiness: ownStore
        ? {
            name: `LaptopEx — ${city}`,
            type: ownStore.schema.type || "Store",
            streetAddress: ownStore.addressLines.join(" ").replace(/,+\s*$/, ""),
            addressLocality: ownStore.schema.addressLocality,
            addressRegion: ownStore.schema.addressRegion,
            postalCode: ownStore.schema.postalCode,
            latitude: ownStore.schema.latitude,
            longitude: ownStore.schema.longitude,
            telephone: SCHEMA_TELEPHONE,
            // Per-store opening hours. Hardcoding 10:00–19:00 in DelhiNcrSchema
            // published the wrong hours for the Gurgaon Experience Center.
            openingHours: ownStore.schema.openingHours || null,
            priceRange: ownStore.schema.priceRange || "",
            // Only present when a verified GBP exists for this exact location.
            gmbUrl: ownStore.schema.gmbUrl || "",
            areaServed: ownStore.schema.areaServed || [],
          }
        : null,
    },
  };
}

// Route slugs with a live /lp/[ncrSlug]/ page: the five NCR cities plus the
// region-wide page. A slug missing from this list 404s (dynamicParams = false),
// so adding a city/region here is what actually publishes it.
export const NCR_LIVE_ROUTE_SLUGS = [
  "second-hand-laptop-gurgaon",
  "second-hand-laptop-noida",
  "second-hand-laptop-delhi",
  "second-hand-laptop-ghaziabad",
  "second-hand-laptop-faridabad",
  "refurbished-laptop-delhi-ncr",
];

// Map a /lp/[ncrSlug] route param back to a city key.
export function cityKeyFromRouteSlug(routeSlug) {
  const entry = Object.entries(CITY_DATA).find(([, data]) => data.routeSlug === routeSlug);
  return entry ? entry[0] : null;
}
