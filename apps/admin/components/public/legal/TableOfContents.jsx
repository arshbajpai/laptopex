"use client";

import { useCallback, useState } from "react";

export default function TableOfContents({ items = [] }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const tocItems = Array.isArray(items) ? items.filter((item) => item?.id && item?.label) : [];

  const onAnchorClick = useCallback((event, targetId) => {
    if (!targetId) {
      return;
    }
    const node = document.getElementById(targetId);
    if (!node) {
      return;
    }
    event.preventDefault();
    node.scrollIntoView({ behavior: "smooth", block: "start" });
    window.history.replaceState(null, "", `#${targetId}`);
    setMobileOpen(false);
  }, []);

  if (tocItems.length === 0) {
    return null;
  }

  return (
    <>
      <aside className="hidden lg:block">
        <div className="sticky top-24 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-700">
            Table of Contents
          </h2>
          <nav className="mt-3 space-y-1">
            {tocItems.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(event) => onAnchorClick(event, item.id)}
                className="block rounded-md px-2 py-1.5 text-sm text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>
      </aside>

      <div className="lg:hidden">
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <button
            type="button"
            onClick={() => setMobileOpen((previous) => !previous)}
            className="flex w-full items-center justify-between rounded-md px-1 py-1 text-left"
          >
            <span className="text-sm font-semibold uppercase tracking-wide text-slate-700">
              Quick Navigation
            </span>
            <span className="text-lg text-slate-500">{mobileOpen ? "-" : "+"}</span>
          </button>

          {mobileOpen ? (
            <nav className="mt-2 space-y-1 border-t border-slate-100 pt-2">
              {tocItems.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(event) => onAnchorClick(event, item.id)}
                  className="block rounded-md px-2 py-1.5 text-sm text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
                >
                  {item.label}
                </a>
              ))}
            </nav>
          ) : null}
        </div>
      </div>
    </>
  );
}

