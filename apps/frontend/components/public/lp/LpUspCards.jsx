import FaIcon from "@/components/shared/FaIcon";
import HeadingUnderline from "@/components/public/lp/LpHeadingUnderline";

/**
 * S3 · The four-promise card row ("Four Reasons Buyers Trust LaptopEx").
 *
 * Extracted from NcrCityLandingTemplate unchanged so the standalone Bangalore
 * landing page can render the same section from its own copy. The template still
 * owns the content — this component only draws it.
 *
 * `usp` shape: { eyebrow, heading, intro, showLinks, cards: [{ icon, title,
 * text, href, linkLabel }] }.
 */
export default function LpUspCards({ usp }) {
  if (!usp?.cards?.length) {
    return null;
  }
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
