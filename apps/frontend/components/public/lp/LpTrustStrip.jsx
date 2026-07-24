import FaIcon from "@/components/shared/FaIcon";

// S2 — thin full-width trust strip directly under the hero. Catches the visitor
// at the moment they decide whether to keep scrolling. Content-driven.
export default function LpTrustStrip({ items = [] }) {
  if (!Array.isArray(items) || items.length === 0) {
    return null;
  }

  return (
    <section aria-label="Why buy from LaptopEx" className="border-y border-slate-200 bg-slate-900">
      <div className="mx-auto max-w-[1200px] px-4">
        <ul className="grid grid-cols-2 divide-slate-700/60 sm:grid-cols-4 sm:divide-x">
          {items.map((item) => (
            <li
              key={item.label}
              className="flex items-center justify-center gap-2.5 px-3 py-3.5 text-center"
            >
              <FaIcon
                iconClassName={`fa-solid ${item.icon}`}
                className="text-[#ff8a00]"
                aria-hidden="true"
              />
              <span className="text-[13px] font-bold leading-tight text-white sm:text-sm">
                {item.label}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
