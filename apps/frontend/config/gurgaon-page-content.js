/**
 * Content for the indexable Gurgaon page.
 *
 * Angle: the EXPERIENCE CENTER. Noida's page is the workshop — where laptops are
 * tested, graded and repaired. Gurgaon's is where you use one before deciding.
 * The Google entity already agrees: the verified listing is literally named
 * "LaptopEx- Refurbished Laptop experience Center".
 *
 * Built by layering on resolveNcrCityContent("gurgaon"), same as Noida. It does
 * NOT import noida-page-content: that module is Sector-3-specific and cloning it
 * produces factually wrong claims.
 *
 * Live at /second-hand-laptop-in-gurgaon/ as CityPage template `city-gurgaon-lp`
 * (admin: "City Template 5 — Gurgaon Style"). That URL carries 539 clicks and
 * 33,125 impressions of history and must not change.
 *
 * These are DEFAULTS. The live page materialises this content onto the CityPage
 * row so every field is editable in admin; anything an admin has not touched — and
 * any section added here later — falls back to the values below.
 *
 * Cross-city discipline (Part 2.5, check 3): the only non-Gurgaon place names
 * permitted in this file are Manesar, Faridabad, and exactly ONE reference to
 * Noida — in INSPECTION.intro, because units are inspected there. Do not add a
 * second one; scripts/qa-city-page.cjs fails if you do.
 *
 * NO aggregateRating is emitted anywhere on this page, and the only rating shown
 * is the real Sector 47 Google Business Profile figure (4.8 from 59 reviews).
 */

import { resolveNcrCityContent } from "@/config/ncr-lp-content";

export const GURGAON_PAGE_LIVE_PATH = "/second-hand-laptop-in-gurgaon";

/**
 * RESOLVED (brief 15.0 §1, 15.3).
 *
 * Derived from the two CURATED GRID DATASETS the page renders, not the
 * catalogue. The business curates those datasets on stock quantity; the wider
 * catalogue is a long tail of low-quantity units it does not promote, and
 * querying it produced ₹15,000 – ₹49,500, which contradicted the business.
 *
 * Grid floor  : ₹19,000  (Refurbished Dell Latitude E7470 i5)
 * Grid ceiling: ₹45,500  (Refurbished Dell Latitude 5330 i7), card price
 *
 * `display` and `rangeDisplay` are the STATIC copies used in the two strings
 * that cannot be computed at render time — the meta description and the schema
 * priceRange. utils/livePriceBands.js warns at build time when the live grid
 * floor stops matching `display`, so a drifted number surfaces instead of
 * rotting. The price TABLE is always live and never reads these.
 */
export const PRICE_FLOOR = {
  resolved: true,
  derive: true,
  display: "₹19,000",
  rangeDisplay: "₹19,000 to ₹45,500",
  verifiedOn: "2026-08-08",
};

const PRICE_AS_OF = "August 2026";

/* -------------------------------------------------------------------------- */
/*  4.3 · Trust pillars — and the 4.2 hero copy                               */
/* -------------------------------------------------------------------------- */

const TRUST_PILLARS = {
  eyebrow: "Why It's Safe To Buy From Us",
  heading: "Come in, use the laptop, then decide",
  // Brief 4.2's hero copy. The Hero component has no paragraph slot, so it lands
  // here — this section renders as a centred paragraph immediately below the
  // hero, which is the position the copy was written for. Approved 15.2.
  intro:
    "Most people buying a second hand laptop in Gurgaon are asked to trust a photograph. We do the opposite — walk into our Sector 47 Experience Center, open the laptop you are considering, and spend as long as you need doing your own work on it. Answer your email on it. Open your actual spreadsheet. Then decide. If you would rather not travel, our executive brings the laptop to you and waits while you test it. You pay only if you keep it.",
  cards: [
    {
      icon: "fa-award",
      title: "Choose 1 Year or 3 Years",
      text: "Many machines are listed at two prices — three years costs about ₹1,500 more. The best any competitor here offers is 12 months, with no choice at all.",
      href: "/3-year-warranty/",
      linkLabel: "How the warranty works",
    },
    {
      icon: "fa-retweet",
      title: "20-Day Return, No Questions",
      text: "Three weeks to change your mind, not the 7 days that is normal in this market.",
      href: "/20-day-return-policy/",
      linkLabel: "Read the return policy",
    },
    {
      icon: "fa-hand-holding-dollar",
      title: "Pay After Delivery",
      text: "Available across Gurgaon. Test the laptop at your desk first. Pay only when you are satisfied.",
      href: "/pay-after-delivery/",
      linkLabel: "See how it works",
    },
    {
      icon: "fa-door-open",
      title: "Walk-In, No Appointment",
      text: "Sector 47, Monday to Saturday, 11:00 AM to 7:30 PM. Just arrive.",
      href: "/all-india-service-center/",
      linkLabel: "Find the service network",
    },
  ],
};

