import { gbpRatingLine } from "@/config/gbp-listings";

export const BANGALORE_LP_DATASETS = {
  trending: "high-performance",
  premiumThreeYear: "3-year-warranty",
};

export const BANGALORE_LP_CONTENT = {
  heroSlides: [
    {
      src: "/lp/second-hand-laptop-bangalore/hero-dell-latitude-waterfall-cutout.webp",
      alt: "Dell Latitude refurbished laptop with warranty in Bangalore",
    },
    {
      src: "/lp/second-hand-laptop-bangalore/hero-dell-latitude-river-cutout.webp",
      alt: "Dell refurbished laptop with 3 year warranty",
    },
    {
      src: "/lp/second-hand-laptop-bangalore/hero-lenovo-thinkpad-windows-cutout.webp",
      alt: "Lenovo ThinkPad refurbished laptop for Bangalore professionals",
    },
    {
      src: "/lp/second-hand-laptop-bangalore/hero-dell-business-laptop-city-cutout.webp",
      alt: "Dell business refurbished laptop with LaptopEx warranty",
    },
  ],
  hero: {
    titleLine1: "Buy Refurbished & Second Hand Laptops",
    titleLine2: "in Bangalore",
    warrantyLine: "— 3-Year On-Site Warranty",
    subtitle: "",
    description: "",
    // The HSR Layout GBP was located and confirmed verified — it sits under a
    // different Google account, which is why the first audit missed it. Figures
    // come from config/gbp-listings.js; never hardcode them here.
    ratingText: gbpRatingLine("bangalore"),
    whatsappLabel: "Chat on WhatsApp",
    quoteLabel: "Get Free Quote",
    phoneLinePrefix: "Or call us directly at",
    phoneDisplay: "+91 73031 34098",
    phoneHref: "tel:+917303134098",
    whatsappHref:
      "https://wa.me/917303134098?text=Hi%20LaptopEx%2C%20I%20want%20to%20buy%20a%20second%20hand%20laptop%20in%20Bangalore.",
  },
  trust: {
    heading: "Why Bangalore Trusts LaptopEx",
    intro: "Premium Refurbished Laptops. Trusted Warranty. Pay After Delivery.",
    qualityText:
      "Buying a refurbished laptop shouldn't mean guessing whether it'll actually hold up. Every laptop that comes through our HSR Layout facility goes through a multi-point check — battery health, keyboard response, screen condition, port function — before it's cleared for sale. If something doesn't pass, it doesn't go out.",
    coverageText:
      "That's the standard behind every second hand laptop in Bangalore we sell, from Koramangala and Indiranagar to BTM Layout and Whitefield.",
    certificationText: "ISO 9001:2015 Certified Company — Quality Assured, Trust Delivered.",
    uspItems: [
      {
        icon: "fa-award",
        iconBg: "bg-[#f7a400]/10",
        iconColor: "text-[#f7a400]",
        title: "3-Year On-Site Warranty",
        text:
          "Every refurbished laptop comes with a comprehensive 3-Year On-Site Warranty, giving you reliable after-sales support and complete peace of mind long after your purchase.",
      },
      {
        icon: "fa-retweet",
        iconBg: "bg-[#f7a400]/10",
        iconColor: "text-[#f7a400]",
        title: "20-Day Return & Replacement",
        text:
          "Buying a second hand laptop in Bangalore is now worry-free. If your laptop doesn't meet your expectations, our 20-Day Return & Replacement Policy lets you exchange or return it with ease.",
      },
      {
        icon: "fa-smile-beam",
        iconBg: "bg-[#f7a400]/10",
        iconColor: "text-[#f7a400]",
        title: "Pay After Delivery",
        text:
          "Not comfortable paying upfront? With Pay After Delivery, you can inspect and test your laptop before making the payment.",
      },
      {
        icon: "fa-location-dot",
        iconBg: "bg-[#f7a400]/10",
        iconColor: "text-[#f7a400]",
        title: "All Over India Service Center",
        text:
          "Bought your refurbished laptop in Bangalore but moved to another city? Our network of 90+ service partners across India means reliable support is never far away, wherever you go.",
      },
    ],
  },
  trendingHeading: "Top Trending Second Hand Laptops In Bangalore",
  trendingDescription: "",
  trendingLimit: 8,
  laptopHelp: {
    heading: "",
    text: "",
  },
  howItWorks: {
    heading: "How It Works",
    subtitle: "Simple. Transparent. Hassle-Free.",
    steps: [
      {
        number: 1,
        icon: "/lp/second-hand-laptop-bangalore/icon-choose-laptop-v2.webp",
        title: "Choose Your Laptop",
        text:
          "Browse Dell, HP and Lenovo models online, or walk into our HSR Layout store to see them in person.",
      },
      {
        number: 2,
        icon: "/lp/second-hand-laptop-bangalore/icon-home-trial-v2.webp",
        title: "Free Trial At Your Doorstep",
        text:
          "Our executive brings the laptop to your home or office. Check it yourself, right there, before deciding.",
      },
      {
        number: 3,
        icon: "/lp/second-hand-laptop-bangalore/icon-pay-satisfaction-v2.webp",
        title: "Pay After Satisfaction",
        text:
          "Happy with it? Pay on the spot. Not satisfied? Just hand it back to our executive right there — no questions asked, no charges.",
      },
      {
        number: 4,
        icon: "/lp/second-hand-laptop-bangalore/icon-return-box-v2.webp",
        title: "20-Day Return",
        text:
          "Used your refurbished laptop for a few days and changed your mind? Return it any time within 20 days for a full refund — no questions asked.",
      },
    ],
    warrantyTitlePrefix: "3-Year",
    warrantyTitleRest: "On-Site Warranty",
    warrantyText: "Service at your doorstep, not just in our store.",
    serviceTitlePrefix: "All Over India",
    serviceTitleRest: "Service Center",
    serviceText: "Wherever you are, our support network isn't far.",
  },
  premiumThreeYearHeading: "Premium A++ Quality Laptops — 3 Year Warranty",
  premiumThreeYearDescription:
    "LaptopEx frequently offers strong deals on Dell, HP and Lenovo corporate laptops — solid savings over buying new, without giving up performance or reliability. Stock changes often, so you'll regularly find new configurations for work, study, programming, design or everyday use. If something catches your eye, it's worth deciding quickly — popular models don't stay listed for long.",
  premiumThreeYearLimit: 8,
  offerCards: [],
  store: {
    eyebrow: "Walk-In Store",
    heading: "Visit Our Bangalore Store",
    intro:
      "Order online or on WhatsApp and we'll deliver across Bangalore — check the laptop with our executive before you pay. Prefer to see it in person first? Our HSR Layout store is open for walk-ins too.",
    officeHeading: "LaptopEx — HSR Layout",
    addressLines: [
      "Basement, First Office, 78, 14th Main Rd,",
      "Sector 6, HSR Layout, Bengaluru, Karnataka 560102",
    ],
    phone: "+91 73031 34098",
    phoneHref: "tel:+917303134098",
    hours: "Mon–Sat: 11:00 AM – 7:30 PM",
    directionsLabel: "WhatsApp for Directions",
    directionsHref:
      "https://wa.me/919742758883?text=Hi%20LaptopEx%2C%20please%20share%20directions%20to%20your%20HSR%20Layout%20office.",
    mapLabel: "Open in Maps",
    // CID 14658254179882372264 = 0xcb6c94838b460ca8 — same link as the sitewide
    // footer and the ElectronicsStore sameAs.
    mapHref: "https://www.google.com/maps?cid=14658254179882372264",
    mapOverlayTitle: "LaptopEx — HSR Layout",
    mapOverlayAddress:
      "Basement, First Office, 78, 14th Main Rd, Sector 6, HSR Layout, Bengaluru, Karnataka 560102",
    mapEmbedUrl: "https://www.google.com/maps?q=LaptopEx-%20Bangalore%20Head%20Office&output=embed",
    sameDayLabel: "Same Day",
    sameDayHeading: "Same Day Delivery",
    sameDayAreas: ["Indiranagar", "Jayanagar", "JP Nagar", "Bellandur", "Sarjapur Road", "Domlur"],
    nextDayLabel: "Next Day",
    nextDayHeading: "Next Day Delivery",
    nextDayAreas: ["Electronic City", "Whitefield", "Marathahalli", "Malleshwaram", "Rajajinagar", "Hebbal"],
    timingNote:
      "Delivery timing depends on model availability, live traffic conditions, and exact address. For large areas (e.g. Sarjapur Road, Whitefield, Bannerghatta Road, Kanakapura Road), delivery time is based on distance to the nearest point in that area - your exact address may vary. Confirm exact timing with our team when you order.",
  },
  priceGuarantee: {
    heading: "No one beats our prices and quality",
    text: "We keep our prices the lowest in the market on refurbished commercial laptops. Found the same configuration cheaper somewhere? Tell us.",
    chatLabel: "Chat Now",
    enquireLabel: "Enquire Now",
    chatHref: "https://wa.me/917983990134?text=Hi%20LaptopEx",
    enquireHref: "#visit-delivery",
  },
  checklist: {
    eyebrow: "Buyer’s Guide",
    heading: "Before You Buy — A Quick Checklist",
    intro:
      "Buying a used laptop can feel risky the first time. Before choosing a second hand laptop near me, here's what's actually worth checking:",
    items: [
      {
        icon: "fa-chart-line",
        title: "Performance",
        text: "Open a few apps together and check if everything runs smoothly.",
      },
      {
        icon: "fa-battery-half",
        title: "Battery",
        text: "Ask for the battery health percentage, not just “it's working.”",
      },
      {
        icon: "fa-display",
        title: "Screen & Keyboard",
        text: "Check for dead pixels and test every key.",
      },
      {
        icon: "fa-plug",
        title: "Ports",
        text: "Test the USB ports, charging port and audio jack.",
      },
      {
        icon: "fa-shield-halved",
        title: "Warranty",
        text: "Always get the warranty details in writing.",
      },
    ],
    closing:
      "Feel free to run through this list yourself when your laptop arrives — every laptop we deliver already passes it.",
  },
  localContext: {
    eyebrow: "Local Context",
    heading: "Why Bangalore Professionals Choose LaptopEx",
    intro:
      "From startups to large enterprises, LaptopEx helps businesses across Bangalore equip their teams with reliable, high-performance laptops — without overspending.",
    paragraphOne:
      "Running a business means every investment counts. Setting up a new office in HSR Layout, growing a team in Whitefield, or managing operations from Electronic City — LaptopEx supplies refurbished laptops in Bangalore built for enterprise use, at a fraction of new-device pricing.",
    paragraphTwo:
      "Premium configurations for growing teams, remote employees, educational institutions and corporate offices. Bulk ordering, GST billing and dedicated business support come standard, so IT procurement stays simple.",
    stats: [
      { icon: "fa-display", color: "#22b34e", title: "Startups & Freelancers" },
      { icon: "fa-building", color: "#2b88c8", title: "IT Offices & Campuses" },
      { icon: "fa-chart-line", color: "#8e44ad", title: "Daily Production Use" },
      { icon: "fa-users", color: "#e67e22", title: "Bulk Corporate Orders" },
    ],
  },
  brands: {
    eyebrow: "By Brand",
    heading: "Best Refurbished Laptop Brands In Bangalore",
    intro:
      "Find the brand you trust. Dell, HP, Lenovo, Apple, Acer, ASUS and more — all available as certified refurbished laptops in Bangalore, tested and backed by LaptopEx support.",
    rows: [
      {
        key: "dell",
        logoLabel: "Dell",
        logoClassName: "bg-[#0f84cf] text-[18px]",
        title: "Refurbished Dell Laptops",
        text:
          "Dell Latitude laptops are among the most popular choices for Bangalore professionals, students and businesses. Built for long hours of work and everyday reliability, every refurbished Dell laptop is thoroughly tested for battery health, keyboard performance, display quality and port functionality before it reaches you — backed by our 3-Year On-Site Warranty.",
        href: "https://www.laptopex.com/dell-second-hand-laptop/",
        linkLabel: "Shop Dell Laptops",
      },
      {
        key: "hp",
        logoLabel: "hp",
        logoClassName: "bg-[#079bd6] text-[34px] lowercase",
        title: "Refurbished HP Laptops",
        text:
          "Need something reliable for daily work? Professionals across Bangalore trust HP EliteBook and ProBook models for their performance, durability and security features. Every HP laptop we sell is refurbished, quality-tested and backed by our 3-Year On-Site Warranty.",
        href: "https://www.laptopex.com/hp-second-hand-laptop/",
        linkLabel: "Shop HP Laptops",
      },
      {
        key: "lenovo",
        logoLabel: "Lenovo",
        logoClassName: "bg-[#ed1c24] text-[13px]",
        title: "Refurbished Lenovo Laptops",
        text:
          "Upgrading from an old laptop that's finally given up? A Lenovo ThinkPad is one of the smartest steps up. Known for its keyboard and rugged build, the ThinkPad remains a favourite among Bangalore's professionals and students — every unit is refurbished, tested and covered by our 3-Year On-Site Warranty.",
        href: "https://www.laptopex.com/lenovo-second-hand-laptop/",
        linkLabel: "Shop Lenovo Laptops",
      },
    ],
  },
  faqEyebrow: "Got Questions?",
  faqHeading: "Frequently Asked Questions About Refurbished Laptops in Bangalore",
};

