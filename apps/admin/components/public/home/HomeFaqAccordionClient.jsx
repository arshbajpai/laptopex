"use client";

import { useState } from "react";

export default function HomeFaqAccordionClient({ items = [] }) {
  const [openIndex, setOpenIndex] = useState(-1);

  if (!Array.isArray(items) || items.length === 0) {
    return null;
  }

  return (
    <div className="mt-6">
      {items.map((item, index) => {
        const isOpen = openIndex === index;
        return (
          <article
            key={item.question}
            className="mb-[2px] overflow-hidden rounded-[8px] border border-[#e9e9e9] bg-white shadow-[0_2px_6px_rgba(0,0,0,0.05)]"
          >
            <button
              type="button"
              onClick={() => setOpenIndex(isOpen ? -1 : index)}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
            >
              <span className="text-[17.5px] font-semibold leading-[1.4] text-black">{item.question}</span>
              <span className={`text-[18px] text-black transition ${isOpen ? "rotate-180" : ""}`}>
                &#9662;
              </span>
            </button>
            {isOpen ? (
              <div className="border-t border-[#ececec] px-5 py-3 text-[15px] leading-[1.7] text-[#4f4f4f]">
                {item.answer}
              </div>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
