"use client";
import { useState, useEffect, useRef, useMemo } from "react";
import { Icon, ids, track } from "./UI";
import s from "./guide.module.css";
const defaultSections = [
  ["laptops", "Laptops"],
  ["budget", "Budget"],
  ["finder", "Laptop finder"],
  [ids.needs, "By use"],
  [ids.brands, "Brands"],
  ["processors", "Processors"],
  [ids.trust, "Why Laptopex"],
  [ids.confidence, "Quality checks"],
  [ids.guide, "Buying guide"],
  [ids.versus, "Used vs new"],
  ["savings", "Savings"],
  [ids.investment, "Value"],
  [ids.steps, "How to buy"],
  ["reviews", "Reviews"],
  ["stores", "Stores"],
  [ids.faqs, "FAQs"],
];
export default function Navigation({ count, compare, stock, reviews, sections = defaultSections }) {
  const ref = useRef(),
    progress = useRef(),
    list = useRef();
  const [current, set] = useState(""),
    [open, expand] = useState(false);
  const available = useMemo(
    () =>
      sections.filter(
        ([id]) =>
          (reviews || id !== "reviews") &&
          (stock || !["laptops", "budget", "finder", "processors", "savings"].includes(id)),
      ),
    [reviews, stock, sections],
  );
  useEffect(() => {
    const anchors = available.map(([k]) => document.getElementById(k)).filter(Boolean);
    const depths = new Set();
    const header = document.querySelector("header.fixed");
    let frame;
    function draw() {
      frame = null;
      const portion = Math.min(
        1,
        Math.max(0, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)),
      );
      progress.current.style.transform = "scaleX(" + portion + ")";
      const top = header?.getBoundingClientRect().bottom || 0;
      const visible = document.getElementById("shortcuts").getBoundingClientRect().bottom < top + 4;
      ref.current.style.top = Math.max(0, top) + "px";
      const active = anchors.filter((el) => el.getBoundingClientRect().top < top + 170).at(-1);
      set(visible ? (active || anchors[0])?.id || "" : "");
      if (!visible) expand(false);
      for (const n of [25, 50, 75, 100])
        if (Math.round(portion * 100) >= n && !depths.has(n)) {
          depths.add(n);
          track("laptop_scroll_depth", { percent_scrolled: n });
        }
    }
    function update() {
      if (!frame) frame = requestAnimationFrame(draw);
    }
    draw();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    header?.addEventListener("transitionend", update);
    function navigate(e) {
      const link = e.target.closest("a[href^='#']");
      if (!link || !link.closest("main") || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey)
        return;
      const dest = document.getElementById(link.hash.slice(1));
      if (!dest) return;
      e.preventDefault();
      expand(false);
      link.closest("details")?.removeAttribute("open");
      history.replaceState(history.state, "", link.hash);
      dest.scrollIntoView({
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      });
      dest.setAttribute("tabindex", "-1");
      dest.focus({ preventScroll: true });
    }
    document.addEventListener("click", navigate);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      header?.removeEventListener("transitionend", update);
      document.removeEventListener("click", navigate);
    };
  }, [available]);
  useEffect(() => {
    const link = list.current.querySelector('[aria-current="location"]');
    if (link && innerWidth >= 900)
      list.current.scrollLeft = link.offsetLeft - list.current.offsetLeft - 20;
  }, [current]);
  const links = available.map(([key, label]) => (
    <a
      key={key}
      href={"#" + key}
      aria-current={current === key ? "location" : undefined}
      onClick={() => expand(false)}
    >
      {label}
    </a>
  ));
  return (
    <>
      <nav
        aria-label="On this page"
        className={s.sticky}
        hidden={!current}
        ref={ref}
        onKeyDown={(e) => {
          if (e.key === "Escape") expand(false);
        }}
      >
        <div className={s.wrap}>
          <button
            className={s.menu}
            aria-expanded={open}
            aria-controls="section-links"
            onClick={() => expand(!open)}
          >
            {available.find(([id]) => id === current)?.[1] || "On this page"}
            <Icon name="down" size={16} />
          </button>
          <div id="section-links" ref={list} data-open={open} className={s.jumpLinks}>
            {links}
          </div>
          {stock && (
            <>
              <a className={s.shopLink} href="#laptops">
                Shop
              </a>
              <button className={s.navCompare} onClick={compare}>
                Compare{count ? " (" + count + ")" : ""}
              </button>
            </>
          )}
          <a href="#top" aria-label="Back to top" className={s.round}>
            <Icon name="top" size={17} />
          </a>
        </div>
        <div className={s.reading} ref={progress} />
      </nav>
      <details className={s.contents}>
        <summary>
          On this page <Icon name="down" size={16} />
        </summary>
        <nav aria-label="Table of contents">{links}</nav>
      </details>
    </>
  );
}
