import Image from "next/image";
import ProductDataSetGridSection from "@/components/public/home/ProductDataSetGridSection";
import FaIcon from "@/components/shared/FaIcon";
import BangaloreHeroSlider from "@/components/public/lp/BangaloreHeroSlider";
import BangaloreHappyCustomersSection from "@/components/public/lp/BangaloreHappyCustomersSection";
import {
  BANGALORE_LP_CONTENT,
  BANGALORE_LP_DATASETS,
  BANGALORE_LP_FAQS,
} from "@/config/bangalore-lp-template-content";
import { resolveCityTemplateRuntimeData } from "@/components/public/city/templateRuntime";

const ENABLE_PUBLIC_INLINE_EDIT = process.env.NEXT_PUBLIC_ENABLE_PUBLIC_INLINE_EDIT !== "false";
const ISO_CERTIFICATE_URL = "https://www.laptopex.com/certificate/laptopex_iso_certificate.pdf";

const TRUST_USP_ICON_STYLES = [
  { icon: "fa-award", iconBg: "bg-[#f7a400]/10", iconColor: "text-[#f7a400]" },
  { icon: "fa-retweet", iconBg: "bg-[#f7a400]/10", iconColor: "text-[#f7a400]" },
  { icon: "fa-smile-beam", iconBg: "bg-[#f7a400]/10", iconColor: "text-[#f7a400]" },
  {
    icon: "fa-handshake",
    variant: "regular",
    iconBg: "bg-[#f7a400]/10",
    iconColor: "text-[#f7a400]",
  },
];

function mergeContent(content) {
  return {
    ...BANGALORE_LP_CONTENT,
    ...(content || {}),
    heroSlides:
      Array.isArray(content?.heroSlides) && content.heroSlides.length > 0
        ? content.heroSlides
        : BANGALORE_LP_CONTENT.heroSlides,
    hero: { ...BANGALORE_LP_CONTENT.hero, ...(content?.hero || {}) },
    trust: { ...BANGALORE_LP_CONTENT.trust, ...(content?.trust || {}) },
    laptopHelp: { ...BANGALORE_LP_CONTENT.laptopHelp, ...(content?.laptopHelp || {}) },
    howItWorks: { ...BANGALORE_LP_CONTENT.howItWorks, ...(content?.howItWorks || {}) },
    store: { ...BANGALORE_LP_CONTENT.store, ...(content?.store || {}) },
    priceGuarantee: { ...BANGALORE_LP_CONTENT.priceGuarantee, ...(content?.priceGuarantee || {}) },
    checklist: { ...BANGALORE_LP_CONTENT.checklist, ...(content?.checklist || {}) },
    localContext: { ...BANGALORE_LP_CONTENT.localContext, ...(content?.localContext || {}) },
    brands: { ...BANGALORE_LP_CONTENT.brands, ...(content?.brands || {}) },
  };
}

function HeadingUnderline({ className = "" }) {
  return <div className={`mx-auto mt-3 h-1 w-14 rounded-full bg-[#ffb300] ${className}`.trim()} />;
}