// "20,000+ Customers" is unauditable and is replaced here by a claim we can stand
// behind on an invoice. Same treatment as Noida.
const TRUST_STRIP_OVERRIDE = [
  { icon: "fa-certificate", label: "ISO 9001:2015 Certified" },
  { icon: "fa-screwdriver-wrench", label: "90+ Service Centers" },
  { icon: "fa-file-invoice", label: "GST Invoice on Every Order" },
  { icon: "fa-indian-rupee-sign", label: "Zero Advance Payment" },
];

/* -------------------------------------------------------------------------- */
/*  4.4 · The Experience Center (renders through the `workshop` block)         */
/* -------------------------------------------------------------------------- */

const EXPERIENCE_CENTER = {
  eyebrow: "Try Before You Buy",
  heading: "What an Experience Center actually means",
  paragraphs: [
    "A shop shows you a laptop. An Experience Center hands it to you and gets out of the way.",
    "Our Sector 47 space is set up so you can sit down with the machine you are considering and use it the way you actually work. Not a two-minute demonstration with someone watching over your shoulder — open your own files, run the software you depend on, type on the keyboard long enough to know whether you like it, check how the screen looks under real light rather than showroom light.",
    "This matters more for a refurbished laptop than a new one. With a new machine, every unit is identical, so a spec sheet tells you what you need. With a refurbished commercial laptop, the specification is only half the story. Battery behaviour, hinge feel, the exact shade of wear on the palm rest, how loud the fan gets when the machine is genuinely working — these are things you can only judge by holding it.",
    "No appointment is needed. We are open Monday to Saturday, 11:00 AM to 7:30 PM, at ILD Trade Centre on Badshahpur Sohna Road, Sector 47. Sunday we are closed.",
    "If travelling to Sector 47 is inconvenient, Pay After Delivery gives you the same thing at your own desk. Our executive brings the laptop, waits while you test it properly, and takes payment only if you decide to keep it. If you do not, they take it back. No deposit, no restocking charge, no awkward conversation.",
    "That is the entire proposition: nobody should have to pay for a second hand laptop before using it.",
  ],
  links: [{ label: "How Pay After Delivery works", href: "/pay-after-delivery/" }],
};

/* -------------------------------------------------------------------------- */
/*  4.5 · Price bands (rows filled live) + the warranty-choice block           */
/* -------------------------------------------------------------------------- */

const PRICE_BANDS = {
  eyebrow: "What It Costs",
  heading: "What a 2nd hand laptop actually costs in Gurgaon",
  intro:
    "Most pages in this search result publish adjectives. Here are numbers. Our stock is ex-corporate commercial hardware — Dell Latitude, HP EliteBook, Lenovo ThinkPad. These are the machines large companies buy for their own staff, built to a different durability standard than consumer laptops at the same price.",
  // Three headers, because PriceBands renders three cells per row:
  // <th scope="row">useCase</th> + <td>config</td> + <td>price</td>. Declaring
  // two left "Typical range" sitting above the use-case column and the price
  // column with no header at all.
  columns: ["Configuration", "Best for", "Typical range"],
  // `price` is filled at render time from the live CURATED GRID by
  // utils/livePriceBands.js. `match` is the band selector; `fallbackPrice` is
  // what renders if the query fails or a band has no units in the grid, so the
  // table can never ship empty (Part 14, item 3).
  rows: [
    {
      useCase: "i5, 8 GB RAM, 256 GB SSD",
      config: "Office work, study, work from home",
      match: "i5-8-256",
      price: "",
      fallbackPrice: "₹19,000 – ₹37,000",
    },
    {
      useCase: "i5, 16 GB RAM, 256 GB SSD",
      config: "Multitasking, heavier day-to-day workloads",
      match: "i5-16-256",
      price: "",
      fallbackPrice: "₹23,000 – ₹41,000",
    },
    {
      useCase: "i7, 8 GB RAM, 256 GB SSD",
      config: "Faster processor, moderate memory",
      match: "i7-8-256",
      price: "",
      fallbackPrice: "₹21,500 – ₹28,500",
    },
    {
      useCase: "i7, 16 GB RAM, 256 GB SSD",
      config: "Development, virtual machines, large files",
      match: "i7-16-256",
      price: "",
      fallbackPrice: "₹25,500 – ₹45,500",
    },
    {
      useCase: "Recent generation (Latitude 5320, EliteBook 840 G8)",
      config: "Current-generation business hardware",
      match: "recent-gen",
      price: "",
      fallbackPrice: "₹31,500 – ₹35,500",
    },
  ],
  notes: [
    `Prices shown as of ${PRICE_AS_OF} and move with stock. Older-generation i7 machines with 8 GB start considerably lower than current-generation i5 units — generation matters more than the processor label.`,
    "Pricing is the same across every city we serve. There is no Gurgaon premium and no Gurgaon discount.",
  ],
  // The only home for /store/ and the four budget categories in body copy
  // (Part 6.6). Rendered as pills below the table.
  linksLabel: "Shop by budget",
  links: [
    { label: "Under ₹15,000", href: "/laptop-under-15000/" },
    { label: "Under ₹20,000", href: "/laptop-under-20000/" },
    { label: "Under ₹25,000", href: "/laptop-under-25000/" },
    { label: "Under ₹30,000", href: "/laptop-under-30000/" },
    { label: "Browse all available stock", href: "/store/" },
  ],
};

