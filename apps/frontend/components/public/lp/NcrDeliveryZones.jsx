"use client";

import { useMemo, useState } from "react";
import FaIcon from "@/components/shared/FaIcon";

// 2-tier delivery-zone list for the office cities (Gurgaon, Noida), driven entirely
// by config (`content.deliveryZones`). Mirrors the Bangalore delivery component's
// interaction — a locality search plus a per-tier "+N more areas" reveal — but the
// per-area distance is OPTIONAL: 6-Hour areas show real km, Same-Day areas render as
// plain names until their km are provided (no distance is ever fabricated).
function areaLabel(area) {
  return area.distance ? `${area.name} · ${area.distance}` : area.name;
}

export default function NcrDeliveryZones({ zones }) {
  const [expandedTiers, setExpandedTiers] = useState({});
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLowerCase();

  const tiers = useMemo(() => {
    return (zones?.tiers || []).map((tier) => {
      const matchingAreas = normalizedQuery
        ? tier.areas.filter((area) => area.name.toLowerCase().includes(normalizedQuery))
        : tier.areas;
      const isExpanded = Boolean(expandedTiers[tier.id]);
      const visibleAreas =
        normalizedQuery || isExpanded ? matchingAreas : matchingAreas.slice(0, tier.visibleCount);
      return {
        ...tier,
        visibleAreas,
        hiddenCount: Math.max(matchingAreas.length - tier.visibleCount, 0),
      };
    });
  }, [zones, expandedTiers, normalizedQuery]);

  const hasMatches = tiers.some((tier) => tier.visibleAreas.length > 0);

  if (!zones) {
    return null;
  }

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <label htmlFor="ncr-delivery-area" className="text-base font-extrabold text-slate-900">
        Check delivery time for your area
      </label>
      <input
        id="ncr-delivery-area"
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search your sector or locality, e.g. Cyber City"
        className="mt-3 h-11 w-full rounded-md border border-slate-200 bg-white px-4 text-[15px] font-semibold text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#22b34e] focus:ring-4 focus:ring-[#22b34e]/10"
      />

      <div className="mt-5 grid gap-4">
        {tiers.map((tier) => {
          if (normalizedQuery && tier.visibleAreas.length === 0) {
            return null;
          }
          return (
            <section key={tier.id} className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className={`inline-flex h-[25px] items-center rounded-[3px] px-3.5 text-[11px] font-extrabold uppercase tracking-wide ${tier.badgeClassName}`}
                >
                  {tier.label}
                </span>
                <h3 className="text-base font-extrabold text-slate-900">{tier.heading}</h3>
              </div>

              <div className="mt-3 flex flex-wrap gap-2.5">
                {tier.visibleAreas.map((area) => (
                  <span
                    key={`${tier.id}-${area.name}`}
                    className={`inline-flex min-h-8 items-center rounded-full border px-3.5 py-1.5 text-sm font-bold ${tier.pillClassName}`}
                  >
                    {areaLabel(area)}
                  </span>
                ))}
              </div>

              {!normalizedQuery && tier.hiddenCount > 0 ? (
                <button
                  type="button"
                  onClick={() =>
                    setExpandedTiers((current) => ({ ...current, [tier.id]: !current[tier.id] }))
                  }
                  className="mt-3 inline-flex text-sm font-extrabold text-[#0f7a35] underline-offset-4 hover:underline"
                >
                  {expandedTiers[tier.id] ? "Show fewer areas" : `+ ${tier.hiddenCount} more areas`}
                </button>
              ) : null}
            </section>
          );
        })}

        {normalizedQuery && !hasMatches ? (
          <p className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm font-semibold text-slate-600">
            No matching locality in the lists above — but that doesn&rsquo;t mean we don&rsquo;t
            deliver there. Message us and we&rsquo;ll confirm the delivery time for your exact area.
          </p>
        ) : null}
      </div>

      {/* Rest-of-area — reassuring, inviting: we deliver everywhere, just confirm. */}
      <div className="mt-5 rounded-xl border border-[#22b34e]/25 bg-[#22b34e]/[0.06] p-5">
        <div className="flex flex-col items-start gap-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-[#22b34e]/15 text-[#12843a]">
              <FaIcon iconClassName="fa-solid fa-location-dot" aria-hidden="true" />
            </span>
            <p className="text-[14.5px] font-semibold leading-[1.6] text-slate-700">
              {zones.restMessage}
            </p>
          </div>
          <a
            href={zones.restCtaHref}
            data-laptopex-whatsapp-link="1"
            target="_blank"
            rel="noopener"
            className="inline-flex h-11 flex-none items-center justify-center gap-2 rounded-lg bg-[#19d466] px-5 text-[14px] font-bold text-white transition hover:brightness-105"
          >
            <FaIcon iconClassName="fa-brands fa-whatsapp" aria-hidden="true" />
            {zones.restCtaLabel}
          </a>
        </div>
      </div>

      <p className="mt-4 text-[13px] italic leading-[1.65] text-slate-400">{zones.timingNote}</p>
    </article>
  );
}
