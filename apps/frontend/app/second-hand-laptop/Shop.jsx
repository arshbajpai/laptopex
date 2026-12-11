"use client";
import { useState, useMemo, useEffect } from "react";
import { configurations, models, matches, range, money, suitable, purposes } from "./inventory.mjs";
import { Card, Comparison, Quick, Specs } from "./ProductTools";
import { Budget, Brands, Requirements, Processors } from "./Collections";
import { Finder, Savings } from "./Finder";
import Navigation from "./Navigation";
import { Icon, ids, track, Heading } from "./UI";
import s from "./guide.module.css";

const shortcuts = [
  ["budget", "budget", "Shop by Budget"],
  [ids.brands, "brand", "Shop by Brand"],
  ["processors", "chip", "Shop by Processor"],
  [ids.needs, "briefcase", "Shop by Requirement"],
  ["compare", "compare", "Compare Laptops"],
  ["stores", "store", "Find a Nearby Store"],
];
const tabs = [
  ["all", "All laptops"],
  ["featured", "Featured laptops"],
  ["bestSeller", "Best sellers"],
  ["latest", "Latest arrivals"],
  ["business", "Business"],
  ["student", "Students"],
  ["performance", "Premium performance"],
  ["value", "Best value"],
];
const wishlistKey = "laptopex_preowned_saved";
function Hero({ minimum, compare, header, needs = ids.needs, brands = ids.brands }) {
  return (
    <>
      {header ?? (
        <header className={s.hero}>
          <picture>
            <source
              media="(max-width:700px)"
              srcSet="/lp/preowned/mobile-sm.webp 540w, /lp/preowned/mobile.webp 840w"
              sizes="100vw"
            />
            <source
              media="(max-width:1100px)"
              srcSet="/lp/preowned/tablet-sm.webp 540w, /lp/preowned/tablet.webp 960w"
              sizes="51vw"
            />
            <img
              src="/lp/preowned/hero.webp"
              srcSet="/lp/preowned/hero-sm.webp 900w, /lp/preowned/hero.webp 1440w"
              sizes="58vw"
              alt="Silver and graphite business laptops on a warm orange studio plinth"
              width="1440"
              height="960"
              fetchPriority="high"
              loading="eager"
            />
          </picture>
          <div className={s.wrap}>
            <nav aria-label="Breadcrumb" className={s.crumb}>
              <a href="/">Home</a>
              <span>/</span>
              <span aria-current="page">2nd Hand Laptop</span>
            </nav>
            <div className={s.lead}>
              <div className={s.eyebrow}>Tested pre-owned laptops</div>
              <h1>
                2nd Hand Laptop <span className={s.dash}>– </span>
                <span>
                  <em>Buy Quality Pre-Owned</em> Laptops Online
                </span>
              </h1>
              <p>
                Are you looking for a good 2nd hand laptop model online but want it under a certain
                budget? Laptopex brings you the top-quality laptops that are carefully handpicked for you
                at pocket-friendly prices. You can find the best pre-owned laptops online that work well
                for business, work, study, gaming, or even everyday use.
              </p>
              <div className={s.actions}>
                <a className={s.primary} data-hero="shop" href={minimum ? "#laptops" : "/store/"}>
                  Shop 2nd Hand Laptops <Icon name="arrow" size={18} />
                </a>
                <a className={s.secondary} data-hero="finder" href={minimum ? "#finder" : "/contact/"}>
                  <Icon name="spark" size={18} />
                  Find My Perfect Laptop
                </a>
              </div>
              {minimum > 0 && (
                <div className={s.start}>
                  From <b>{money(minimum)}</b>
                  <a href="#budget" data-hero="budget">
                    Explore by budget <Icon name="down" size={15} />
                  </a>
                </div>
              )}
            </div>
            <div className={s.trustLine}>
              <span>
                <Icon name="checkCircle" />
                Quality tested
              </span>
              <a href="/3-year-warranty/">
                <Icon name="shield" />
                Warranty options
              </a>
              <a href="/20-day-return-policy/">
                <Icon name="truck" />
                Return policy
              </a>
            </div>
          </div>
        </header>
      )}
      <nav id="shortcuts" className={s.shortcuts} aria-label="Shopping shortcuts">
        <div className={s.wrap}>
          {shortcuts
            .map(([id, icon, label]) => [
              id === ids.needs ? needs : id === ids.brands ? brands : id,
              icon,
              label,
            ])
            .filter(([id]) => minimum || [brands, needs, "stores"].includes(id))
            .map(([id, icon, label]) =>
              id === "compare" ? (
                <button key={id} onClick={compare}>
                  <Icon name={icon} size={25} />
                  {label}
                </button>
              ) : (
                <a key={id} href={"#" + id}>
                  <Icon name={icon} size={25} />
                  {label}
                </a>
              ),
            )}
        </div>
      </nav>
    </>
  );
}
export default function Shop({ products, hasReviews, children, header, guide, introduction }) {
  const items = useMemo(() => configurations(products), [products]);
  const stock = !!items.length;
  const [selected, choose] = useState([]),
    [saved, keep] = useState([]),
    [modal, show] = useState(null);
  const [filter, change] = useState({}),
    [tab, setTab] = useState("all"),
    [limit, setLimit] = useState(4),
    [filters, reveal] = useState(false);
  const [sort, order] = useState("recommended");
  useEffect(() => {
    try {
      const result = JSON.parse(localStorage.getItem(wishlistKey) || "[]");
      if (Array.isArray(result)) keep(result.filter((id) => products.some((p) => p.id === id)));
    } catch {}
  }, [products]);
  function toggle(key) {
    const next = selected.includes(key)
      ? selected.filter((x) => x !== key)
      : [...selected, key].slice(0, 3);
    choose(next);
    track("laptop_compare_selection", {
      count: next.length,
      action: next.length > selected.length ? "add" : "remove",
    });
  }
  function save(id) {
    const result = saved.includes(id) ? saved.filter((x) => x !== id) : [...saved, id];
    keep(result);
    try {
      localStorage.setItem(wishlistKey, JSON.stringify(result));
    } catch {}
  }
  const tools = {
    selected,
    toggle,
    saved,
    save,
    quick: (p) => {
      show(p);
      track("laptop_quick_view", { item_id: p.id });
    },
  };
  function compare() {
    show("compare");
    track("laptop_compare", { count: selected.length });
  }
  function shop(next = {}, category = "all", scroll = true) {
    change(next);
    setTab(category);
    setLimit(4);
    order("recommended");
    reveal(false);
    if (scroll)
      requestAnimationFrame(() =>
        document.getElementById("laptops")?.scrollIntoView({
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        }),
      );
  }
  function category(p, t) {
    if (["featured", "bestSeller"].includes(t)) return p[t];
    if (t === "saved") return saved.includes(p.id);
    if (t === "value") return p.ram && parseInt(p.ram) >= 8 && /SSD/i.test(p.storage);
    if (t === "latest") return products.slice(0, 8).some((x) => p.id === x.id);
    return t === "all" || suitable(p, t);
  }
  const result = models(items.filter((p) => category(p, tab) && matches(p, filter)));
  if (sort !== "recommended" || tab === "value")
    result.sort((a, b) => (sort === "high" ? b.price - a.price : a.price - b.price));
  else if (tab === "all" && !Object.values(filter).some(Boolean)) {
    // Show a mix of makes and model families before alternate warranties.
    const seen = new Set(),
      brands = new Set(),
      priority = new Map();
    for (const p of [...result].sort((a, b) => a.price - b.price)) {
      priority.set(p.id, !brands.has(p.brand) ? 0 : !seen.has(p.model) ? 1 : 2);
      seen.add(p.model);
      brands.add(p.brand);
    }
    result.sort((a, b) => priority.get(a.id) - priority.get(b.id) || a.price - b.price);
  }
  const labels = Object.entries(filter)
    .filter(([, v]) => v)
    .map(([k, v]) => (k === "budget" ? range(v) : k === "use" ? purposes[v] : v));
  function click(e) {
    const hero = e.target.closest("[data-hero]")?.dataset.hero;
    if (hero) track("laptop_hero_click", { action: hero });
    if (e.target.closest('a[href="#laptops"]')) shop({}, "all", false);

    const location = e.target.closest("[data-directions]")?.dataset.directions;
    if (location) track("store_directions", { location });
  }
  return (
    <main id="top" className={s.root} onClick={click}>
      <Hero
        header={header}
        needs={guide?.needs.id}
        brands={guide?.brands.id}
        minimum={stock ? Math.min(...items.map((p) => p.price)) : 0}
        compare={compare}
      />
      <Navigation
        sections={guide?.sections}
        count={selected.length}
        compare={compare}
        stock={stock}
        reviews={hasReviews}
      />
      {stock ? (
        <>
          <section id="laptops" className={s.wrap}>
            {guide?.legacyAnchor && <div id={guide.legacyAnchor} />}
            <div className={s.between}>
              <Heading label="In stock now">{guide?.shopTitle ?? "Explore 2nd Hand Laptops"}</Heading>
              <div className={s.actions}>
                <button className={s.secondary} aria-expanded={filters} onClick={() => reveal(!filters)}>
                  <Icon name="tune" size={16} />
                  Filters
                </button>
                <button className={s.secondary} onClick={compare}>
                  <Icon name="compare" size={16} />
                  Compare ({selected.length}/3)
                </button>
              </div>
            </div>
            <div className={s.tabs}>
              {[...tabs, ["saved", "Saved (" + saved.length + ")"]]
                .filter(([key]) => key === "saved" || items.some((p) => category(p, key)))
                .map(([key, name]) => (
                  <button key={key} aria-pressed={key === tab} onClick={() => shop({}, key, false)}>
                    {name}
                  </button>
                ))}
            </div>
            {filters && (
              <div className={s.filterPanel}>
                <Specs
                  items={items}
                  value={filter}
                  onChange={(v) => {
                    if (v.brand && v.brand !== filter.brand) track("laptop_brand", { brand: v.brand });
                    if (v.processor && v.processor !== filter.processor)
                      track("laptop_processor", { processor: v.processor });
                    change(v);
                    setLimit(4);
                  }}
                />
                <label className={s.field}>
                  Sort by
                  <select value={sort} onChange={(e) => order(e.target.value)}>
                    <option value="recommended">Recommended</option>
                    <option value="low">Price, low to high</option>
                    <option value="high">Price, high to low</option>
                  </select>
                </label>
              </div>
            )}
            {(labels.length > 0 || tab !== "all" || filters) && (
              <div className={s.filterInfo}>
                <span role="status">
                  {result.length} {result.length === 1 ? "listing" : "listings"}{" "}
                  {labels.length > 0 && " · " + labels.join(" · ")}
                  {tab === "value" && " · 8GB+ RAM and SSD, lowest price first"}
                </span>
                <button className={s.link} onClick={() => shop({}, "all", false)}>
                  Clear all <Icon name="close" size={16} />
                </button>
              </div>
            )}
            {result.length ? (
              <div className={s.cards}>
                {result.slice(0, limit).map((p) => (
                  <Card key={p.key} p={p} tools={tools} />
                ))}
              </div>
            ) : (
              <p>
                {tab === "saved" && !saved.length
                  ? "Tap the heart on a laptop to save it on this device."
                  : "No exact matches. Try removing a filter or changing your budget."}
              </p>
            )}
            <div className={s.center}>
              {limit < result.length && (
                <button className={s.secondary} onClick={() => setLimit(limit + 8)}>
                  Show more laptops ({result.length - limit})<Icon name="down" size={16} />
                </button>
              )}
              <a className={s.link} href="/store/">
                Visit full store <Icon name="arrow" size={16} />
              </a>
            </div>
          </section>
          {introduction}
          <Budget items={items} shop={shop} />
          <Finder items={items} tools={tools} />
        </>
      ) : (
        <>
          <p className={s.wrap}>
            Live availability is temporarily unavailable.{" "}
            <a className={s.link} href="/store/">
              Browse the store
            </a>
          </p>
          {introduction}
        </>
      )}
      <Requirements content={guide?.needs} items={items} shop={shop} />
      <Brands content={guide?.brands} items={items} shop={shop} />
      {stock && <Processors items={items} shop={shop} />}
      {children[0]}
      {stock && (
        <>
          <div className={s.center}>
            <button className={s.primary} onClick={compare}>
              <Icon name="compare" />
              Compare laptops
            </button>
          </div>
          <Savings items={items} />
        </>
      )}
      {children[1]}
      {modal === "compare" ? (
        <Comparison items={items} close={() => show(null)} tools={tools} />
      ) : modal ? (
        <Quick start={modal} close={() => show(null)} items={items} tools={tools} />
      ) : null}
    </main>
  );
}