const WARRANTY_CHOICE = {
  eyebrow: "Your Choice",
  heading: "One laptop, two warranty options",
  // "in our store" is doing real work. The figure behind "many" is a CATALOGUE
  // figure — 54 of 110 models (49%) are dual-term. On the curated grid this page
  // renders it is 1 of 12, because the team weights the grid toward 3-year
  // listings. Naming the store makes the claim checkable rather than merely
  // true, and `links` below sends the reader there to check it. (Brief 15.2b §2.)
  intro:
    "Many of the models in our store are listed twice, at two prices. The cheaper listing carries a 1-year on-site warranty. The other carries 3 years, and costs ₹1,000 to ₹3,000 more — usually around ₹1,500.",
  blocks: [
    {
      title: "The same machine, at two prices.",
      // E5490 i7 leads because it is the only pair a reader can verify from the
      // grids on THIS page. T480, 840 G7 and E5430 are in the grid in 3-year form
      // only; their 1-year listings exist but are not rendered here. Every figure
      // verified against live in-stock inventory, 8 Aug 2026.
      text: "A Dell Latitude E5490 i7 is ₹26,500 with one year, or ₹28,500 with three — both listed on this page. A Lenovo ThinkPad T480 i5 is ₹21,500 with one year, or ₹23,000 with three.",
    },
    {
      title: "Where both versions exist, they are identical.",
      text: 'Same machine, refurbished to the same standard, put through the same inspection. The only difference is how long we stay responsible for it. On the site, "Second Hand [model]" is the 1-year listing and "Refurbished [model]" is the 3-year one.',
    },
    {
      title: "Some models are offered on one term only.",
      // Required by A4. Grid reality: 1 of 12 models is dual-term, 10 are 3-year
      // only, 1 is 1-year only. This line is what keeps the section honest.
      text: "Stock moves weekly, and not every model is available on both terms at once. The warranty is always stated on the product page — check it there before you order, and ask us if the term you want is not listed.",
    },
    {
      title: "For context, on what everyone else offers.",
      text: "The best warranty offered by any other refurbished laptop seller ranking for Gurgaon searches is 12 months, and none of them let you choose. Most offer six.",
    },
  ],
  links: [
    { label: "Browse the full store", href: "/store/" },
    { label: "How the 3-year warranty works", href: "/3-year-warranty/" },
  ],
};

/* -------------------------------------------------------------------------- */
/*  4.6 · Inspection — TODO(inspection-verify)                                 */
/* -------------------------------------------------------------------------- */

/**
 * TODO(inspection-verify) — brief 15.3b.
 *
 * Built from Inspection_Checklist_DRAFT.md (8 Aug 2026). The draft was written
 * from standard commercial-refurbishment practice, NOT from verified LaptopEx
 * process. It renders so the technical team can review it in place; it is not
 * signed off. scripts/qa-city-page.cjs greps THIS FILE for the marker above and
 * fails while it is present — the marker is never rendered, so nothing reaches
 * a visitor.
 *
 * NO COUNT IS PUBLISHED ANYWHERE. Not in a heading, the meta description, an
 * FAQ or schema. The draft has 50 items; the team's edits will move that, and
 * whatever it lands on must equal the number of items actually shown.
 *
 * Stage groupings are preserved from the draft — they are what makes the list
 * scannable and extractable.
 *
 * THRESHOLDS THE DRAFT FLAGS AS GUESSES. Each is rendered without its number,
 * or omitted, so no guessed figure can quietly become a published fact:
 *   - Panel brightness floor (draft #11)  — nits figure omitted, team to set
 *   - SSD health floor (draft #31)        — % omitted, team to set
 *   - Wipe standard (draft #34)           — "NIST 800-88" and the certificate
 *     claim BOTH omitted; the draft warns we may not issue certificates
 *   - Battery 80% (draft #35)             — PUBLISHED, because it also appears
 *     in brief 4.6 as an example threshold. Team to confirm; a customer can
 *     check battery health on day one
 *   - Stress + burn-in durations (#39,48) — durations omitted, team to set
 *   - Thermal paste every unit (#28)      — PUBLISHED as "replaced"; if paste
 *     is replaced only on units that fail thermal testing, this must say so
 */
