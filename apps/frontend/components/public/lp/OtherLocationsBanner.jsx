import FaIcon from "@/components/shared/FaIcon";

// "Also Serving in Other Cities" — a lightweight cross-link section placed
// between the USP/trust section and the trending product grid on every
// /lp/second-hand-laptop-* landing page. Purely static: the six cities minus
// the current one — no geolocation, no IP detection, no visitor tracking.
//
// The five city tiles fill one evenly-spaced row on desktop (md+ grid); on
// narrow screens they scroll horizontally instead of wrapping to a second row.

const CITIES = [
  { label: "Noida", slug: "noida" },
  { label: "Gurgaon", slug: "gurgaon" },
  { label: "Delhi", slug: "delhi" },
  { label: "Ghaziabad", slug: "ghaziabad" },
  { label: "Faridabad", slug: "faridabad" },
  { label: "Bangalore", slug: "bangalore" },
];

export default function OtherLocationsBanner({ currentCity = "" }) {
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
            Also Serving in Other Cities
          </h2>
          <div className="mx-auto mt-3 h-1 w-14 rounded-full bg-[#ff8a00]" />
        </div>

        {/* Flex scroller on mobile → even 5-up grid on desktop. */}
        <ul className="hide-scrollbar flex gap-3 overflow-x-auto sm:gap-4 md:grid md:grid-cols-5 md:overflow-visible">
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
