"use client";
import { useState, useRef } from "react";
import { attrs, bands, range, models, matches, purposes, identify, money } from "./inventory.mjs";
import { Card, ProductLink, Specs } from "./ProductTools";
import { Heading, Icon, Photo, track } from "./UI";
import s from "./guide.module.css";

export function Finder({ items, tools }) {
  const [step, set] = useState(1),
    [budget, budgetSet] = useState(null),
    [use, setPurpose] = useState(""),
    [specs, change] = useState({});
  const [showAll, expand] = useState(false);
  const ref = useRef();
  function go(n) {
    set(n);
    expand(false);
    requestAnimationFrame(() => {
      ref.current?.focus({ preventScroll: true });
      ref.current?.scrollIntoView({ block: "start" });
    });
  }
  function reset() {
    budgetSet(null);
    setPurpose("");
    change({});
    go(1);
  }
  const within = items.filter((p) => matches(p, { budget })),
    fit = within.filter((p) => matches(p, { use }));
  const matchesAll = models(fit.filter((p) => matches(p, specs))).sort((a, b) => a.price - b.price);
  const options = Object.entries(specs).filter(([, value]) => value);
  const diff = (p) => options.filter(([k, v]) => p[k] !== v);
  const alternatives = models(
    [...fit]
      .sort((a, b) => diff(a).length - diff(b).length || a.price - b.price)
      .filter((p, i, a) => a.findIndex((x) => x.id === p.id) === i),
  ).slice(0, 3);
  function complete(preferences) {
    const count = models(fit.filter((p) => matches(p, preferences))).length;
    track("laptop_finder_complete", { budget: budget || "flexible", use_case: use, result_count: count });
    change(preferences);
    go(4);
  }
  return (
    <section id="finder" tabIndex={-1} ref={ref} className={s.finder}>
      <div className={s.wrap}>
        <div className={s.finderLayout}>
          <div className={s.finderIntro}>
            <Photo name="setup" alt="A home office with a laptop on a sunlit desk" />
            <div>
              <Heading label="Laptop finder">Find Your Perfect Laptop</Heading>
              <p>Answer a few simple questions and discover laptops that match your requirements.</p>
            </div>
          </div>
          <div className={s.questions}>
            <div className={s.between}>
              <b>Step {step} of 4</b>
              <button onClick={reset}>Reset</button>
            </div>
            <progress aria-label="Finder progress" max={4} value={step} />
            {step === 1 && (
              <>
                <h3>Select your budget</h3>
                <div className={s.choices}>
                  {[...bands.filter((b) => items.some((p) => matches(p, { budget: b }))), 0].map((b) => (
                    <button
                      key={b}
                      aria-pressed={budget === b}
                      onClick={() => {
                        if (budget === null) track("laptop_finder_start");
                        track("laptop_budget", { budget: b || "flexible", source: "finder" });
                        budgetSet(b);
                        change({});
                        go(2);
                      }}
                    >
                      {b ? range(b) : "Flexible budget"}
                      <Icon name="arrow" size={16} />
                    </button>
                  ))}
                </div>
              </>
            )}
            {step === 2 && (
              <>
                <h3>What will you use your laptop for?</h3>
                <div className={s.choices}>
                  {Object.entries(purposes).map(([value, label]) => (
                    <button
                      key={value}
                      aria-pressed={value === use}
                      onClick={() => {
                        setPurpose(value);
                        change({});
                        go(3);
                      }}
                    >
                      {label}
                      <Icon name="arrow" size={16} />
                    </button>
                  ))}
                </div>
              </>
            )}
            {step === 3 && (
              <>
                <h3>Select preferred specifications</h3>
                {fit.length > 0 ? (
                  <>
                    <Specs items={fit} value={specs} onChange={change} />
                    <div className={s.actions}>
                      <button className={s.primary} onClick={() => complete(specs)}>
                        {matchesAll.length
                          ? "Show matches (" + matchesAll.length + ")"
                          : "See alternatives"}
                        <Icon name="arrow" />
                      </button>
                      <button className={s.link} onClick={() => complete({})}>
                        Not sure, recommend me
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p>
                      {use === "gaming"
                        ? "We couldn’t find a laptop with dedicated gaming graphics, a recent processor and at least 16GB RAM"
                        : "No laptops meet the recommended specifications for this use"}{" "}
                      {budget ? "in your budget." : "in stock."} Try another use or change your budget to
                      see more options.
                    </p>
                    <button className={s.link} onClick={() => go(1)}>
                      Change budget
                    </button>
                  </>
                )}
              </>
            )}
            {step === 4 && (
              <>
                <h3 aria-live="polite">
                  {matchesAll.length} matching {matchesAll.length === 1 ? "laptop" : "laptops"}
                </h3>
                <p>
                  {[
                    budget ? range(budget) : "Flexible budget",
                    purposes[use],
                    ...options.map(([, v]) => v),
                  ].join(" · ")}
                </p>
                {!matchesAll.length && (
                  <p>
                    These alternatives still fit your budget and workload. Check the differences shown
                    above each laptop.
                  </p>
                )}
                <button className={s.link} onClick={() => go(3)}>
                  Modify requirements <Icon name="tune" size={17} />
                </button>
              </>
            )}
            {step > 1 && (
              <button className={s.link} onClick={() => go(step - 1)}>
                <Icon name="back" size={16} />
                Back
              </button>
            )}
          </div>
        </div>
        {step === 4 && (
          <>
            <div className={s.cards}>
              {(matchesAll.length ? (showAll ? matchesAll : matchesAll.slice(0, 4)) : alternatives).map(
                (p) => (
                  <div key={p.key}>
                    {!matchesAll.length && (
                      <p className={s.difference}>
                        {diff(p)
                          .map(([k, v]) => attrs[k] + " is " + (p[k] || "unlisted") + " instead of " + v)
                          .join(". ")}
                      </p>
                    )}
                    <Card p={p} tools={tools} />
                  </div>
                ),
              )}
            </div>
            {matchesAll.length > 4 && (
              <button className={s.secondary} onClick={() => expand(!showAll)}>
                {showAll ? "Show fewer" : "Show all matches"}
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}

export function Savings({ items }) {
  const [id, select] = useState(items[0].key),
    [input, edit] = useState("");
  const p = items.find((x) => x.key === id);
  const price = Number(input),
    valid = price > 0 && Number.isFinite(price) && price <= 99999999;
  const delta = price - p.price,
    saved = Math.max(0, delta);
  const last = useRef("");
  function capture() {
    if (valid && last.current !== id + input) {
      track("laptop_savings_calculated", { item_id: p.id });
      last.current = id + input;
    }
  }
  return (
    <section id="savings" className={s.tinted}>
      <div className={s.wrap}>
        <div className={s.split}>
          <div>
            <Heading label="Savings calculator">Discover How Much You Could Save</Heading>
            <label className={s.field}>
              Choose an available laptop
              <select value={id} onChange={(e) => select(e.target.value)}>
                {items.map((x) => (
                  <option key={x.key} value={x.key}>
                    {identify(x)}
                  </option>
                ))}
              </select>
            </label>
            <label className={s.field}>
              Comparable new laptop price (₹)
              <input
                type="number"
                inputMode="decimal"
                min="1"
                max="99999999"
                placeholder="Enter the price you found"
                value={input}
                onChange={(e) => edit(e.target.value)}
                onBlur={capture}
                onKeyDown={(e) => {
                  if (e.key === "Enter") capture();
                }}
              />
            </label>
            <p>Use a quote for similar memory, storage, processor and warranty coverage.</p>
          </div>
          <div className={s.chart} aria-live="polite">
            <b>{p.model}</b>
            <p>Laptopex · {money(p.price)}</p>
            <div className={s.bar}>
              <span style={{ width: (valid ? (p.price / Math.max(price, p.price)) * 100 : 100) + "%" }} />
            </div>
            <p>Your new laptop quote · {valid ? money(price) : "—"}</p>
            <div className={s.bar}>
              <span style={{ width: (valid ? (price / Math.max(price, p.price)) * 100 : 0) + "%" }} />
            </div>
            {valid ? (
              <>
                <strong>
                  {money(saved)} potential savings ({((saved / price) * 100).toFixed(1)}%)
                </strong>
                <p>
                  Price difference of {money(Math.abs(delta))}.{" "}
                  {delta < 0
                    ? "Your new laptop quote is lower."
                    : delta === 0
                      ? "Both prices are equal."
                      : "Based on the price you entered."}
                </p>
              </>
            ) : (
              <p>
                {input
                  ? "Enter a positive price up to eight digits."
                  : "Enter your quote to compare both prices."}
              </p>
            )}
            <ProductLink p={p} className={s.primary}>
              View this laptop <Icon name="arrow" />
            </ProductLink>
          </div>
        </div>
      </div>
    </section>
  );
}