const INSPECTION = {
  eyebrow: "Before It Is Listed",
  heading: "What we check before a laptop is allowed to be sold",
  // The ONE permitted Noida reference on this page (brief 1.9). Do not add another.
  intro:
    "Every unit goes through the same staged inspection at our Noida service centre before it reaches the Gurgaon Experience Center. Nothing is listed until it has passed every stage below.",
  // 11 stages break 4 / 4 / 3 rather than the default 5 / 5 / 1 orphan.
  gridCols: 4,
  items: [
    {
      icon: "fa-clipboard-check",
      title: "Intake and provenance",
      text: "Source documented as an ex-corporate lease return or a verified bulk purchase, with chain of custody recorded. Serial number checked against manufacturer records — not reported stolen, not blacklisted. Configuration matched against the specification we will publish.",
    },
    {
      icon: "fa-laptop",
      title: "Chassis and cosmetics",
      text: "Lid and outer shell: scratches under 10 mm accepted, deeper marks downgrade the cosmetic grade. Palm rest and deck with no cracks and no worn-through key legends. Base panel with no dents; a bend over 5 mm is rejected. Hinges open and close at correct tension with no wobble. Every screw present, threads intact.",
    },
    {
      icon: "fa-display",
      title: "Display",
      // Draft #11: brightness floor is measured but the nits figure is a guess.
      // Rendered as "below our minimum" until the team sets the number.
      text: "Dead and stuck pixels tested under uniform white, black and full RGB fields. Backlight bleed and brightness uniformity checked in a darkened bay. Maximum brightness measured, and panels below our minimum are replaced. Pressure marks, delamination or internal debris reject the panel outright. Bezel, webcam housing and privacy shutter intact and working.",
    },
    {
      icon: "fa-keyboard",
      title: "Input devices",
      text: "Every key registers under a keystroke test — no dead keys, no repeats, no ghosting. Keyboard backlight checked across all zones and brightness levels where fitted. Trackpad tested for tracking accuracy, both click actions and multi-touch gestures. TrackPoint drift-tested under no input where fitted.",
    },
    {
      icon: "fa-plug",
      title: "Ports and connectivity",
      text: "Every USB-A port tested individually for data transfer and bus power. Every USB-C and Thunderbolt port for data, power delivery and display output. HDMI or DisplayPort driving an external display at native resolution. Ethernet link negotiation and sustained throughput. Wi-Fi on both bands, Bluetooth pairing, speakers, headphone jack, every microphone, the webcam, and SD and smart-card readers where fitted.",
    },
    {
      icon: "fa-microchip",
      title: "Internal condition",
      // Draft #28 flags this: confirm paste is replaced on EVERY unit, not only
      // on units that fail thermal testing. If the latter, rewrite this line.
      text: "Motherboard inspected for corrosion, burn marks and activated liquid-damage indicators. Cooling fan checked for spin-up, bearing play and noise under sustained load. Heatsink cleaned and thermal paste replaced. Vents and intakes cleared of accumulated dust. Internal cables and connectors reseated and secured.",
    },
    {
      icon: "fa-hard-drive",
      title: "Storage, memory and data",
      // Draft #31: health floor % omitted, team to set. Draft #34: the wipe
      // STANDARD and the retained CERTIFICATE are both omitted — the draft warns
      // we may not actually issue certificates, and claiming one we do not
      // produce is exactly the unverifiable claim this page exists to remove.
      text: "SSD SMART health read for power-on hours, reallocated sectors and wear level; drives below our health floor are replaced rather than passed. Storage read and write speeds benchmarked against the expected range for the interface. Full memory test with zero errors. Secure data wipe before the unit is re-imaged.",
    },
    {
      icon: "fa-battery-half",
      title: "Power and battery",
      // The 80% figure is PUBLISHED and is checkable by any customer on day one.
      // Draft #35 asks the team to confirm it is what we actually enforce.
      text: "Battery health must hold at least 80% of design capacity, or the battery is replaced. Cycle count recorded and logged against the unit. A full charge and discharge cycle completed and monitored. Charger verified as genuine, correct wattage, and output tested under load.",
    },
    {
      icon: "fa-temperature-high",
      title: "Thermal and stress",
      // Draft #39: duration omitted, team to set. "Stress tested" without a
      // duration is an adjective — this line stays weaker until the number lands.
      text: "A sustained CPU stress run checks stability and thermal throttling behaviour under continuous load. Idle and load temperatures confirmed within the manufacturer's specified range. Integrated graphics tested for rendering stability and output integrity.",
    },
    {
      icon: "fa-shield-halved",
      title: "Software and security",
      text: "Windows licence genuine and activated — verifiable by you in System Properties before you pay. Every driver installed, with no unknown devices left in Device Manager. BIOS and firmware updated to the latest stable release. Corporate locks cleared: BIOS supervisor password removed, and Computrace, Absolute and vPro provisioning cleared. Clean operating-system image and a passed malware scan.",
    },
    {
      icon: "fa-clipboard-list",
      title: "Final QC",
      // Draft #48: burn-in duration omitted, team to set.
      text: "Repeated cold-boot power cycles. A burn-in run under load before release. Final clean, with a cosmetic grade assigned, recorded against the unit and reflected in the listing. Photographed for the listing — the actual unit, never a stock image.",
    },
  ],
  closing:
    "If a unit fails any point on this list, it does not go on sale. That is why we are comfortable letting you sit with it before you pay.",
  links: [{ label: "Why buy refurbished", href: "/why-buy-refurbished-laptop/" }],
};

