"use client";
import Image from "next/image";
import { useRef, useState } from "react";
import { Icon } from "@/app/second-hand-laptop/UI";
import s from "./brand.module.css";

export function Gallery({ images, href, title, eager }) {
  const [index, setIndex] = useState(0);
  const [hover, preview] = useState(false);
  const current = hover && !index && images.length > 1 ? 1 : index;
  return (
    <div className={s.gallery}>
      <a
        href={href}
        aria-label={title}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") preview(true);
        }}
        onPointerLeave={() => preview(false)}
      >
        {images.length > 0 && (
          <Image
            src={images[current]}
            alt={current ? title + " alternate image" : title}
            fill
            sizes="(max-width: 719px) 44vw, (max-width: 1079px) 29vw, 286px"
            loading={eager ? "eager" : "lazy"}
            unoptimized={
              !/^(?:\/|https:\/\/(?:in-maa-1\.linodeobjects\.com|cdn\.laptopex\.com)\/)/.test(
                images[current],
              )
            }
          />
        )}
      </a>
      {images.length > 1 && (
        <div className={s.photos} role="group" aria-label={"Photos of " + title}>
          {images.map((src, i) => (
            <button
              type="button"
              key={src}
              aria-pressed={i === current}
              aria-label={"Photo " + (i + 1) + " of " + images.length}
              onClick={() => {
                preview(false);
                setIndex(i);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function money(n) {
  return "₹" + Number(n).toLocaleString("en-IN");
}

export function Controls({
  basePath,
  listingId,
  filters,
  facets,
  sortOptions,
  dynamicSelections,
  priceRange,
  fixedBrand,
  brandName,
  chips,
  count,
  first,
  last,
}) {
  const panel = useRef(null),
    summary = useRef(null);
  const target = basePath + "#" + listingId;
  const legacy = {
    processor: filters.processor,
    ram: filters.ram,
    ssd: filters.storage,
    storage: filters.storage,
  };
  function submit(event) {
    const form = event.currentTarget;
    event.preventDefault();
    const values = new URLSearchParams();
    for (const [key, value] of new FormData(form)) {
      if (!value.trim() || (key === "sort" && value === "newest")) continue;
      values.set(key, value.trim());
    }
    window.location.assign(basePath + (values.size ? "?" + values : "") + "#" + listingId);
  }
  function close() {
    panel.current.open = false;
    summary.current.focus();
  }
  return (
    <form
      className={s.tools}
      action={target}
      method="get"
      onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key === "Escape" && panel.current.open) close();
      }}
    >
      <div className={s.toolbar}>
        <label className={s.search}>
          <span className={s.visuallyHidden}>Search</span>
          <input
            type="search"
            name="search"
            placeholder="Search laptop model"
            defaultValue={filters.search}
          />
          <button aria-label="Search" type="submit">
            <Icon name="search" size={19} />
          </button>
        </label>
        <label className={s.sort}>
          <span>Sort By</span>
          <select
            name="sort"
            defaultValue={filters.sort}
            onChange={(e) => e.currentTarget.form.requestSubmit()}
          >
            {sortOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <details ref={panel} className={s.filterPanel}>
        <summary ref={summary}>
          <Icon name="tune" size={18} />
          Filters{chips.length > 0 && <b>{chips.length}</b>}
          <Icon name="down" size={16} />
        </summary>
        <div className={s.panelContents}>
          <div className={s.panelTitle}>
            <h2>Filter Products</h2>
            <button type="button" onClick={close} aria-label="Close filters">
              <Icon name="close" size={19} />
            </button>
          </div>
          <div className={s.fields}>
            <label>
              Brand
              <select disabled name="brand" value={fixedBrand?.value || ""}>
                <option value={fixedBrand?.value || ""}>{fixedBrand?.label || brandName}</option>
              </select>
            </label>
            {facets.map(({ code, name, options }) => (
              <label key={code}>
                {name}
                <select name={"attr_" + code} defaultValue={dynamicSelections[code] || legacy[code] || ""}>
                  <option value="">All {name}</option>
                  {options.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label} ({option.count})
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <fieldset className={s.range}>
              <legend>Price Range</legend>
              <div>
                <input
                  type="number"
                  name="priceMin"
                  min="0"
                  aria-label="Minimum price"
                  defaultValue={filters.priceMin}
                  placeholder={String(priceRange.min || 0)}
                />
                <span>–</span>
                <input
                  type="number"
                  name="priceMax"
                  min="0"
                  aria-label="Maximum price"
                  defaultValue={filters.priceMax}
                  placeholder={String(priceRange.max || 0)}
                />
              </div>
              <small>
                Available: {money(priceRange.min || 0)} - {money(priceRange.max || 0)}
              </small>
            </fieldset>
          </div>
          <div className={s.apply}>
            <a href={target}>Reset</a>
            <button type="submit" className={s.primary}>
              <span>Apply</span>
              <span>Apply Filters</span>
              <Icon name="arrow" size={16} />
            </button>
          </div>
        </div>
      </details>
      <div className={s.status}>
        <div>
          {chips.length ? (
            chips.map((chip) => (
              <a key={chip.key} href={chip.href} aria-label={"Remove " + chip.label}>
                {chip.label}
                <Icon name="close" size={14} />
              </a>
            ))
          ) : (
            <span>No filters applied</span>
          )}
        </div>
        <span aria-label="Product count">{count ? first + "–" + last + " / " + count : "0"}</span>
      </div>
    </form>
  );
}
