/**
 * Content configuration for the Delhi NCR PPC landing pages.
 *
 * One template (`components/public/lp/NcrCityLandingTemplate.jsx`) renders every
 * city from the object returned by `resolveNcrCityContent(cityKey)`. Adding a new
 * NCR city is a config edit here (plus adding its slug to the route's
 * `generateStaticParams`) — never a new page component.
 *
 * Authoring status (kept honest for SEO / Landing Page Experience):
 *  - `gurgaon`   — fully authored: unique H1, meta, local-context prose, 10 FAQs.
 *  - `delhi-ncr` — neutral hub variant used by the geo-detecting fallback page.
 *  - `noida | delhi | ghaziabad | faridabad` — factual structured data is real
 *    (areas, office / doorstep framing, nearest office, meta), but their
 *    long-form local-context prose and 10 FAQs still fall back to the shared,
 *    city-interpolated defaults below. These four do NOT yet have their own
 *    indexed `/lp/second-hand-laptop-{city}/` route — they exist only as override
 *    states of the noindex geo page — so there is no duplicate-content risk. Their
 *    unique prose + FAQs are authored in the follow-up pass before their indexed
 *    routes go live.
 *
 * VERIFY-WITH-BUSINESS (assumptions flagged for the handoff report):
 *  - Local area lists are the brief's proposed lists — confirm before publishing.
 *  - Delivery timings are intentionally soft ("check your area on WhatsApp"); no
 *    per-area timings are fabricated for NCR.
 *  - Office addresses / geo coordinates for Gurgaon & Noida need a final check.
 */

const BASE_PHONE_DISPLAY = "+91 73031 34098";
const BASE_PHONE_TEL = "tel:+917303134098";
const BASE_WHATSAPP = "917303134098";

export const NCR_BUDGET_OPTIONS = [
  "Under ₹20,000",
  "₹20,000 – 30,000",
  "₹30,000 – 45,000",
  "Above ₹45,000",
  "Bulk / Corporate order",
];