/* -------------------------------------------------------------------------- */
/*  4.8 · Corporate trial (renders through the `localContext` block)           */
/* -------------------------------------------------------------------------- */

const CORPORATE_TRIAL = {
  eyebrow: "For Teams",
  heading: "Try it on your own team before you order for your whole floor",
  paragraphs: [
    "Gurgaon runs on laptop refresh cycles. Cyber City, Udyog Vihar and the Golf Course Road corporate belt are full of teams that need 20, 40 or 100 machines and cannot wait weeks for new-unit lead times — and no sensible IT manager signs off on hardware the team has not touched.",
    "So we do this instead. Tell us the configuration you are considering. We give you one or two units of that exact model for seven days, free. Your team uses them on real work — the actual applications, the actual load, the actual all-day battery test that a showroom demo cannot replicate. If the machines hold up, you place the bulk order. If they do not, you have lost nothing.",
    "There is no minimum order commitment. The trial is not conditional on you buying a certain quantity afterwards.",
    "What we do need: your company must be GST-verified, and one of our executives will visit your office to complete verification before the trial units are released. It is a short visit and it protects both sides.",
    "Bulk orders come with GST invoicing as standard, the same warranty options as single units, and replacement-laptop support during any repair so nobody on your team sits idle.",
  ],
  stats: [
    { icon: "fa-box-open", color: "#22b34e", title: "1–2 Sample Units, 7 Days" },
    { icon: "fa-ban", color: "#2b88c8", title: "No Minimum Order" },
    { icon: "fa-file-invoice", color: "#8e44ad", title: "GST-Verified Companies" },
    { icon: "fa-user-check", color: "#e67e22", title: "Executive Verification Visit" },
  ],
  ctaLabel: "Request a Corporate Trial",
  ctaHref: "/corporates/",
  /**
   * TODO(gurgaon-client-logos) — brief 15.3c, still blocked.
   *
   * /corporates/ shows 17 logos but it is NOT confirmed which are Gurgaon
   * clients. Presenting a Bangalore client as a Gurgaon reference recreates the
   * exact false-claim problem that caused the original penalty. Ships without
   * them. Anonymised references ("a 40-seat BPO floor in Udyog Vihar") are
   * acceptable ONLY if the business supplies them — do not write your own.
   */
  clientLogos: [],
};

/* -------------------------------------------------------------------------- */
/*  4.9 · Safety comparison                                                    */
/* -------------------------------------------------------------------------- */

const SAFETY = {
  eyebrow: "Buying Safely",
  heading: "Buying second hand in Gurgaon — what the options actually cost you",
  intro: [
    "The risk in this market is not refurbished hardware. It is buying without recourse — paying first, and finding out afterwards that there is nobody to go back to.",
    "Here is the practical difference between the three ways to buy a used laptop in Gurgaon.",
  ],
  columns: ["", "LaptopEx", "OLX / classifieds", "Local shop"],
  rows: [
    {
      label: "Warranty",
      us: "1 or 3 years, on-site, your choice",
      classified: "None",
      shop: "Typically 3–6 months",
    },
    {
      label: "Test before paying",
      us: "Yes — in-store or at your desk",
      classified: "Meet a stranger, decide on the spot",
      shop: "Brief counter demo",
    },
    { label: "Return window", us: "20 days", classified: "None", shop: "Rarely offered" },
    { label: "GST invoice", us: "Standard", classified: "No", shop: "Sometimes" },
    {
      label: "Windows licence",
      us: "Genuine, activated, verified",
      classified: "Unknown",
      shop: "Often unverified",
    },
    {
      label: "If it fails in month 8",
      us: "Engineer comes to you",
      classified: "Your problem",
      shop: "Depends whether they are still trading",
    },
  ],
  closing:
    "The price gap between a classified listing and a warrantied unit is real. So is the difference between a machine you can return and one you cannot.",
  links: [
    { label: "The 3-year warranty", href: "/3-year-warranty/" },
    { label: "The 20-day return policy", href: "/20-day-return-policy/" },
  ],
};

