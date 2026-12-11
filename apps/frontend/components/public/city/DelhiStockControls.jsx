"use client";

import { Fragment, useState } from "react";
import { Icon } from "@/app/second-hand-laptop/UI";
import s from "./DelhiStock.module.css";

export default function DelhiStockControls({ items }) {
  const [processor, setProcessor] = useState("");
  const [order, setOrder] = useState("");
  const processors = [...new Set(items.map((item) => item.processor).filter(Boolean))].sort();
  const visible = items.filter((item) => !processor || item.processor === processor);
  if (order) {
    visible.sort((a, b) => order === "low" ? a.price - b.price : b.price - a.price);
  }

  return (
    <>
      <div className={s.toolbar}>
        <div role="group" aria-label="Filter by processor" className={s.filters}>
          {["", ...processors].map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={processor === value}
              onClick={() => setProcessor(value)}
            >
              {value ? "Core " + value : "All models"}
            </button>
          ))}
        </div>
        <span className="sr-only" role="status">
          {visible.length} {visible.length === 1 ? "laptop" : "laptops"}
          {processor && " with Core " + processor}
        </span>
        <label className={s.sort}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M7 20V4m-4 4 4-4 4 4M17 4v16m-4-4 4 4 4-4" />
          </svg>
          <span>{order === "low" ? "Price low to high" : order === "high" ? "Price high to low" : "Sort by"}</span>
          <Icon name="down" size={15} />
          <select aria-label="Sort laptops" value={order} onChange={(e) => setOrder(e.target.value)}>
            <option value="">Featured</option>
            <option value="low">Price low to high</option>
            <option value="high">Price high to low</option>
          </select>
        </label>
      </div>
      <div className={s.grid}>
        {visible.map(({ id, card }) => <Fragment key={id}>{card}</Fragment>)}
      </div>
    </>
  );
}
