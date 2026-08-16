import FaIcon from "@/components/shared/FaIcon";
import HeadingUnderline from "@/components/public/lp/LpHeadingUnderline";

/**
 * S5b · "Our Sourcing Process".
 *
 * Extracted from NcrCityLandingTemplate unchanged so the standalone Bangalore
 * landing page can render it too. `sourcing` shape: { eyebrow, heading,
 * subheading, cards: [{ icon, title, text }], statement, statsEyebrow, stats:
 * [{ value, label, icon }] }. Renders nothing without cards; `statement` and
 * `stats` are each optional.
 *
 * The answer to "how can a used laptop carry a 3-year warranty?" — the one
 * objection the guarantees themselves provoke, which is why it belongs directly
 * after the premium grid and before the lead form.
 *
 * Light, not the dark panel HowItWorks uses. The section that follows it — the
 * mid-page lead form — is itself dark navy, so a dark block here would run
 * straight into it and the two would read as one long slab. The neighbours are
 * white (premium grid) and navy (mid CTA), which leaves slate-50 as the tone that
 * separates this section from both.
 */
export default function LpSourcingStory({ sourcing }) {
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
