import Image from "next/image";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import TrustBar from "@/components/public/lp/TrustBar";
import ProductDataSetGridSection from "@/components/public/home/ProductDataSetGridSection";
import FaIcon from "@/components/shared/FaIcon";
import BuyingGuide from "./BuyingGuide";

const WHATSAPP_HREF =
  "https://wa.me/918826297962?text=Hi%20LaptopEx%2C%20I%20want%20to%20know%20more%20about%20buying%20a%20refurbished%20laptop.";
const CERTIFICATE_URL = "https://www.laptopex.com/certificate/laptopex_iso_certificate.pdf";

const CHECK_STAGES = [
  {
    number: 1,
    iconName: "fa-screwdriver-wrench",
    title: "Hardware Inspection",
    points: [
      "Motherboard, RAM, SSD/HDD health check",
      "Processor performance and thermal test",
      "Port-by-port testing (USB, HDMI, audio, LAN)",
    ],
  },
  {
    number: 2,
    iconName: "fa-display",
    title: "Display & Physical Grading",
    points: [
      "Screen tested for dead pixels, backlight bleed, discolouration",
      "Hinges, chassis and body condition graded honestly",
      "Keyboard and trackpad key-by-key response test",
    ],
  },
  {
    number: 3,
    iconName: "fa-battery-half",
    title: "Battery & Power",
    points: [
      "Battery health percentage measured and recorded",
      "Charging cycle and adapter compatibility test",
      "Batteries below our health threshold are replaced, not resold",
    ],
  },
  {
    number: 4,
    iconName: "fa-shield-halved",
    title: "Software & Data Safety",
    points: [
      "Complete data wipe of the previous owner's data",
      "Fresh OS installation and driver setup",
      "Final performance run before packing",
    ],
  },
];

const GRADE_STEPS = [
  {
    number: 1,
    iconName: "fa-building",
    title: "Sourced",
    text: "Laptops sourced from verified corporate and enterprise channels, not random resale markets.",
  },
  {
    number: 2,
    iconName: "fa-screwdriver-wrench",
    title: "Tested & Verified",
    text: "Every unit is tested by certified technicians. Batteries below our health threshold are replaced with OEM cells.",
  },
  {
    number: 3,
    iconName: "fa-layer-group",
    title: "Graded Honestly",
    text: "Each unit gets a clear condition grade, and cosmetic marks are disclosed upfront in the listing.",
  },
  {
    number: 4,
    iconName: "fa-truck-fast",
    title: "Sealed & Dispatched",
    text: "Only units that clear the full check are packed and shipped to you.",
  },
];

const ISO_CARDS = [
  {
    iconName: "fa-layer-group",
    title: "Documented, Repeatable Processes",
    text: "Our testing, repair and dispatch steps follow a defined system, not one technician's habits.",
  },
  {
    iconName: "fa-square-check",
    title: "Independently Audited",
    text: "Certification isn't self-declared. It's granted and reviewed by an external certification body.",
  },
  {
    iconName: "fa-shield-halved",
    title: "Accountability Built In",
    text: "Complaints, returns and service requests are tracked and reviewed as part of the standard, not handled ad hoc.",
  },
];

const COMPARISON_ROWS = [
  { feature: "Chassis", commercial: "Magnesium alloy or aluminium, reinforced", consumer: "Mostly plastic" },
  {
    feature: "Durability testing",
    commercial: "Drop, temperature and dust testing (varies by model)",
    consumer: "Basic testing",
  },
  { feature: "Keyboard", commercial: "Spill-resistant, longer key travel", consumer: "Standard" },
  {
    feature: "Security",
    commercial: "TPM chip, fingerprint and smart-card options",
    consumer: "Rarely included",
  },
  {
    feature: "Parts availability",
    commercial: "Long — driven by corporate fleet contracts",
    consumer: "Short",
  },
  {
    feature: "Serviceability",
    commercial: "Designed to be opened and repaired",
    consumer: "Often sealed or glued",
  },
];

const WINDOWS_STEPS = ["Open Settings", "Go to System, then Activation", "It should read: Windows is activated"];