function TrustSection({ content }) {
  const trust = content.trust;
  return (
    <section id="trust" className="bg-slate-50 py-14 md:py-20">
      <div className="mx-auto max-w-[1200px] px-4">
        <div className="mx-auto max-w-[1100px] text-center">
          <h2 className="text-2xl font-bold text-slate-900 md:text-3xl">{trust.heading}</h2>
          <HeadingUnderline />
          <p className="mx-auto mt-4 max-w-[1100px] text-center text-[16px] leading-[1.75] text-[#4b4b4b]">
            {trust.intro}
          </p>
          <p className="mx-auto mt-4 max-w-[1180px] text-center text-[15px] leading-[1.65] text-[#4b4b4b]">
            {trust.qualityText}
          </p>
          <p className="mx-auto mt-3 max-w-[1100px] text-center text-[16px] leading-[1.75] text-[#4b4b4b]">
            {trust.coverageText}
          </p>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-stretch">
          <div className="grid gap-4 sm:grid-cols-2">
            {(trust.uspItems || []).map((item, index) => {
              const iconStyle = TRUST_USP_ICON_STYLES[index] || TRUST_USP_ICON_STYLES[0];

              return (
                <article
                  key={item.title}
                  className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-5 text-center shadow-sm"
                >
                  <span
                    className={`flex h-[54px] w-[54px] items-center justify-center rounded-2xl ${iconStyle.iconBg}`}
                  >
                    <FaIcon
                      iconClassName={`${iconStyle.variant === "regular" ? "fa-regular" : "fa-solid"} ${iconStyle.icon}`}
                      className={`text-xl ${iconStyle.iconColor}`}
                      aria-hidden="true"
                    />
                  </span>
                  <h3 className="mt-3 text-base font-bold text-slate-900">{item.title}</h3>
                  <p className="mt-2 text-[13px] leading-[1.55] text-slate-500">{item.text}</p>
                </article>
              );
            })}
          </div>

          <a
            href={ISO_CERTIFICATE_URL}
            className="relative block min-h-[280px] overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#061221] to-[#0d2440] p-3 shadow-[0_18px_44px_rgba(15,23,42,0.18)]"
            aria-label="View LaptopEx ISO 9001:2015 certificate"
          >
            <div className="relative h-full min-h-[260px] w-full overflow-hidden rounded-xl">
              <Image
                src="/lp/second-hand-laptop-bangalore/iso-certified-badge.webp"
                alt="LaptopEx ISO 9001:2015 certified quality assurance badge"
                fill
                loading="lazy"
                sizes="(max-width: 1024px) 90vw, 500px"
                className="object-cover object-center"
              />
            </div>
            <p className="mt-3 text-center text-sm font-bold text-emerald-300">
              {trust.certificationText}
            </p>
          </a>
        </div>
      </div>
    </section>
  );
}

