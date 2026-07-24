import Image from "next/image";
import ProductDataSetGridSection from "@/components/public/home/ProductDataSetGridSection";
import FaIcon from "@/components/shared/FaIcon";
import BangaloreHeroSlider from "@/components/public/lp/BangaloreHeroSlider";
import BangaloreHappyCustomersSection from "@/components/public/lp/BangaloreHappyCustomersSection";
import HeroInlineLeadForm from "@/components/public/lp/HeroInlineLeadForm";
import LpTrustStrip from "@/components/public/lp/LpTrustStrip";
import LpStickyCtaBar from "@/components/public/lp/LpStickyCtaBar";
import NcrDeliveryNote from "@/components/public/lp/NcrDeliveryNote";
import DelhiNcrSchema from "@/components/public/lp/DelhiNcrSchema";
import { resolveCityTemplateRuntimeData } from "@/components/public/city/templateRuntime";

function HeadingUnderline() {
  return <div className="mx-auto mt-3 h-1 w-14 rounded-full bg-[#ff8a00]" />;
}

/* ------------------------------- S1 · HERO ------------------------------- */
function Hero({ content }) {
  const hero = content.hero;
  return (
    <section
      className="relative overflow-hidden bg-[#0a0f19] px-4 pb-10 pt-[84px] md:pb-14 md:pt-[104px]"
      style={{
        backgroundImage:
          "radial-gradient(1200px 500px at 80% -10%, rgba(255,138,0,0.10), transparent 60%), radial-gradient(900px 500px at 0% 110%, rgba(37,211,102,0.08), transparent 60%)",
      }}
    >
      <div className="mx-auto grid w-full max-w-[1200px] gap-6 lg:grid-cols-[1.05fr_0.95fr] lg:grid-rows-[auto_auto_auto] lg:gap-x-10">
        {/* Text + badges */}
        <div className="lg:col-start-1 lg:row-start-1">
          <h1 className="text-[27px] font-extrabold leading-[1.15] text-white [text-shadow:0_3px_18px_rgba(0,0,0,0.6)] md:text-[40px] lg:text-[50px] lg:leading-[1.08]">
            {hero.titleLine1} <span className="text-[#f2c84a]">{hero.cityLabel}</span>
          </h1>
          <p className="mt-2 text-[17px] font-bold text-white/90 md:text-[22px]">
            {hero.warrantyLine}
          </p>

          <ul className="mt-5 flex flex-wrap gap-2 sm:gap-2.5">
            {hero.badges.map((badge) => (
              <li
                key={badge}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#ff8a00]/45 bg-[#101c2e] px-3 py-1.5 text-[12px] font-bold text-white shadow-sm sm:text-[13px]"
              >
                <FaIcon
                  iconClassName="fa-solid fa-circle-check"
                  className="text-[#ff8a00]"
                  aria-hidden="true"
                />
                {badge}
              </li>
            ))}
          </ul>

          <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#f2c84a]/30 bg-[#f2c84a]/[0.12] px-3.5 py-1.5 text-xs font-bold text-[#f2c84a]">
            <span aria-hidden="true">★</span>
            {hero.ratingText}
          </p>
        </div>

        {/* Form card (right on desktop, high on mobile) */}
        <div className="rounded-2xl border border-white/10 bg-white p-5 shadow-[0_24px_60px_rgba(0,0,0,0.35)] md:p-6 lg:col-start-2 lg:row-start-1 lg:row-span-3 lg:self-start">
          <h2 className="text-[19px] font-extrabold text-slate-900 md:text-xl">
            {hero.formHeading}
          </h2>
          <p className="mt-1 text-[13px] text-slate-500">{hero.formSubheading}</p>
          <HeroInlineLeadForm source={content.leadFormSource} tone="light" className="mt-4" />
        </div>

        {/* Product cutout */}
        <div className="lg:col-start-1 lg:row-start-2">
          <div className="mx-auto w-full max-w-[420px] lg:mx-0">
            <BangaloreHeroSlider slides={hero.slides} />
          </div>
        </div>

        {/* Secondary WhatsApp CTA + phone */}
        <div className="lg:col-start-1 lg:row-start-3">
          <a
            href={hero.whatsappHref}
            data-laptopex-whatsapp-link="1"
            target="_blank"
            rel="noopener"
            className="inline-flex h-14 w-full items-center justify-center gap-2.5 rounded-lg bg-[#19d466] px-6 text-[16px] font-bold text-white shadow-[0_8px_24px_rgba(25,212,102,0.32)] transition hover:brightness-105 sm:w-auto"
          >
            <FaIcon iconClassName="fa-brands fa-whatsapp" className="text-lg" aria-hidden="true" />
            {hero.whatsappLabel}
          </a>
          <p className="mt-3 text-[13px] text-white/55">
            {hero.phoneLinePrefix}{" "}
            <a href={content.phone.telHref} className="font-semibold text-white/85 underline">
              {content.phone.display}
            </a>
          </p>
        </div>
      </div>
    </section>
  );
}

