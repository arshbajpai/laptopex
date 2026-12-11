"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { addItemToCart, readCartItems } from "@/utils/cartClient";
import { attrs, detailUrl, identify, listing, money, unique } from "./inventory.mjs";
import { Icon, track } from "./UI";
import s from "./guide.module.css";

export function Modal({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = prev;
    };
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      className={s.modal}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className={s.sheet}>
        <div className={s.between}>
          <h2>{title}</h2>
          <button aria-label="Close" className={s.round} onClick={close}>
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function ProductPhoto({ p, index = 0, size = 300 }) {
  const [failed, setFailed] = useState(false);
  const src = p.images[index] || p.images[0];
  if (failed) return <img src={src} width={size} height={size} alt={p.model} loading="lazy" />;
  return (
    <Image
      src={src}
      alt={p.model}
      width={size}
      height={size}
      loading={size === 480 ? "eager" : "lazy"}
      unoptimized={!/^https:\/\/(in-maa-1\.linodeobjects\.com|cdn\.laptopex\.com)\//.test(src)}
      onError={() => setFailed(true)}
    />
  );
}
export function ProductLink({ p, children = "View details", className }) {
  return (
    <a
      className={className}
      href={detailUrl(p)}
      onClick={() =>
        track("select_item", {
          item_list_name: "Pre-owned laptops",
          items: [{ item_name: p.model, item_id: p.id, item_variant: p.variation?.sku, price: p.price }],
        })
      }
    >
      {children}
    </a>
  );
}
function Add({ p }) {
  const [state, setState] = useState("");
  const pending = useRef(false);
  async function add() {
    if (pending.current) return;
    pending.current = true;
    setState("Checking stock…");
    try {
      const res = await fetch("/api/products/" + encodeURIComponent(p.slug), { cache: "no-store" });
      if (!res.ok) throw new Error();
      const live = listing((await res.json()).product);
      const offer = live?.offers.find((x) => x.key === p.key);
      if (!offer || offer.price !== p.price || offer.ram !== p.ram || offer.storage !== p.storage) {
        setState("This offer changed. Refresh to see current stock and prices.");
        return;
      }
      const before = readCartItems().reduce((n, row) => n + row.quantity, 0);
      const result = addItemToCart({
        productId: p.id,
        slug: p.slug,
        title: p.title,
        brand: p.brand,
        image: p.images[0],
        quantity: 1,
        maxStock: offer.stock,
        price: offer.price,
        comparePrice: offer.comparePrice,
        selectedVariation: offer.variation,
      });
      if (!result.success) {
        setState(result.error || "Please open the listing to try again.");
        return;
      }
      if (result.count > before)
        track("add_to_cart", {
          value: p.price,
          currency: "INR",
          items: [
            {
              item_name: p.title,
              item_id: p.id,
              item_variant: offer.variation?.sku,
              price: p.price,
              quantity: 1,
            },
          ],
        });
      setState("Added");
    } catch {
      setState("Couldn’t confirm stock. Please try again or open the listing.");
    } finally {
      pending.current = false;
    }
  }
  if (state === "Added")
    return (
      <a
        className={s.primary}
        href="/checkout/"
        onClick={() => {
          const cart = readCartItems();
          if (cart.length)
            track("begin_checkout", {
              currency: "INR",
              value: cart.reduce((n, row) => n + row.price * row.quantity, 0),
              items: cart.map((row) => ({
                item_id: row.productId,
                item_name: row.title,
                price: row.price,
                quantity: row.quantity,
                item_variant: row.selectedVariation?.sku,
              })),
            });
        }}
      >
        <Icon name="check" size={16} />
        Checkout
      </a>
    );
  return (
    <span className={s.cartAction}>
      <button className={s.primary} disabled={state === "Checking stock…"} onClick={add}>
        <Icon name="bag" size={16} />
        {state === "Checking stock…" ? "Checking…" : "Add to cart"}
      </button>
      {state && state !== "Checking stock…" && <small role="status">{state}</small>}
    </span>
  );
}
function Price({ p }) {
  return (
    <div className={s.price}>
      {money(p.price)} {p.comparePrice > p.price && <del>{money(p.comparePrice)}</del>}
    </div>
  );
}
export function Card({ p, tools }) {
  const { quick, toggle, selected, save, saved } = tools;
  const [index, setIndex] = useState(0);
  const chosen = selected.includes(p.key),
    liked = saved.includes(p.id);
  return (
    <article className={s.card} data-product={p.slug} data-price={p.price}>
      <div className={s.productVisual}>
        <button className={s.view} aria-label={"Quick view " + p.model} onClick={() => quick(p)}>
          <ProductPhoto p={p} index={index} />
          <span>
            <Icon name="search" size={14} /> Quick view
          </span>
        </button>
        <button
          type="button"
          className={s.like}
          onClick={() => save(p.id)}
          aria-label={(liked ? "Unsave " : "Save ") + p.model}
          aria-pressed={liked}
        >
          <Icon name="heart" />
        </button>
        {p.images.length > 1 && (
          <div className={s.dots}>
            {p.images.map((image, i) => (
              <button
                key={i}
                aria-label={"Photo " + (i + 1) + " of " + p.model}
                aria-pressed={index === i}
                onClick={() => setIndex(i)}
              />
            ))}
          </div>
        )}
      </div>
      <div className={s.cardBody}>
        <div className={s.status}>
          <span>In stock</span>
          {p.rating && (
            <b>
              ★ {p.rating} ({p.reviewCount})
            </b>
          )}
        </div>
        <h3>
          <ProductLink p={p}>{p.model}</ProductLink>
        </h3>
        <p>
          {[p.processor, p.generation].filter(Boolean).join(" · ")}
          <br />
          {p.ram} RAM · {p.storage} · {p.screen.replace(" inch", "″")}
        </p>
        <p className={s.cover}>{[p.condition, p.warranty].filter(Boolean).join(" · ")}</p>
        <div className={s.between}>
          <Price p={p} />
          <label className={s.compare}>
            <input
              type="checkbox"
              onChange={() => toggle(p.key)}
              checked={chosen}
              disabled={!chosen && selected.length >= 3}
            />{" "}
            Compare
          </label>
        </div>
        <div className={s.cardActions}>
          <ProductLink p={p} className={s.secondary} />
          <Add p={p} />
        </div>
      </div>
    </article>
  );
}
const rows = {
  price: "Price",
  processor: "Processor",
  generation: "Generation",
  ram: "RAM",
  storage: "Storage",
  screen: "Screen size",
  graphics: "Graphics",
  condition: "Condition",
  warranty: "Warranty",
  battery: "Listed battery backup",
};
export function Quick({ start, items, tools, close }) {
  const [p, setP] = useState(start),
    [index, setIndex] = useState(0);
  const available = items.filter((x) => x.id === p.id);
  return (
    <Modal title={p.model} close={close}>
      <div className={s.quick}>
        <div>
          <div className={s.preview}>
            <ProductPhoto p={p} index={index} size={480} />
          </div>
          <div className={s.thumbs}>
            {p.images.map((src, i) => (
              <button
                key={i}
                aria-pressed={index === i}
                aria-label={"Show photo " + (i + 1)}
                onClick={() => setIndex(i)}
              >
                <ProductPhoto p={p} index={i} size={72} />
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className={s.status}>
            <span>In stock</span>
            <Price p={p} />
          </div>
          <label className={s.field}>
            Configuration
            <select value={p.key} onChange={(e) => setP(available.find((x) => x.key === e.target.value))}>
              {available.map((x) => (
                <option value={x.key} key={x.key}>
                  {x.ram} RAM · {x.storage} · {money(x.price)}
                </option>
              ))}
            </select>
          </label>
          <dl className={s.specs}>
            {Object.entries(rows)
              .filter(([k]) => !["price", "ram", "storage"].includes(k) && p[k])
              .map(([k, label]) => (
                <div key={k}>
                  <dt>{label}</dt>
                  <dd>{p[k]}</dd>
                </div>
              ))}
          </dl>
          <div className={s.actions}>
            <ProductLink p={p} className={s.secondary} />
            <Add key={p.key} p={p} />
          </div>
          <button
            className={s.link}
            disabled={tools.selected.length >= 3 && !tools.selected.includes(p.key)}
            onClick={() => tools.toggle(p.key)}
          >
            <Icon name="compare" />
            {tools.selected.includes(p.key) ? "Remove from comparison" : "Add to comparison"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
export function Comparison({ items, tools, close }) {
  const tableRef = useRef(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const element = tableRef.current;
    if (!element) return;
    const measure = () =>
      setEdges({
        left: element.scrollLeft > 1,
        right: element.scrollLeft + element.clientWidth < element.scrollWidth - 1,
      });
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    observer.observe(element.firstElementChild);
    element.addEventListener("scroll", measure, { passive: true });
    measure();
    return () => {
      observer.disconnect();
      element.removeEventListener("scroll", measure);
    };
  }, [tools.selected.length]);
  function slide(direction) {
    const element = tableRef.current;
    const column = element.querySelector("thead th:nth-child(2)");
    element.scrollBy({
      left: direction * column.offsetWidth,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }
  const group = tools.selected.map((key) => items.find((p) => p.key === key)).filter(Boolean);
  return (
    <Modal title="Compare laptops" close={close}>
      <p>Choose up to three configurations. Differences are highlighted.</p>
      {group.length < 3 && (
        <label className={s.field}>
          Add a laptop
          <select
            value=""
            onChange={(e) => {
              if (e.target.value) tools.toggle(e.target.value);
            }}
          >
            <option value="">Select a model and configuration</option>
            {items
              .filter((p) => !tools.selected.includes(p.key))
              .map((p) => (
                <option value={p.key} key={p.key}>
                  {identify(p)}
                </option>
              ))}
          </select>
        </label>
      )}
      {group.length > 1 && (edges.left || edges.right) && (
        <div className={s.compareScroll}>
          <span>Swipe to compare</span>
          <button
            className={s.round}
            aria-label="Previous laptop"
            disabled={!edges.left}
            onClick={() => slide(-1)}
          >
            <Icon name="back" size={17} />
          </button>
          <button
            className={s.round}
            aria-label="Next laptop"
            disabled={!edges.right}
            onClick={() => slide(1)}
          >
            <Icon name="arrow" size={17} />
          </button>
        </div>
      )}
      {group.length > 0 && (
        <div className={s.tableBox} ref={tableRef} tabIndex={0} aria-label="Laptop comparison">
          <table className={s.comparison}>
            <thead>
              <tr>
                <th scope="col">Specs</th>
                {group.map((p) => (
                  <th key={p.key} scope="col">
                    <ProductPhoto p={p} size={145} />
                    {p.model}
                    <br />
                    <button className={s.link} onClick={() => tools.toggle(p.key)}>
                      Remove
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Object.entries(rows)
                .filter(([key]) => group.some((p) => p[key]))
                .map(([key, name]) => (
                  <tr
                    key={key}
                    className={new Set(group.map((p) => p[key])).size > 1 ? s.diff : undefined}
                  >
                    <th scope="row">{name}</th>
                    {group.map((p) => (
                      <td key={p.key}>{key === "price" ? money(p.price) : p[key] || "Not listed"}</td>
                    ))}
                  </tr>
                ))}
              <tr>
                <th scope="row">In stock</th>
                {group.map((p) => (
                  <td key={p.key}>
                    <ProductLink p={p} className={s.link} />
                    <Add p={p} />
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
export function Specs({ items, value, onChange }) {
  return (
    <div className={s.fields}>
      {Object.entries(attrs).map(([k, name]) => (
        <label className={s.field} key={k}>
          {name}
          <select value={value[k] || ""} onChange={(e) => onChange({ ...value, [k]: e.target.value })}>
            <option value="">Any {name.toLowerCase()}</option>
            {unique(items, k).map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </label>
      ))}
    </div>
  );
}