function waHref(number, text) {
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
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
    src: "/lp/second-hand-laptop-bangalore/hero-hp-elitebook-windows-cutout.webp",
    alt: "Refurbished HP EliteBook laptop with warranty",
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

const HERO_RATING = "4.9 Google Rating · 20,000+ Happy Customers";

const TRUST_STRIP = [
  { icon: "fa-certificate", label: "ISO 9001:2015 Certified" },
  { icon: "fa-screwdriver-wrench", label: "90+ Service Centers" },
  { icon: "fa-users", label: "20,000+ Customers" },
  { icon: "fa-indian-rupee-sign", label: "Zero Advance Payment" },
];

function uspCards(city) {
  return {
    eyebrow: "Why It's Safe To Buy From Us",
    heading: `Four reasons ${city} buyers trust LaptopEx`,
    intro:
      "A refurbished laptop should come with more than a lower price. Here is exactly what you get, and what each promise means in practice.",
    cards: [
      {
        icon: "fa-award",
        title: "3-Year On-Site Warranty",
        text: `On-site means our engineer comes to you — you never have to pack or ship the laptop. The warranty is honoured across ${city} and through our 90+ partner network nationwide.`,
        href: "/3-year-warranty/",
        linkLabel: "How the warranty works",
      },
      {
        icon: "fa-retweet",
        title: "20-Day Return & Replacement",
        text: "Changed your mind? Return or replace within 20 days, no questions asked. We arrange the pickup and process the refund once the laptop reaches us — nothing to argue about.",
        href: "/20-day-return-policy/",
        linkLabel: "Read the return policy",
      },
      {
        icon: "fa-hand-holding-dollar",
        title: "Pay After Delivery",
        text: "Our executive brings the laptop to you. You test performance, battery, screen and ports yourself, then pay only if you're satisfied. Not for you? Hand it straight back — no charge.",
        href: "/pay-after-delivery/",
        linkLabel: "See how Pay After Delivery works",
      },
      {
        icon: "fa-location-dot",
        title: "All-India Service Network",
        text: "90+ authorised service partners across the country. If you relocate for work, your warranty and support follow you — support is never far from wherever you land.",
        href: "/all-india-service-center/",
        linkLabel: "Find the service network",
      },
    ],
  };
}

function howItWorks(city) {
  return {
    heading: "How It Works",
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

function brands(city) {
  return {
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

// Shared, city-interpolated local-context prose. Cities that have their own prose
// (see CITY_OVERRIDES) replace this; the placeholder cities use it until their
// unique copy is authored.
function defaultLocalContext(city) {
  return {
    eyebrow: "Local Context",
    heading: `Why ${city} Professionals Choose LaptopEx`,
    intro: `From startups to established firms, LaptopEx helps teams across ${city} equip their people with reliable, high-performance laptops — without overspending.`,
    paragraphOne: `Whether you're setting up a new office, growing a team or kitting out remote staff, LaptopEx supplies refurbished business laptops in ${city} built for real work, at a fraction of new-device pricing.`,
    paragraphTwo:
      "Premium configurations for growing teams, students, institutions and corporate offices. Bulk ordering, GST billing and dedicated business support come standard, so procurement stays simple.",
    stats: [
      { icon: "fa-display", color: "#22b34e", title: "Startups & Freelancers" },
      { icon: "fa-building", color: "#2b88c8", title: "IT Offices & Campuses" },
      { icon: "fa-chart-line", color: "#8e44ad", title: "Daily Production Use" },
      { icon: "fa-users", color: "#e67e22", title: "Bulk Corporate Orders" },
    ],
  };
}

// Shared, city-interpolated FAQs used by placeholder cities. Fully-authored cities
// supply their own array in CITY_FAQS.
function defaultFaqs(city, areasSentence, storeAnswer) {
  return [
    {
      question: "What is the difference between a refurbished laptop and a second hand laptop?",
      answer:
        "A refurbished laptop is professionally inspected, tested and restored before sale, and comes with a warranty. A typical second hand laptop is sold as-is, usually with no quality checks and no cover.",
    },
    {
      question: `Where can I buy a reliable refurbished laptop in ${city}?`,
      answer: `LaptopEx offers certified refurbished Dell, HP and Lenovo laptops in ${city}. Order online or on WhatsApp for a free doorstep demo — you check the laptop before you pay.`,
    },
    {
      question: `Do you deliver across ${city}?`,
      answer: areasSentence,
    },
    {
      question: "Can I check the laptop before paying?",
      answer:
        "Yes. With Pay After Delivery, our executive brings the laptop to you. You test performance, battery, screen and ports yourself, and only pay if you're satisfied.",
    },
    {
      question: "How exactly does Pay After Delivery work?",
      answer:
        "When you place an order, our executive brings the laptop to your home or office. You check it right there — performance, battery, screen, everything. Happy? Pay on the spot. Not happy? Hand it back and pay nothing. It's an in-person open-box delivery — no advance, no risk.",
    },
    {
      question: "What does the 3-year on-site warranty cover?",
      answer:
        "It covers hardware faults for three years, serviced on-site — our engineer comes to you, so you never ship the laptop. Support is honoured through our 90+ partner network across India.",
    },
    {
      question: "What's the return process within 20 days?",
      answer:
        "Changed your mind within 20 days? Tell us and we arrange a pickup at no cost. Once the laptop reaches us and passes a quick check, we process your full refund — no questions asked.",
    },
    {
      question: `Which laptop is best for students or professionals in ${city}?`,
      answer: `It depends on your work and budget. We stock Dell, HP and Lenovo business laptops suited to students, software professionals, designers and business users across ${city}. Our team can help you pick the right configuration.`,
    },
    {
      question: `Can I buy in bulk for my company in ${city}?`,
      answer: `Yes. LaptopEx supplies bulk refurbished laptops to startups, SMEs, institutions and corporate offices across ${city}, with GST billing and dedicated business support.`,
    },
    {
      question: `Do you have a store in ${city}?`,
      answer: storeAnswer,
    },
  ];
}

const OFFICE_HOURS = "Mon–Sat: 10:00 AM – 7:00 PM";

// ---------------------------------------------------------------------------
// Per-city data. `office` present => hasOffice true (physical store + LocalBusiness
// schema). `doorstep` present => office-less city (doorstep-first, no LocalBusiness).
// ---------------------------------------------------------------------------
const CITY_DATA = {
  gurgaon: {
    cityName: "Gurgaon",
    cityNameAlt: ["Gurugram"],
    routeSlug: "second-hand-laptop-gurgaon",
    canonicalPath: "/second-hand-laptop-in-gurgaon", // confirmed to exist
    metaTitle:
      "Refurbished & Second Hand Laptops in Gurgaon | 3-Year Warranty – LaptopEx",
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
    office: {
      officeHeading: "LaptopEx — Sector 47, Gurgaon",
      addressLines: [
        "1X29, First Floor, ILD Trade Center,",
        "Sector 47, Gurgaon, Haryana 122018",
      ],
      phone: BASE_PHONE_DISPLAY,
      phoneHref: BASE_PHONE_TEL,
      hours: OFFICE_HOURS,
      mapOverlayTitle: "LaptopEx — Sector 47, Gurgaon",
      mapOverlayAddress: "1X29, ILD Trade Center, Sector 47, Gurgaon 122018",
      mapEmbedUrl:
        "https://www.google.com/maps?q=ILD%20Trade%20Center%20Sector%2047%20Gurgaon&output=embed",
      mapHref: "https://www.google.com/maps/search/ILD+Trade+Center+Sector+47+Gurgaon",
      // Approximate — VERIFY before publishing LocalBusiness schema.
      geo: { latitude: 28.4211, longitude: 77.0469 },
      addressLocality: "Gurugram",
      addressRegion: "Haryana",
      postalCode: "122018",
    },
  },

  noida: {
    cityName: "Noida",
    cityNameAlt: ["Greater Noida"],
    routeSlug: "second-hand-laptop-noida",
    canonicalPath: "/lp/second-hand-laptop-noida", // no confirmed generic page → self-reference
    metaTitle:
      "Refurbished & Second Hand Laptops in Noida | 3-Year Warranty – LaptopEx",
    metaDescription:
      "Buy certified refurbished laptops in Noida with a 3-year on-site warranty, 20-day return and pay-after-delivery. Head-office pickup in Sector 3; free doorstep demo across Noida.",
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
    office: {
      officeHeading: "LaptopEx — Head Office, Sector 3, Noida",
      addressLines: [
        "Ground Floor, Office No. 1, D-29,",
        "Sector 3, Noida, Uttar Pradesh 201301",
      ],
      phone: BASE_PHONE_DISPLAY,
      phoneHref: BASE_PHONE_TEL,
      hours: OFFICE_HOURS,
      mapOverlayTitle: "LaptopEx — Head Office, Sector 3, Noida",
      mapOverlayAddress: "D-29, Sector 3, Noida 201301",
      mapEmbedUrl:
        "https://www.google.com/maps?q=D-29%20Sector%203%20Noida&output=embed",
      mapHref: "https://www.google.com/maps/search/D-29+Sector+3+Noida",
      // Approximate — VERIFY before publishing LocalBusiness schema.
      geo: { latitude: 28.5865, longitude: 77.317 },
      addressLocality: "Noida",
      addressRegion: "Uttar Pradesh",
      postalCode: "201301",
    },
  },

  delhi: {
    cityName: "Delhi",
    cityNameAlt: ["New Delhi"],
    routeSlug: "second-hand-laptop-delhi",
    canonicalPath: "/lp/second-hand-laptop-delhi",
    metaTitle:
      "Refurbished & Second Hand Laptops in Delhi | 3-Year Warranty – LaptopEx",
    metaDescription:
      "Buy certified refurbished laptops in Delhi with a 3-year on-site warranty, 20-day return and pay-after-delivery. Free doorstep demo across Nehru Place, Dwarka, Rohini & more.",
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
    doorstep: { nearestOffice: "Noida" },
  },

  ghaziabad: {
    cityName: "Ghaziabad",
    cityNameAlt: [],
    routeSlug: "second-hand-laptop-ghaziabad",
    canonicalPath: "/lp/second-hand-laptop-ghaziabad",
    metaTitle:
      "Refurbished & Second Hand Laptops in Ghaziabad | 3-Year Warranty – LaptopEx",
    metaDescription:
      "Buy certified refurbished laptops in Ghaziabad with a 3-year on-site warranty, 20-day return and pay-after-delivery. Free doorstep demo across Indirapuram, Vaishali & more.",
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
    doorstep: { nearestOffice: "Noida" },
  },

  faridabad: {
    cityName: "Faridabad",
    cityNameAlt: [],
    routeSlug: "second-hand-laptop-faridabad",
    canonicalPath: "/lp/second-hand-laptop-faridabad",
    metaTitle:
      "Refurbished & Second Hand Laptops in Faridabad | 3-Year Warranty – LaptopEx",
    metaDescription:
      "Buy certified refurbished laptops in Faridabad with a 3-year on-site warranty, 20-day return and pay-after-delivery. Free doorstep demo across NIT, Ballabgarh & Greater Faridabad.",
    localAreas: [
      "Sector 15",
      "Sector 21",
      "NIT Faridabad",
      "Ballabgarh",
      "Greater Faridabad (Neharpar)",
      "Sector 81",
    ],
    happyCustomersPriorityCity: "Faridabad",
    doorstep: { nearestOffice: "Gurgaon" },
  },

  // Neutral hub used by the geo-detecting fallback page when detection fails or
  // returns a non-NCR / unresolved location.
  "delhi-ncr": {
    cityName: "Delhi NCR",
    cityNameAlt: ["NCR", "Delhi", "Gurgaon", "Noida"],
    routeSlug: "second-hand-laptop-delhi-ncr",
    canonicalPath: "/lp/second-hand-laptop-delhi-ncr", // self-reference (no generic page)
    metaTitle:
      "Refurbished & Second Hand Laptops in Delhi NCR | 3-Year Warranty – LaptopEx",
    metaDescription:
      "Buy certified refurbished laptops across Delhi NCR — Gurgaon, Noida, Delhi, Ghaziabad, Faridabad — with a 3-year on-site warranty, 20-day return and free doorstep demo.",
    localAreas: [
      "Gurgaon",
      "Noida",
      "Delhi",
      "Ghaziabad",
      "Faridabad",
      "Greater Noida",
      "Dwarka",
      "Indirapuram",
    ],
    happyCustomersPriorityCity: "Delhi",
    doorstep: { nearestOffice: "Noida or Gurgaon", isHub: true },
  },
};

// Fully-authored, unique local-context prose (SEO — one per indexed city).
const CITY_OVERRIDES = {
  gurgaon: {
    localContext: {
      eyebrow: "Local Context",
      heading: "Why Gurgaon Businesses Choose LaptopEx",
      intro:
        "Gurgaon runs on laptops — corporate floors in Cyber City, agencies on Sohna Road, and lean startups scaling out of Udyog Vihar. LaptopEx keeps those teams equipped without blowing the IT budget.",
      paragraphOne:
        "When a vendor team in DLF Cyber City needs ten machines by Monday, or a founder off Golf Course Road is kitting out a first hire, buying new rarely makes sense. Our refurbished Dell, HP and Lenovo business laptops land at a fraction of new-device pricing, tested and ready for daily production work — with a free doorstep demo anywhere from Manesar to MG Road so procurement never has to gamble.",
      paragraphTwo:
        "Bulk orders for MNC vendor teams and startups come with GST billing, staggered delivery and dedicated business support. Pay After Delivery means finance signs off only after the machines are inspected in your own office — no advance, no risk on a purchase order.",
      stats: [
        { icon: "fa-building", color: "#2b88c8", title: "Cyber City & Udyog Vihar Offices" },
        { icon: "fa-rocket", color: "#22b34e", title: "Startups & Vendor Teams" },
        { icon: "fa-file-invoice", color: "#8e44ad", title: "GST Bulk Procurement" },
        { icon: "fa-headset", color: "#e67e22", title: "Dedicated Business Support" },
      ],
    },
  },
};

// Fully-authored, unique FAQ arrays (SEO — one per indexed city).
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
        "Yes — we cover Cyber City, Golf Course Road, Sohna Road, Udyog Vihar, MG Road, DLF Phases 1–5, Sectors 14 and 29, Palam Vihar and out to Manesar. Same-day delivery is available across most of Gurgaon; message us with your area and we'll confirm the timing.",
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
        "Yes — our Gurgaon office is at 1X29, First Floor, ILD Trade Center, Sector 47. Walk-ins are welcome Monday to Saturday, 10 AM–7 PM, or we'll bring the laptop to you for a free demo.",
    },
  ],
};

function buildStore(city, data) {
  const areasList = data.localAreas.slice(0, 4).join(", ");

  if (data.office) {
    return {
      hasOffice: true,
      eyebrow: "Visit Or Get It Delivered",
      heading: `Visit Our ${city} Office`,
      intro: `Order online or on WhatsApp and we'll deliver across ${city} — check the laptop with our executive before you pay. Prefer to see it first? Walk into our office, we're happy to help.`,
      ...data.office,
      directionsLabel: "WhatsApp for Directions",
      directionsHref: waHref(
        BASE_WHATSAPP,
        `Hi LaptopEx, please share directions to your ${city} office.`,
      ),
      mapLabel: "Open in Maps",
      coverageLine: `Same-day delivery available across most of ${city}. Message us with your area to confirm timing.`,
      whatsappCheckLabel: "Check delivery time for your area",
      whatsappCheckHref: waHref(
        BASE_WHATSAPP,
        `Hi LaptopEx, can you confirm delivery time for my area in ${city}?`,
      ),
    };
  }

  const nearest = data.doorstep?.nearestOffice || "Noida";
  return {
    hasOffice: false,
    eyebrow: "Doorstep Delivery",
    heading: data.doorstep?.isHub
      ? "We Deliver Across Delhi NCR"
      : `We Deliver Across ${city}`,
    intro: data.doorstep?.isHub
      ? "Wherever you are in Delhi NCR, our executive brings the laptop to you — you check it before you pay. Prefer to visit? Our nearest offices are in Noida and Gurgaon."
      : `We don't have a walk-in store in ${city} yet — and we won't pretend otherwise. Instead, our executive brings the laptop to you: check performance, battery, screen and ports at your home or office, and pay only if you're satisfied.`,
    nearestOfficeLine: data.doorstep?.isHub
      ? "Nearest offices: Noida (Head Office) and Gurgaon (Sector 47)."
      : `Prefer to visit in person? Our nearest office is in ${nearest} — just ask and we'll share directions.`,
    coverageLine: `Same-day delivery available across most of ${city}. We'll confirm the exact timing for your area on WhatsApp.`,
    whatsappCheckLabel: "Check delivery time for your area",
    whatsappCheckHref: waHref(
      BASE_WHATSAPP,
      `Hi LaptopEx, can you confirm delivery time for my area in ${city === "Delhi NCR" ? "Delhi NCR" : city}?`,
    ),
    areasList,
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
  const overrides = CITY_OVERRIDES[key] || {};

  const areasSentence = data.office
    ? `Yes — we cover ${data.localAreas.slice(0, 5).join(", ")} and more, with same-day delivery available across most of ${city}. Message us your area to confirm timing.`
    : `Yes — we deliver doorstep across ${city}, including ${data.localAreas.slice(0, 5).join(", ")}. Same-day delivery is available in most areas; confirm timing for your locality on WhatsApp.`;

  const storeAnswer = data.office
    ? `Yes — our ${city} office welcomes walk-ins Monday to Saturday, 10 AM–7 PM. You can also get a free doorstep demo instead.`
    : `We don't have a walk-in store in ${city} yet. Our executive brings the laptop to you for a free demo, and our nearest office is in ${data.doorstep?.nearestOffice || "Noida"} if you'd prefer to visit.`;

  const heroWhatsappHref = waHref(
    BASE_WHATSAPP,
    `Hi LaptopEx, I want to buy a second hand laptop in ${city}.`,
  );

  return {
    cityKey: key,
    cityName: city,
    cityNameAlt: data.cityNameAlt || [],
    routeSlug: data.routeSlug,
    canonicalPath: data.canonicalPath,
    metaTitle: data.metaTitle,
    metaDescription: data.metaDescription,
    phone: {
      display: BASE_PHONE_DISPLAY,
      telHref: BASE_PHONE_TEL,
      whatsapp: BASE_WHATSAPP,
    },
    hero: {
      titleLine1: "Buy Refurbished & Second Hand Laptops",
      cityLabel: `in ${city}`,
      warrantyLine: "— 3-Year On-Site Warranty",
      ratingText: HERO_RATING,
      badges: HERO_BADGES,
      slides: HERO_SLIDES,
      formHeading: "Get a free demo at your doorstep",
      formSubheading: "Tell us what you need — we'll call you back.",
      whatsappLabel: "Chat on WhatsApp",
      whatsappHref: heroWhatsappHref,
      phoneLinePrefix: "Or call us directly at",
    },
    leadFormSource: `ncr-lp-${key}`,
    trustStrip: TRUST_STRIP,
    usp: uspCards(city),
    trending: {
      slug: "high-performance",
      title: `Top Trending Second Hand Laptops In ${city}`,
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
    howItWorks: howItWorks(city),
    midCta: {
      heading: "Not sure which laptop you need?",
      text: `Tell us your budget and how you'll use it — our team will recommend the right refurbished laptop and bring it to your doorstep anywhere in ${city}.`,
    },
    store: buildStore(city, data),
    localAreas: data.localAreas,
    areasHeading: data.office
      ? `Delivery areas across ${city}`
      : `We deliver across ${city}`,
    happyCustomersPriorityCity: data.happyCustomersPriorityCity || "",
    checklist: CHECKLIST,
    localContext: overrides.localContext || defaultLocalContext(city),
    brands: brands(city),
    faqEyebrow: "Got Questions?",
    faqHeading: `Frequently Asked Questions — Refurbished Laptops in ${city}`,
    faqs: CITY_FAQS[key] || defaultFaqs(city, areasSentence, storeAnswer),
    schema: {
      breadcrumb: [
        { name: "Home", item: "/" },
        { name: `Second Hand Laptops in ${city}`, item: `/lp/${data.routeSlug}/` },
      ],
      localBusiness: data.office
        ? {
            name: `LaptopEx — ${city}`,
            streetAddress: data.office.addressLines.join(" ").replace(/,+\s*$/, ""),
            addressLocality: data.office.addressLocality,
            addressRegion: data.office.addressRegion,
            postalCode: data.office.postalCode,
            latitude: data.office.geo.latitude,
            longitude: data.office.geo.longitude,
            telephone: "+917303134098",
          }
        : null,
    },
  };
}

// City keys the geo-detecting fallback page can resolve to (excludes the neutral hub).
export const NCR_CITY_KEYS = ["gurgaon", "noida", "delhi", "ghaziabad", "faridabad"];

// key -> display name, for the geo page's "Change location" switcher.
export const NCR_CITY_LABELS = NCR_CITY_KEYS.reduce((acc, key) => {
  acc[key] = CITY_DATA[key].cityName;
  return acc;
}, {});

// Route slugs that currently have a live, indexed /lp/[ncrSlug]/ page.
// Gurgaon ships this pass; the other four are added here (and authored above)
// in the follow-up pass.
export const NCR_LIVE_ROUTE_SLUGS = ["second-hand-laptop-gurgaon"];

// Map a /lp/[ncrSlug] route param back to a city key.
export function cityKeyFromRouteSlug(routeSlug) {
  const entry = Object.entries(CITY_DATA).find(([, data]) => data.routeSlug === routeSlug);
  return entry ? entry[0] : null;
}
