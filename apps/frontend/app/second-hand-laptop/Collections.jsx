"use client";
import { useState } from "react";
import { models, unique, bands, range, matches, money, suitable } from "./inventory.mjs";
import { Heading, Icon, Photo, ids, track } from "./UI";
import { ProductPhoto, ProductLink } from "./ProductTools";
import s from "./guide.module.css";
const uses = [
  [
    "student",
    "Students",
    "8GB+ RAM · SSD storage",
    <>
      A good second hand laptop makes online classes, research, assignments and productivity apps easier.
      You want a laptop that can handle everyday academic work with good battery life, responsive
      performance, portability and at least 8GB RAM and SSD storage.
    </>,
    "Explore student laptops",
  ],
  [
    "office",
    "Office Work",
    "Core i5 or similar · 8GB+ RAM · SSD",
    <>
      For smooth processing of various business applications, and day-to-day tasks such as MS Office, web
      browsing, emails and video conferencing, opt for a laptop with 8GB RAM, an Intel Core i5 or
      equivalent processor and SSD storage. Buy a second-hand laptop to stay productive. Look for a
      snappy performer that can multitask.
    </>,
    "Find office laptops",
  ],
  [
    "business",
    "Business Professionals",
    "Core i5 or similar · 16GB+ RAM · SSD",
    <>
      Your <a href="/corporates/">work laptop</a> needs to perform as you do. For common functional uses
      such as business software, multitasking, building presentations, and working remotely, you will
      need a laptop with an Intel Core i5/i7 or comparable CPU, 8-16GB RAM, and SSD storage for both high
      performance and portability.
    </>,
    "Shop business laptops",
  ],
  [
    "everyday",
    "Everyday Use",
    "8GB+ RAM · SSD storage",
    <>
      For web browsing, emailing, entertainment and basic productivity, customers should look for a
      laptop with an Intel Core i3/i5 or equivalent processor, 8GB RAM and SSD storage. The best
      performance for the budget will be given by the most balanced device.
    </>,
    "Explore everyday laptops",
  ],
  [
    "coding",
    "Programming and Development",
    "Recent Core i5 or similar · 16GB+ RAM · SSD",
    <>
      For local development, make room for your editor, browser tabs and test environment. Choose more
      memory if you run several services at once and check storage against your project files.
    </>,
    "Explore developer laptops",
  ],
  [
    "creative",
    "Creative Professionals",
    "16GB+ RAM · SSD · Iris Xe or dedicated graphics",
    <>
      For layouts, illustration and light photo editing, look for a responsive graphics processor and
      space for working files. Confirm display colour coverage and application requirements before buying
      for professional production.
    </>,
    "Explore creative laptops",
  ],
];
const brands = {
  Dell: [
    "dell-second-hand-laptop-category-logo",
    <>
      <a href="/dell-second-hand-laptop/">Dell laptops</a> is a fantastic choice for users looking for
      laptops built for professional use, performance, and durability. Most models suit rigorous business
      users and office work.
    </>,
  ],
  HP: [
    "hp-second-hand-laptop-category",
    <>
      <a href="/hp-second-hand-laptop/">HP laptops</a> are famous among users for its adaptability,
      compatibility with different business applications and productivity-oriented models that combine
      practical features with performance.
    </>,
  ],
  Lenovo: [
    "lenovo-second-hand-laptop-category",
    <>
      <a href="/lenovo-second-hand-laptop/">Lenovo laptops</a> is a common choice for users who want
      business- and productivity-focused options, especially those who want comfortable, portable,
      dependable laptops.
    </>,
  ],
};
export function Budget({ items, shop }) {
  return (
    <section id="budget" className={s.tinted}>
      <div className={s.wrap}>
        <Heading label="Shop by budget">Find the Right Laptop Within Your Budget</Heading>
        <div className={s.budgets}>
          {bands.map((budget, i) => {
            const results = models(items.filter((p) => matches(p, { budget }))).sort(
              (a, b) => a.price - b.price,
            );
            if (!results.length) return null;
            const pick = results[i % results.length];
            return (
              <button
                key={budget}
                onClick={() => {
                  track("laptop_budget", { budget, source: "collection" });
                  shop({ budget });
                }}
              >
                <span>
                  {results.length} {results.length === 1 ? "listing" : "listings"}
                </span>
                <strong>{range(budget)}</strong>
                <small>
                  {pick.processor} · {pick.ram} RAM
                </small>
                <b>
                  Explore now <Icon name="arrow" size={16} />
                </b>
                <ProductPhoto p={pick} size={175} />
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
export function Requirements({ items, shop, content }) {
  const [active, set] = useState("student");
  const available = uses.filter(([key], i) => i < 4 || items.some((p) => suitable(p, key)));
  return (
    <section id={content?.id ?? ids.needs} className={s.wrap}>
      <Heading label="Shop by requirement">
        {content?.title ?? "Best 2nd Hand Laptop for Different Requirements"}
      </Heading>
      <p className={s.intro}>
        {content?.intro ?? (
          <>
            Different tasks call for different laptops. The best second-hand laptop is the one that
            matches how you work, study, or spend your day with it. Picking a laptop based on what you
            actually do helps you get the best performance without paying for features that will not be
            of your use.
          </>
        )}
      </p>
      <div className={s.tabs}>
        {available.map(([key, name]) => (
          <button key={key} aria-pressed={key === active} onClick={() => set(key)}>
            {name}
          </button>
        ))}
      </div>
      {available.map(([key, name, specs, description, cta], i) => {
        const picks = models(items.filter((p) => suitable(p, key))).sort((a, b) => a.price - b.price);
        return (
          <article hidden={key !== active} key={key} className={s.story} data-flip={i % 2 === 1}>
            <Photo name={key} alt={"Laptop for " + name.toLowerCase()} />
            <div>
              <h3>
                {content?.users[key]?.title ??
                  (content ? "Refurbished Laptops for " : "2nd Hand Laptops for ") + name}
              </h3>
              <p>{content?.users[key]?.description ?? description}</p>
              <b>{specs}</b>
              {picks.length > 0 ? (
                <>
                  <ProductLink p={picks[0]} className={s.pick}>
                    {picks[0].model} · {money(picks[0].price)} <Icon name="arrow" size={15} />
                  </ProductLink>
                  <button className={s.primary} onClick={() => shop({ use: key })}>
                    {cta}
                    <Icon name="arrow" />
                  </button>
                </>
              ) : (
                <a className={s.link} href="/contact/">
                  Ask about availability
                </a>
              )}
            </div>
          </article>
        );
      })}
    </section>
  );
}
export function Brands({ items, shop, content }) {
  const names = unique(items, "brand");
  return (
    <section id={content?.id ?? ids.brands} className={s.tinted}>
      <div className={s.wrap}>
        <Heading label="Shop by brand">
          {content?.title ?? "Popular Brands for 2nd Hand Laptops"}
        </Heading>
        <p className={s.intro}>
          {content?.intro ?? (
            <>
              Choosing a trusted brand can make your search for a 2nd hand laptop easier. Laptopex has a
              range of quality laptops online from popular brands like HP, Dell and Lenovo. With wide
              variety of models and configurations, you find a laptop that fits your work, study,
              business and everyday computing needs.
            </>
          )}
        </p>
        <div className={s.brands}>
          {(names.length ? names : Object.keys(brands)).map((brand) => {
            const group = models(items.filter((p) => p.brand === brand)).sort(
              (a, b) => a.price - b.price,
            );
            const [logo, copy] = brands[brand] || [];
            return (
              <article key={brand}>
                <div className={s.between}>
                  {logo ? (
                    <img
                      loading="lazy"
                      src={"/uploads/brands/" + logo + ".webp"}
                      width="80"
                      height="80"
                      alt={brand + " logo"}
                    />
                  ) : (
                    <strong>{brand}</strong>
                  )}
                  {group.length > 0 && <ProductPhoto p={group[0]} size={155} />}
                </div>
                <h3>
                  {brand}{" "}
                  {content
                    ? "Refurbished Laptops"
                    : brand === "Dell"
                      ? "2nd Hand Laptop"
                      : "2nd Hand Laptops"}
                </h3>
                {copy && <p>{copy}</p>}
                {group.length > 0 && (
                  <>
                    <small>{unique(group, "model").slice(0, 2).join(" · ")}</small>
                    <strong>
                      {group.length} {group.length === 1 ? "listing" : "listings"} · From{" "}
                      {money(group[0].price)}
                    </strong>
                    <button
                      className={s.link}
                      onClick={() => {
                        track("laptop_brand", { brand });
                        shop({ brand });
                      }}
                    >
                      Shop {brand} <Icon name="arrow" size={17} />
                    </button>
                  </>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
export function Processors({ items, shop }) {
  return (
    <section className={s.wrap} id="processors">
      <Heading label="Choose your performance">Shop by Processor</Heading>
      <div className={s.processors}>
        {unique(items, "processor").map((processor) => {
          const options = items.filter((p) => p.processor === processor);
          return (
            <button
              key={processor}
              onClick={() => {
                track("laptop_processor", { processor });
                shop({ processor });
              }}
            >
              <Icon name="chip" size={40} />
              <span>
                <strong>{processor}</strong>
                <small>{unique(options, "generation").join(" · ")}</small>
                {options.some((p) => suitable(p, "coding"))
                  ? "Office, multitasking and coding with 16GB+ RAM"
                  : "Study and everyday productivity"}
              </span>
              <b>
                {models(options).length} options <Icon name="arrow" size={17} />
              </b>
            </button>
          );
        })}
      </div>
    </section>
  );
}