const PROTECTION_BLOCKS = [
  {
    iconName: "fa-award",
    title: "3-Year On-Site Warranty",
    text: "One of the longest warranties on refurbished laptops in India, with service at your doorstep rather than a service-centre queue.",
    href: "/3-year-warranty/",
  },
  {
    iconName: "fa-retweet",
    title: "20-Day Return & Replacement",
    text: "Used it for a few days and changed your mind? Return it within 20 days for a full refund, no questions asked.",
    href: "/20-day-return-policy/",
  },
  {
    iconName: "fa-smile-beam",
    title: "Pay After Delivery",
    text: "Check the laptop with our executive at your door in Delhi NCR and Bangalore, and pay only if you're satisfied. No advance, no risk.",
    href: "/pay-after-delivery/",
  },
  {
    iconName: "fa-location-dot",
    title: "All Over India Service Center",
    text: "90+ service partners nationwide, so support follows you even if you move cities.",
    href: "/all-india-service-center/",
  },
];

const canonical = "https://www.laptopex.com/why-buy-refurbished-laptop/";
const title = "Buy Refurbished Laptops Online in India at Best Price | LaptopEx";
const description = "Buy refurbished laptops online in India at the best price from LaptopEx. Explore quality-checked refurbished laptops with a 3 years warranty and exclusive discounts.";
const image = "https://www.laptopex.com/lp/second-hand-laptop-bangalore/hero-hp-elitebook-windows-cutout.webp";

export const metadata = {
  title: { absolute: title }, description, alternates: { canonical },
  robots: { index: true, follow: true },
  openGraph: { title, description, url: canonical, type: "website", images: [image] },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

const FAQ_SCHEMA = {
  "@context": "https://schema.org", "@graph": [
    { "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.laptopex.com/" },
      { "@type": "ListItem", position: 2, name: "Buy Refurbished Laptops Online", item: canonical },
    ] },
    { "@type": "FAQPage", mainEntity: [
  {
    "name": "Is it worth buying a refurbished laptop?",
    "text": "Yes. Refurbished laptops are as good as new ones but at a lesser price. Buy the best laptop online Laptopex by comparing the specs, conditions and warranty options and get the best deals easily."
  },
  {
    "name": "Where can I buy refurbished laptops online?",
    "text": "Get certified refurbished laptops online from sellers who provide the proper product specifications, condition, testing, warranty and return information clearly. Laptopex has the best collection of refurbished laptops available for you in all brands, configurations and price points."
  },
  {
    "name": "Are refurbished laptops reliable?",
    "text": "Certified refurbished laptops are reliable only if they are properly inspected and tested. At Laptopex, you can buy a quality refurbished laptop with more confidence because the devices are tested on core functions and components before they are listed."
  },
  {
    "name": "What should I check before buying a refurbished laptop?",
    "text": "Inspect every component of the laptop such as processor, RAM, SSD storage, battery health, display, keyboard, ports, webcam, charger and the physical condition. Check the warranty and the return policy, test the laptop’s ability to work for you."
  },
  {
    "name": "Are refurbished laptops tested before sale?",
    "text": "Yes. At Laptopex is the best site for refurbished laptops here every refurbished laptop is checked and tested before selling them. Some of the key checks are display, keyboard, battery, storage, ports, connectivity, webcam, speakers and charging to make sure the device is working fine."
  },
  {
    "name": "Is a refurbished laptop good for office work?",
    "text": "Yes. At Laptopex we sell refurbished laptops capable of handling everyday office work such as MS Office, e-mail, browsing, video meetings and business applications. If you are a casual multitasker then you can go for 8GB RAM with SSD Storage and a good processor."
  },
  {
    "name": "How much can I save by buying a refurbished laptop?",
    "text": "Savings depend on the refurbished laptop’s make, model, specification, age, and condition. Refurbished laptops are a great way to get capable hardware for a fraction of the price of comparable new models. Don’t just look only at price, look at specifications and overall value."
  },
  {
    "name": "What is the difference between refurbished and used laptops?",
    "text": "Used laptops are normally resold as is. A quality refurbished laptop, undergoes proper inspection, test, cleaned and repaired before it is resold. The exact process will vary, so check what the seller includes with each unit."
  },
  {
    "name": "Do refurbished laptops come with a warranty?",
    "text": "Warranty coverage is seller and product dependent. Please read the warranty period, coverage and terms on this individual product listing on Laptopex before purchase. This should give you an idea of the support you will get after purchase."
  },
  {
    "name": "Which refurbished laptop is best for my requirements?",
    "text": "Depending on your job and your budget, what’s right. 8GB RAM, SSD storage should be enough for day to day tasks If you do a lot of programming, content creation, or more demanding multitasking, go with the 16GB of RAM, faster processor and higher capacity SSD. Browse the Laptopex collection and choose the configuration that suits your needs best."
  }
].map(({name,text}) => ({
      "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text }
    })) }
  ]
};

