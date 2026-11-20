import Image from "next/image";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import TrustBar from "@/components/public/lp/TrustBar";
import ProductDataSetGridSection from "@/components/public/home/ProductDataSetGridSection";
import FaIcon from "@/components/shared/FaIcon";
import { resolveCanonicalUrl } from "@/utils/seo";

const PAGE_PATHNAME = "/3-year-warranty";
const WHATSAPP_HREF =
  "https://wa.me/918826297962?text=Hi%20LaptopEx%2C%20I%20want%20a%20refurbished%20laptop%20with%203-year%20on-site%20warranty.";

const COVERED_ITEMS = [
  "Motherboard, RAM, SSD/HDD, keyboard, and other internal component failures",
  "Battery performance issues",
  "Screen and display faults (non-physical)",
  "Software/OS-related issues",
];

const NOT_COVERED_ITEMS = [
  "Physical damage (drops, cracks, spills, liquid damage)",
  "Damage from unauthorized repairs or modifications",
];

const CLAIM_STEPS = [
  {
    number: 1,
    iconName: "fa-comment-dots",
    iconVariant: "regular",
    title: "Raise a Ticket",
    text: (
      <>
        Raise a ticket via WhatsApp, call, or our{" "}
        <a href="/support/" className="font-bold text-[#f1b72f] underline underline-offset-4">
          Support page
        </a>{" "}
        and our team contacts you within 6 hours.
      </>
    ),
  },
  {
    number: 2,
    iconName: "fa-clock",
    iconVariant: "solid",
    title: "Diagnosis & Timeline",
    text: "We diagnose the issue and confirm a resolution timeline, usually 24-48 hours depending on the problem.",
  },
  {
    number: 3,
    iconName: "fa-screwdriver-wrench",
    iconVariant: "solid",
    title: "On-Site Repair",
    text: "In Delhi NCR and Bangalore, our own team handles the repair. Elsewhere, we work through our verified channel-partner network.",
  },
  {
    number: 4,
    iconName: "fa-briefcase",
    iconVariant: "solid",
    title: "Service Center Fix",
    text: "Complex repairs are sent to our Noida service center; you get your laptop back once it is fixed.",
  },
];

const FAQS = [
  {
    question: "What exactly does the 3-year warranty cover?",
    answer:
      "Every laptop we sell is available with either a 3-Year or 1-Year on-site warranty. Both tiers cover motherboard, RAM, SSD/HDD, keyboard and other internal component failures, battery performance issues, non-physical screen/display faults, and software/OS-related issues. Physical damage and damage from unauthorized repairs or modifications are not covered.",
  },
  {
    question: "Is on-site service really at my home/office, or do I have to visit a center?",
    answer:
      "In Delhi NCR and Bangalore, our own team handles repair visits. Complex repairs may still be sent to our Noida service center, and the laptop is returned once fixed.",
  },
  {
    question: "What if I'm outside Delhi NCR or Bangalore?",
    answer:
      "Our own service team operates in Delhi NCR and Bangalore. Everywhere else in India, warranty service is handled through our verified channel-partner network, and complex repairs are sent to our Noida service centre.",
  },
  {
    question: "How do I raise a claim?",
    answer:
      "You can raise a ticket via WhatsApp, call, or the LaptopEx Support page. Our team contacts you within 6 hours, diagnoses the issue, and confirms a resolution timeline, usually 24-48 hours depending on the problem.",
  },
  {
    question: "Does this warranty apply to every laptop, or only select models?",
    answer:
      "Every laptop we sell is available with an on-site warranty - you can choose a 3-Year tier or a lower-cost 1-Year tier. Both tiers cover the same things, and only physical damage (drops, cracks, spills, liquid damage) is excluded; everything else is covered.",
  },
];

export const metadata = {
  title: "3-Year On-Site Warranty on Refurbished Laptops | LaptopEx",
  description:
    "Every refurbished laptop from LaptopEx comes with a 3-year on-site warranty - one of the longest in the industry. See what's covered and how claims work.",
  alternates: {
    canonical: resolveCanonicalUrl({ pathname: PAGE_PATHNAME }),
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    title: "3-Year On-Site Warranty on Refurbished Laptops | LaptopEx",
    description:
      "Every refurbished laptop from LaptopEx comes with a 3-year on-site warranty - one of the longest in the industry. See what's covered and how claims work.",
    url: resolveCanonicalUrl({ pathname: PAGE_PATHNAME }),
    type: "website",
  },
};