/* --------------------------- S3 · USP CARDS ------------------------------ */
function UspCards({ content }) {
  const usp = content.usp;
  return (
    <section className="bg-slate-50 px-4 py-12 md:py-16">
      <div className="mx-auto max-w-[1200px]">
        <div className="mx-auto max-w-[820px] text-center">
          <p className="mb-3 text-xs font-extrabold uppercase tracking-[2.2px] text-[#22b34e]">
            {usp.eyebrow}
          </p>
          <h2 className="text-2xl font-bold text-slate-900 md:text-[30px]">{usp.heading}</h2>
          <HeadingUnderline />
          <p className="mx-auto mt-4 text-[15px] leading-[1.7] text-slate-600">{usp.intro}</p>
        </div>

        <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {usp.cards.map((card) => (
            <a
              key={card.title}
              href={card.href}
              className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-[#ff8a00]/50 hover:shadow-md"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#ff8a00]/10 text-[#ff8a00]">
                <FaIcon iconClassName={`fa-solid ${card.icon}`} className="text-xl" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-base font-extrabold text-slate-900">{card.title}</h3>
              <p className="mt-2 flex-1 text-[13.5px] leading-[1.6] text-slate-600">{card.text}</p>
              <span className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-extrabold text-[#20a943]">
                {card.linkLabel}
                <FaIcon
                  iconClassName="fa-solid fa-arrow-right"
                  className="text-[11px] transition group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

/* --------------------------- S5 · HOW IT WORKS --------------------------- */
function HowItWorks({ content }) {
  const how = content.howItWorks;
  return (
    <section className="bg-white px-4 py-12 md:py-16">
      <div className="mx-auto max-w-[1240px] rounded-[28px] border border-[#d4a129]/35 bg-gradient-to-br from-[#061221] to-[#0d2440] p-6 shadow-[0_24px_60px_rgba(6,12,22,0.35)] md:p-12">
        <div className="mb-9 text-center">
          <h2 className="text-2xl font-extrabold text-white md:text-4xl">{how.heading}</h2>
          <div className="mx-auto mt-3 h-1 w-14 rounded-full bg-[#d4a129]" />
          <p className="mt-2.5 text-sm text-white/55">{how.subtitle}</p>
        </div>

        <div className="grid gap-4 lg:grid-cols-4">
          {how.steps.map((step, index) => (
            <div key={step.title} className="contents">
              <article className="relative rounded-2xl border border-[#d4a129]/30 bg-white/[0.025] p-6 pb-7 text-center">
                <div className="relative mx-auto mb-4 h-24 w-28">
                  <Image
                    src={step.icon}
                    alt={step.title}
                    fill
                    sizes="112px"
                    loading="lazy"
                    className="object-contain"
                  />
                </div>
                <h3 className="mb-2 text-base font-bold leading-snug text-white">{step.title}</h3>
                <p className="text-[13px] leading-[1.6] text-white/60">{step.text}</p>
              </article>
              {index < how.steps.length - 1 ? (
                <div className="flex justify-center text-2xl font-bold leading-none text-[#d4a129] lg:hidden" aria-hidden="true">
                  &#8595;
                </div>
              ) : null}
            </div>
          ))}
        </div>

        <div className="mt-6 grid gap-5 rounded-2xl border border-[#d4a129]/25 bg-[#d4a129]/[0.04] p-5 sm:grid-cols-[1fr_1px_1fr] sm:items-center md:p-7">
          <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
            <div className="relative h-[92px] w-[92px] flex-none md:h-[100px] md:w-[100px]">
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
              <h3 className="text-xl font-extrabold text-white md:text-2xl">
                <span className="text-[#f1b72f]">{how.warrantyTitlePrefix}</span>{" "}
                {how.warrantyTitleRest}
              </h3>
              <p className="mt-1.5 text-sm font-medium text-[#dbe7f4]">{how.warrantyText}</p>
            </div>
          </div>
          <span className="hidden h-[106px] w-px bg-gradient-to-b from-transparent via-[#d4a129]/80 to-transparent sm:block" aria-hidden="true" />
          <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
            <div className="relative h-[104px] w-[142px] flex-none md:h-[116px] md:w-[156px]">
              <Image
                src="/lp/second-hand-laptop-bangalore/icon-india-map.webp"
                alt="All over India service center coverage"
                fill
                sizes="140px"
                loading="lazy"
                className="object-contain"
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

/* ---------------------------- S6 · MID CTA ------------------------------- */
function MidCta({ content }) {
  const cta = content.midCta;
  return (
    <section className="bg-[#0a0f19] px-4 py-12 md:py-16">
      <div className="mx-auto grid max-w-[1100px] items-center gap-8 rounded-3xl border border-white/10 bg-gradient-to-br from-[#0e1a2b] to-[#12243a] p-6 md:grid-cols-2 md:p-10">
        <div>
          <h2 className="text-2xl font-extrabold text-white md:text-[30px]">{cta.heading}</h2>
          <div className="mt-3 h-1 w-14 rounded-full bg-[#ff8a00]" />
          <p className="mt-4 text-[15px] leading-[1.7] text-white/70">{cta.text}</p>
          <ul className="mt-5 space-y-2 text-[14px] text-white/80">
            {["Free doorstep demo", "Pay only after you check it", "3-year on-site warranty"].map(
              (line) => (
                <li key={line} className="flex items-center gap-2.5">
                  <FaIcon
                    iconClassName="fa-solid fa-circle-check"
                    className="text-[#19d466]"
                    aria-hidden="true"
                  />
                  {line}
                </li>
              ),
            )}
          </ul>
        </div>
        <div className="rounded-2xl bg-white p-5 shadow-[0_24px_60px_rgba(0,0,0,0.35)] md:p-6">
          <HeroInlineLeadForm
            source={content.leadFormSource}
            tone="light"
            submitLabel="Get a Free Callback"
          />
        </div>
      </div>
    </section>
  );
}

/* --------------------------- S7 · DELIVERY ------------------------------- */
function AreaChips({ areas }) {
  return (
    <div className="mt-4 flex flex-wrap gap-2.5">
      {areas.map((area) => (
        <span
          key={area}
          className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-sm font-semibold text-slate-700"
        >
          {area}
        </span>
      ))}
    </div>
  );
}

function DeliverySection({ content }) {
  const store = content.store;
  return (
    <section id="visit-delivery" className="scroll-mt-24 bg-white px-4 py-12 md:py-16">
      <div className="mx-auto max-w-[1240px]">
        <div className="mx-auto mb-8 max-w-[890px] text-center">
          <p className="mb-3 text-xs font-extrabold uppercase tracking-[2.2px] text-[#22b34e]">
            {store.eyebrow}
          </p>
          <h2 className="text-2xl font-bold text-slate-900 md:text-[30px]">{store.heading}</h2>
          <HeadingUnderline />
          <p className="mx-auto mt-4 max-w-[780px] text-base leading-[1.65] text-slate-600">
            {store.intro}
          </p>
        </div>

        {store.hasOffice ? (
          <>
            <div className="grid gap-5 lg:grid-cols-[minmax(320px,2fr)_minmax(0,3fr)]">
              <article className="flex flex-col justify-center rounded-2xl bg-slate-50 p-7">
                <h3 className="text-lg font-extrabold text-slate-900">{store.officeHeading}</h3>
                <div className="mt-5 grid gap-4 text-[15px] leading-[1.55] text-slate-600">
                  <div className="grid grid-cols-[22px_1fr] items-start gap-3.5">
                    <FaIcon iconClassName="fa-solid fa-location-dot" className="mt-0.5 text-[#2dbb4f]" aria-hidden="true" />
                    <span>
                      {store.addressLines.map((line) => (
                        <span key={line} className="block">
                          {line}
                        </span>
                      ))}
                    </span>
                  </div>
                  <div className="grid grid-cols-[22px_1fr] items-start gap-3.5">
                    <FaIcon iconClassName="fa-solid fa-phone" className="mt-0.5 text-[#2dbb4f]" aria-hidden="true" />
                    <a href={store.phoneHref}>{store.phone}</a>
                  </div>
                  <div className="grid grid-cols-[22px_1fr] items-start gap-3.5">
                    <FaIcon iconClassName="fa-solid fa-clock" className="mt-0.5 text-[#2dbb4f]" aria-hidden="true" />
                    <span>{store.hours}</span>
                  </div>
                </div>
                <a
                  href={store.directionsHref}
                  data-laptopex-whatsapp-link="1"
                  target="_blank"
                  rel="noopener"
                  className="mt-7 inline-flex h-[50px] items-center justify-center gap-2.5 rounded-lg bg-[#2dbb4f] text-[16px] font-bold text-white transition hover:bg-[#229b40]"
                >
                  <FaIcon iconClassName="fa-brands fa-whatsapp" aria-hidden="true" />
                  {store.directionsLabel}
                </a>
              </article>

              <div className="relative h-[300px] overflow-hidden rounded-2xl border border-slate-200 bg-[#eef5ff] sm:h-[400px]">
                <a
                  href={store.mapHref}
                  target="_blank"
                  rel="noopener"
                  className="absolute left-3 top-3 z-10 inline-flex items-center gap-1.5 rounded bg-white px-3 py-2 text-[14px] font-extrabold text-[#2563eb] shadow-[0_6px_18px_rgba(17,24,39,0.12)]"
                >
                  {store.mapLabel}
                  <FaIcon iconClassName="fa-solid fa-arrow-up-right-from-square" className="text-[12px]" aria-hidden="true" />
                </a>
                <div className="absolute inset-x-3 bottom-3 z-10 rounded-md bg-white/95 px-3 py-2.5 text-[13px] font-extrabold leading-[1.45] text-slate-900 shadow-[0_8px_22px_rgba(17,24,39,0.14)]">
                  {store.mapOverlayTitle}
                  <span className="block font-medium text-slate-600">{store.mapOverlayAddress}</span>
                </div>
                <iframe
                  title={`LaptopEx ${content.cityName} office map`}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  src={store.mapEmbedUrl}
                  className="h-full w-full border-0"
                />
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-6">
              <h3 className="text-base font-extrabold text-slate-900">{content.areasHeading}</h3>
              <AreaChips areas={content.localAreas} />
              <a
                href={store.whatsappCheckHref}
                data-laptopex-whatsapp-link="1"
                target="_blank"
                rel="noopener"
                className="mt-5 inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#19d466] px-5 text-[14px] font-bold text-white transition hover:brightness-105"
              >
                <FaIcon iconClassName="fa-brands fa-whatsapp" aria-hidden="true" />
                {store.whatsappCheckLabel}
              </a>
            </div>
          </>
        ) : (
          <NcrDeliveryNote
            store={store}
            localAreas={content.localAreas}
            cityName={content.cityName}
          />
        )}
      </div>
    </section>
  );
}

/* ------------------------- S9 · BUYER CHECKLIST -------------------------- */
function Checklist({ content }) {
  const checklist = content.checklist;
  return (
    <section className="bg-gradient-to-b from-[#f8fbff] to-[#eef5ff] px-4 py-12 md:py-16">
      <div className="mx-auto max-w-[1180px] text-center">
        <p className="mb-2 text-xs font-extrabold uppercase tracking-[1.5px] text-[#23b24a]">
          {checklist.eyebrow}
        </p>
        <h2 className="text-2xl font-extrabold text-slate-900 md:text-[30px]">{checklist.heading}</h2>
        <HeadingUnderline />
        <p className="mx-auto mt-3.5 max-w-[720px] text-[15px] leading-[1.7] text-slate-600">
          {checklist.intro}
        </p>
        <div className="mt-8 grid gap-4 text-left sm:grid-cols-2 lg:grid-cols-5">
          {checklist.items.map((item) => (
            <article key={item.title} className="rounded-2xl border border-[#c8d8ee] bg-white/70 p-5">
              <div className="mx-auto mb-5 flex h-[50px] w-[50px] items-center justify-center rounded-full bg-[#ff8a00]/10 text-[#ff8a00]">
                <FaIcon iconClassName={`fa-solid ${item.icon}`} className="text-lg" aria-hidden="true" />
              </div>
              <h3 className="mb-2 text-base font-extrabold leading-snug text-slate-900">{item.title}</h3>
              <p className="text-sm leading-[1.65] text-slate-600">{item.text}</p>
            </article>
          ))}
        </div>
        <p className="mx-auto mt-6 max-w-[760px] text-[15px] leading-[1.7] text-slate-600">
          {checklist.closing}
        </p>
      </div>
    </section>
  );
}

/* -------------------------- S10 · LOCAL CONTEXT -------------------------- */
function LocalContext({ content }) {
  const local = content.localContext;
  return (
    <section className="bg-white px-4 py-12 md:py-16">
      <div className="mx-auto max-w-[1180px]">
        <div className="mb-7 text-center">
          <p className="mb-3.5 text-xs font-extrabold uppercase tracking-[2.2px] text-[#22b34e]">
            {local.eyebrow}
          </p>
          <h2 className="text-2xl font-bold text-slate-900 md:text-[30px]">{local.heading}</h2>
          <HeadingUnderline />
          <p className="mx-auto mt-4 max-w-[920px] text-base leading-[1.7] text-slate-600">
            {local.intro}
          </p>
        </div>
        <p className="mx-auto max-w-[1040px] text-center text-base leading-[1.72] text-[#2f3744]">
          {local.paragraphOne}
        </p>
        <p className="mx-auto mt-4 max-w-[1040px] text-center text-base leading-[1.72] text-[#2f3744]">
          {local.paragraphTwo}
        </p>
        <div className="mt-9 grid grid-cols-2 gap-y-7 border-t border-slate-200 pt-7 sm:grid-cols-4 sm:gap-x-6">
          {local.stats.map((stat) => (
            <div key={stat.title} className="text-center">
              <div className="mx-auto mb-3.5 h-12 w-12" style={{ color: stat.color }}>
                <FaIcon iconClassName={`fa-solid ${stat.icon}`} className="text-3xl" aria-hidden="true" />
              </div>
              <h3 className="text-[15px] font-extrabold leading-tight text-slate-600">{stat.title}</h3>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- S11 · BRANDS ------------------------------ */
function Brands({ content }) {
  const brands = content.brands;
  return (
    <section className="bg-slate-50 px-4 py-12 md:py-16">
      <div className="mx-auto max-w-[1180px]">
        <div className="mb-6 text-center">
          <p className="mb-3.5 text-xs font-extrabold uppercase tracking-[2.2px] text-[#22b34e]">
            {brands.eyebrow}
          </p>
          <h2 className="text-2xl font-bold text-slate-900 md:text-[30px]">{brands.heading}</h2>
          <HeadingUnderline />
          <p className="mx-auto mt-4 max-w-[880px] text-base leading-[1.7] text-slate-600">
            {brands.intro}
          </p>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {brands.rows.map((brand) => (
            <article key={brand.key} className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-start gap-4">
                <span
                  className={`flex h-[78px] w-[78px] flex-none items-center justify-center rounded-lg font-extrabold uppercase text-white ${brand.logoClassName}`}
                >
                  {brand.logoLabel}
                </span>
                <h3 className="pt-2 text-xl font-extrabold leading-tight text-slate-900">
                  {brand.title}
                </h3>
              </div>
              <p className="mt-5 text-[15px] leading-[1.72] text-slate-600">{brand.text}</p>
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

/* ------------------------------- S12 · FAQ ------------------------------- */
function Faq({ content }) {
  const faqs = content.faqs;
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
  return (
    <section id="faq" className="bg-[#f3f5f8] px-4 py-12 md:py-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <div className="mx-auto max-w-[960px]">
        <div className="mb-8 text-center">
          <p className="mb-3.5 text-xs font-extrabold uppercase tracking-[2.2px] text-[#22b34e]">
            {content.faqEyebrow}
          </p>
          <h2 className="text-2xl font-bold text-slate-900 md:text-[30px]">{content.faqHeading}</h2>
          <HeadingUnderline />
        </div>
        <div className="grid gap-3.5">
          {faqs.map((item) => (
            <details key={item.question} className="group overflow-hidden rounded-lg border border-slate-200 bg-white">
              <summary className="flex min-h-[64px] cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-[17px] font-bold text-slate-900 md:px-7">
                {item.question}
                <span className="flex-none text-2xl font-normal leading-none text-[#22b34e] group-open:hidden">+</span>
                <span className="hidden flex-none text-2xl font-normal leading-none text-[#22b34e] group-open:inline">&minus;</span>
              </summary>
              <div className="border-t border-slate-100 px-5 pb-6 pt-4 text-[15px] leading-[1.75] text-slate-600 md:px-7">
                {item.answer}
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/* --------------------- above-footer CTA (3rd form) ----------------------- */
function ClosingCta({ content }) {
  return (
    <section className="bg-slate-50 px-4 py-12 md:py-16">
      <div className="mx-auto max-w-[720px] rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm md:p-10">
        <h2 className="text-2xl font-extrabold text-slate-900 md:text-[28px]">
          Get your free doorstep demo in {content.cityName}
        </h2>
        <p className="mx-auto mt-3 max-w-[520px] text-[15px] leading-[1.7] text-slate-600">
          Three quick details and our team will bring the right refurbished laptop to you — you only
          pay if you&rsquo;re happy with it.
        </p>
        <div className="mx-auto mt-6 max-w-[420px] text-left">
          <HeroInlineLeadForm source={content.leadFormSource} tone="light" />
        </div>
      </div>
    </section>
  );
}

/* ------------------------------ TEMPLATE --------------------------------- */
export default async function NcrCityLandingTemplate({ content }) {
  const { trendingSlug } = await resolveCityTemplateRuntimeData({
    datasets: {
      trending: content.trending.slug,
      premiumThreeYear: content.premium.slug,
    },
    includePremiumDataSets: false,
  });
  const premiumSlug = content.premium.slug;

  return (
    <>
      <DelhiNcrSchema content={content} />

      <main className="bg-white pb-16 md:pb-0">
        <Hero content={content} />

        <LpTrustStrip items={content.trustStrip} />

        <UspCards content={content} />

        <div className="pt-4 md:pt-8">
          <ProductDataSetGridSection
            dataSetSlug={trendingSlug}
            title={content.trending.title}
            description={content.trending.description}
            limit={content.trending.limit}
          />
        </div>

        <HowItWorks content={content} />

        <div className="pb-2">
          <ProductDataSetGridSection
            dataSetSlug={premiumSlug}
            title={content.premium.title}
            description={content.premium.description}
            limit={content.premium.limit}
          />
        </div>

        <MidCta content={content} />
        <DeliverySection content={content} />
        <BangaloreHappyCustomersSection priorityCity={content.happyCustomersPriorityCity} />
        <Checklist content={content} />
        <LocalContext content={content} />
        <Brands content={content} />
        <Faq content={content} />
        <ClosingCta content={content} />
      </main>

      <LpStickyCtaBar
        whatsappHref={content.hero.whatsappHref}
        phoneTelHref={content.phone.telHref}
        phoneDisplay={content.phone.display}
      />
    </>
  );
}
