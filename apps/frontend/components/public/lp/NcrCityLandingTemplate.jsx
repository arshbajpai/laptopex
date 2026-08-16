import { Fragment } from "react";
import Image from "next/image";
import ProductDataSetGridSection from "@/components/public/home/ProductDataSetGridSection";
import FaIcon from "@/components/shared/FaIcon";
import BangaloreHeroSlider from "@/components/public/lp/BangaloreHeroSlider";
import BangaloreHappyCustomersSection from "@/components/public/lp/BangaloreHappyCustomersSection";
import HeroInlineLeadForm from "@/components/public/lp/HeroInlineLeadForm";
import LpTrustStrip from "@/components/public/lp/LpTrustStrip";
import LpStickyCtaBar from "@/components/public/lp/LpStickyCtaBar";
import NcrDeliveryZones from "@/components/public/lp/NcrDeliveryZones";
import OtherLocationsBanner from "@/components/public/lp/OtherLocationsBanner";
import DelhiNcrSchema from "@/components/public/lp/DelhiNcrSchema";
import { resolveCityTemplateRuntimeData } from "@/components/public/city/templateRuntime";

function HeadingUnderline() {
  return <div className="mx-auto mt-3 h-1 w-14 rounded-full bg-[#ff8a00]" />;
}

/**
 * Optional link row for a prose section. Reuses the AreaChips pill exactly — same
 * border, radius, weight and palette — so this introduces no new visual language.
 * Renders nothing without `links`, which is why every existing page is unaffected.
 *
 * It exists because the required in-body internal links (Part 6.6) had nowhere to
 * live: prose blocks on this template render plain strings, so a link inside a
 * paragraph could not survive.
 */