function WarrantyHero() {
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
            LaptopEx Warranty Promise
          </div>
          <h1 className="mt-5 max-w-[780px] text-[30px] font-extrabold leading-[36px] text-white [text-shadow:0_3px_18px_rgba(0,0,0,0.72)] md:text-[48px] md:leading-[52px]">
            3-Year On-Site Warranty &mdash; On Every Refurbished Laptop We Sell
          </h1>
          <p className="mt-5 max-w-[720px] text-[16px] font-semibold leading-[1.75] text-[#e8edf4] [text-shadow:0_2px_12px_rgba(0,0,0,0.82)] md:text-[19px]">
            Most sellers offer 3-6 months. We back every refurbished laptop with 3 years of
            on-site warranty &mdash; because a good refurbished laptop should last.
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
              href="#warranty-products"
              className="inline-flex h-11 items-center justify-center rounded-[8px] border-2 border-white/35 bg-white/[0.07] px-3 text-[13px] font-semibold text-white transition hover:bg-white/[0.14] sm:h-14 sm:rounded-[10px] sm:px-6 sm:text-base"
            >
              Browse Laptops
            </a>
          </div>
        </div>

        <div className="relative mx-auto h-[260px] w-full max-w-[520px] md:h-[360px] md:flex-[0_0_500px]">
          <Image
            src="/lp/second-hand-laptop-bangalore/hero-3-year-warranty-laptop-transparent.png"
            alt="Refurbished laptop with 3-year on-site warranty"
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

function WhatsCoveredSection() {
  return (
    <section className="bg-white px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[1120px]">
        <div className="mx-auto max-w-[900px] text-center">
          <h2 className="text-2xl font-bold text-slate-900 md:text-3xl">What&apos;s Covered</h2>
          <div className="mx-auto mt-3 h-1 w-14 rounded-full bg-[#ffb300]" />
          <p className="mt-4 text-[16px] leading-[1.75] text-[#4b4b4b]">
            Every laptop we sell is available with either a 3-Year or 1-Year on-site warranty
            &mdash; the 1-Year option comes at a lower price, so you can choose the coverage that
            fits your budget. Both warranty tiers cover the same things:
          </p>
        </div>

        <div className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_16px_36px_rgba(15,23,42,0.06)] md:grid md:grid-cols-[1fr_96px_1fr]">
          <article className="bg-[#ecfff4] p-7 md:p-10">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-[10px] bg-[#22c55e] text-white">
                <FaIcon name="fa-check" className="text-lg" aria-hidden="true" />
              </span>
              <h3 className="text-xl font-extrabold text-[#14532d]">Covered</h3>
            </div>
            <ul className="mt-7 grid gap-5">
              {COVERED_ITEMS.map((item) => (
                <li key={item} className="flex gap-3 text-[15px] font-medium leading-[1.65] text-[#244236]">
                  <span className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full border border-[#22c55e] bg-white text-[#22c55e]">
                    <FaIcon name="fa-check" className="text-[10px]" aria-hidden="true" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </article>

          <div className="relative hidden bg-white md:block">
            <span className="absolute left-1/2 top-0 h-[42%] w-px -translate-x-1/2 bg-slate-200" />
            <span className="absolute bottom-0 left-1/2 h-[42%] w-px -translate-x-1/2 bg-slate-200" />
            <span className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center bg-[#fb7a00] text-white [clip-path:polygon(50%_0,88%_18%,88%_68%,50%_100%,12%_68%,12%_18%)]">
              <FaIcon name="fa-check" className="text-xl" aria-hidden="true" />
            </span>
          </div>

          <article className="bg-[#fff2f2] p-7 md:p-10">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-[10px] bg-[#ef4444] text-white">
                <FaIcon name="fa-xmark" className="text-lg" aria-hidden="true" />
              </span>
              <h3 className="text-xl font-extrabold text-[#991b1b]">Not Covered</h3>
            </div>
            <ul className="mt-7 grid gap-5">
              {NOT_COVERED_ITEMS.map((item) => (
                <li key={item} className="flex gap-3 text-[15px] font-medium leading-[1.65] text-[#4b2b2b]">
                  <span className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full border border-[#ef4444] bg-white text-[#ef4444]">
                    <FaIcon name="fa-xmark" className="text-[10px]" aria-hidden="true" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </article>
        </div>

        <div className="mt-6 rounded-xl border border-[#f6d365] bg-[#fffbea] px-5 py-4 text-[14px] leading-[1.65] text-[#8a3f0a]">
          <div className="flex items-start gap-4">
            <span className="flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-[#ffedd5] text-[#fb7a00]">
              <FaIcon name="fa-clock" className="text-sm" aria-hidden="true" />
            </span>
            <p>
              <strong>Want the full 3 years of coverage?</strong> Every laptop on this page is
              available in the 3-Year Warranty configuration.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function ClaimProcessSection() {
  return (
    <section id="claim-process" className="bg-[#071b30] px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[1120px]">
        <div className="mb-10 text-center">
          <h2 className="text-2xl font-extrabold text-white md:text-4xl">
            How a Warranty Claim Works
          </h2>
          <div className="mx-auto mt-3 h-1 w-14 rounded-full bg-[#fb7a00]" />
        </div>

        <div className="relative">
          <div className="absolute left-[8%] right-[8%] top-5 hidden h-px bg-[#fb7a00]/60 lg:block" />
          <div className="relative z-10 mb-6 hidden grid-cols-4 lg:grid">
            {CLAIM_STEPS.map((step) => (
              <div key={`marker-${step.number}`} className="flex justify-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#fb7a00] text-base font-extrabold text-white shadow-[0_10px_22px_rgba(251,122,0,0.25)]">
                  {step.number}
                </span>
              </div>
            ))}
          </div>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {CLAIM_STEPS.map((step) => (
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

function CorporateCallout() {
  return (
    <section className="bg-white px-4 py-8">
      <div className="mx-auto max-w-[1120px] rounded-xl border border-[#f6d365] bg-[#fff8e4] px-5 py-4 text-[14px] leading-[1.65] text-[#8a3f0a]">
        <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:items-start sm:gap-5 sm:text-left">
          <span className="flex h-14 w-14 flex-none items-center justify-center rounded-xl border border-[#f8d180] bg-[#fff2d2] text-[#d97706] sm:h-11 sm:w-11">
            <FaIcon name="fa-briefcase" className="text-lg" aria-hidden="true" />
          </span>
          <p>
            Running a business in Delhi NCR or Bangalore? Corporate accounts get a temporary
            replacement laptop during major repairs &mdash; see{" "}
            <a
              href="/temp-alternate-support-corporate"
              className="font-extrabold text-[#9a3f00] underline underline-offset-2"
            >
              Alternate Support for Corporate
            </a>
            .
          </p>
        </div>
      </div>
    </section>
  );
}

function ProductGridHelpStrip() {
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
      <p className="mt-4 text-[12px] leading-[1.6] text-[#356c4a]">
        Showing laptops in their 3-Year Warranty configuration. A 1-Year Warranty option is also
        available on most models at a lower price &mdash; select your preferred warranty period on
        the product page.
      </p>
    </div>
  );
}

function WarrantyFaqSection() {
  return (
    <section id="faq" className="bg-[#f3f5f8] px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[960px]">
        <div className="mb-6 text-center">
          <p className="mb-3.5 text-xs font-extrabold uppercase tracking-[2.2px] text-[#22b34e]">
            Got Questions?
          </p>
          <h2 className="text-2xl font-bold text-[#070d25] md:text-[30px]">
            Frequently Asked Questions About the 3-Year Warranty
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

export default function TempThreeYearWarrantyPage() {
  return (
    <>
      <WebsiteHeader />
      <main className="bg-white">
        <WarrantyHero />
        <WhatsCoveredSection />
        <ClaimProcessSection />
        <CorporateCallout />
        <TrustBar variant="global" />
        <section id="warranty-products" className="bg-white px-4 pt-8">
          <ProductDataSetGridSection
            dataSetSlug="3-year-warranty"
            title="Refurbished Laptops With 3-Year Warranty"
            limit={8}
          />
        </section>
        <WarrantyFaqSection />
        <section className="bg-[#f3f5f8] px-4 pb-10 md:pb-14">
          <ProductGridHelpStrip />
        </section>
      </main>
      <WebsiteFooter className="mt-0" />
    </>
  );
}