/* -------------------------------------------------------------------------- */
/*  Part 5 · The 15 FAQs — every answer 60–150 words, all rendered in the DOM  */
/* -------------------------------------------------------------------------- */

const FAQS = [
  {
    question: "Where exactly is the LaptopEx Experience Center in Gurgaon?",
    answer:
      "Our Gurgaon Experience Center is at 1X29, First Floor, ILD Trade Centre, Badshahpur Sohna Road, D1 Block, Sector 47, Gurugram 122018. We are open Monday to Saturday, 11:00 AM to 7:30 PM, and closed on Sunday. No appointment is needed — walk in during those hours and ask to see any model you are considering. Parking is available at ILD Trade Centre. The nearest metro station is Rapid Metro Sector 55–56, about 9 km away, so most visitors drive or take a cab. If you would rather not travel, call +91-7303134098 and we will bring the laptop to you instead.",
  },
  {
    question: "Can I use the laptop before I buy it?",
    answer:
      "Yes, and for as long as you need. That is what the Experience Center is for. Sit down with the machine you are considering and use it the way you actually work — open your own files, run the software you depend on, type on the keyboard long enough to know whether you like it, check the screen under real light. There is no two-minute demo limit and nobody watching over your shoulder. If travelling to Sector 47 is inconvenient, Pay After Delivery gives you the same thing at your desk: our executive brings the laptop, waits while you test it, and takes payment only if you decide to keep it.",
  },
  {
    question: "Do I need an appointment to visit?",
    answer:
      "No. Walk in any time between 11:00 AM and 7:30 PM, Monday to Saturday. We are closed on Sunday. An appointment is never required, though if you already know which model you want it helps to message us on WhatsApp first so we can have that exact configuration ready and charged when you arrive — stock moves weekly and a specific model may or may not be on the floor on a given day. For a bulk or corporate visit, calling ahead on +91-7303134098 means the right person is there to talk specifications and pricing rather than just showing you the stock.",
  },
  {
    question: "How fast can you deliver a laptop in Gurgaon?",
    answer:
      "Order before 2:00 PM and we deliver within 6 hours anywhere inside 15 km of our Sector 47 Experience Center. That covers most of working Gurgaon — Cyber City, Udyog Vihar, Golf Course Road, Sohna Road, MG Road, DLF Phases 1 to 5, Sushant Lok and the New Gurgaon sectors up to 76. Order after 2:00 PM, or from an address beyond 15 km but still inside Gurgaon, and it becomes a same-day delivery. IMT Manesar and the townships beyond it are next working day. On Sunday we are closed and only pre-scheduled deliveries go out, so there is no same-day dispatch.",
  },
  {
    question: "Do you deliver to Cyber City and Udyog Vihar?",
    answer:
      "Yes, both are inside our 6-hour zone. DLF Cyber City is 13.9 to 15.3 km from the Sector 47 Experience Center by road, and Udyog Vihar Phase 1 is 14.1 to 14.8 km. Order before 2:00 PM and the laptop reaches you within 6 hours; after 2:00 PM it becomes a same-day delivery. Both are corporate belts, so a large share of what we deliver there is bulk — if you are equipping a team rather than buying a single machine, ask about the 7-day trial before you commit to the order. Exact timing also depends on model availability and live traffic.",
  },
  {
    question: "What about Manesar and the societies beyond it?",
    answer:
      "IMT Manesar is 17.5 to 17.9 km from Sector 47 and the townships beyond it run 22.7 to 25.0 km, which puts both outside our same-day radius. Deliveries there are next working day. That is a scheduling constraint, not a coverage one — we deliver to Manesar regularly, and the warranty, the 20-day return and Pay After Delivery all work exactly the same way there as they do in Sector 47. If you need a laptop in Manesar for a Monday morning, place the order by Friday: we are closed on Sunday and no same-day dispatch runs that day.",
  },
  {
    question: "Do you deliver on Sunday?",
    answer:
      "No. The Experience Center is closed on Sunday and no same-day dispatch runs. The only deliveries that go out on a Sunday are ones that were pre-scheduled in advance, so if a Sunday slot is the only one that works for you, tell us when you order and we will arrange it. Otherwise, plan around it: if you need the laptop for Monday morning, order by Saturday afternoon. Saturday is a normal working day for us — the Experience Center is open 11:00 AM to 7:30 PM and the 2:00 PM cutoff for 6-hour delivery applies as usual.",
  },
  {
    question: "What does a 2nd hand laptop cost in Gurgaon?",
    answer: `A 2nd hand business laptop in Gurgaon runs ${PRICE_FLOOR.rangeDisplay} for the configurations we keep in quantity, depending on the processor, its generation, RAM and storage. Specific high-RAM or high-storage builds can run above that. Generation matters more than the processor label: an older i7 with 8 GB usually costs less than a current-generation i5. Pricing is identical in every city we serve — there is no Gurgaon premium and no Gurgaon discount. Every price includes GST and a genuine, activated Windows licence. Stock changes weekly, so WhatsApp us your budget and we will tell you what is actually available today.`,
  },
  {
    question: "Why is the same laptop listed at two different prices?",
    // Highest AI-citability answer on the page — this is the one closing the
    // "6 months to 1 year" misreport in Google AI Mode.
    //
    // SCOPING: 15.2b §2 named only WARRANTY_CHOICE.intro, but this FAQ carried
    // the identical unscoped phrase, and it is the answer AI engines are most
    // likely to quote. Scoping one and not the other would leave the claim
    // unscoped exactly where it travels furthest. Confirmed keep, 8 Aug 2026.
    answer:
      "Because you are choosing the warranty term, not a different machine. Many of the models in our store are listed twice: the cheaper listing carries a 1-year on-site warranty, the other carries 3 years and costs ₹1,000 to ₹3,000 more, usually around ₹1,500. A Dell Latitude E5490 i7 is ₹26,500 with one year or ₹28,500 with three. A Lenovo ThinkPad T480 i5 is ₹21,500 with one year or ₹23,000 with three. Where both versions exist they are the same physical laptop, refurbished to the same standard and put through the same inspection — the only difference is how long we stay responsible for it. Some models are offered on one term only, and the warranty is always stated on the product page.",
  },
  {
    question: 'What does "on-site" warranty actually mean?',
    answer:
      "It means our engineer comes to your address to fix the laptop — you never pack it, ship it, or take a day off to carry it to a service counter. For a fault in Gurgaon that usually means someone at your home or office within the working week. If a fault needs bench work that cannot be done at your desk, we collect the machine, repair it and return it to you. The cover runs for the full term you chose, 1 year or 3 years, and it follows you: if you relocate, our 90+ channel partners across India honour the same warranty wherever you land. It is hardware cover, so accidental damage and liquid spills are not included.",
  },
  {
    question: "What is checked before a laptop is sold?",
    // TODO(inspection-verify) applies to this answer too — it is a summary of
    // the unverified draft. Deliberately quotes NO count.
    answer:
      "Every unit goes through a staged inspection before it is listed. Intake checks provenance and the serial number against manufacturer records. Chassis, hinges and screws are graded — scratches under 10 mm are accepted, dents and bends are not. The display is tested for dead pixels and backlight bleed under uniform white, black and RGB fields. Every key, port, radio and microphone is tested individually. SSD SMART health and a full memory test must pass. Battery health must hold at least 80% of design capacity or the battery is replaced. The Windows licence is genuine and activated, and corporate BIOS locks from ex-lease stock are cleared. If a unit fails any point, it does not go on sale.",
  },
  {
    question: "How does Pay After Delivery work in Gurgaon?",
    answer:
      "You place the order, our executive brings the laptop to your address in Gurgaon, and you test it properly before any money changes hands — boot it, run your own software, check the battery, the screen, the keyboard and every port. Take your time; the executive waits. If you are happy, you pay on the spot. If you are not, you hand it straight back. There is no deposit, no restocking charge and no awkward conversation. It is available across Gurgaon, and it exists for one reason: nobody should have to pay for a second hand laptop before using it.",
  },
  {
    question: "Can my company try laptops before placing a bulk order?",
    answer:
      "Yes. Tell us the configuration you are considering and we give you one or two units of that exact model for seven days, free. Your team uses them on real work — the actual applications, the actual load, the all-day battery test a showroom demo cannot replicate. If they hold up, you place the bulk order; if they do not, you have lost nothing. There is no minimum order commitment. What we do need is that your company is GST-verified, and one of our executives will visit your office to complete verification before the trial units are released. Bulk orders include GST invoicing and replacement-laptop support during any repair. See our corporate page for details.",
  },
  {
    question: "Do you provide a GST invoice?",
    answer:
      "Yes, on every order, single unit or bulk. Our GSTIN is 09EESPK6839B1Z0 and the invoice is issued in your company's name with your GSTIN on it, so the input credit is claimable and the machine can be booked as a company asset. This is one of the practical differences between buying from us and buying from a classified listing or an unregistered counter, where there is usually no invoice at all — and without one you have no proof of purchase, no warranty claim and nothing to show an auditor. Ask for the invoice in the company name at the time of ordering so we raise it correctly first time.",
  },
  {
    question: "Is the Windows licence genuine?",
    answer:
      "Yes. Every laptop we sell ships with a genuine, activated Windows licence, and activation is verified as part of our pre-sale inspection — you can check it yourself in System Properties before you pay, either at the Experience Center or when the executive brings the machine to your desk. This matters more than it sounds. An unactivated or grey-market licence stops receiving security updates, nags permanently, and can deactivate months later when Microsoft revokes the key — at which point the seller is usually unreachable. If activation ever fails on a laptop bought from us, it is covered by your warranty.",
  },
];