function SectionLinks({ label, links, align = "center" }) {
  if (!Array.isArray(links) || links.length === 0) {
    return null;
  }
  return (
    <div className={`mt-6 ${align === "center" ? "text-center" : ""}`}>
      {label ? (
        <p className="mb-3 text-xs font-extrabold uppercase tracking-[1.5px] text-slate-500">
          {label}
        </p>
      ) : null}
      <div className={`flex flex-wrap gap-2.5 ${align === "center" ? "justify-center" : ""}`}>
        {links.map((link) => (
          <a
            key={link.href}
            href={link.href}
            className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-sm font-semibold text-slate-700 transition hover:border-[#22b34e]/50 hover:text-[#12843a]"
          >
            {link.label}
          </a>
        ))}
      </div>
    </div>
  );
}

/** Optional section CTA. Same green button already used by the delivery block. */
function SectionCta({ label, href }) {
  if (!label || !href) {
    return null;
  }
  return (
    <div className="mt-7 text-center">
      <a
        href={href}
        className="inline-flex h-12 items-center justify-center rounded-lg bg-[#19d466] px-6 text-[15px] font-bold text-white transition hover:brightness-105"
      >
        {label}
      </a>
    </div>
  );
}

/* ------------------------------- S1 · HERO ------------------------------- */
// H1 scale, chosen per page via `hero.titleSize`. A STATIC map, never an
// interpolated class name — Tailwind scans source text, so a built-up
// `text-[${n}px]` is purged at build and the heading silently falls back to the
// browser default. Same rule as CHECKLIST_GRID_COLS further down.
const HERO_TITLE_SIZES = {
  default: "text-[28px] leading-[1.14] md:text-[42px] lg:text-[52px] lg:leading-[1.06]",
  compact: "text-[24px] leading-[1.2] md:text-[34px] lg:text-[40px] lg:leading-[1.12]",
};

// Default hero backdrop: two brand glows over the flat #0a0f19 panel. A page can
// replace it with a photographic backdrop via `hero.backgroundImage`, which must
// bake its own darkening gradients into the same value — the hero copy is white
// and turns unreadable over a bare photo.
const HERO_DEFAULT_BACKGROUND =
  "radial-gradient(1200px 500px at 80% -10%, rgba(255,138,0,0.10), transparent 60%), radial-gradient(900px 500px at 0% 110%, rgba(37,211,102,0.08), transparent 60%)";

function Hero({ content }) {
  const hero = content.hero;
  return (
    <section
      // LpStickyCtaBar watches this id and stays hidden while any part of the
      // hero is on screen, so the bottom bar never sits over the hero's own
      // WhatsApp / Call buttons on mobile. Renaming it silently makes the bar
      // visible from page load again.
      id="lp-hero"
      className="relative overflow-hidden bg-[#0a0f19] px-4 pb-10 pt-[84px] md:pb-16 md:pt-[112px]"
      style={
        hero.backgroundImage
          ? {
              backgroundImage: hero.backgroundImage,
              backgroundSize: "cover",
              // Bottom-anchored: the subject sits along the lower edge of the
              // artwork, and `center` would crop it away on a short hero.
              backgroundPosition: "center bottom",
              backgroundRepeat: "no-repeat",
            }
          : { backgroundImage: HERO_DEFAULT_BACKGROUND }
      }
    >
      <div className="mx-auto grid w-full max-w-[1200px] items-center gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-x-10">
        {/* Copy + CTAs */}
        <div className="order-2 lg:order-1">
          <h1
            className={`font-extrabold text-white [text-shadow:0_3px_18px_rgba(0,0,0,0.6)] ${
              HERO_TITLE_SIZES[hero.titleSize] || HERO_TITLE_SIZES.default
            }`}
          >
            {hero.titleLine1} <span className="text-[#f2c84a]">{hero.cityLabel}</span>
          </h1>
          <p className="mt-2.5 text-[17px] font-bold text-white/90 md:text-[22px]">
            {hero.warrantyLine}
          </p>

          <ul className="mt-6 flex flex-wrap gap-2 sm:gap-2.5">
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

          {/* Gold pills under the badge row.
              `ratingText` is rendered ONLY for a city with a verifiable Google
              Business Profile behind it — no star glyph, the number carries
              itself. `notePill` is a free-text offer line that borrows the
              styling but never the meaning: keeping them as separate fields is
              what stops an offer from being authored into the rating slot and
              read as review data. */}
          {hero.ratingText || hero.notePill ? (
            <div className="mt-5 flex flex-wrap gap-2.5">
              {[hero.ratingText, hero.notePill].filter(Boolean).map((pill) => (
                <p
                  key={pill}
                  className="inline-flex items-center gap-2 rounded-full border border-[#f2c84a]/30 bg-[#f2c84a]/[0.12] px-3.5 py-1.5 text-xs font-bold text-[#f2c84a]"
                >
                  {pill}
                </p>
              ))}
            </div>
          ) : null}

          {/* Coverage line, immediately above the CTAs so the geo qualifier is the
              last thing read before the tap. Deliberately quieter than the badge
              row above it: it answers "do you cover me?", it is not a third
              competing promise. Separators are decorative, hence aria-hidden —
              a screen reader gets a clean comma-free city list either way. */}
          {hero.servingCities?.length ? (
            // mt-7 (28px), not the mt-5 used by the block above: the badges and
            // the offer pill are one group of claims, this is a separate answer,
            // and at equal spacing the two read as one attached run.
            <p className="mt-7 flex items-start gap-x-2 text-[13px] font-semibold text-white/75 md:text-sm">
              {/* Label is its own non-shrinking column and the city list is a
                  second one, rather than everything sharing one wrap flow. That
                  is what gives the list a hanging indent: on a phone the cities
                  that spill to a second row line up under the first city instead
                  of sliding back under the pin icon.
                  The dash sits inside this span, behind a non-breaking space, so
                  a wrap can never strand it at the start of a line. */}
              <span className="flex flex-none items-center gap-2 whitespace-nowrap">
                <FaIcon
                  iconClassName="fa-solid fa-location-dot"
                  className="text-[#ff8a00]"
                  aria-hidden="true"
                />
                Serving&nbsp;&mdash;
              </span>
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {hero.servingCities.map((servedCity, index) => (
                  <Fragment key={servedCity}>
                    {index > 0 ? (
                      <span className="text-white/25" aria-hidden="true">
                        |
                      </span>
                    ) : null}
                    <span>{servedCity}</span>
                  </Fragment>
                ))}
              </span>
            </p>
          ) : null}

          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
            <a
              href={hero.whatsappHref}
              data-laptopex-whatsapp-link="1"
              target="_blank"
              rel="noopener"
              className="inline-flex h-14 items-center justify-center gap-2.5 rounded-lg bg-[#19d466] px-7 text-[16px] font-bold text-white shadow-[0_8px_24px_rgba(25,212,102,0.32)] transition hover:brightness-105"
            >
              <FaIcon iconClassName="fa-brands fa-whatsapp" className="text-lg" aria-hidden="true" />
              {hero.whatsappLabel}
            </a>
            <a
              href={content.phone.telHref}
              className="inline-flex h-14 items-center justify-center gap-2.5 rounded-lg border-2 border-white/30 bg-white/[0.06] px-7 text-[16px] font-bold text-white transition hover:bg-white/[0.12]"
              aria-label={`Call LaptopEx at ${content.phone.display}`}
            >
              <FaIcon iconClassName="fa-solid fa-phone" className="text-base" aria-hidden="true" />
              {content.phone.display}
            </a>
            {/* Optional in-page anchor — "Visit the Experience Center" →
                #visit-delivery on the Gurgaon page. Same outline-button class as
                the phone CTA directly above it, so this adds a button, not a
                style. Renders only for a page that sets both props. */}
            {hero.anchorCtaLabel && hero.anchorCtaHref ? (
              <a
                href={hero.anchorCtaHref}
                className="inline-flex h-14 items-center justify-center gap-2.5 rounded-lg border-2 border-white/30 bg-white/[0.06] px-7 text-[16px] font-bold text-white transition hover:bg-white/[0.12]"
              >
                {hero.anchorCtaLabel}
              </a>
            ) : null}
          </div>
        </div>

        {/* Product cutout */}
        <div className="order-1 lg:order-2">
          <div className="mx-auto w-full max-w-[460px]">
            <BangaloreHeroSlider slides={hero.slides} />
          </div>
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
          {usp.cards.map((card) => {
            // A page can turn the whole set into plain cards (`usp.showLinks`
            // false). On a paid landing page every outbound link is an exit, and
            // these four all lead away from the form. When links are off the card
            // must stop being an <a> entirely — an anchor with no destination, or
            // a clickable-looking card that does nothing, is worse than a static
            // one — so the hover lift goes with it.
            const body = (
              <>
                {/* Centred icon over left-aligned copy — same treatment the
                    buyer's-checklist cards already use. */}
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#ff8a00]/10 text-[#ff8a00]">
                  <FaIcon iconClassName={`fa-solid ${card.icon}`} className="text-xl" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-base font-extrabold text-slate-900">{card.title}</h3>
                <p className="mt-2 flex-1 text-[13.5px] leading-[1.6] text-slate-600">{card.text}</p>
              </>
            );

            if (usp.showLinks === false) {
              return (
                <article
                  key={card.title}
                  className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
                >
                  {body}
                </article>
              );
            }

            return (
              <a
                key={card.title}
                href={card.href}
                className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-[#ff8a00]/50 hover:shadow-md"
              >
                {body}
                <span className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-extrabold text-[#20a943]">
                  {card.linkLabel}
                  <FaIcon
                    iconClassName="fa-solid fa-arrow-right"
                    className="text-[11px] transition group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </span>
              </a>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* --------------------- S3b · BUSINESS BENEFITS STRIP --------------------- */
// Optional (`content.businessBenefits`). A corporate highlight strip: a cream
// outer panel holding one white card per benefit, each a bold orange label over
// small muted subtext. No icons, no links.
//
// The cards are bg-white/75 rather than solid white on purpose — the cream reads
// through just enough to warm them, so the strip stays one object instead of
// four white boxes sitting on an unrelated background.
//
// #e07000 for the labels, not the brand #ff8a00. Vivid orange is a low-contrast
// text colour on anything near-white: #ff8a00 lands at 2.4:1 and even the deeper
// oranges in this family sit under the 3:1 floor that large bold text has to
// clear. #e07000 reads as the same colour at a glance and measures 3.2:1. These
// labels ARE each card's content, so they have to survive a phone in daylight.
function BusinessBenefits({ content }) {
  const benefits = content.businessBenefits;
  if (!benefits?.items?.length) {
    return null;
  }
  return (
    <section className="bg-white px-4 py-12 md:py-16">
      {/* 1240px, not the 1200px most sections use — the same width HowItWorks and
          the delivery block already run at. Those extra 40px are what let the
          longest label hold one line in the four-across layout. */}
      <div className="mx-auto max-w-[1240px]">
        <div className="mb-7 text-center">
          <h2 className="text-2xl font-bold text-slate-900 md:text-[30px]">{benefits.heading}</h2>
          <HeadingUnderline />
        </div>
        {/* Outer padding is deliberately small: the cards carry the breathing
            room, so the cream reads as a frame rather than a second margin. */}
        <div className="rounded-[20px] border border-[#f7e3b8] bg-[#fff8e7] p-3 md:p-3.5">
          {/* 1 column on a phone, 2x2 on a tablet, 4 across on desktop. */}
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {benefits.items.map((item) => (
              // justify-center keeps every card's block optically centred even
              // when one label does wrap — at the 2-up tablet size, or if a
              // future label is longer than these four.
              <div
                key={item.title}
                className="flex flex-col justify-center rounded-2xl bg-white/75 px-4 py-7 text-center md:py-8"
              >
                {/* Steps DOWN at lg, not up. Four across gives each label about
                    264px of text width; "Corporate Bulk Discounts" needs roughly
                    316px at 24px, so the big size is exactly what forced the
                    two-line wrap. 18px clears it with room to spare and still
                    reads as the card's headline. The phone and tablet layouts are
                    one- and two-up, have the width, and keep the larger size. */}
                <p className="text-[22px] font-extrabold leading-tight text-[#e07000] lg:text-[18px]">
                  {item.title}
                </p>
                <p className="mt-2.5 text-[13.5px] font-semibold leading-[1.5] text-slate-600">
                  {item.text}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------- S4 · WORKSHOP STORY --------------------------- */
// Optional (`content.workshop`). The one section on the page no competitor can
// write: the office as a physical bench, not a mailing address.
function WorkshopStory({ content }) {
  const workshop = content.workshop;
  if (!workshop) {
    return null;
  }
  // Text-only for now: the photo grid is removed until real Sector 3 photographs
  // exist. The section is sized to the prose column so it reads as a deliberate
  // text block rather than a layout with a hole in it.
  return (
    <section className="bg-white px-4 py-12 md:py-16">
      <div className="mx-auto max-w-[900px]">
        <div className="mb-7 text-center">
          <p className="mb-3.5 text-xs font-extrabold uppercase tracking-[2.2px] text-[#22b34e]">
            {workshop.eyebrow}
          </p>
          <h2 className="text-2xl font-bold text-slate-900 md:text-[30px]">{workshop.heading}</h2>
          <HeadingUnderline />
        </div>
        <div className="space-y-4">
          {workshop.paragraphs.map((para, index) => (
            <p key={index} className="text-[15px] leading-[1.78] text-[#2f3744] md:text-base">
              {para}
            </p>
          ))}
        </div>
        <SectionLinks links={workshop.links} />
        <SectionCta label={workshop.ctaLabel} href={workshop.ctaHref} />

        {/* TODO(noida-workshop-photos): restore the 3-up photo grid once real
            photographs of the Sector 3 bench, a technician at work and the graded
            stock area exist. Captions and alt text are already authored in
            `workshop.photos` (config/noida-page-content.js) — this block reads
            straight from them. Never substitute stock imagery: the whole point of
            the section is that the place is real and ours.

        {workshop.photos?.length > 0 ? (
          <div className="mt-9 grid gap-4 sm:grid-cols-3">
            {workshop.photos.map((photo) => (
              <figure key={photo.caption} className="overflow-hidden rounded-2xl border border-slate-200">
                <div className="relative aspect-[4/3] bg-slate-100">
                  <Image
                    src={photo.src}
                    alt={photo.alt}
                    fill
                    sizes="(max-width: 640px) 100vw, 33vw"
                    loading="lazy"
                    className="object-cover"
                  />
                </div>
                <figcaption className="bg-white px-4 py-3 text-[13.5px] font-semibold text-slate-600">
                  {photo.caption}
                </figcaption>
              </figure>
            ))}
          </div>
        ) : null}
        */}
      </div>
    </section>
  );
}

/* --------------------------- S4b · PRICE BANDS --------------------------- */
// Optional (`content.priceBands`). The most extractable block on the page — an AI
// Overview already exists for this query and cites marketplaces that publish
// numbers. Rendered as a real <table> so it stays parseable.
function PriceBands({ content }) {
  const price = content.priceBands;
  if (!price) {
    return null;
  }
  return (
    <section className="bg-slate-50 px-4 py-12 md:py-16">
      <div className="mx-auto max-w-[1000px]">
        <div className="mb-7 text-center">
          <p className="mb-3.5 text-xs font-extrabold uppercase tracking-[2.2px] text-[#22b34e]">
            {price.eyebrow}
          </p>
          <h2 className="text-2xl font-bold text-slate-900 md:text-[30px]">{price.heading}</h2>
          <HeadingUnderline />
          <p className="mx-auto mt-4 max-w-[760px] text-[15px] leading-[1.7] text-slate-600">
            {price.intro}
          </p>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[620px] border-collapse text-left">
            <thead>
              <tr className="bg-slate-50">
                {price.columns.map((column) => (
                  <th
                    key={column}
                    scope="col"
                    className="border-b border-slate-200 px-5 py-3.5 text-[13px] font-extrabold uppercase tracking-wide text-slate-500"
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {price.rows.map((row) => (
                <tr key={row.useCase} className="border-b border-slate-100 last:border-b-0">
                  <th
                    scope="row"
                    className="px-5 py-4 text-[14.5px] font-semibold leading-[1.55] text-slate-700"
                  >
                    {row.useCase}
                  </th>
                  <td className="px-5 py-4 text-[14.5px] leading-[1.55] text-slate-600">
                    {row.config}
                  </td>
                  <td className="whitespace-nowrap px-5 py-4 text-[15px] font-extrabold text-slate-900">
                    {row.price}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mx-auto mt-6 max-w-[820px] space-y-3">
          {price.notes.map((note, index) => (
            <p key={index} className="text-[15px] leading-[1.7] text-slate-600">
              {note}
            </p>
          ))}
        </div>

        <SectionLinks label={price.linksLabel} links={price.links} />
      </div>
    </section>
  );
}

/* -------------------------- S4c · SPEC GUIDANCE -------------------------- */
// Optional (`content.configGuide`). Advises against the upsell on purpose.
function ConfigGuide({ content }) {
  const guide = content.configGuide;
  if (!guide) {
    return null;
  }
  return (
    <section className="bg-white px-4 py-12 md:py-16">
      <div className="mx-auto max-w-[1000px]">
        <div className="mb-7 text-center">
          <p className="mb-3.5 text-xs font-extrabold uppercase tracking-[2.2px] text-[#22b34e]">
            {guide.eyebrow}
          </p>
          <h2 className="text-2xl font-bold text-slate-900 md:text-[30px]">{guide.heading}</h2>
          <HeadingUnderline />
          <p className="mx-auto mt-4 max-w-[720px] text-[15px] leading-[1.7] text-slate-600">
            {guide.intro}
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {guide.blocks.map((block) => (
            <article key={block.title} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-6">
              <h3 className="text-[16.5px] font-extrabold leading-snug text-slate-900">
                {block.title}
              </h3>
              <p className="mt-3 text-[15px] leading-[1.7] text-slate-600">{block.text}</p>
            </article>
          ))}
        </div>

        <SectionLinks links={guide.links} />
      </div>
    </section>
  );
}

/* --------------------------- S9b · IS IT SAFE ---------------------------- */
// Optional (`content.safety`). A structured comparative source for the "is it
// safe to buy used" question. The honest closing line is what makes it quotable.
function SafetyComparison({ content }) {
  const safety = content.safety;
  if (!safety) {
    return null;
  }
  return (
    <section className="bg-white px-4 py-12 md:py-16">
      <div className="mx-auto max-w-[1040px]">
        <div className="mb-7 text-center">
          <p className="mb-3.5 text-xs font-extrabold uppercase tracking-[2.2px] text-[#22b34e]">
            {safety.eyebrow}
          </p>
          <h2 className="text-2xl font-bold text-slate-900 md:text-[30px]">{safety.heading}</h2>
          <HeadingUnderline />
        </div>
        <div className="mx-auto max-w-[820px] space-y-4">
          {safety.intro.map((para, index) => (
            <p key={index} className="text-[15px] leading-[1.78] text-[#2f3744] md:text-base">
              {para}
            </p>
          ))}
        </div>

        <div className="mt-8 overflow-x-auto rounded-2xl border border-slate-200">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead>
              <tr className="bg-slate-50">
                {safety.columns.map((column, index) => (
                  <th
                    key={column || `col-${index}`}
                    scope="col"
                    className={`border-b border-slate-200 px-5 py-3.5 text-[13px] font-extrabold uppercase tracking-wide ${
                      index === 1 ? "text-[#12843a]" : "text-slate-500"
                    }`}
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {safety.rows.map((row) => (
                <tr key={row.label} className="border-b border-slate-100 last:border-b-0">
                  <th
                    scope="row"
                    className="px-5 py-4 text-[14.5px] font-semibold leading-[1.5] text-slate-700"
                  >
                    {row.label}
                  </th>
                  <td className="bg-[#eefaf2]/60 px-5 py-4 text-[14.5px] font-extrabold leading-[1.5] text-[#12843a]">
                    {row.us}
                  </td>
                  <td className="px-5 py-4 text-[14.5px] leading-[1.5] text-slate-600">
                    {row.classified}
                  </td>
                  <td className="px-5 py-4 text-[14.5px] leading-[1.5] text-slate-600">{row.shop}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="mx-auto mt-6 max-w-[820px] text-[15px] leading-[1.7] text-slate-600">
          {safety.closing}
        </p>

        <SectionLinks links={safety.links} />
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

/* -------------------------- S5b · SOURCING STORY ------------------------- */
// Optional (`content.sourcing`). The answer to "how can a used laptop carry a
// 3-year warranty?" — the one objection the guarantees themselves provoke, which
// is why it sits directly after the premium grid and before the lead form.
//
// Light, not the dark panel HowItWorks uses. The section that follows it — the
// mid-page lead form — is itself dark navy, so a dark block here would run
// straight into it and the two would read as one long slab. The neighbours are
// white (premium grid) and navy (mid CTA), which leaves slate-50 as the tone that
// separates this section from both.
//
// Tokens are the page's existing light-section set: slate-50 panel, white cards
// on slate-200 borders, the green eyebrow and the orange icon well the USP cards
// already use. Nothing new is introduced.
function SourcingStory({ content }) {
  const sourcing = content.sourcing;
  if (!sourcing?.cards?.length) {
    return null;
  }
  return (
    <section className="bg-slate-50 px-4 py-12 md:py-16">
      <div className="mx-auto max-w-[1240px]">
        <div className="mx-auto mb-9 max-w-[760px] text-center">
          <p className="mb-3 text-xs font-extrabold uppercase tracking-[2.2px] text-[#22b34e]">
            {sourcing.eyebrow}
          </p>
          <h2 className="text-2xl font-bold leading-tight text-slate-900 md:text-[30px]">
            {sourcing.heading}
          </h2>
          <HeadingUnderline />
          <p className="mx-auto mt-4 max-w-[460px] text-[15px] leading-[1.7] text-slate-600">
            {sourcing.subheading}
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {sourcing.cards.map((card) => (
            <article
              key={card.title}
              className="rounded-2xl border border-slate-200 bg-white p-6 pb-7 text-center shadow-sm"
            >
              <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#ff8a00]/10 text-[#ff8a00]">
                <FaIcon
                  iconClassName={`fa-solid ${card.icon}`}
                  className="text-xl"
                  aria-hidden="true"
                />
              </span>
              <h3 className="mb-2 text-base font-extrabold leading-snug text-slate-900">
                {card.title}
              </h3>
              <p className="text-[13.5px] leading-[1.6] text-slate-600">{card.text}</p>
            </article>
          ))}
        </div>

        {sourcing.statement ? (
          <p className="mx-auto mt-9 max-w-[820px] text-center text-[15px] font-bold leading-[1.7] text-slate-900 md:text-base">
            {sourcing.statement}
          </p>
        ) : null}

        {sourcing.stats?.length ? (
          <>
            <div className="mt-9 h-px bg-slate-200" />
            <p className="mb-7 mt-8 text-center text-xs font-extrabold uppercase tracking-[2.2px] text-[#22b34e]">
              {sourcing.statsEyebrow}
            </p>
            <div className="grid gap-7 md:grid-cols-3">
              {sourcing.stats.map((stat) => (
                <div key={stat.label} className="text-center">
                  <p className="flex items-center justify-center gap-2 text-[30px] font-extrabold leading-none text-slate-900 md:text-[34px]">
                    {stat.value}
                    {stat.icon ? (
                      <FaIcon
                        iconClassName={`fa-solid ${stat.icon}`}
                        className="text-[22px] text-[#ff8a00]"
                        aria-hidden="true"
                      />
                    ) : null}
                  </p>
                  <p className="mt-2.5 text-[13.5px] text-slate-600">{stat.label}</p>
                </div>
              ))}
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}

/* ---------------------------- S6 · MID CTA ------------------------------- */
// Backdrop behind the navy CTA card. STATIC map, never interpolated — Tailwind
// scans source text and a built-up class name is purged at build.
//
// "dark" is the original and stays the default: on most pages this section
// follows a white product grid, and the near-black band is the contrast break
// that makes the CTA land. "plain" is for a page whose preceding section is
// already tinted, where near-black behind a navy card just reads as two muddy
// darks stacked rather than a card on a backdrop.
const MID_CTA_BACKDROPS = {
  dark: "bg-[#0a0f19]",
  plain: "bg-white",
};

function MidCta({ content }) {
  const cta = content.midCta;
  return (
    <section
      className={`px-4 py-12 md:py-16 ${MID_CTA_BACKDROPS[cta.backdrop] || MID_CTA_BACKDROPS.dark}`}
    >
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

// A real physical store (Gurgaon or Noida). `withMap` embeds the (lazy) Google map;
// we keep at most one embedded map per page to protect the performance budget, so
// dual-store pages (Delhi, Faridabad) link out to Maps instead.
function StoreCard({ store, withMap }) {
  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      {/* Address and map sit side by side at 50/50 from md up, and stack on mobile
          where two half-width columns would leave both unreadable. */}
      <div className={withMap ? "grid md:grid-cols-2" : ""}>
        <div className="flex flex-col justify-center p-6">
          <h3 className="text-lg font-extrabold text-slate-900">{store.name}</h3>
          <div className="mt-4 grid gap-3 text-[15px] leading-[1.5] text-slate-600">
            <div className="grid grid-cols-[22px_1fr] items-start gap-3">
              <FaIcon iconClassName="fa-solid fa-location-dot" className="mt-0.5 text-[#2dbb4f]" aria-hidden="true" />
              <span>
                {store.addressLines.map((line) => (
                  <span key={line} className="block">
                    {line}
                  </span>
                ))}
              </span>
            </div>
            <div className="grid grid-cols-[22px_1fr] items-start gap-3">
              <FaIcon iconClassName="fa-solid fa-phone" className="mt-0.5 text-[#2dbb4f]" aria-hidden="true" />
              <a href={store.phoneHref}>{store.phone}</a>
            </div>
            <div className="grid grid-cols-[22px_1fr] items-start gap-3">
              <FaIcon iconClassName="fa-solid fa-clock" className="mt-0.5 text-[#2dbb4f]" aria-hidden="true" />
              <span>{store.hours}</span>
            </div>
          </div>
          {/* Getting-here advice, not a NAP fact. Kept out of the icon list above
              so the address / phone / hours triad stays scannable, and given the
              same muted footnote treatment the delivery-zone timing note uses. */}
          {store.transportNote ? (
            <p className="mt-3.5 text-[13.5px] leading-[1.6] text-slate-500">
              {store.transportNote}
            </p>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-2.5">
            <a
              href={store.directionsHref}
              data-laptopex-whatsapp-link="1"
              target="_blank"
              rel="noopener"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#2dbb4f] px-4 text-[14px] font-bold text-white transition hover:bg-[#229b40]"
            >
              <FaIcon iconClassName="fa-brands fa-whatsapp" aria-hidden="true" />
              Directions
            </a>
            <a
              href={store.mapHref}
              target="_blank"
              rel="noopener"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 text-[14px] font-bold text-[#2563eb] transition hover:bg-slate-50"
            >
              Open in Maps
              <FaIcon iconClassName="fa-solid fa-arrow-up-right-from-square" className="text-[11px]" aria-hidden="true" />
            </a>
          </div>
        </div>
        {withMap ? (
          <div className="relative min-h-[300px] border-t border-slate-200 bg-[#eef5ff] md:min-h-[360px] md:border-l md:border-t-0">
            <iframe
              title={`${store.name} map`}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              src={store.mapEmbedUrl}
              className="absolute inset-0 h-full w-full border-0"
            />
          </div>
        ) : null}
      </div>
    </article>
  );
}

function DeliverySection({ content }) {
  const store = content.store;
  const isOwn = store.mode === "own";
  const singleNearest = !isOwn && store.stores.length === 1;

  return (
    <section id="visit-delivery" className="scroll-mt-24 bg-white px-4 py-12 md:py-16">
      <div className="mx-auto max-w-[1240px]">
        {/* Heading and intro are independently droppable — a page can keep the
            eyebrow alone and let the store block speak for itself. */}
        <div className="mx-auto mb-8 max-w-[890px] text-center">
          <p
            className={`text-xs font-extrabold uppercase tracking-[2.2px] text-[#22b34e] ${
              store.heading ? "mb-3" : ""
            }`}
          >
            {store.eyebrow}
          </p>
          {store.heading ? (
            <>
              <h2 className="text-2xl font-bold text-slate-900 md:text-[30px]">{store.heading}</h2>
              <HeadingUnderline />
            </>
          ) : null}
          {store.intro ? (
            <p className="mx-auto mt-4 max-w-[820px] text-base leading-[1.65] text-slate-600">
              {store.intro}
            </p>
          ) : null}
        </div>

        {isOwn ? (
          <div className="mx-auto max-w-[960px]">
            <StoreCard store={store.stores[0]} withMap />
          </div>
        ) : (
          <>
            {/* Coverage strip. Dropped by clearing `coverageLine`, which also
                takes the WhatsApp button with it — the button only ever existed
                to answer the timing claim sitting next to it. */}
            {store.coverageLine ? (
              <div className="rounded-2xl border border-[#ff8a00]/25 bg-[#ff8a00]/[0.06] p-5 md:p-6">
                <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-[#ff8a00]/15 text-[#ff8a00]">
                      <FaIcon iconClassName="fa-solid fa-truck-fast" className="text-lg" aria-hidden="true" />
                    </span>
                    <p className="text-[15px] font-semibold text-slate-700">{store.coverageLine}</p>
                  </div>
                  <a
                    href={store.whatsappCheckHref}
                    data-laptopex-whatsapp-link="1"
                    target="_blank"
                    rel="noopener"
                    className="inline-flex h-11 flex-none items-center justify-center gap-2 rounded-lg bg-[#19d466] px-5 text-[14px] font-bold text-white transition hover:brightness-105"
                  >
                    <FaIcon iconClassName="fa-brands fa-whatsapp" aria-hidden="true" />
                    {store.whatsappCheckLabel}
                  </a>
                </div>
              </div>
            ) : null}

            <div className={`text-center ${store.coverageLine ? "mt-9" : ""}`}>
              {/* Becomes the section's h2 when the section heading is dropped, so
                  the page never has an h3 with no h2 above it in its own block. */}
              {store.heading ? (
                <h3 className="text-lg font-extrabold text-slate-900">{store.nearestLabel}</h3>
              ) : (
                <h2 className="text-lg font-extrabold text-slate-900">{store.nearestLabel}</h2>
              )}
              <p className="mt-1.5 text-[14px] text-slate-500">
                Reachable from most parts of {content.cityName} if you&rsquo;d like to see the laptops
                in person first.
              </p>
            </div>
            <div
              className={`mt-5 grid gap-5 ${
                store.stores.length > 1 ? "md:grid-cols-2" : "mx-auto max-w-[620px]"
              }`}
            >
              {store.stores.map((s) => (
                <StoreCard key={s.key} store={s} withMap={singleNearest} />
              ))}
            </div>
          </>
        )}

        {content.deliveryZones ? (
          <div className="mt-8">
            <div className="mb-4 text-center">
              <h3 className="text-xl font-extrabold text-slate-900 md:text-2xl">
                {content.areasHeading}
              </h3>
            </div>
            <NcrDeliveryZones zones={content.deliveryZones} />
          </div>
        ) : content.localAreas?.length ? (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-6">
            <h3 className="text-base font-extrabold text-slate-900">{content.areasHeading}</h3>
            <AreaChips areas={content.localAreas} />
          </div>
        ) : null}
        {/* An empty `localAreas` renders nothing rather than a heading over an
            empty box — that is how the region page drops this block and lets the
            city-card section that follows it stand in its place. */}
      </div>
    </section>
  );
}

/* ------------------------- S9 · BUYER CHECKLIST -------------------------- */
// Column counts are a STATIC map, never an interpolated class name. Tailwind
// scans source text, so `lg:grid-cols-${n}` is purged at build and the grid
// silently collapses to one column. Both variants must appear literally.
const CHECKLIST_GRID_COLS = {
  4: "sm:grid-cols-2 lg:grid-cols-4",
  5: "sm:grid-cols-2 lg:grid-cols-5",
};

function Checklist({ content }) {
  const checklist = content.checklist;
  // Renders nothing rather than a heading over an empty grid — a city may
  // scaffold this section before its list exists.
  if (!checklist?.items?.length) {
    return null;
  }
  const gridCols = CHECKLIST_GRID_COLS[checklist.gridCols] || CHECKLIST_GRID_COLS[5];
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
        <div className={`mt-8 grid gap-4 text-left ${gridCols}`}>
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

        <SectionLinks links={checklist.links} />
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
        </div>
        <div className="mx-auto max-w-[900px] space-y-4">
          {local.paragraphs.map((para, index) => (
            <p key={index} className="text-[15px] leading-[1.78] text-[#2f3744] md:text-base">
              {para}
            </p>
          ))}
        </div>
        <div className="mt-10 grid grid-cols-2 gap-y-7 border-t border-slate-200 pt-8 sm:grid-cols-4 sm:gap-x-6">
          {local.stats.map((stat) => (
            <div key={stat.title} className="text-center">
              <div className="mx-auto mb-3.5 h-12 w-12" style={{ color: stat.color }}>
                <FaIcon iconClassName={`fa-solid ${stat.icon}`} className="text-3xl" aria-hidden="true" />
              </div>
              <h3 className="text-[15px] font-extrabold leading-tight text-slate-600">{stat.title}</h3>
            </div>
          ))}
        </div>

        <SectionCta label={local.ctaLabel} href={local.ctaHref} />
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
              {/* `brands.showLinks` false drops the shop link, same as the USP
                  cards. The card is already an <article>, not an anchor, so
                  removing this leaves a plain card with nothing left dangling. */}
              {brands.showLinks === false ? null : (
                <a
                  href={brand.href}
                  className="mt-3.5 inline-block text-[15px] font-extrabold text-[#20a943] hover:underline"
                >
                  {brand.linkLabel} &rarr;
                </a>
              )}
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
  // Emitted only when this template owns the page's JSON-LD. On the CMS city
  // route the @graph from utils/cityStructuredData already carries a FAQPage
  // built from the same FAQ rows, and two FAQPage nodes on one URL is a bug.
  const faqSchema =
    content.emitSchema === false
      ? null
      : {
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
      {faqSchema ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
        />
      ) : null}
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
// Section order for the paid-traffic /lp/ city pages. A page can override it with
// `content.sectionOrder`; keys absent from the list are simply not rendered. Kept
// config-driven so re-sequencing one page never silently re-sequences the others —
// these are live Google Ads landing pages and section order moves conversion.
// Hero is always first and sits outside the list.
const DEFAULT_SECTION_ORDER = [
  "trustStrip",
  "usp",
  "businessBenefits",
  "otherLocations",
  "workshop",
  "trendingGrid",
  "priceBands",
  "configGuide",
  "howItWorks",
  "premiumGrid",
  "sourcing",
  "midCta",
  "delivery",
  "happyCustomers",
  "checklist",
  "safety",
  "localContext",
  "brands",
  "faq",
  "closingCta",
];

export default async function NcrCityLandingTemplate({ content }) {
  const { trendingSlug } = await resolveCityTemplateRuntimeData({
    datasets: {
      trending: content.trending.slug,
      premiumThreeYear: content.premium.slug,
    },
    includePremiumDataSets: false,
  });
  const premiumSlug = content.premium.slug;

  const sections = {
    trustStrip: <LpTrustStrip items={content.trustStrip} />,
    usp: <UspCards content={content} />,
    businessBenefits: <BusinessBenefits content={content} />,
    otherLocations:
      content.showOtherLocations === false ? null : (
        <OtherLocationsBanner
          currentCity={content.cityKey}
          heading={content.otherLocationsHeading || undefined}
        />
      ),
    workshop: <WorkshopStory content={content} />,
    trendingGrid: (
      <ProductDataSetGridSection
        dataSetSlug={trendingSlug}
        title={content.trending.title}
        description={content.trending.description}
        limit={content.trending.limit}
      />
    ),
    priceBands: <PriceBands content={content} />,
    configGuide: <ConfigGuide content={content} />,
    howItWorks: <HowItWorks content={content} />,
    premiumGrid: (
      <div className="pb-2">
        <ProductDataSetGridSection
          dataSetSlug={premiumSlug}
          title={content.premium.title}
          description={content.premium.description}
          limit={content.premium.limit}
        />
      </div>
    ),
    sourcing: <SourcingStory content={content} />,
    midCta: <MidCta content={content} />,
    delivery: <DeliverySection content={content} />,
    happyCustomers: (
      <BangaloreHappyCustomersSection
        priorityCity={content.happyCustomersPriorityCity}
        profileCtaLabel={content.happyCustomersCtaLabel}
      />
    ),
    checklist: <Checklist content={content} />,
    safety: <SafetyComparison content={content} />,
    localContext: <LocalContext content={content} />,
    brands: <Brands content={content} />,
    faq: <Faq content={content} />,
    closingCta: <ClosingCta content={content} />,
  };

  const order = content.sectionOrder?.length ? content.sectionOrder : DEFAULT_SECTION_ORDER;

  return (
    <>
      {content.emitSchema === false ? null : <DelhiNcrSchema content={content} />}

      <main className="bg-white pb-16 md:pb-0">
        <Hero content={content} />
        {order.map((key) => (
          <Fragment key={key}>{sections[key] ?? null}</Fragment>
        ))}
      </main>

      <LpStickyCtaBar
        whatsappHref={content.hero.whatsappHref}
        phoneTelHref={content.phone.telHref}
        phoneDisplay={content.phone.display}
      />
    </>
  );
}
