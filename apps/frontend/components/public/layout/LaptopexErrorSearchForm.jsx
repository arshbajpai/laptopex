export default function LaptopexErrorSearchForm({
  searchInputId = "laptopex-error-search",
  defaultValue = "",
}) {
  return (
    <div className="mt-8 rounded-xl border border-slate-200 bg-white p-4">
      <form action="/search" method="get" className="flex flex-col gap-3 md:flex-row">
        <label htmlFor={searchInputId} className="sr-only">
          Search
        </label>
        <div className="relative w-full">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
            <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
              <path
                fillRule="evenodd"
                d="M8.5 3a5.5 5.5 0 1 0 3.473 9.766l3.63 3.631a.75.75 0 1 0 1.06-1.06l-3.63-3.63A5.5 5.5 0 0 0 8.5 3Zm-4 5.5a4 4 0 1 1 8 0 4 4 0 0 1-8 0Z"
                clipRule="evenodd"
              />
            </svg>
          </span>
          <input
            id={searchInputId}
            name="q"
            type="search"
            defaultValue={defaultValue}
            placeholder="Search refurbished laptops, brands or blogs"
            className="h-12 w-full rounded-lg border border-slate-300 bg-white pl-11 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 md:text-base"
          />
        </div>
        <button
          type="submit"
          className="h-12 shrink-0 rounded-lg bg-[#ead585] px-6 text-sm font-semibold text-slate-900 transition hover:bg-[#dbc56f] md:text-base"
        >
          Search
        </button>
      </form>
    </div>
  );
}
