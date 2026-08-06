import Image from "next/image";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import TrustBar from "@/components/public/lp/TrustBar";
import ProductDataSetGridSection from "@/components/public/home/ProductDataSetGridSection";
import FaIcon from "@/components/shared/FaIcon";
import { resolveCanonicalUrl } from "@/utils/seo";

const PAGE_PATHNAME = "/all-india-service-center";
const WHATSAPP_HREF =
  "https://wa.me/917303134098?text=Hi%20LaptopEx%2C%20I%20want%20to%20know%20my%20nearest%20LaptopEx%20service%20center.";

const NETWORK_BENEFITS = [
  {
    iconName: "fa-location-dot",
    title: "90+ Service Partners, Pan-India",
    text: "From metros to smaller cities, our verified partner network means help is always close by.",
  },
  {
    iconName: "fa-shield-halved",
    title: "Your Warranty Travels With You",
    text: "Relocated for work or college? Your 3-Year Warranty and support stay valid no matter which city you're in.",
  },
  {
    iconName: "fa-screwdriver-wrench",
    title: "Certified Technicians, Consistent Quality",
    text: "Every partner center follows the same repair standards, so you get the same reliable service everywhere.",
  },
  {
    iconName: "fa-headset",
    title: "One Number, Nationwide Support",
    text: "No need to search for a local repair shop - one WhatsApp message connects you to your nearest center.",
  },
];

const SERVICE_STEPS = [
  {
    number: 1,
    iconName: "fa-comment-dots",
    iconVariant: "regular",
    title: "Raise a Request",
    text: (
      <>
        Message us on WhatsApp, call, or use our{" "}
        <a href="/support/" className="font-bold text-[#f1b72f] underline underline-offset-4">
          Support page
        </a>{" "}
        - from anywhere in India.
      </>
    ),
  },
  {
    number: 2,
    iconName: "fa-location-dot",
    iconVariant: "solid",
    title: "Nearest Center Assigned",
    text: "We match you to the closest verified partner center based on your location.",
  },
  {
    number: 3,
    iconName: "fa-screwdriver-wrench",
    iconVariant: "solid",
    title: "Diagnosis & Repair",
    text: "Certified technicians inspect and fix the issue using genuine/quality parts.",
  },
  {
    number: 4,
    iconName: "fa-house-laptop",
    iconVariant: "solid",
    title: "Laptop Back in Your Hands",
    text: "Get your laptop back fully tested and working - no need to travel to the original city of purchase.",
  },
];

const FAQS = [
  {
    question: "Why does LaptopEx offer service across India instead of just one city?",
    answer:
      "Because our customers move - for work, college, or family - and we don't think your warranty should stop working just because you did.",
  },
  {
    question: "How many cities/locations does the service network cover?",
    answer:
      "We currently have 90+ verified service partners across India, with coverage expanding regularly.",
  },
  {
    question: "Will I get the same quality of service outside Delhi NCR or Bangalore?",
    answer:
      "Yes - every partner center follows the same certified repair standards, so service quality stays consistent nationwide.",
  },
  {
    question: "How do I find my nearest service center?",
    answer:
      "Just message us on WhatsApp with your city/pincode, and we'll instantly connect you to your nearest partner center.",
  },
  {
    question: "Does this apply to laptops still under the 3-Year Warranty?",
    answer:
      "Yes - your warranty and service support both travel with you, no matter which city you're in.",
  },
];

export const metadata = {
  title: "All Over India Service Center for Refurbished Laptops | LaptopEx",
  description:
    "LaptopEx supports refurbished laptop customers across India through 90+ verified service partners. Get reliable warranty support wherever you go.",
  alternates: {
    canonical: resolveCanonicalUrl({ pathname: PAGE_PATHNAME }),
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    title: "All Over India Service Center for Refurbished Laptops | LaptopEx",
    description:
      "LaptopEx supports refurbished laptop customers across India through 90+ verified service partners. Get reliable warranty support wherever you go.",
    url: resolveCanonicalUrl({ pathname: PAGE_PATHNAME }),
    type: "website",
  },
};

