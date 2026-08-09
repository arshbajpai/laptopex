/**
 * Content for the indexable Noida page.
 *
 * Built by layering on top of `resolveNcrCityContent("noida")` — the paid-traffic
 * LP at /lp/second-hand-laptop-noida is the design and content base, and stays the
 * single source of truth for the store block, delivery data, customer photos,
 * buyer's checklist, brand blocks and lead forms. This module adds only what the
 * indexable page needs on top:
 *
 *   1. Price bands        — the clearest SERP gap. An AI Overview already exists for
 *                           "second hand laptop price in noida" and cites OLX,
 *                           IndiaMART, Reeligo and ElectronicsBazaar because they
 *                           publish numbers and we publish adjectives.
 *   2. Workshop section   — Sector 3 as a physical bench, not a mailing address.
 *   3. Safety comparison  — a structured source for "is it safe to buy used".
 *   4. Spec guidance      — i3 / i5 / i7.
 *   ... plus four extra FAQs (14 total), 3-tier delivery, and its own metadata.
 *
 * Live at /second-hand-laptop-in-noida/ as CityPage template `city-noida-lp`
 * (admin: "City Template 4 — Noida Style"). That URL carries 695 clicks and 41,941
 * impressions of history and must not change.
 *
 * These are DEFAULTS. The live page materialises this content onto the CityPage
 * row so every field is editable in admin; anything an admin has not touched — and
 * any section added here later — falls back to the values below.
 *
 * NO aggregateRating is emitted anywhere on this page, and the only rating shown is
 * the real Sector 3 Google Business Profile figure (4.6 from 440 reviews).
 */

import { resolveNcrCityContent } from "@/config/ncr-lp-content";

export const NOIDA_PAGE_LIVE_PATH = "/second-hand-laptop-in-noida";

// Price-band table (S-price). VERIFY-WITH-BUSINESS: derived from prices currently
// listed on laptopex.com — ₹19,000 (Dell Latitude E7470 i5) up to ₹45,500 (Dell
// Latitude 5330 i7). Confirm each band against live stock before this page is made
// indexable; these numbers become the figures AI engines quote.
const PRICE_AS_OF = "August 2026";

const PRICE_BANDS = {
  eyebrow: "What It Costs",
  heading: "Second hand laptop price in Noida — what to expect",
  intro:
    "A 2nd hand business laptop in Noida realistically costs between ₹19,000 and ₹46,000, depending on the processor generation, RAM and storage. Below is what each budget actually buys you.",
  columns: ["What you need it for", "Typical configuration", "Price band"],
  rows: [
    {
      useCase: "Study, browsing, MS Office, online classes",
      config: "i5 6th–7th gen · 8 GB · 256 GB SSD",
      price: "₹19,000 – ₹23,000",
    },
    {
      useCase: "Daily office work, work from home",
      config: "i5 8th gen · 8–16 GB · 256 GB SSD",
      price: "₹23,000 – ₹29,000",
    },
    {
      useCase: "Multitasking, light design, heavier workloads",
      config: "i5 10th–11th gen · 8–16 GB · SSD",
      price: "₹29,000 – ₹36,000",
    },
    {
      useCase: "Development, virtual machines, large files",
      config: "i7 · 16–32 GB · SSD",
      price: "₹37,000 – ₹46,000",
    },
  ],
  notes: [
    "Every price above includes GST and a genuine, activated Windows licence. Models on the 3-year on-site warranty carry a small premium over the same machine on 1-year cover — usually ₹1,500 to ₹2,000.",
    `Prices as of ${PRICE_AS_OF}. Stock changes weekly, so exact configurations move in and out. WhatsApp us your budget and we'll tell you what's actually available today.`,
  ],
};

