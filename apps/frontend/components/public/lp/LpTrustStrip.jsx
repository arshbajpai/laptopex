import FaIcon from "@/components/shared/FaIcon";

// S2 — thin full-width trust strip directly under the hero. Catches the visitor
// at the moment they decide whether to keep scrolling. Content-driven.
export default function LpTrustStrip({ items = [] }) {
  if (!Array.isArray(items) || items.length === 0) {
    return null;
  }

  return (
    <section aria-label="Why buy from LaptopEx" className="border-y border-slate-200 bg-slate-900">
      {/* Mobile sizing is deliberately tighter than a straight scale-down. At the
          desktop 13px the two-column phone layout wrapped "ISO 9001:2015
          Certified" and "Zero Advance Payment" onto a second line, which doubled
          the strip's height right where it should be a thin ribbon under the
          hero. The icon also carried no size of its own, so it inherited the
          16px root and sat noticeably larger than the label beside it — sizing it
          explicitly is what restores the proportion. */}
      <div className="mx-auto max-w-[1200px] px-3 sm:px-4">
        <ul className="grid grid-cols-2 divide-slate-700/60 sm:grid-cols-4 sm:divide-x">
          {items.map((item) => (
            <li
              key={item.label}
              className="flex items-center justify-center gap-2 px-2 py-2.5 text-center sm:gap-2.5 sm:px-3 sm:py-3.5"
            >
              <FaIcon
                iconClassName={`fa-solid ${item.icon}`}
                className="flex-none text-sm text-[#ff8a00] sm:text-base"
                aria-hidden="true"
              />
              <span className="text-[11px] font-bold leading-tight text-white sm:text-sm">
                {item.label}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
