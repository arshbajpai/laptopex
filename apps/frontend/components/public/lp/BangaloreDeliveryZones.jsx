"use client";

import { useMemo, useState } from "react";

const TIMING_NOTE =
  "Delivery timing depends on model availability, live traffic conditions, and exact address. For large areas (e.g. Sarjapur Road, Whitefield, Bannerghatta Road, Kanakapura Road), delivery time is based on distance to the nearest point in that area - your exact address may vary. Confirm exact timing with our team when you order.";

const DELIVERY_TIERS = [
  {
    id: "six-hour",
    label: "6-Hour",
    heading: "6-Hour Delivery",
    badgeClassName: "bg-[#22b34e] text-white",
    pillClassName: "border-[#bbdec9] bg-[#eefaf2] text-[#12843a]",
    highlightClassName: "ring-[#22b34e]/30",
    featured: ["HSR Layout", "Koramangala", "BTM Layout", "Silk Board", "Bommanahalli", "Madiwala"],
    areas: [
      { name: "Silk Board", distance: "1.0 km" },
      { name: "Madiwala", distance: "2.1 km" },
      { name: "HSR Layout", distance: "2.1 km" },
      { name: "BTM Layout", distance: "3.2 km" },
      { name: "Koramangala", distance: "3.4 km" },
      { name: "Bommanahalli", distance: "3.9 km" },
    ],
  },
  {
    id: "same-day",
    label: "Same Day",
    heading: "Same Day Delivery",
    badgeClassName: "bg-[#f7a400] text-[#111827]",
    pillClassName: "border-[#f0d38a] bg-[#fff8e7] text-[#8a5a00]",
    highlightClassName: "ring-[#f7a400]/35",
    featured: ["Indiranagar", "Jayanagar", "JP Nagar", "Bellandur", "Sarjapur Road", "Domlur"],
    areas: [
      { name: "Wilson Garden", distance: "6.0 km" },
      { name: "JP Nagar", distance: "6.2 km" },
      { name: "Jayanagar", distance: "6.8 km" },
      { name: "Bellandur", distance: "6.8 km" },
      { name: "Richmond Town", distance: "6.8 km" },
      { name: "Sarjapur Road", distance: "7.2 km" },
      { name: "Domlur", distance: "7.7 km" },
      { name: "Basavanagudi", distance: "8.7 km" },
      { name: "Indiranagar", distance: "9.4 km" },
      { name: "MG Road", distance: "9.9 km" },
    ],
  },
  {
    id: "next-day",
    label: "Next Day",
    heading: "Next Day Delivery",
    badgeClassName: "bg-[#111427] text-white",
    pillClassName: "border-[#d7dee9] bg-[#f5f7fb] text-[#4b5563]",
    highlightClassName: "ring-[#111427]/20",
    featured: ["Electronic City", "Whitefield", "Marathahalli", "Malleshwaram", "Rajajinagar", "Hebbal"],
    areas: [
      { name: "Banashankari", distance: "10.4 km" },
      { name: "Electronic City", distance: "11.5 km" },
      { name: "Marathahalli", distance: "11.6 km" },
      { name: "Ulsoor", distance: "12.4 km" },
      { name: "Chamrajpet", distance: "11.9 km" },
      { name: "Seshadripuram", distance: "13.1 km" },
      { name: "CV Raman Nagar", distance: "13.4 km" },
      { name: "Frazer Town", distance: "14.5 km" },
      { name: "Mahadevapura", distance: "14.6 km" },
      { name: "Sadashivanagar", distance: "14.7 km" },
      { name: "Malleshwaram", distance: "15.0 km" },
      { name: "RT Nagar", distance: "15.3 km" },
      { name: "Banaswadi", distance: "16.0 km" },
      { name: "Yeshwanthpur", distance: "16.7 km" },
      { name: "Hebbal", distance: "16.8 km" },
      { name: "Varthur", distance: "16.8 km" },
      { name: "Rajajinagar", distance: "17.3 km" },
      { name: "Nagarbhavi", distance: "17.6 km" },
      { name: "Vijayanagar", distance: "17.8 km" },
      { name: "Kalyan Nagar", distance: "17.9 km" },
      { name: "Kammanahalli", distance: "18.7 km" },
      { name: "Basaveshwaranagar", distance: "18.4 km" },
      { name: "Hennur", distance: "19.2 km" },
      { name: "Whitefield", distance: "19.2 km" },
      { name: "HBR Layout", distance: "21.1 km" },
      { name: "KR Puram", distance: "19.4 km" },
      { name: "Bannerghatta Road", distance: "20.8 km" },
      { name: "Peenya", distance: "25.4 km" },
      { name: "Yelahanka", distance: "25.4 km" },
      { name: "Kengeri", distance: "32.7 km" },
      { name: "Vidyaranyapura", distance: "33.4 km" },
      { name: "Kanakapura Road", distance: "37.8 km" },
      { name: "Devanahalli", distance: "45.0 km" },
    ],
  },
];