function HowItWorksSection({ content }) {
  const how = content.howItWorks;
  return (
    <section id="how-it-works" className="bg-white px-4 py-14 md:py-20">
      <div className="mx-auto max-w-[1240px] rounded-[28px] border border-[#d4a129]/35 bg-gradient-to-br from-[#061221] to-[#0d2440] p-6 shadow-[0_24px_60px_rgba(6,12,22,0.35)] md:p-12">
        <div className="mb-10 text-center">
          <div className="flex items-center justify-center gap-4">
            <span className="hidden h-px flex-1 max-w-[120px] bg-gradient-to-r from-transparent to-[#d4a129]/70 sm:block" />
            <span className="text-lg text-[#d4a129]">&#10022;</span>
            <h2 className="text-2xl font-extrabold text-white md:text-4xl">{how.heading}</h2>
            <span className="text-lg text-[#d4a129]">&#10022;</span>
            <span className="hidden h-px flex-1 max-w-[120px] bg-gradient-to-l from-transparent to-[#d4a129]/70 sm:block" />
          </div>
          <HeadingUnderline className="bg-[#d4a129]" />
          <p className="mt-2.5 text-sm text-white/55">{how.subtitle}</p>
        </div>

        <div className="grid gap-4 lg:grid-cols-4">
          {(how.steps || []).map((step, index) => (
            <div key={step.title} className="contents">
              <article className="relative rounded-2xl border border-[#d4a129]/30 bg-white/[0.025] p-6 pb-7 text-center shadow-[inset_0_0_24px_rgba(255,255,255,0.015)]">
                {index < (how.steps || []).length - 1 ? (
                  <span className="pointer-events-none absolute right-[-18px] top-12 hidden text-sm text-white/90 [text-shadow:0_0_12px_rgba(255,255,255,0.45)] lg:block">
                    &#183;&#183;&#183;&#9654;
                  </span>
                ) : null}
                <div className="relative mx-auto mb-4 h-24 w-28">
                  <Image
                    src={step.icon}
                    alt={step.title}
                    fill
                    sizes="112px"
                    loading="lazy"
                    className="object-contain drop-shadow-[0_12px_14px_rgba(0,0,0,0.28)]"
                  />
                </div>
                <h3 className="mb-2 text-base font-bold leading-snug text-white">{step.title}</h3>
                <p className="text-[13px] leading-[1.6] text-white/60">{step.text}</p>
              </article>
              {index < (how.steps || []).length - 1 ? (
                <div className="flex justify-center text-2xl font-bold leading-none text-[#d4a129] lg:hidden" aria-hidden="true">
                  &#8595;
                </div>
              ) : null}
            </div>
          ))}
        </div>

        <div className="mt-8 grid gap-6 rounded-2xl border border-[#d4a129]/25 bg-[#d4a129]/[0.04] p-6 sm:grid-cols-[1fr_1px_1fr] sm:items-center md:p-8">
          <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
            <div className="relative h-[92px] w-[92px] flex-none drop-shadow-[0_16px_18px_rgba(0,0,0,0.42)] md:h-[100px] md:w-[100px]">
              <Image
                src="/lp/second-hand-laptop-bangalore/icon-warranty-badge.webp"
                alt="3 year on-site warranty badge"
                fill
                sizes="100px"
                loading="lazy"
                className="object-contain"
              />
            </div>
            <div>
              <h3 className="whitespace-nowrap text-xl font-extrabold text-white md:text-2xl">
                <span className="text-[#f1b72f]">{how.warrantyTitlePrefix}</span>{" "}
                {how.warrantyTitleRest}
              </h3>
              <p className="mt-1.5 text-sm font-medium text-[#dbe7f4]">{how.warrantyText}</p>
            </div>
          </div>

          <span className="hidden h-[106px] w-px bg-gradient-to-b from-transparent via-[#d4a129]/80 to-transparent sm:block" aria-hidden="true" />

          <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
            <div className="relative h-[104px] w-[142px] flex-none rounded-lg drop-shadow-[0_16px_18px_rgba(0,0,0,0.34)] md:h-[116px] md:w-[156px]">
              <Image
                src="/lp/second-hand-laptop-bangalore/icon-india-map.webp"
                alt="All over India service center coverage"
                fill
                sizes="140px"
                loading="lazy"
                className="object-contain object-center"
              />
            </div>
            <div>
              <h3 className="text-xl font-extrabold text-white md:text-2xl">
                <span className="text-[#f1b72f]">{how.serviceTitlePrefix}</span>{" "}
                {how.serviceTitleRest}
              </h3>
              <p className="mt-1.5 text-sm font-medium text-[#dbe7f4]">{how.serviceText}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function StoreSection({ content }) {
  const store = content.store;
  return (
    <section id="visit-delivery" className="scroll-mt-24 bg-white px-4 py-12 md:py-16">
      <div className="mx-auto max-w-[1240px]">
        <div className="mx-auto mb-8 max-w-[890px] text-center">
          <p className="mb-3 text-xs font-extrabold uppercase tracking-[2.2px] text-[#22b34e]">
            {store.eyebrow}
          </p>
          <h2 className="text-2xl font-bold text-[#111827] md:text-[30px]">{store.heading}</h2>
          <HeadingUnderline />
          <p className="mx-auto mt-4 max-w-[780px] text-base leading-[1.65] text-[#4b5563]">
            {store.intro}
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(320px,2fr)_minmax(0,3fr)]">
          <article className="flex flex-col justify-center rounded-lg bg-[#f4f5f7] p-7">
            <h2 className="text-lg font-extrabold text-[#111827]">{store.officeHeading}</h2>
            <div className="mt-5 grid gap-4">
              <div className="grid grid-cols-[22px_1fr] items-start gap-3.5 text-[15px] leading-[1.55] text-[#4b5563]">
                <FaIcon iconClassName="fa-solid fa-location-dot" className="mt-0.5 text-[#2dbb4f]" aria-hidden="true" />
                <span>
                  {(store.addressLines || []).map((line) => (
                    <span key={line} className="block">
                      {line}
                    </span>
                  ))}
                </span>
              </div>
              <div className="grid grid-cols-[22px_1fr] items-start gap-3.5 text-[15px] leading-[1.55] text-[#4b5563]">
                <FaIcon iconClassName="fa-solid fa-phone" className="mt-0.5 text-[#2dbb4f]" aria-hidden="true" />
                <a href={store.phoneHref}>{store.phone}</a>
              </div>
              <div className="grid grid-cols-[22px_1fr] items-start gap-3.5 text-[15px] leading-[1.55] text-[#4b5563]">
                <FaIcon iconClassName="fa-solid fa-clock" className="mt-0.5 text-[#2dbb4f]" aria-hidden="true" />
                <span>{store.hours}</span>
              </div>
            </div>
            <a
              href={store.directionsHref}
              target="_blank"
              rel="noopener"
              className="mt-7 inline-flex h-[50px] items-center justify-center gap-2.5 rounded bg-[#2dbb4f] text-[16px] font-bold text-white transition hover:bg-[#229b40]"
            >
              <FaIcon iconClassName="fa-brands fa-whatsapp" aria-hidden="true" />
              {store.directionsLabel}
            </a>
          </article>

          <div className="relative h-[280px] overflow-hidden rounded-lg border border-[#d9e2ef] bg-[#eef5ff] sm:h-[390px]">
            <a
              href={store.mapHref}
              target="_blank"
              rel="noopener"
              className="absolute left-3 top-3 z-10 inline-flex items-center gap-1.5 rounded bg-white px-3 py-2 text-[14px] font-extrabold text-[#2563eb] shadow-[0_6px_18px_rgba(17,24,39,0.12)]"
            >
              {store.mapLabel}
              <FaIcon iconClassName="fa-solid fa-arrow-up-right-from-square" className="text-[12px]" aria-hidden="true" />
            </a>
            <div className="absolute inset-x-3 bottom-3 z-10 rounded-md bg-white/95 px-3 py-2.5 text-[13px] font-extrabold leading-[1.45] text-[#111827] shadow-[0_8px_22px_rgba(17,24,39,0.14)]">
              {store.mapOverlayTitle}{" "}
              <span className="block font-medium text-[#4b5563]">{store.mapOverlayAddress}</span>
            </div>
            <iframe
              title="LaptopEx Bangalore office map"
              loading="eager"
              referrerPolicy="no-referrer-when-downgrade"
              src={store.mapEmbedUrl}
              className="h-full w-full border-0"
            />
          </div>
        </div>

        <article className="mt-5 rounded-lg border border-[#d9e2ef] bg-white p-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex h-[25px] items-center rounded-[3px] bg-[#22b34e] px-3.5 text-[11px] font-extrabold uppercase tracking-wide text-white">
              {store.sameDayLabel}
            </span>
            <h3 className="text-base font-extrabold text-[#111827]">{store.sameDayHeading}</h3>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2.5">
            {(store.sameDayAreas || []).map((area) => (
              <span
                key={area}
                className="inline-flex h-8 items-center rounded-full border border-[#bbdec9] bg-[#eefaf2] px-3.5 text-sm font-bold text-[#12843a]"
              >
                {area}
              </span>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <span className="inline-flex h-[25px] items-center rounded-[3px] bg-[#111427] px-3.5 text-[11px] font-extrabold uppercase tracking-wide text-white">
              {store.nextDayLabel}
            </span>
            <h3 className="text-base font-extrabold text-[#111827]">{store.nextDayHeading}</h3>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2.5">
            {(store.nextDayAreas || []).map((area) => (
              <span
                key={area}
                className="inline-flex h-8 items-center rounded-full border border-[#d7dee9] bg-[#f5f7fb] px-3.5 text-sm font-bold text-[#4b5563]"
              >
                {area}
              </span>
            ))}
          </div>
          <p className="mt-3.5 text-[13px] italic text-[#8b95a5]">{store.timingNote}</p>
        </article>
      </div>
    </section>
  );
}

function PriceGuaranteeSection({ content }) {
  const price = content.priceGuarantee;
  return (
    <section id="lowest-price-guarantee" className="bg-[#f3f3f3] px-4 py-12">
      <div className="mx-auto grid max-w-[1200px] items-center gap-6 rounded-2xl border border-[#d6c07a] bg-[#ead585] p-8 shadow-[0_10px_30px_rgba(0,0,0,0.06)] md:grid-cols-[minmax(0,1fr)_320px] md:p-12">
        <div className="text-center md:text-left">
          <h2 className="text-2xl font-extrabold text-black md:text-[28px]">{price.heading}</h2>
          <div className="mx-auto mt-3 h-1 w-14 rounded-full bg-[#111827] md:mx-0" />
          <p className="mt-3 max-w-[560px] text-[15px] leading-[1.65] text-[#333] md:mx-0">
            {price.text}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3.5 md:justify-start">
            <a
              href={price.chatHref}
              target="_blank"
              rel="noopener"
              className="inline-flex h-[42px] items-center justify-center gap-2 rounded-md bg-[#008a44] px-6 text-[15px] font-bold text-white transition hover:brightness-105"
            >
              <FaIcon iconClassName="fa-brands fa-whatsapp" aria-hidden="true" />
              {price.chatLabel}
            </a>
            <a
              href={price.enquireHref}
              className="inline-flex h-[42px] items-center justify-center rounded-md bg-[#333] px-6 text-[15px] font-bold text-white transition hover:brightness-110"
            >
              {price.enquireLabel}
            </a>
          </div>
        </div>
        <div className="relative mx-auto h-[190px] w-[190px] md:h-[240px] md:w-[240px]">
          <Image
            src="/images/home/lowest-price-transparant.webp"
            alt="Lowest price guarantee for refurbished laptops"
            fill
            loading="lazy"
            sizes="240px"
            className="object-contain"
          />
        </div>
      </div>
    </section>
  );
}

function ChecklistSection({ content }) {
  const checklist = content.checklist;
  return (
    <section id="buyer-checklist" className="bg-gradient-to-b from-[#f8fbff] to-[#eef5ff] px-4 py-12 md:py-16">
      <div className="mx-auto max-w-[1180px] text-center">
        <p className="mb-2 text-xs font-extrabold uppercase tracking-[1.5px] text-[#23b24a]">
          {checklist.eyebrow}
        </p>
        <h2 className="text-2xl font-extrabold text-[#111827] md:text-[30px]">{checklist.heading}</h2>
        <HeadingUnderline />
        <p className="mx-auto mt-3.5 max-w-[720px] text-[15px] leading-[1.7] text-[#4b5563]">
          {checklist.intro}
        </p>
        <div className="mt-8 grid gap-4 text-left sm:grid-cols-2 lg:grid-cols-5">
          {(checklist.items || []).map((item) => (
            <article
              key={item.title}
              className="rounded-lg border border-[#c8d8ee] bg-white/70 p-5 shadow-[0_14px_30px_rgba(17,24,39,0.04)]"
            >
              <div className="mx-auto mb-5 flex h-[50px] w-[50px] items-center justify-center rounded-full bg-[#f7a400]/10 text-[#f7a400] shadow-[0_10px_18px_rgba(247,164,0,0.18)]">
                <FaIcon iconClassName={`fa-solid ${item.icon}`} className="text-lg" aria-hidden="true" />
              </div>
              <h3 className="mb-2 text-base font-extrabold leading-snug text-[#111827]">{item.title}</h3>
              <p className="text-sm leading-[1.65] text-[#4b5563]">{item.text}</p>
            </article>
          ))}
        </div>
        <p className="mx-auto mt-6 max-w-[760px] text-[15px] leading-[1.7] text-[#4b5563]">
          {checklist.closing}
        </p>
      </div>
    </section>
  );
}

function LocalContextSection({ content }) {
  const local = content.localContext;
  return (
    <section id="bangalore-professionals" className="bg-white px-4 py-14 md:py-18">
      <div className="mx-auto max-w-[1180px]">
        <div className="mb-7 text-center">
          <p className="mb-3.5 text-xs font-extrabold uppercase tracking-[2.2px] text-[#22b34e]">
            {local.eyebrow}
          </p>
          <h2 className="text-2xl font-bold text-[#070d25] md:text-[30px]">{local.heading}</h2>
          <HeadingUnderline />
          <p className="mx-auto mt-4 max-w-[920px] text-base leading-[1.7] text-[#4b5563]">
            {local.intro}
          </p>
        </div>
        <p className="mx-auto max-w-[1040px] text-center text-base leading-[1.72] text-[#2f3744]">
          {local.paragraphOne}
        </p>
        <p className="mx-auto mt-4 max-w-[1040px] text-center text-base leading-[1.72] text-[#2f3744]">
          {local.paragraphTwo}
        </p>
        <div className="mt-9 grid grid-cols-2 gap-y-7 border-t border-[#d8dde6] pt-7 sm:grid-cols-4 sm:gap-x-6">
          {(local.stats || []).map((stat) => (
            <div key={stat.title} className="text-center">
              <div className="mx-auto mb-3.5 h-12 w-12" style={{ color: stat.color }}>
                <FaIcon iconClassName={`fa-solid ${stat.icon}`} className="text-3xl" aria-hidden="true" />
              </div>
              <h3 className="text-[15px] font-extrabold leading-tight text-[#4b5563]">{stat.title}</h3>
            </div>
          ))}
        </div>
      </div>
      <div className="mx-auto mt-14 max-w-[1180px] space-y-4 md:mt-18">
        <h2 className="text-center text-2xl font-bold text-[#070d25] md:text-[30px]">
          {local.refurbishedHeading}
        </h2>
        <HeadingUnderline />
        <p className="text-base leading-[1.7] text-[#2f3744]">{local.refurbishedParagraphOne}</p>
        <p className="text-base leading-[1.7] text-[#2f3744]">{local.refurbishedParagraphTwo}</p>
      </div>
    </section>
  );
}

function BrandsSection({ content }) {
  const brands = content.brands;
  return (
    <section id="refurbished-laptop-brands" className="bg-white px-4 py-14 md:py-18">
      <div className="mx-auto max-w-[1180px]">
        <div className="mb-8 text-center">
          <p className="mb-3.5 text-xs font-extrabold uppercase tracking-[2.2px] text-[#22b34e]">
            {brands.eyebrow}
          </p>
          <h2 className="text-2xl font-bold text-[#070d25] md:text-[30px]">{brands.heading}</h2>
          <HeadingUnderline />
          <p className="mx-auto mt-4 max-w-[880px] text-base leading-[1.7] text-[#4b5563]">
            {brands.intro}
          </p>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {(brands.rows || []).map((brand) => (
            <article key={brand.key || brand.title} className="rounded-lg border border-[#d8dde6] bg-white p-6">
              <div className="flex items-start gap-4">
                <span
                  className={`flex h-[78px] w-[78px] flex-none items-center justify-center rounded-lg font-extrabold uppercase text-white ${brand.logoClassName}`}
                >
                  {brand.logoLabel}
                </span>
                <h3 className="pt-2 text-xl font-extrabold leading-tight text-[#070d25]">{brand.title}</h3>
              </div>
              <p className="mt-5 text-[15px] leading-[1.72] text-[#4b5563]">{brand.text}</p>
              <a href={brand.href} className="mt-3.5 inline-block text-[15px] font-extrabold text-[#20a943] hover:underline">
                {brand.linkLabel} &rarr;
              </a>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function FaqSection({ content, faqs }) {
  const faqItems = Array.isArray(faqs) && faqs.length > 0 ? faqs : BANGALORE_LP_FAQS;
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqItems.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };

  return (
    <section id="faq" className="bg-[#f3f5f8] px-4 py-14 md:py-20">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <div className="mx-auto max-w-[960px]">
        <div className="mb-8 text-center">
          <p className="mb-3.5 text-xs font-extrabold uppercase tracking-[2.2px] text-[#22b34e]">
            {content.faqEyebrow}
          </p>
          <h2 className="text-2xl font-bold text-[#070d25] md:text-[30px]">{content.faqHeading}</h2>
          <HeadingUnderline />
        </div>
        <div className="grid gap-3.5">
          {faqItems.map((item) => (
            <details key={item.question} className="group overflow-hidden rounded-lg border border-[#d8dde6] bg-white">
              <summary className="flex min-h-[64px] cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-[17px] font-bold text-[#070d25] md:px-7">
                {item.question}
                <span className="flex-none text-2xl font-normal leading-none text-[#22b34e] group-open:hidden">
                  +
                </span>
                <span className="hidden flex-none text-2xl font-normal leading-none text-[#22b34e] group-open:inline">
                  &minus;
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

export default async function CityBangaloreLandingTemplate({ cityPage }) {
  const content = mergeContent(cityPage?.content || {});
  const datasets = { ...BANGALORE_LP_DATASETS, ...(cityPage?.datasets || {}) };
  const inlineEdit = {
    enabled: ENABLE_PUBLIC_INLINE_EDIT && Boolean(cityPage?.id || cityPage?._id),
    cityPageId: cityPage?.id || cityPage?._id || "",
  };
  const { trendingSlug } = await resolveCityTemplateRuntimeData({
    datasets,
    includePremiumDataSets: false,
  });
  const premiumSlug = datasets.premiumThreeYear || BANGALORE_LP_DATASETS.premiumThreeYear;
  const hero = content.hero;

  return (
    <main className="bg-white pb-16">
      <section
        className="relative flex min-h-[620px] items-center overflow-hidden bg-[#0a0f19] px-4 pb-8 pt-[82px] md:py-[56px] lg:py-[64px]"
        style={{
          backgroundImage:
            "linear-gradient(90deg, rgba(8,15,25,0.76) 0%, rgba(12,22,35,0.48) 48%, rgba(8,15,25,0.72) 100%), linear-gradient(180deg, rgba(6,12,22,0.16) 0%, rgba(6,12,22,0.42) 100%), url(/lp/second-hand-laptop-bangalore/hero-bangalore-skyline.webp)",
          backgroundSize: "cover",
          backgroundPosition: "center bottom",
          backgroundRepeat: "no-repeat",
        }}
      >
        <div className="pointer-events-none absolute -right-20 -top-36 h-[560px] w-[560px] rounded-full bg-[radial-gradient(circle,rgba(45,138,62,0.13)_0%,transparent_65%)]" />
        <div className="pointer-events-none absolute -left-0 -bottom-24 h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,rgba(212,161,41,0.08)_0%,transparent_65%)]" />
        <div className="relative z-10 mx-auto flex w-full max-w-[1240px] flex-col items-start gap-6 md:flex-row md:flex-wrap md:gap-8 lg:gap-11">
          <div className="order-2 min-w-0 flex-1 md:order-1 md:min-w-[300px]">
            <h1 className="max-w-[720px] text-[26px] font-extrabold leading-[32px] text-white [text-shadow:0_3px_18px_rgba(0,0,0,0.72)] md:text-[42px] md:leading-[44px] lg:text-[46px] lg:leading-[48px]">
              {hero.titleLine1}
              <br />
              <span className="text-[#d4a129]">{hero.titleLine2}</span>
              <span className="mt-1.5 block text-[18px] font-bold leading-[25px] text-white/90 md:text-[26px] md:leading-[32px]">
                {hero.warrantyLine}
              </span>
            </h1>
            <p className="mt-4 max-w-[680px] text-[15px] font-bold leading-[1.55] text-white [text-shadow:0_2px_14px_rgba(0,0,0,0.68)] md:text-lg">
              {hero.subtitle}
            </p>
            <p className="mt-3 max-w-[680px] text-sm font-medium leading-[1.65] text-white/90 [text-shadow:0_2px_12px_rgba(0,0,0,0.72)] md:text-[15px]">
              {hero.description}
            </p>
            <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-[#d4a129]/35 bg-[#d4a129]/[0.13] px-4 py-2 text-xs font-bold text-[#f2c84a]">
              <span aria-hidden="true">&#9733;</span>
              {hero.ratingText}
            </div>
            <div className="mt-7 grid grid-cols-2 items-center gap-2.5 sm:flex sm:flex-wrap sm:gap-3.5">
              <a href={hero.whatsappHref} className="inline-flex h-11 items-center justify-center gap-2 rounded-[8px] bg-[#25d366] px-3 text-[13px] font-bold text-white shadow-[0_6px_20px_rgba(37,211,102,0.35)] transition hover:brightness-105 sm:h-14 sm:gap-2.5 sm:rounded-[10px] sm:px-6 sm:text-base">
                <FaIcon iconClassName="fa-brands fa-whatsapp" className="text-lg" aria-hidden="true" />
                {hero.whatsappLabel}
              </a>
              <a href="#" data-laptopex-enquiry-trigger="1" className="inline-flex h-11 items-center justify-center rounded-[8px] border-2 border-white/35 bg-white/[0.07] px-3 text-[13px] font-semibold text-white transition hover:bg-white/[0.14] sm:h-14 sm:rounded-[10px] sm:px-6 sm:text-base">
                {hero.quoteLabel}
              </a>
            </div>
            <p className="mt-3 text-xs text-white/50">
              {hero.phoneLinePrefix}{" "}
              <a href={hero.phoneHref} className="font-semibold text-white/80 underline">
                {hero.phoneDisplay}
              </a>
            </p>
          </div>
          <div className="order-1 flex w-full min-w-0 flex-none justify-center md:order-2 md:min-w-[300px] md:flex-[0_0_560px] lg:justify-end">
            <BangaloreHeroSlider slides={content.heroSlides} />
          </div>
        </div>
      </section>

      <TrustSection content={content} />

      <div className="mt-14 md:mt-20">
        <ProductDataSetGridSection
          dataSetSlug={trendingSlug}
          title={content.trendingHeading}
          description={content.trendingDescription}
          limit={content.trendingLimit || 8}
          inlineEdit={inlineEdit}
          titleInline={{ scope: "content", path: "trendingHeading", modalTitle: "Edit Top Trending section heading" }}
          descriptionInline={{ scope: "content", path: "trendingDescription", modalTitle: "Edit Top Trending section description", modalRows: 6 }}
          dataSetInline={{ scope: "datasets", path: "trending", modalTitle: "Edit Top Trending product data set slug" }}
          limitInline={{ scope: "content", path: "trendingLimit", modalTitle: "Select Top Trending product limit" }}
        />
        <div className="mx-auto max-w-[1100px] px-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center shadow-sm">
            <h3 className="text-xl font-extrabold text-slate-900">{content.laptopHelp.heading}</h3>
            <p className="mx-auto mt-3 max-w-[860px] text-[15px] leading-[1.7] text-slate-600">
              {content.laptopHelp.text}
            </p>
          </div>
        </div>
      </div>

      <HowItWorksSection content={content} />

      <div className="mt-2 md:mt-4">
        <ProductDataSetGridSection
          dataSetSlug={premiumSlug}
          title={content.premiumThreeYearHeading}
          description={content.premiumThreeYearDescription}
          limit={content.premiumThreeYearLimit || 8}
          inlineEdit={inlineEdit}
          titleInline={{ scope: "content", path: "premiumThreeYearHeading", modalTitle: "Edit Premium section heading" }}
          descriptionInline={{ scope: "content", path: "premiumThreeYearDescription", modalTitle: "Edit Premium section description", modalRows: 5 }}
          dataSetInline={{ scope: "datasets", path: "premiumThreeYear", modalTitle: "Edit Premium product data set slug" }}
          limitInline={{ scope: "content", path: "premiumThreeYearLimit", modalTitle: "Select Premium product limit" }}
        />
        <div className="mx-auto grid max-w-[1100px] gap-4 px-4 sm:grid-cols-3">
          {(content.offerCards || []).map((card) => (
            <article key={card.title} className="rounded-xl border border-slate-200 bg-white p-5 text-center shadow-sm">
              <h3 className="text-lg font-extrabold text-slate-900">{card.title}</h3>
              <p className="mt-2 text-sm leading-[1.65] text-slate-600">{card.text}</p>
            </article>
          ))}
        </div>
      </div>

      <StoreSection content={content} />
      <BangaloreHappyCustomersSection priorityCity={cityPage?.happyCustomersPriorityCity || ""} />
      <PriceGuaranteeSection content={content} />
      <ChecklistSection content={content} />
      <LocalContextSection content={content} />
      <BrandsSection content={content} />
      <FaqSection content={content} faqs={cityPage?.faq} />
    </main>
  );
}
