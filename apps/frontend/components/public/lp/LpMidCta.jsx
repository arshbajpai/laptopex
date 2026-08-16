import FaIcon from "@/components/shared/FaIcon";
import HeroInlineLeadForm from "@/components/public/lp/HeroInlineLeadForm";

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

/**
 * S6 · Mid-page CTA ("Not sure which laptop you need?") — a navy card holding the
 * pitch on one side and the inline lead form on the other.
 *
 * Extracted from NcrCityLandingTemplate unchanged so the standalone Bangalore
 * landing page can render it too. `cta` shape: { backdrop, heading, text }.
 * `leadFormSource` is what the submitted lead is tagged with in the CRM, so it
 * must be distinct per page — passing the wrong one silently misattributes every
 * lead this form takes.
 */
export default function LpMidCta({ cta, leadFormSource }) {
  if (!cta?.heading) {
    return null;
  }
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
          <HeroInlineLeadForm source={leadFormSource} tone="light" submitLabel="Get a Free Callback" />
        </div>
      </div>
    </section>
  );
}
