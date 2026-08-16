"use client";

import { useState } from "react";
import FaIcon from "@/components/shared/FaIcon";

const PAGE_SIZE = 8;

function mergeById(currentItems, newItems) {
  const seen = new Set(currentItems.map((item) => item.id));
  const merged = [...currentItems];

  for (const item of newItems) {
    if (!item?.id || seen.has(item.id)) {
      continue;
    }
    seen.add(item.id);
    merged.push(item);
  }

  return merged;
}

export default function HappyCustomersFeedClient({
  initialItems = [],
  initialHasMore = false,
  profileUrl = "https://www.instagram.com/laptopexprime/",
  priorityCity = "",
  // Label on the button out to the Instagram profile. Defaulted, so the home
  // page and every city template keep the wording they already ship.
  profileCtaLabel = "View More Instagram",
  // Opt-in glyph before that label. The button has always pointed at Instagram,
  // so the icon is never wrong — it is a flag only so switching it on for the two
  // paid landing pages does not restyle the same button on the home page and the
  // city templates without anyone asking.
  profileCtaIcon = false,
}) {
  const [items, setItems] = useState(initialItems);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLoadMore() {
    if (isLoading || !hasMore) {
      return;
    }

    setIsLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(items.length),
      });
      if (priorityCity) {
        params.set("priorityCity", priorityCity);
      }

      const response = await fetch(`/api/instagram-feed?${params.toString()}`, {
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Failed to load more customer posts.");
      }

      const payload = await response.json();
      const nextItems = Array.isArray(payload?.items) ? payload.items : [];

      setItems((currentItems) => mergeById(currentItems, nextItems));
      setHasMore(Boolean(payload?.hasMore));
    } catch {
      setError("Unable to load more customer posts right now.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <>
      {items.length > 0 ? (
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((item) => (
            <a
              key={item.id}
              href={item.permalink || profileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group block overflow-hidden rounded-[4px] bg-white"
              aria-label="Open customer post"
            >
              <img
                src={item.imageUrl}
                alt={item.altText || item.caption || "Happy customer with LaptopEx"}
                width={Number(item.imageWidth) || 560}
                height={Number(item.imageHeight) || 560}
                className="h-[280px] w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                loading="lazy"
              />
            </a>
          ))}
        </div>
      ) : (
        <p className="mt-6 text-center text-[15px] text-slate-600">
          Customer stories will appear soon.
        </p>
      )}

      {error ? <p className="mt-4 text-center text-[14px] text-rose-600">{error}</p> : null}

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        {hasMore ? (
          <button
            type="button"
            onClick={handleLoadMore}
            disabled={isLoading}
            className="inline-flex items-center justify-center rounded-md bg-[#ff9800] px-8 py-2 text-[15px] font-semibold text-white transition hover:bg-[#e18900] disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isLoading ? "Loading..." : "Load More"}
          </button>
        ) : null}

        <a
          href={profileUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 rounded-md bg-[#333333] px-6 py-2 text-[15px] font-semibold text-white transition hover:bg-[#222222]"
        >
          {profileCtaIcon ? (
            <FaIcon iconClassName="fa-brands fa-instagram" className="text-base" aria-hidden="true" />
          ) : null}
          {profileCtaLabel}
        </a>
      </div>
    </>
  );
}