// Sector 3 as a physical workshop — the one thing on this page no competitor can
// write, and the purest Experience signal available to us.
const WORKSHOP = {
  eyebrow: "Where Your Laptop Comes From",
  heading: "Sector 3 isn't just our office — it's our workshop",
  paragraphs: [
    "Most sellers in this market are a listing, a phone number, or a counter. Our Sector 3 address is the bench where the work actually happens.",
    "Every laptop we sell passes over that bench first. It gets opened, inspected, cleaned, tested and graded before it is ever listed. And when a machine anywhere in India develops a fault our on-site engineer cannot fix at the customer's desk, it comes back here — our technicians diagnose it, replace the part, and send it back out. Our first response is always on-site, wherever you are; Sector 3 is the backstop behind it.",
    "For a buyer in Noida that has a practical consequence. You are closest to the people who actually work on these machines. You can walk into D-29, ask to see a specific model, ask what was replaced on it, and get an answer from someone who was there when it was done.",
    "It is also why Noida gets our fastest support of any city we serve. We are 150 metres from Sector 16 metro, in the middle of the city, with Sectors 2, 12, 15, 18 and 22 all inside a ten-kilometre radius — and Sectors 58, 62 and 63 a short run up the road.",
  ],
  // Not rendered. The photo grid is commented out in NcrCityLandingTemplate
  // (TODO(noida-workshop-photos)) and the section ships as a clean text block until
  // three real photographs of the Sector 3 workspace exist. Phone camera is fine;
  // stock imagery defeats the entire purpose of the section. Captions and alt text
  // are kept here so restoring the grid is only a matter of filling in `src`.
  photos: [
    { src: "", alt: "The inspection bench at our Sector 3 workshop", caption: "The inspection bench" },
    { src: "", alt: "A LaptopEx technician working on a laptop at Sector 3", caption: "A technician at work" },
    { src: "", alt: "Graded stock in the Sector 3 storage area", caption: "Graded stock, ready to list" },
  ],
};

// A structured, comparative source for "is it safe to buy used in Noida" — the
// question ChatGPT and Perplexity currently answer without us. The closing line is
// deliberately honest; that is what makes the passage quotable rather than an ad.
const SAFETY = {
  eyebrow: "Buying Safely",
  heading: "Is it safe to buy a second hand laptop in Noida?",
  intro: [
    "Yes — provided you buy from a seller who gives you a written warranty, a GST invoice, and the chance to test the machine before you pay. The risk in this market isn't refurbished laptops; it's buying without recourse.",
    "Most 2nd hand laptop transactions in Noida happen on classifieds or at a local counter, where you pay first and find out later. Here is the practical difference.",
  ],
  columns: ["", "LaptopEx", "OLX / classified seller", "Typical local shop"],
  rows: [
    { label: "Warranty", us: "3 years, on-site", classified: "None", shop: "3–6 months, carry-in" },
    { label: "Return window", us: "20 days, full refund", classified: "None", shop: "Usually none" },
    { label: "When you pay", us: "After you check it", classified: "Before, usually cash", shop: "Before" },
    { label: "GST invoice", us: "Yes", classified: "No", shop: "Sometimes" },
    { label: "Windows licence", us: "Genuine, activated", classified: "Unverified", shop: "Varies" },
    {
      label: "Who fixes it in year two",
      us: "Our engineer, at your address",
      classified: "You",
      shop: "The shop, if it's still there",
    },
    { label: "Somewhere to go back to", us: "D-29, Sector 3", classified: "Nowhere", shop: "Yes" },
  ],
  closing:
    "None of this means a classified listing is always a bad deal. It means you are carrying the risk yourself. If you do buy privately, run the checklist above before any money changes hands — and insist on the original invoice.",
};

// Spec guidance. Deliberately advises against the upsell — that is the point.
const CONFIG_GUIDE = {
  eyebrow: "Choosing A Spec",
  heading: "i3, i5 or i7 — which one do you actually need?",
  intro:
    "Most people overspend on the processor and underspend on RAM. Here is the honest version.",
  blocks: [
    {
      title: "i5 is the right answer for roughly 80% of buyers.",
      text: "An 8th-generation or newer i5 with 8 GB RAM and an SSD handles Office, fifty browser tabs, video calls, Tally, coding coursework and everyday design work without complaint. If you are buying for study, office work or work from home, this is where your money should go.",
    },
    {
      title: "Choose i7 only if you have a specific reason.",
      text: "Virtual machines, large datasets, video editing, or compiling big projects. An i7 with 8 GB RAM will feel slower than an i5 with 16 GB for ordinary work — so if you are stretching the budget, add RAM before you add processor.",
    },
    {
      title: "Skip i3 unless the budget is fixed and the use is light.",
      text: "An i3 with an SSD is genuinely fine for browsing, documents and online classes. It will struggle the moment you run heavy applications alongside a full browser.",
    },
    {
      title: "RAM and storage matter more than most buyers expect.",
      text: "8 GB is the working minimum in 2026; 16 GB is the upgrade worth paying for. An SSD is non-negotiable — a mechanical drive will make even a fast processor feel slow. Every laptop we sell ships with an SSD.",
    },
  ],
};

