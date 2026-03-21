"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import FaIcon from "@/components/shared/FaIcon";

export default function MobileFilterDrawer({
  basePath,
  filters,
  sortOptions = [],
  facetBrands = [],
  fixedBrand = null,
  facetAttributeFilters = [],
  dynamicSelections = {},
  priceRange = { min: 0, max: 0 },
  activeFilterCount = 0,
}) {
  const [open, setOpen] = useState(false);
  const [showStickyButton, setShowStickyButton] = useState(false);
  const lastScrollYRef = useRef(0);

  const activeLabel = useMemo(() => {
    if (activeFilterCount <= 0) {
      return "No filters";
    }
    if (activeFilterCount === 1) {
      return "1 filter";
    }
    return `${activeFilterCount} filters`;
  }, [activeFilterCount]);

  useEffect(() => {
    function onScroll() {
      if (window.innerWidth >= 1024) {
        setShowStickyButton(false);
        return;
      }

      const currentY = window.scrollY;
      const isScrollingDown = currentY > lastScrollYRef.current;

      if (currentY > 220 && isScrollingDown) {
        setShowStickyButton(true);
      } else if (currentY < 140 || !isScrollingDown) {
        setShowStickyButton(false);
      }

      lastScrollYRef.current = currentY;
    }

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) {
      document.body.style.overflow = "";
      return;
    }

    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      <div
        className={`fixed bottom-[82px] left-1/2 z-[70] -translate-x-1/2 transition-all duration-250 lg:hidden ${
          !open && showStickyButton
            ? "pointer-events-auto translate-y-0 opacity-100"
            : "pointer-events-none translate-y-6 opacity-0"
        }`}
      >
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 shadow-[0_12px_24px_rgba(15,23,42,0.18)]"
        >
          <FaIcon iconClassName="fa-solid fa-sliders" aria-hidden="true" />
          <span>Filters</span>
          <span className="rounded-full bg-[#ead585] px-2 py-0.5 text-xs font-bold text-slate-900">
            {activeFilterCount}
          </span>
        </button>
      </div>

      <div
        className={`fixed inset-0 z-[85] bg-slate-900/45 transition-opacity duration-200 lg:hidden ${
          open ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={() => setOpen(false)}
        aria-hidden={!open}
      />

      <aside
        aria-hidden={!open}
        className={`fixed inset-x-0 bottom-0 z-[90] max-h-[86vh] rounded-t-3xl border border-slate-200 bg-white shadow-[0_-12px_32px_rgba(15,23,42,0.22)] transition-transform duration-250 lg:hidden ${
          open ? "translate-y-0" : "translate-y-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Filter Products</h2>
            <p className="text-xs text-slate-500">{activeLabel} applied</p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-300 text-slate-700"
            aria-label="Close filters"
          >
            <FaIcon iconClassName="fa-solid fa-xmark" aria-hidden="true" />
          </button>
        </div>

        <form method="GET" action={basePath} className="flex max-h-[calc(86vh-64px)] flex-col">
          <div className="space-y-4 overflow-y-auto px-4 py-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Search</label>
              <input
                type="text"
                name="search"
                defaultValue={filters.search}
                placeholder="Search laptop model"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-[#0B3C5D] focus:outline-none focus:ring-2 focus:ring-[#0B3C5D]/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Sort By</label>
              <select
                name="sort"
                defaultValue={filters.sort}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-[#0B3C5D] focus:outline-none focus:ring-2 focus:ring-[#0B3C5D]/20"
              >
                {sortOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Brand</label>
              <select
                name="brand"
                defaultValue={fixedBrand?.value || filters.brand}
                disabled={Boolean(fixedBrand)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-[#0B3C5D] focus:outline-none focus:ring-2 focus:ring-[#0B3C5D]/20"
              >
                {fixedBrand ? (
                  <option value={fixedBrand.value}>{fixedBrand.label}</option>
                ) : (
                  <>
                    <option value="">All Brands</option>
                    {facetBrands.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label} ({option.count})
                      </option>
                    ))}
                  </>
                )}
              </select>
            </div>

            {facetAttributeFilters.map((facet) => (
              <div key={`mobile-facet-${facet.code}`}>
                <label className="mb-1 block text-xs font-medium text-slate-600">{facet.name}</label>
                <select
                  name={`attr_${facet.code}`}
                  defaultValue={dynamicSelections[facet.code] || ""}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-[#0B3C5D] focus:outline-none focus:ring-2 focus:ring-[#0B3C5D]/20"
                >
                  <option value="">All {facet.name}</option>
                  {facet.options.map((option) => (
                    <option key={`${facet.code}-mobile-${option.value}`} value={option.value}>
                      {option.label} ({option.count})
                    </option>
                  ))}
                </select>
              </div>
            ))}

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs font-medium text-slate-600">Price Range</p>
              <p className="mt-1 text-xs text-slate-500">
                Available: INR {Number(priceRange.min || 0).toLocaleString("en-IN")} - INR{" "}
                {Number(priceRange.max || 0).toLocaleString("en-IN")}
              </p>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <input
                  type="number"
                  min="0"
                  name="priceMin"
                  defaultValue={filters.priceMin}
                  placeholder={`${priceRange.min || 0}`}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-[#0B3C5D] focus:outline-none focus:ring-2 focus:ring-[#0B3C5D]/20"
                />
                <input
                  type="number"
                  min="0"
                  name="priceMax"
                  defaultValue={filters.priceMax}
                  placeholder={`${priceRange.max || 0}`}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-[#0B3C5D] focus:outline-none focus:ring-2 focus:ring-[#0B3C5D]/20"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 border-t border-slate-200 bg-white px-4 py-3">
            <button
              type="submit"
              className="rounded-lg bg-[#ead585] px-3 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-[#dbc56f]"
            >
              Apply Filters
            </button>
            <Link
              href={basePath}
              onClick={() => setOpen(false)}
              className="rounded-lg border border-slate-300 px-3 py-2.5 text-center text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Reset
            </Link>
          </div>
        </form>
      </aside>
    </>
  );
}
