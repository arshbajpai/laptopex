import Link from "next/link";
import FaIcon from "@/components/shared/FaIcon";
import { NCR_CITY_KEYS, NCR_CITY_LABELS } from "@/config/ncr-lp-content";

const NCR_ROUTE_BASE = "/lp/second-hand-laptop-delhi-ncr";

// Server-rendered "Not in {City}? Change location" control for the geo page.
// Plain <Link>s to deterministic per-city URLs — no client JS, no layout shift; each
// target is its own cacheable variant so a switch is a normal server navigation.
export default function NcrLocationSwitcher({ currentCityKey = "delhi-ncr", currentCityName }) {
  return (
    <div className="border-b border-slate-200 bg-slate-100">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-2.5 gap-y-1.5 px-4 py-2.5 text-[13px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500">
          <FaIcon iconClassName="fa-solid fa-location-crosshairs" className="text-[#ff8a00]" aria-hidden="true" />
          Showing {currentCityName}. Not here?
        </span>
        <span className="text-slate-400">Change:</span>
        <nav className="flex flex-wrap items-center gap-1.5" aria-label="Change your city">
          {NCR_CITY_KEYS.map((key) => {
            const active = key === currentCityKey;
            return (
              <Link
                key={key}
                href={`${NCR_ROUTE_BASE}/${key}`}
                aria-current={active ? "true" : undefined}
                className={`rounded-full px-3 py-1 font-bold transition ${
                  active
                    ? "bg-[#ff8a00] text-white"
                    : "border border-slate-300 bg-white text-slate-700 hover:border-[#ff8a00] hover:text-[#ff8a00]"
                }`}
              >
                {NCR_CITY_LABELS[key]}
              </Link>
            );
          })}
          <Link
            href={NCR_ROUTE_BASE}
            aria-current={currentCityKey === "delhi-ncr" ? "true" : undefined}
            className={`rounded-full px-3 py-1 font-bold transition ${
              currentCityKey === "delhi-ncr"
                ? "bg-[#ff8a00] text-white"
                : "border border-slate-300 bg-white text-slate-700 hover:border-[#ff8a00] hover:text-[#ff8a00]"
            }`}
          >
            All Delhi NCR
          </Link>
        </nav>
      </div>
    </div>
  );
}