function SectionHeading({ children }) {
  return (
    <>
      <h2 className="text-2xl font-bold text-slate-900 md:text-3xl">{children}</h2>
      <div className="mt-3 h-1 w-14 rounded-full bg-[#ffb300]" />
    </>
  );
}

function WhyHero() {
  return (
    <section
      className="relative flex min-h-[560px] items-center overflow-hidden bg-[#0a0f19] px-4 pb-8 pt-[82px] md:py-[64px]"
      style={{
        backgroundImage: "radial-gradient(ellipse at 82% 50%, #1d4059, #0a0f19 65%)",
        backgroundSize: "cover",
        backgroundPosition: "center bottom",
        backgroundRepeat: "no-repeat",
      }}
    >
      <div className="relative z-10 mx-auto flex w-full max-w-[1240px] flex-col items-start gap-8 md:flex-row md:items-center">
        <div className="min-w-0 flex-1">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#d4a129]/35 bg-[#d4a129]/[0.13] px-4 py-2 text-xs font-bold uppercase tracking-[1.7px] text-[#f2c84a]">
            LaptopEx Buyer&apos;s Guide
          </div>
          <h1 className="mt-5 max-w-[820px] text-[30px] font-extrabold leading-[36px] text-white [text-shadow:0_3px_18px_rgba(0,0,0,0.72)] md:text-[46px] md:leading-[52px]">
            Buy Refurbished Laptops Online
          </h1>
          <p className="mt-5 max-w-[740px] text-[16px] font-semibold leading-[1.75] text-[#e8edf4] [text-shadow:0_2px_12px_rgba(0,0,0,0.82)] md:text-[19px]">
            Got work to finish, classes to attend, or a laptop that simply needs replacing? Start with what you need—not what costs the most. A refurbished laptop can give you the performance, features, and everyday reliability you’re looking for while helping you stay within your budget.
          </p>

          <div className="mt-7 grid grid-cols-2 items-center gap-2.5 sm:flex sm:flex-wrap sm:gap-3.5">
            <a
              href="#why-products"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-[8px] bg-[#25d366] px-3 text-[13px] font-bold text-white shadow-[0_6px_20px_rgba(37,211,102,0.35)] transition hover:brightness-105 sm:h-14 sm:gap-2.5 sm:rounded-[10px] sm:px-6 sm:text-base"
            >
              Explore Refurbished Laptops
            </a>
            <a
              href={WHATSAPP_HREF}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-[8px] border-2 border-white/35 bg-white/[0.07] px-3 text-[13px] font-semibold text-white transition hover:bg-white/[0.14] sm:h-14 sm:gap-2.5 sm:rounded-[10px] sm:px-6 sm:text-base"
            >
              <FaIcon iconClassName="fa-brands fa-whatsapp" className="text-lg" aria-hidden="true" />
              Chat on WhatsApp
            </a>
          </div>
        </div>

        <div className="relative mx-auto h-[240px] w-full max-w-[520px] md:h-[340px] md:flex-[0_0_37%]">
          <Image
            src="/lp/second-hand-laptop-bangalore/hero-hp-elitebook-windows-cutout.webp"
            alt="Refurbished commercial-series laptop tested and ready to buy"
            fill
            priority
            sizes="(max-width: 768px) 90vw, 480px"
            className="object-contain drop-shadow-[0_28px_40px_rgba(0,0,0,0.52)]"
          />
          <div className="absolute right-5 top-5 rounded-xl border border-[#facc15]/50 bg-[#fb7a00] px-4 py-2 text-center text-sm font-extrabold uppercase tracking-[1px] text-white shadow-[0_14px_28px_rgba(251,122,0,0.34)]">
            40-Point Checked
          </div>
        </div>
      </div>
    </section>
  );
}

function WorthItSection() {
  return (
    <section className="bg-white px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[860px]">
        <SectionHeading>Is a Refurbished Laptop Actually Worth It?</SectionHeading>
        <div className="mt-5 grid gap-4 text-[16px] leading-[1.8] text-[#4b4b4b]">
          <p>
            The honest answer is: it depends entirely on who refurbished it. A laptop that&apos;s
            been wiped, tested, repaired with proper parts and re-verified is a genuinely good buy
            &mdash; you get a machine built for business use at a fraction of its original price. A
            laptop that&apos;s been cleaned up and resold with no real testing is a gamble, and
            that&apos;s what most people are actually afraid of.
          </p>
          <p>
            That difference is the whole point of this page. Below is exactly what we do, in the
            order we do it, so you can judge for yourself rather than taking our word for it.
          </p>
        </div>
      </div>
    </section>
  );
}

function QualityCheckSection() {
  return (
    <section className="bg-slate-50 px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[1120px]">
        <div className="mx-auto max-w-[860px] text-center">
          <div className="flex flex-col items-center">
            <SectionHeading>Every Laptop Passes a 40-Point Quality Check</SectionHeading>
          </div>
          <p className="mt-4 text-[16px] leading-[1.75] text-[#4b4b4b]">
            Refurbished doesn&apos;t mean second-rate. Every laptop we sell is stripped down, tested,
            repaired and re-verified by certified technicians &mdash; so what you receive works like
            it should.
          </p>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {CHECK_STAGES.map((stage) => (
            <article
              key={stage.title}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_12px_28px_rgba(15,23,42,0.06)] md:p-7"
            >
              <div className="flex items-center gap-4">
                <span className="flex h-12 w-12 flex-none items-center justify-center rounded-xl bg-[#f7a400]/10 text-[#f7a400]">
                  <FaIcon name={stage.iconName} className="text-xl" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-[1.5px] text-[#fb7a00]">
                    Stage {stage.number}
                  </p>
                  <h3 className="text-lg font-extrabold text-slate-900">{stage.title}</h3>
                </div>
              </div>
              <ul className="mt-5 grid gap-3">
                {stage.points.map((point) => (
                  <li key={point} className="flex gap-3 text-[14px] leading-[1.6] text-[#4b4b4b]">
                    <span className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full border border-[#22c55e] bg-white text-[#22c55e]">
                      <FaIcon name="fa-check" className="text-[10px]" aria-hidden="true" />
                    </span>
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function GradeProcessSection() {
  return (
    <section className="bg-[#071b30] px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[1120px]">
        <div className="mb-10 text-center">
          <h2 className="text-2xl font-extrabold text-white md:text-4xl">How We Grade Our Laptops</h2>
          <div className="mx-auto mt-3 h-1 w-14 rounded-full bg-[#fb7a00]" />
        </div>

        <div className="relative">
          <div className="absolute left-[8%] right-[8%] top-5 hidden h-px bg-[#fb7a00]/60 lg:block" />
          <div className="relative z-10 mb-6 hidden grid-cols-4 lg:grid">
            {GRADE_STEPS.map((step) => (
              <div key={`marker-${step.number}`} className="flex justify-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#fb7a00] text-base font-extrabold text-white shadow-[0_10px_22px_rgba(251,122,0,0.25)]">
                  {step.number}
                </span>
              </div>
            ))}
          </div>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {GRADE_STEPS.map((step) => (
              <article
                key={step.title}
                className="relative min-h-[270px] rounded-xl border border-white/10 bg-[#132940] px-7 pb-7 pt-8 text-center shadow-[0_18px_38px_rgba(0,0,0,0.22)]"
              >
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl bg-[#3a3340] text-[#fb7a00]">
                  <FaIcon name={step.iconName} className="text-xl" aria-hidden="true" />
                </span>
                <span className="mx-auto mt-5 flex h-10 w-10 items-center justify-center rounded-full bg-[#fb7a00] text-sm font-extrabold text-white lg:hidden">
                  {step.number}
                </span>
                <h3 className="mt-6 text-[18px] font-extrabold leading-snug text-white">{step.title}</h3>
                <p className="mt-3 text-[13px] leading-[1.75] text-slate-300">{step.text}</p>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function IsoSection() {
  return (
    <section className="bg-white px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[1120px]">
        <div className="mx-auto max-w-[860px] text-center">
          <div className="flex flex-col items-center">
            <SectionHeading>ISO 9001:2015 Certified</SectionHeading>
          </div>
          <p className="mt-4 text-[16px] leading-[1.75] text-[#4b4b4b]">
            Anyone can claim quality. We&apos;re independently certified against ISO 9001:2015, an
            international standard for quality management systems &mdash; audited, documented, and
            verifiable.
          </p>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {ISO_CARDS.map((card) => (
            <article
              key={card.title}
              className="flex flex-col items-center justify-start rounded-xl border border-slate-200 bg-white p-5 text-center shadow-sm"
            >
              <span className="flex h-[54px] w-[54px] items-center justify-center rounded-2xl bg-[#f7a400]/10 text-[#f7a400]">
                <FaIcon name={card.iconName} className="text-xl" aria-hidden="true" />
              </span>
              <h3 className="mt-3 text-base font-bold text-slate-900">{card.title}</h3>
              <p className="mt-2 text-[13px] leading-[1.55] text-slate-500">{card.text}</p>
            </article>
          ))}
        </div>

        <div className="mt-6 rounded-xl border border-[#f6d365] bg-[#fffbea] px-5 py-4 text-[14px] leading-[1.65] text-[#8a3f0a]">
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p>
              <strong>Want to verify our certification yourself?</strong> View the full certificate,
              including certificate number and validity.
            </p>
            <a
              href={CERTIFICATE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex flex-none items-center gap-2 rounded-md bg-[#fb7a00] px-4 py-2 text-sm font-extrabold text-white transition hover:brightness-105"
            >
              <FaIcon name="fa-arrow-up-right-from-square" className="text-sm" aria-hidden="true" />
              View Certificate
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

function CommercialSeriesSection() {
  return (
    <section className="bg-slate-50 px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[1000px]">
        <SectionHeading>Commercial Series Laptops, Not Consumer Models</SectionHeading>
        <div className="mt-5 grid gap-4 text-[16px] leading-[1.8] text-[#4b4b4b]">
          <p>
            Consumer laptops are built to hit a price on a retail shelf. Commercial-series laptops
            &mdash; Dell Latitude, HP EliteBook, Lenovo ThinkPad &mdash; are built for companies
            buying hundreds at a time, which changes almost everything about how they&apos;re made.
            Tougher chassis materials, stronger hinges, spill-resistant keyboards, business security
            features, and parts that stay available for years.
          </p>
          <p>
            That last point is why they&apos;re worth refurbishing at all. A refurbished consumer
            laptop starts from a machine never built to outlast its warranty. A refurbished
            commercial laptop starts from one designed to run full working days for years, in an
            office that expected to repair it rather than replace it.
          </p>
        </div>

        <div className="mt-7 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_12px_28px_rgba(15,23,42,0.06)]">
          <div className="hidden grid-cols-[1.1fr_1.4fr_1.4fr] bg-slate-50 md:grid">
            <div className="px-5 py-4 text-[13px] font-extrabold uppercase tracking-[1px] text-slate-500">
              Feature
            </div>
            <div className="px-5 py-4 text-[13px] font-extrabold uppercase tracking-[1px] text-[#b45309]">
              Commercial Series
            </div>
            <div className="px-5 py-4 text-[13px] font-extrabold uppercase tracking-[1px] text-slate-500">
              Typical Consumer Laptop
            </div>
          </div>
          {COMPARISON_ROWS.map((row, i) => (
            <div
              key={row.feature}
              className={`border-t border-slate-200 md:grid md:grid-cols-[1.1fr_1.4fr_1.4fr] ${
                i % 2 === 1 ? "md:bg-slate-50/60" : "md:bg-white"
              }`}
            >
              <div className="bg-slate-50 px-5 py-3 text-[14px] font-extrabold text-slate-900 md:bg-transparent md:py-4 md:font-bold">
                {row.feature}
              </div>
              <div className="flex gap-2 px-5 py-3 text-[14px] leading-[1.5] text-slate-700 md:py-4">
                <span className="text-xs font-bold uppercase text-[#b45309] md:hidden">Commercial:&nbsp;</span>
                <span>{row.commercial}</span>
              </div>
              <div className="flex gap-2 px-5 pb-4 pt-1 text-[14px] leading-[1.5] text-slate-500 md:py-4 md:pt-4">
                <span className="text-xs font-bold uppercase text-slate-400 md:hidden">Consumer:&nbsp;</span>
                <span>{row.consumer}</span>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[13px] italic text-slate-500">
          Specific features vary by model and generation.
        </p>

        <p className="mt-6 text-[16px] leading-[1.8] text-[#4b4b4b]">
          We import these laptops directly from corporate and enterprise fleets in the US and UK
          &mdash; commercial-series machines retired from business use, not consumer resale stock.
        </p>
      </div>
    </section>
  );
}

function GenuinePartsSection() {
  return (
    <section className="bg-white px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[860px]">
        <SectionHeading>Genuine Parts, No Cheap Substitutes</SectionHeading>
        <p className="mt-5 text-[16px] leading-[1.8] text-[#4b4b4b]">
          The cheapest way to refurbish a laptop is to fit the cheapest available part and move on.
          We take a different route: we&apos;d rather source a good laptop than patch up a bad one.
          Most units we take in don&apos;t need component replacement at all &mdash; that&apos;s a
          sourcing decision, not a repair shortcut.
        </p>
        <p className="mt-4 text-[16px] leading-[1.8] text-[#4b4b4b]">
          The one part that does get replaced when needed is the battery. If it falls below our
          health threshold, it&apos;s swapped for an OEM battery, not a cheap third-party cell
          &mdash; because a weak battery is the fastest way to make a good laptop feel old.
        </p>
      </div>
    </section>
  );
}

function GenuineWindowsSection() {
  return (
    <section className="bg-slate-50 px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[860px]">
        <SectionHeading>Genuine Windows, Activated and Ready</SectionHeading>
        <p className="mt-5 text-[16px] leading-[1.8] text-[#4b4b4b]">
          Every laptop we deliver arrives with genuine Windows 10 Pro, already activated, so you can
          start working the moment it&apos;s unboxed. Where the model supports it, you can upgrade to
          Windows 11 free through Windows Update.
        </p>

        <ul className="mt-5 grid gap-3">
          {[
            "No activation warnings or locked-out personalisation settings",
            "Compliance — businesses can't run unlicensed operating systems through an audit",
            "Stability — cracked activation tools tend to break after updates",
            "A clear upgrade path to Windows 11 on eligible models",
          ].map((point) => (
            <li key={point} className="flex gap-3 text-[15px] leading-[1.6] text-[#4b4b4b]">
              <span className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full border border-[#22c55e] bg-white text-[#22c55e]">
                <FaIcon name="fa-check" className="text-[10px]" aria-hidden="true" />
              </span>
              <span>{point}</span>
            </li>
          ))}
        </ul>

        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_12px_28px_rgba(15,23,42,0.06)]">
          <h3 className="text-base font-extrabold text-slate-900">Check it yourself</h3>
          <ol className="mt-4 grid gap-3">
            {WINDOWS_STEPS.map((step, i) => (
              <li key={step} className="flex items-center gap-3 text-[15px] text-slate-700">
                <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-[#fb7a00] text-sm font-extrabold text-white">
                  {i + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <p className="mt-4 border-t border-slate-100 pt-4 text-[15px] font-semibold text-[#166534]">
            Our executive stays with you at delivery &mdash; check this before you pay.
          </p>
        </div>
      </div>
    </section>
  );
}

function LowestPriceSection() {
  return (
    <section className="bg-white px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[860px]">
        <SectionHeading>Lowest Prices in the Market</SectionHeading>
        <p className="mt-5 text-[16px] leading-[1.8] text-[#4b4b4b]">
          We keep our prices the lowest in the market on refurbished commercial laptops. Found the
          same configuration cheaper somewhere? Tell us &mdash; we&apos;d like to know.
        </p>
      </div>
    </section>
  );
}

function RemoteSupportSection() {
  return (
    <section className="bg-slate-50 px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[860px]">
        <SectionHeading>24x7 Remote Support</SectionHeading>
        <p className="mt-5 text-[16px] leading-[1.8] text-[#4b4b4b]">
          Most software, Windows and driver problems don&apos;t need a service-centre visit at all.
          Our team is available round the clock to take your request and schedule a remote session.
        </p>
        <p className="mt-4 text-[16px] leading-[1.8] text-[#4b4b4b]">
          <strong>What 24x7 means:</strong> we&apos;re available at any hour to take your request and
          schedule a session &mdash; not that every problem is resolved instantly. Once you raise a
          ticket we contact you within 6 hours and confirm a resolution timeline, usually 24 to 48
          hours depending on the issue.
        </p>
        <p className="mt-4 text-[15px] text-[#4b4b4b]">
          For hardware faults and on-ground service, see{" "}
          <a
            href="/all-india-service-center/"
            className="font-bold text-[#0b74c4] underline underline-offset-2"
          >
            All Over India Service Center
          </a>
          .
        </p>
      </div>
    </section>
  );
}

function ProtectionSection() {
  return (
    <section className="bg-white px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[1120px]">
        <div className="mx-auto max-w-[860px]">
          <SectionHeading>And If Something Still Goes Wrong</SectionHeading>
          <p className="mt-5 text-[16px] leading-[1.8] text-[#4b4b4b]">
            Everything above is what we do before you buy. Here&apos;s what protects you after.
          </p>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {PROTECTION_BLOCKS.map((block) => (
            <a
              key={block.title}
              href={block.href}
              className="group flex items-start gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-[#f7a400]/50 hover:shadow-md"
            >
              <span className="flex h-12 w-12 flex-none items-center justify-center rounded-xl bg-[#f7a400]/10 text-[#f7a400]">
                <FaIcon name={block.iconName} className="text-xl" aria-hidden="true" />
              </span>
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  {block.title}
                  <span className="text-[#0b74c4] opacity-0 transition group-hover:opacity-100">
                    <FaIcon name="fa-arrow-up-right-from-square" className="text-xs" aria-hidden="true" />
                  </span>
                </h3>
                <p className="mt-1.5 text-[14px] leading-[1.6] text-slate-500">{block.text}</p>
              </div>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

function CorporateStrip() {
  return (
    <section className="bg-white px-4 pb-10 md:pb-14">
      <div className="mx-auto max-w-[1120px] overflow-hidden rounded-2xl bg-[#071b30] px-6 py-7 md:px-10 md:py-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <span className="hidden h-12 w-12 flex-none items-center justify-center rounded-xl bg-[#fb7a00]/15 text-[#fb7a00] sm:flex">
              <FaIcon name="fa-briefcase" className="text-xl" aria-hidden="true" />
            </span>
            <p className="text-[15px] font-semibold leading-[1.6] text-slate-200 md:text-base">
              Buying for a team? Corporate accounts get a 7-day free trial, bulk pricing, GST
              invoicing and dedicated support.
            </p>
          </div>
          <a
            href="/corporates/"
            className="inline-flex h-12 flex-none items-center justify-center gap-2 rounded-md bg-[#fb7a00] px-6 text-sm font-extrabold text-white transition hover:brightness-105"
          >
            View Corporate Options
          </a>
        </div>
      </div>
    </section>
  );
}

export default function RefurbishedLaptopGuidePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_SCHEMA) }}
      />
      <WebsiteHeader />
      <main className="bg-white">
        <nav aria-label="Breadcrumb" className="mx-auto max-w-[1240px] px-4 py-3 text-sm"><a className="underline" href="/">Home</a> / <span aria-current="page">Buy Refurbished Laptops Online</span></nav>
        <WhyHero />
        <BuyingGuide />
        <details className="mx-auto max-w-[1240px]">
          <summary className="cursor-pointer px-4 py-5 text-lg font-bold">LaptopEx inspection, grading and after-sales support</summary>
        <WorthItSection />
        <QualityCheckSection />
        <GradeProcessSection />
        <IsoSection />
        <CommercialSeriesSection />
        <GenuinePartsSection />
        <GenuineWindowsSection />
        <LowestPriceSection />
        <RemoteSupportSection />
        <ProtectionSection />
        </details>
        <TrustBar variant="global" />
        <section id="why-products" className="bg-white px-4 pt-8">
          <ProductDataSetGridSection
            dataSetSlug="3-year-warranty"
            title="Refurbished Laptops That Passed Our Quality Check"
            limit={8}
          />
        </section>
        <CorporateStrip />
      </main>
      <WebsiteFooter className="mt-0" />
    </>
  );
}
