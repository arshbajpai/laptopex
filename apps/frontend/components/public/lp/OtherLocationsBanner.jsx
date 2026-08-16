import FaIcon from "@/components/shared/FaIcon";

// "Also Serving in Other Cities" — a lightweight cross-link section placed
// between the USP/trust section and the trending product grid on every
// /lp/second-hand-laptop-* landing page. Purely static: the six cities minus
// the current one — no geolocation, no IP detection, no visitor tracking.
//
// On desktop (md+ grid) the tiles fill evenly-spaced rows; on narrow screens they
// scroll horizontally instead of wrapping.
//
// Column count comes from how many tiles actually render, not a fixed 5. A page
// whose own slug is not in CITIES — the Delhi NCR region page — renders all six,
// and a hardcoded 5 left the sixth stranded alone on a second row. Six goes to
// 3+3; five still gets its single row.
//
// STATIC map, never an interpolated class name: Tailwind scans source text, so
// `md:grid-cols-${n}` is purged at build and the grid silently collapses.
const TILE_GRID_COLS = {
  3: "md:grid-cols-3",
  4: "md:grid-cols-4",
  5: "md:grid-cols-5",
  6: "md:grid-cols-3",
};

const CITIES = [
  { label: "Noida", slug: "noida" },
  { label: "Gurgaon", slug: "gurgaon" },
  { label: "Delhi", slug: "delhi" },
  { label: "Ghaziabad", slug: "ghaziabad" },
  { label: "Faridabad", slug: "faridabad" },
  { label: "Bangalore", slug: "bangalore" },
];

// `heading` is overridable because the default frames the tiles as "other
// cities", which is wrong on a page whose own region is one of them.
export default function OtherLocationsBanner({
  currentCity = "",
  heading = "Also Serving in Other Cities",
}) {
  const current = String(currentCity).toLowerCase();
  const cities = CITIES.filter((city) => city.slug !== current);

  return (
    <section aria-labelledby="other-locations-heading" className="bg-white px-4 py-10 md:py-12">
      <div className="mx-auto max-w-[1200px]">
        <div className="mb-7 text-center md:mb-8">
          <h2
            id="other-locations-heading"
            className="text-xl font-bold text-slate-900 md:text-2xl"
          >
            {heading}
          </h2>
          <div className="mx-auto mt-3 h-1 w-14 rounded-full bg-[#ff8a00]" />
        </div>

        {/* Flex scroller on mobile → even grid on desktop. */}
        <ul
          className={`hide-scrollbar flex gap-3 overflow-x-auto sm:gap-4 md:grid md:overflow-visible ${
            TILE_GRID_COLS[cities.length] || TILE_GRID_COLS[3]
          }`}
        >
          {cities.map((city) => (
            <li key={city.slug} className="flex shrink-0 basis-[44%] sm:basis-[30%] md:basis-auto">
              <a
                href={`/lp/second-hand-laptop-${city.slug}`}
                className="group flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-5 text-center transition hover:-translate-y-0.5 hover:border-[#ff8a00]/50 hover:bg-white hover:shadow-md"
              >
                <FaIcon
                  iconClassName="fa-solid fa-location-dot"
                  className="text-[15px] text-[#ff8a00]"
                  aria-hidden="true"
                />
                <span className="text-[15px] font-bold text-slate-800 group-hover:text-slate-900">
                  {city.label}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