// Appended to the LP's existing ten Noida FAQs → 14 total, one FAQPage node.
const EXTRA_FAQS = [
  {
    question: "What does a second hand laptop cost in Noida?",
    answer:
      "A 2nd hand business laptop in Noida costs between ₹19,000 and ₹46,000 depending on the specification. An i5 with 8 GB RAM and an SSD — enough for office work, study and work from home — sits between ₹19,000 and ₹29,000 depending on the processor generation. Newer 10th and 11th generation i5 machines run ₹29,000 to ₹36,000. An i7 with 16 GB or more, suitable for development or video work, runs ₹37,000 to ₹46,000. Every price includes GST and a genuine Windows licence. Stock changes weekly, so WhatsApp us your budget and we'll tell you what's available today.",
  },
  {
    question: "Is it safe to buy a second hand laptop in Noida?",
    answer:
      "Yes, if the seller gives you a written warranty, a GST invoice, and the chance to test the laptop before you pay. The risk in this market isn't refurbished hardware — it's buying without recourse. On a classified listing you pay first and have nowhere to go if something fails. Every LaptopEx laptop comes with a 3-year on-site warranty, a 20-day no-questions return, a GST invoice and a genuine Windows licence, and you check the machine yourself before any money changes hands. If you do buy privately instead, insist on the original invoice and test the battery health, screen, keyboard and every port before paying.",
  },
  {
    question: "Do you repair laptops at your Noida office?",
    answer:
      "Yes. Sector 3 is our main service centre as well as our head office. Our first response for any warranty issue is always on-site — an engineer comes to your address, anywhere in India. If a fault needs bench work that can't be done at your desk, the laptop comes to Sector 3, our technicians repair it here and send it back. It's the same bench every laptop passes over before it's listed for sale, which is why Noida customers get our fastest turnaround of any city we serve.",
  },
  {
    question: "Should I buy an i5 or an i7?",
    answer:
      "For most buyers, an i5 with 8 GB RAM and an SSD is the right choice. An 8th-generation or newer i5 handles Office, heavy browser use, video calls, Tally and coursework comfortably. Choose an i7 only if you run virtual machines, edit video or work with large datasets. If your budget is tight, adding RAM gives you more real-world speed than upgrading the processor — an i7 with 8 GB will feel slower than an i5 with 16 GB for ordinary work.",
  },
];

// "20,000+ Customers" is unauditable and is replaced here by a claim we can stand
// behind on an invoice. The other three strip items are unchanged.
const TRUST_STRIP_OVERRIDE = [
  { icon: "fa-certificate", label: "ISO 9001:2015 Certified" },
  { icon: "fa-screwdriver-wrench", label: "90+ Service Centers" },
  { icon: "fa-file-invoice", label: "GST Invoice on Every Order" },
  { icon: "fa-indian-rupee-sign", label: "Zero Advance Payment" },
];

const DELIVERY_REST_MESSAGE =
  "Noida isn't a large city, and our head office sits close to the middle of it — so almost every Noida address is a same-day delivery, and most of the core sectors are six hours. Don't see your area? WhatsApp us your location and we'll confirm the exact timing.";

/**
 * @param {string} pathname path this page is being served from — drives the
 *   canonical URL, the schema @id and the breadcrumb.
 */
export function resolveNoidaPageContent(pathname = NOIDA_PAGE_LIVE_PATH) {
  const base = resolveNcrCityContent("noida");
  if (!base) {
    return null;
  }

  const path = pathname.endsWith("/") ? pathname : `${pathname}/`;

  return {
    ...base,
    canonicalPath: path,
    schemaPageUrl: path,
    // Indexable page: do not spend crawl budget linking out to the noindex /lp/ set.
    // `otherLocations` is also absent from sectionOrder below.
    showOtherLocations: false,

    // Products first — that is what visitors arrive for — then price immediately
    // after, because it is the natural next question and our biggest ranking gap.
    // The workshop story follows the price table, where "why trust these numbers"
    // is the question the reader has just formed.
    sectionOrder: [
      "trustStrip",
      "usp",
      "trendingGrid",
      "priceBands",
      "workshop",
      "premiumGrid",
      "configGuide",
      "howItWorks",
      "delivery",
      "happyCustomers",
      "midCta",
      "checklist",
      "safety",
      "localContext",
      "brands",
      "faq",
      "closingCta",
    ],

    // Title 57 chars, description 153. Both deliberately carry NO price: the
    // floor moves with the curated grid, and a stale number in the SERP is
    // worse than none. Keep the title under 60 and the description under 160.
    metaTitle: "Second Hand Laptops in Noida | 3-Year Warranty | LaptopEx",
    metaDescription:
      "Refurbished laptops in Noida with 3-year on-site warranty, 20-day return and pay-after-delivery. Visit our Sector 3 workshop or get a free doorstep demo.",

    trustStrip: TRUST_STRIP_OVERRIDE,
    leadFormSource: "noida-seo-page",

    workshop: WORKSHOP,
    priceBands: PRICE_BANDS,
    configGuide: CONFIG_GUIDE,
    safety: SAFETY,

    deliveryZones: base.deliveryZones
      ? { ...base.deliveryZones, restMessage: DELIVERY_REST_MESSAGE }
      : null,

    faqs: [...base.faqs, ...EXTRA_FAQS],

    schema: {
      ...base.schema,
      breadcrumb: [
        { name: "Home", item: "/" },
        { name: "Second Hand Laptops in Noida", item: path },
      ],
    },
  };
}