export const BANGALORE_LP_FAQS = [
  {
    question: "What is the difference between a refurbished laptop and a second hand laptop?",
    answer:
      "A refurbished laptop is professionally inspected, tested and restored before sale, while a typical second hand laptop is often sold in its existing condition without detailed quality checks or warranty.",
  },
  {
    question: "Where can I buy a reliable refurbished laptop in Bangalore?",
    answer:
      "LaptopEx offers a wide range of refurbished laptops in Bangalore, including Dell, HP, Lenovo, Apple and other leading brands. Order online or on WhatsApp for doorstep delivery, or visit our HSR Layout store if you'd prefer to see them in person.",
  },
  {
    question: "Do you provide delivery across Bangalore?",
    answer:
      "We do. Same-day delivery covers HSR Layout, Koramangala, Indiranagar and BTM Layout. Whitefield, Electronic City, Marathahalli and Jayanagar usually get next-day delivery. For anywhere else in Bangalore, our team can confirm timelines when you enquire.",
  },
  {
    question: "Do you provide same-day delivery for refurbished laptops in Bangalore?",
    answer:
      "In HSR Layout, Koramangala, Indiranagar and BTM Layout — yes, subject to stock. The rest of Bangalore typically gets next-day delivery.",
  },
  {
    question: "Can I check the laptop before making the payment?",
    answer:
      "You can — our Pay After Delivery option lets you inspect the laptop first at eligible locations, and you only pay once you're satisfied.",
  },
  {
    question: "How exactly does Pay After Delivery work?",
    answer:
      "When you place an order, our executive brings the laptop to your home or office. You check it yourself — performance, battery, screen, everything — right there. If you're happy with it, you pay on the spot. If not, you simply return it to our executive and pay nothing. Think of it as an extended, in-person open-box delivery — no advance, no risk.",
  },
  {
    question: "Which refurbished laptop is best for students and professionals in Bangalore?",
    answer:
      "It depends on your usage and budget. We offer Dell, HP, Lenovo and Apple laptops suitable for students, software professionals, designers, freelancers and business users. Our team can help you choose the right configuration.",
  },
  {
    question: "Can I buy refurbished laptops in bulk for my company in Bangalore?",
    answer:
      "We do — LaptopEx supplies bulk refurbished laptops for startups, SMEs, educational institutions and corporate offices across Bangalore, along with GST billing and dedicated business support.",
  },
  {
    question: "Do you have a refurbished laptop store in Bangalore?",
    answer:
      "We do — our HSR Layout store is open for walk-ins if you'd like to compare models and get expert advice in person.",
  },
  {
    question: "Do refurbished laptops come with a warranty?",
    answer:
      "Every refurbished laptop from LaptopEx comes with a 3-Year On-Site Warranty, so you're covered well beyond the purchase.",
  },
];