function ServiceHero() {
  return (
    <section
      className="relative flex min-h-[620px] items-center overflow-hidden bg-[#0a0f19] px-4 pb-8 pt-[82px] md:py-[64px]"
      style={{
        backgroundImage:
          "linear-gradient(90deg, rgba(8,15,25,0.74) 0%, rgba(8,15,25,0.5) 48%, rgba(8,15,25,0.58) 100%), linear-gradient(180deg, rgba(6,12,22,0.1) 0%, rgba(6,12,22,0.34) 100%), url(/lp/second-hand-laptop-bangalore/hero-3-year-warranty-bg.png)",
        backgroundSize: "cover",
        backgroundPosition: "center bottom",
        backgroundRepeat: "no-repeat",
      }}
    >
      <div className="relative z-10 mx-auto flex w-full max-w-[1240px] flex-col items-start gap-8 md:flex-row md:items-center">
        <div className="min-w-0 flex-1">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#d4a129]/35 bg-[#d4a129]/[0.13] px-4 py-2 text-xs font-bold uppercase tracking-[1.7px] text-[#f2c84a]">
            LAPTOPEX SERVICE PROMISE
          </div>
          <h1 className="mt-5 max-w-[780px] text-[30px] font-extrabold leading-[36px] text-white [text-shadow:0_3px_18px_rgba(0,0,0,0.72)] md:text-[48px] md:leading-[52px]">
            All Over India Service Center &mdash; Support That Follows You, Wherever You Go
          </h1>
          <p className="mt-5 max-w-[720px] text-[16px] font-semibold leading-[1.75] text-[#e8edf4] [text-shadow:0_2px_12px_rgba(0,0,0,0.82)] md:text-[19px]">
            Bought your laptop in one city and moved to another? With 90+ service partners
            across India, reliable support is never far away &mdash; no matter where life takes you.
          </p>

          <div className="mt-7 grid grid-cols-2 items-center gap-2.5 sm:flex sm:flex-wrap sm:gap-3.5">
            <a
              href={WHATSAPP_HREF}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-[8px] bg-[#25d366] px-3 text-[13px] font-bold text-white shadow-[0_6px_20px_rgba(37,211,102,0.35)] transition hover:brightness-105 sm:h-14 sm:gap-2.5 sm:rounded-[10px] sm:px-6 sm:text-base"
            >
              <FaIcon iconClassName="fa-brands fa-whatsapp" className="text-lg" aria-hidden="true" />
              Chat on WhatsApp
            </a>
            <a
              href="#service-products"
              className="inline-flex h-11 items-center justify-center rounded-[8px] border-2 border-white/35 bg-white/[0.07] px-3 text-[13px] font-semibold text-white transition hover:bg-white/[0.14] sm:h-14 sm:rounded-[10px] sm:px-6 sm:text-base"
            >
              Browse Laptops
            </a>
          </div>
        </div>

        <div className="relative mx-auto h-[260px] w-full max-w-[520px] md:h-[360px] md:flex-[0_0_500px]">
          <Image
            src="/lp/second-hand-laptop-bangalore/hero-all-india-service-bg.png"
            alt="All over India service centers"
            fill
            priority
            sizes="(max-width: 768px) 90vw, 500px"
            className="object-contain drop-shadow-[0_28px_40px_rgba(0,0,0,0.52)]"
          />
        </div>
      </div>
    </section>
  );
}

function NetworkBenefitsSection() {
  return (
    <section className="bg-white px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[1120px]">
        <div className="mx-auto max-w-[900px] text-center">
          <h2 className="text-2xl font-bold text-slate-900 md:text-3xl">
            Why Our All-India Network Works in Your Favor
          </h2>
          <div className="mx-auto mt-3 h-1 w-14 rounded-full bg-[#ffb300]" />
        </div>

        <div className="mt-8 grid gap-4 rounded-2xl border border-[#d4a129]/25 bg-[#fff8e4] p-4 text-center shadow-[0_12px_28px_rgba(15,23,42,0.06)] sm:grid-cols-3">
          {[
            ["90+ Partners", "Verified repair network"],
            ["Pan-India Coverage", "Support beyond one city"],
            ["24-48 hr Response", "Fast service coordination"],
          ].map(([title, text]) => (
            <div key={title} className="rounded-xl bg-white/70 px-4 py-5">
              <div className="text-2xl font-extrabold text-[#fb7a00]">{title}</div>
              <p className="mt-1 text-[13px] font-semibold text-[#72540d]">{text}</p>
            </div>
          ))}
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {NETWORK_BENEFITS.map((item) => (
            <article
              key={item.title}
              className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-5 text-center shadow-sm"
            >
              <span className="flex h-[54px] w-[54px] items-center justify-center rounded-2xl bg-[#f7a400]/10 text-[#f7a400]">
                <FaIcon name={item.iconName} className="text-xl" aria-hidden="true" />
              </span>
              <h3 className="mt-3 text-base font-bold text-slate-900">{item.title}</h3>
              <p className="mt-2 text-[13px] leading-[1.55] text-slate-500">{item.text}</p>
            </article>
          ))}
        </div>

        <div className="mt-6 rounded-xl border border-[#f6d365] bg-[#fffbea] px-5 py-4 text-[14px] leading-[1.65] text-[#8a3f0a]">
          <div className="flex items-start gap-4">
            <span className="flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-[#ffedd5] text-[#fb7a00]">
              <FaIcon name="fa-location-dot" className="text-sm" aria-hidden="true" />
            </span>
            <p>
              <strong>Not sure if your city is covered?</strong> Chat with us on WhatsApp and
              we&apos;ll confirm your nearest service center instantly.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function ServiceProcessSection() {
  return (
    <section id="service-process" className="bg-[#071b30] px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[1120px]">
        <div className="mb-10 text-center">
          <h2 className="text-2xl font-extrabold text-white md:text-4xl">
            How Service Support Works
          </h2>
          <div className="mx-auto mt-3 h-1 w-14 rounded-full bg-[#fb7a00]" />
        </div>

        <div className="relative">
          <div className="absolute left-[8%] right-[8%] top-5 hidden h-px bg-[#fb7a00]/60 lg:block" />
          <div className="relative z-10 mb-6 hidden grid-cols-4 lg:grid">
            {SERVICE_STEPS.map((step) => (
              <div key={`marker-${step.number}`} className="flex justify-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#fb7a00] text-base font-extrabold text-white shadow-[0_10px_22px_rgba(251,122,0,0.25)]">
                  {step.number}
                </span>
              </div>
            ))}
          </div>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {SERVICE_STEPS.map((step) => (
              <article
                key={step.title}
                className="relative min-h-[290px] rounded-xl border border-white/10 bg-[#132940] px-7 pb-7 pt-8 text-center shadow-[0_18px_38px_rgba(0,0,0,0.22)]"
              >
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl bg-[#3a3340] text-[#fb7a00]">
                  <FaIcon
                    name={step.iconName}
                    variant={step.iconVariant}
                    className="text-xl"
                    aria-hidden="true"
                  />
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

function BottomCta() {
  return (
    <div className="mx-auto max-w-[940px] rounded-xl border border-[#86efac] bg-[#dcfce7] px-6 py-5 text-[#166534]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-extrabold">Still have questions?</h2>
          <p className="mt-2 max-w-[560px] text-[14px] font-medium leading-[1.55]">
            Our team is ready to help. Chat with us on WhatsApp for a quick response.
          </p>
        </div>
        <a
          href={WHATSAPP_HREF}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-[#22c55e] px-5 text-sm font-extrabold text-white shadow-[0_8px_18px_rgba(34,197,94,0.2)] transition hover:bg-[#16a34a]"
        >
          <FaIcon iconClassName="fa-brands fa-whatsapp" className="text-base" aria-hidden="true" />
          Chat on WhatsApp
        </a>
      </div>
    </div>
  );
}

function ServiceFaqSection() {
  return (
    <section id="faq" className="bg-[#f3f5f8] px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[960px]">
        <div className="mb-6 text-center">
          <p className="mb-3.5 text-xs font-extrabold uppercase tracking-[2.2px] text-[#22b34e]">
            Got Questions?
          </p>
          <h2 className="text-2xl font-bold text-[#070d25] md:text-[30px]">
            About All Over India Service Center
          </h2>
        </div>

        <div className="grid gap-3.5">
          {FAQS.map((item) => (
            <details
              key={item.question}
              className="group overflow-hidden rounded-lg border border-[#d8dde6] bg-white"
            >
              <summary className="flex min-h-[64px] cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-[17px] font-bold text-[#070d25] md:px-7">
                {item.question}
                <span className="flex-none text-2xl font-normal leading-none text-[#22b34e] group-open:hidden">
                  +
                </span>
                <span className="hidden flex-none text-2xl font-normal leading-none text-[#22b34e] group-open:inline">
                  -
                </span>
              </summary>
              <div className="border-t border-[#e5e7eb] px-5 pb-6 pt-4 text-[15px] leading-[1.75] text-[#4b5563] md:px-7">
                {item.answer}
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function TempAllIndiaServicePage() {
  return (
    <>
      <WebsiteHeader />
      <main className="bg-white">
        <ServiceHero />
        <NetworkBenefitsSection />
        <ServiceProcessSection />
        <TrustBar variant="global" />
        <section id="service-products" className="bg-white px-4 pt-8">
          <ProductDataSetGridSection
            dataSetSlug="3-year-warranty"
            title="Refurbished Laptops With Nationwide Support"
            limit={8}
          />
        </section>
        <ServiceFaqSection />
        <section className="bg-[#f3f5f8] px-4 pb-10 md:pb-14">
          <BottomCta />
        </section>
      </main>
      <WebsiteFooter className="mt-0" />
    </>
  );
}