/* -------------------------------------------------------------------------- */
/*  CMS layer — the page as an admin-editable city page                        */
/* -------------------------------------------------------------------------- */

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * Overlay saved CMS content on top of the authored defaults.
 *
 *  - objects   merge key by key, recursively
 *  - arrays    a non-empty saved array REPLACES the default outright (a partial
 *              array merge would silently resurrect deleted rows)
 *  - strings   a saved value wins unless it is blank, so clearing a field in the
 *              admin falls back to the authored copy rather than rendering a gap
 *  - null/undefined saved values are ignored
 */
function deepMergeContent(defaults, override) {
  if (override === null || override === undefined) {
    return defaults;
  }
  if (Array.isArray(override)) {
    return override.length > 0 ? override : defaults;
  }
  if (isPlainObject(override)) {
    if (!isPlainObject(defaults)) {
      return override;
    }
    const merged = { ...defaults };
    for (const [key, value] of Object.entries(override)) {
      merged[key] = deepMergeContent(defaults[key], value);
    }
    return merged;
  }
  if (typeof override === "string" && override.trim() === "") {
    return defaults;
  }
  return override;
}

/**
 * Build the render content for a CityPage row using templateKey `city-noida-lp`.
 *
 * Every authored section is overridable from `cityPage.content`, so an admin can
 * edit any of it without a deploy. Model-level fields win over `content` for the
 * things the admin form already owns (slug, FAQ, datasets, happy-customers city).
 *
 * @param {object} cityPage renderable city page (see utils/cityPageAccess)
 */
export function resolveNoidaCityPageContent(cityPage) {
  const slug = String(cityPage?.slug || "").replace(/^\/+|\/+$/g, "");
  const defaults = resolveNoidaPageContent(`/${slug || "second-hand-laptop-in-noida"}`);
  if (!defaults) {
    return null;
  }

  const merged = deepMergeContent(defaults, cityPage?.content || {});

  // `faq` is a first-class model field and is what buildFaqSchema() reads. The
  // rendered list must come from the same source or the FAQPage node and the
  // visible accordion would drift apart.
  const modelFaqs = (Array.isArray(cityPage?.faq) ? cityPage.faq : [])
    .map((item) => ({
      question: String(item?.question || "").trim(),
      answer: String(item?.answer || "").trim(),
    }))
    .filter((item) => item.question && item.answer);

  const datasets = cityPage?.datasets || {};

  return {
    ...merged,
    faqs: modelFaqs.length > 0 ? modelFaqs : merged.faqs,
    happyCustomersPriorityCity:
      cityPage?.happyCustomersPriorityCity || merged.happyCustomersPriorityCity,
    trending: {
      ...merged.trending,
      slug: datasets.trending || merged.trending.slug,
    },
    premium: {
      ...merged.premium,
      slug: datasets.premiumThreeYear || merged.premium.slug,
    },
    // The city route owns the JSON-LD graph (utils/cityStructuredData) — the
    // template must not emit a second LocalBusiness / FAQPage / BreadcrumbList.
    emitSchema: false,
  };
}

// Defaults exported so the admin editor can seed and reset individual fields.
export const NOIDA_LP_CONTENT_DEFAULTS = {
  workshop: WORKSHOP,
  priceBands: PRICE_BANDS,
  configGuide: CONFIG_GUIDE,
  safety: SAFETY,
  trustStrip: TRUST_STRIP_OVERRIDE,
  extraFaqs: EXTRA_FAQS,
  deliveryRestMessage: DELIVERY_REST_MESSAGE,
};
