import Image from "next/image";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import TrustBar from "@/components/public/lp/TrustBar";
import ProductDataSetGridSection from "@/components/public/home/ProductDataSetGridSection";
import FaIcon from "@/components/shared/FaIcon";
import { resolveCanonicalUrl } from "@/utils/seo";

const PAGE_PATHNAME = "/pay-after-delivery";
const WHATSAPP_HREF =
  "https://wa.me/918826297962?text=Hi%20LaptopEx%2C%20I%20want%20a%20refurbished%20laptop%20with%20Pay%20After%20Delivery.";

const BENEFIT_ITEMS = [
  {
    icon: "fa-magnifying-glass",
    title: "Test Before You Trust",
    text: "Power it on, check the screen, keyboard, and ports yourself — see exactly what you're getting before you commit.",
  },
  {
    icon: "fa-shield-halved",
    title: "Zero Financial Risk",
    text: "You haven't paid anything, so there's nothing to lose. If it's not right, simply hand it back.",
  },
  {
    icon: "fa-award",
    title: "We're Confident, So You Don't Have to Worry",
    text: "We only offer this because we trust our own quality, performance, and pricing.",
  },
  {
    icon: "fa-circle-check",
    title: "Your Decision, No Pressure",
    text: "No advance, no commitment — you decide to pay only once you're fully satisfied.",
  },
];

const DELIVERY_STEPS = [
  {
    number: 1,
    iconName: "fa-cart-shopping",
    iconVariant: "solid",
    title: "Place Your Order",
    text: "Choose your laptop and confirm the order online — no advance payment needed.",
  },
  {
    number: 2,
    iconName: "fa-truck-fast",
    iconVariant: "solid",
    title: "Laptop Reaches Your Doorstep",
    text: "Our delivery executive brings the laptop to your home or office at the scheduled time.",
  },
  {
    number: 3,
    iconName: "fa-magnifying-glass",
    iconVariant: "solid",
    title: "Inspect & Test",
    text: "Check the laptop's condition, power it on, and test the screen, keyboard, and ports on the spot.",
  },
  {
    number: 4,
    iconName: "fa-money-bill-wave",
    iconVariant: "solid",
    title: "Pay Only If Satisfied",
    text: "Happy with it? Pay then and there. Not satisfied? Hand it back — no charges, no questions asked.",
  },
];

const FAQS = [
  {
    question: "Why does LaptopEx let me pay after delivery?",
    answer:
      "Because we're confident in our product quality and pricing — and because we'd rather earn your trust than ask for it upfront.",
  },
  {
    question: "What exactly does Pay After Delivery mean?",
    answer:
      "You order the laptop without paying anything upfront. Our executive brings it to you, you inspect it, and you pay only after you're satisfied.",
  },
  {
    question: "Is Pay After Delivery available everywhere in India?",
    answer:
      "It's currently available in Delhi NCR and Bangalore. For other cities, laptops are shipped via courier with standard prepaid/COD options.",
  },
  {
    question: "How much time do I get to inspect the laptop at delivery?",
    answer:
      "You get enough time on the spot to check the physical condition, power it on, and test the screen, keyboard, and ports before deciding.",
  },
  {
    question: "What if I don't like the laptop after inspecting it?",
    answer:
      "No problem — simply return it to the delivery executive. You won't be charged anything, and no reason is required.",
  },
  {
    question: "Can I pay online instead of cash at delivery?",
    answer:
      "Yes, once you're satisfied with the laptop, you can pay via UPI, card, or cash — whatever's convenient for you.",
  },
];

export const metadata = {
  title: "Pay After Delivery on Refurbished Laptops | LaptopEx",
  description:
    "Buy refurbished laptops from LaptopEx with Pay After Delivery. Inspect and test your laptop at your doorstep before you pay a single rupee.",
  alternates: {
    canonical: resolveCanonicalUrl({ pathname: PAGE_PATHNAME }),
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    title: "Pay After Delivery on Refurbished Laptops | LaptopEx",
    description:
      "Buy refurbished laptops from LaptopEx with Pay After Delivery. Inspect and test your laptop at your doorstep before you pay a single rupee.",
    url: resolveCanonicalUrl({ pathname: PAGE_PATHNAME }),
    type: "website",
  },
};

