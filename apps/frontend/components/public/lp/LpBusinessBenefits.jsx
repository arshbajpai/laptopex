import HeadingUnderline from "@/components/public/lp/LpHeadingUnderline";

/**
 * S3b · Corporate highlight strip ("Extra Benefits for Business Buyers").
 *
 * Extracted from NcrCityLandingTemplate unchanged so the standalone Bangalore
 * landing page can render it too. `benefits` shape: { heading, items: [{ title,
 * text }] }. Renders nothing without items, which is what keeps it optional on
 * every page that does not define it.
 *
 * A cream outer panel holding one white card per benefit, each a bold orange
 * label over small muted subtext. No icons, no links.
 *
 * The cards are bg-white/75 rather than solid white on purpose — the cream reads
 * through just enough to warm them, so the strip stays one object instead of
 * four white boxes sitting on an unrelated background.
 *
 * #e07000 for the labels, not the brand #ff8a00. Vivid orange is a low-contrast
 * text colour on anything near-white: #ff8a00 lands at 2.4:1 and even the deeper
 * oranges in this family sit under the 3:1 floor that large bold text has to
 * clear. #e07000 reads as the same colour at a glance and measures 3.2:1. These
 * labels ARE each card's content, so they have to survive a phone in daylight.
 */
export default function LpBusinessBenefits({ benefits }) {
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