/* -------------------------------------------------------------------------- */
/*  Resolver                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * @param {string} pathname path this page is being served from — drives the
 *   canonical URL, the schema @id and the breadcrumb.
 */
export function resolveGurgaonPageContent(pathname = GURGAON_PAGE_LIVE_PATH) {
  const base = resolveNcrCityContent("gurgaon");
  if (!base) {
    return null;
  }

  const path = pathname.endsWith("/") ? pathname : `${pathname}/`;

  return {
    ...base,
    canonicalPath: path,
    schemaPageUrl: path,
    // Indexable page: never spend crawl budget linking out to the noindex /lp/ set.
    showOtherLocations: false,

    // Experience Center first — it is the differentiator and the reason to
    // scroll. Products, then price, then the warranty choice, which is the
    // question the price table has just raised.
    sectionOrder: [
      "trustStrip",
      "usp", // 4.3 pillars + the 4.2 hero copy
      "workshop", // 4.4 Experience Center
      "trendingGrid",
      "priceBands", // 4.5 table
      "configGuide", // 4.5b warranty choice
      "premiumGrid",
      "checklist", // 4.6 inspection
      "delivery", // 4.7 zones + 4.10 store block
      "happyCustomers",
      "midCta",
      "localContext", // 4.8 corporate trial
      "safety", // 4.9 comparison
      "brands",
      "faq",
      "closingCta",
    ],

    metaTitle: "2nd Hand Laptop in Gurgaon — Try Before You Buy | LaptopEx",
    // 147 chars. The city name must stay in — an earlier version omitted
    // "Gurgaon" entirely, unlike Noida and Bangalore. Deliberately carries NO
    // price: the floor moves with the curated grid, and a stale number in the
    // SERP is worse than none. Keep this under 160.
    metaDescription:
      "Use the laptop on your own work at our Sector 47 Experience Center in Gurgaon before you pay. 1 or 3 year warranty, 20-day return, 6-hour delivery.",

    hero: {
      ...base.hero,
      titleLine1: "Buy Refurbished & Second Hand Laptops",
      cityLabel: "in Gurgaon",
      warrantyLine: "Experience Center, Sector 47 — come in, use the laptop, then decide",
      badges: [
        "1 or 3-Year On-Site Warranty",
        "20-Day Return, No Questions",
        "Pay After You Check It",
      ],
      // 4.2's first CTA. Anchors to the store block, which is where "visit the
      // Experience Center" has to land. Optional prop — no other city sets it.
      anchorCtaLabel: "Visit the Experience Center",
      anchorCtaHref: "#visit-delivery",
      whatsappLabel: "Get a Price on WhatsApp",
    },

    trustStrip: TRUST_STRIP_OVERRIDE,
    leadFormSource: "gurgaon-seo-page",

    usp: TRUST_PILLARS,
    workshop: EXPERIENCE_CENTER,
    priceBands: PRICE_BANDS,
    configGuide: WARRANTY_CHOICE,
    checklist: INSPECTION,
    localContext: CORPORATE_TRIAL,
    safety: SAFETY,

    areasHeading: "How fast we can get a laptop to you in Gurgaon",
    // NOT "Gurugram" — 98 customer photos are tagged Gurgaon, zero are Gurugram.
    happyCustomersPriorityCity: "Gurgaon",

    faqEyebrow: "Got Questions?",
    faqHeading: "Frequently Asked Questions — Second Hand Laptops in Gurgaon",
    faqs: FAQS,

    schema: {
      ...base.schema,
      breadcrumb: [
        { name: "Home", item: "/" },
        { name: "Second Hand Laptops in Gurgaon", item: path },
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
 * Build the render content for a CityPage row using templateKey `city-gurgaon-lp`.
 *
 * Every authored section is overridable from `cityPage.content`, so an admin can
 * edit any of it without a deploy. Model-level fields win over `content` for the
 * things the admin form already owns (slug, FAQ, datasets, happy-customers city).
 *
 * @param {object} cityPage renderable city page (see utils/cityPageAccess)
 */
export function resolveGurgaonCityPageContent(cityPage) {
  const slug = String(cityPage?.slug || "").replace(/^\/+|\/+$/g, "");
  const defaults = resolveGurgaonPageContent(`/${slug || "second-hand-laptop-in-gurgaon"}`);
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
export const GURGAON_LP_CONTENT_DEFAULTS = {
  usp: TRUST_PILLARS,
  workshop: EXPERIENCE_CENTER,
  priceBands: PRICE_BANDS,
  configGuide: WARRANTY_CHOICE,
  checklist: INSPECTION,
  localContext: CORPORATE_TRIAL,
  safety: SAFETY,
  trustStrip: TRUST_STRIP_OVERRIDE,
  faqs: FAQS,
};