function PayAfterDeliveryHero() {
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
            LaptopEx Pay After Delivery Promise
          </div>
          <h1 className="mt-5 max-w-[780px] text-[30px] font-extrabold leading-[36px] text-white [text-shadow:0_3px_18px_rgba(0,0,0,0.72)] md:text-[48px] md:leading-[52px]">
            Pay After Delivery &mdash; Inspect First, Pay Later
          </h1>
          <p className="mt-5 max-w-[720px] text-[16px] font-semibold leading-[1.75] text-[#e8edf4] [text-shadow:0_2px_12px_rgba(0,0,0,0.82)] md:text-[19px]">
            Not comfortable paying upfront for a laptop you haven&apos;t seen? With LaptopEx, you can
            inspect and test your laptop at your doorstep before you pay a single rupee.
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
              href="#pay-after-delivery-products"
              className="inline-flex h-11 items-center justify-center rounded-[8px] border-2 border-white/35 bg-white/[0.07] px-3 text-[13px] font-semibold text-white transition hover:bg-white/[0.14] sm:h-14 sm:rounded-[10px] sm:px-6 sm:text-base"
            >
              Browse Laptops
            </a>
          </div>
        </div>

        <div className="relative mx-auto h-[260px] w-full max-w-[520px] md:h-[360px] md:flex-[0_0_500px]">
          <Image
            src="/lp/second-hand-laptop-bangalore/hero-pay-after-delivery-laptop-transparent.png"
            alt="Refurbished laptop screen showing Pay After Delivery"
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

function WhyItWorksSection() {
  return (
    <section className="bg-white px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[1120px]">
        <div className="mx-auto max-w-[900px] text-center">
          <h2 className="text-2xl font-bold text-slate-900 md:text-3xl">
            Why Pay After Delivery Works in Your Favor
          </h2>
          <div className="mx-auto mt-3 h-1 w-14 rounded-full bg-[#ffb300]" />
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {BENEFIT_ITEMS.map((item) => (
            <article
              key={item.title}
              className="flex flex-col items-center justify-start rounded-xl border border-slate-200 bg-white p-5 text-center shadow-sm"
            >
              <span className="flex h-[54px] w-[54px] items-center justify-center rounded-2xl bg-[#f7a400]/10">
                <FaIcon name={item.icon} className="text-xl text-[#f7a400]" aria-hidden="true" />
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
              <strong>Pay After Delivery is currently available in Delhi NCR and Bangalore</strong>{" "}
              &mdash; check your pincode at checkout to confirm eligibility.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function DeliveryProcessSection() {
  return (
    <section id="delivery-process" className="bg-[#071b30] px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[1120px]">
        <div className="mb-10 text-center">
          <h2 className="text-2xl font-extrabold text-white md:text-4xl">
            How Pay After Delivery Works
          </h2>
          <div className="mx-auto mt-3 h-1 w-14 rounded-full bg-[#fb7a00]" />
        </div>

        <div className="relative">
          <div className="absolute left-[8%] right-[8%] top-5 hidden h-px bg-[#fb7a00]/60 lg:block" />
          <div className="relative z-10 mb-6 hidden grid-cols-4 lg:grid">
            {DELIVERY_STEPS.map((step) => (
              <div key={`marker-${step.number}`} className="flex justify-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#fb7a00] text-base font-extrabold text-white shadow-[0_10px_22px_rgba(251,122,0,0.25)]">
                  {step.number}
                </span>
              </div>
            ))}
          </div>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {DELIVERY_STEPS.map((step) => (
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

function PayAfterDeliveryFaqSection() {
  return (
    <section id="faq" className="bg-[#f3f5f8] px-4 py-10 md:py-14">
      <div className="mx-auto max-w-[960px]">
        <div className="mb-6 text-center">
          <p className="mb-3.5 text-xs font-extrabold uppercase tracking-[2.2px] text-[#22b34e]">
            Got Questions?
          </p>
          <h2 className="text-2xl font-bold text-[#070d25] md:text-[30px]">
            About Pay After Delivery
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

export default function TempPayAfterDeliveryPage() {
  return (
    <>
      <WebsiteHeader />
      <main className="bg-white">
        <PayAfterDeliveryHero />
        <WhyItWorksSection />
        <DeliveryProcessSection />
        <TrustBar variant="global" />
        <section id="pay-after-delivery-products" className="bg-white px-4 pt-8">
          <ProductDataSetGridSection
            dataSetSlug="3-year-warranty"
            title="Refurbished Laptops With Pay After Delivery"
            limit={8}
          />
        </section>
        <PayAfterDeliveryFaqSection />
        <section className="bg-[#f3f5f8] px-4 pb-10 md:pb-14">
          <BottomCta />
        </section>
      </main>
      <WebsiteFooter className="mt-0" />
    </>
  );
}