function orderFeaturedFirst(tier) {
  const featured = tier.featured
    .map((name) => tier.areas.find((area) => area.name === name))
    .filter(Boolean);
  const rest = tier.areas.filter((area) => !tier.featured.includes(area.name));
  return [...featured, ...rest];
}

export default function BangaloreDeliveryZones() {
  const [expandedTiers, setExpandedTiers] = useState({});
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLowerCase();

  const tiers = useMemo(() => {
    return DELIVERY_TIERS.map((tier) => {
      const orderedAreas = orderFeaturedFirst(tier);
      const matchingAreas = normalizedQuery
        ? orderedAreas.filter((area) => area.name.toLowerCase().includes(normalizedQuery))
        : orderedAreas;
      const isExpanded = Boolean(expandedTiers[tier.id]);
      const visibleAreas = normalizedQuery || isExpanded ? matchingAreas : matchingAreas.slice(0, tier.featured.length);

      return {
        ...tier,
        visibleAreas,
        hiddenCount: Math.max(matchingAreas.length - tier.featured.length, 0),
      };
    });
  }, [expandedTiers, normalizedQuery]);

  const hasMatches = tiers.some((tier) => tier.visibleAreas.length > 0);

  return (
    <article className="mt-5 rounded-lg border border-[#d9e2ef] bg-white p-5 sm:p-6">
      <label htmlFor="bangalore-delivery-area" className="text-base font-extrabold text-[#111827]">
        Check delivery time for your area
      </label>
      <input
        id="bangalore-delivery-area"
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search locality, e.g. Whitefield"
        className="mt-3 h-11 w-full rounded-md border border-[#d7dee9] bg-white px-4 text-[15px] font-semibold text-[#111827] outline-none transition placeholder:text-[#9aa4b2] focus:border-[#22b34e] focus:ring-4 focus:ring-[#22b34e]/10"
      />

      <div className="mt-5 grid gap-4">
        {tiers.map((tier) => {
          if (normalizedQuery && tier.visibleAreas.length === 0) return null;

          return (
            <section key={tier.id} className="rounded-lg border border-[#e1e8f2] bg-[#fbfcfe] p-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className={`inline-flex h-[25px] items-center rounded-[3px] px-3.5 text-[11px] font-extrabold uppercase tracking-wide ${tier.badgeClassName}`}
                >
                  {tier.label}
                </span>
                <h3 className="text-base font-extrabold text-[#111827]">{tier.heading}</h3>
              </div>

              <div className="mt-3 flex flex-wrap gap-2.5">
                {tier.visibleAreas.map((area) => (
                  <span
                    key={`${tier.id}-${area.name}`}
                    className={`inline-flex min-h-8 items-center rounded-full border px-3.5 py-1.5 text-sm font-bold ring-0 ${tier.pillClassName} ${
                      normalizedQuery ? `ring-4 ${tier.highlightClassName}` : ""
                    }`}
                  >
                    {area.name} &middot; {area.distance}
                  </span>
                ))}
              </div>

              {!normalizedQuery && tier.hiddenCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setExpandedTiers((current) => ({
                      ...current,
                      [tier.id]: !current[tier.id],
                    }))
                  }
                  className="mt-3 inline-flex text-sm font-extrabold text-[#0f7a35] underline-offset-4 hover:underline"
                >
                  {expandedTiers[tier.id] ? "Show fewer areas" : `+ ${tier.hiddenCount} more areas`}
                </button>
              )}
            </section>
          );
        })}

        {normalizedQuery && !hasMatches && (
          <p className="rounded-lg border border-[#e1e8f2] bg-[#fbfcfe] p-4 text-sm font-semibold text-[#4b5563]">
            No matching locality found. Please confirm exact timing with our team when you order.
          </p>
        )}
      </div>

      <p className="mt-4 text-[13px] italic leading-[1.65] text-[#8b95a5]">{TIMING_NOTE}</p>
    </article>
  );
}
