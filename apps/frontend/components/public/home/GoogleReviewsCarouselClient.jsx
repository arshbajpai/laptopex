"use client";

import { useEffect, useMemo, useState } from "react";

function getCardsPerView(width) {
  if (width >= 1280) {
    return 4;
  }
  if (width >= 1024) {
    return 3;
  }
  if (width >= 640) {
    return 2;
  }
  return 1;
}

function getInitial(name) {
  const safeName = String(name || "").trim();
  return safeName ? safeName.slice(0, 1).toUpperCase() : "G";
}

export default function GoogleReviewsCarouselClient({
  reviews = [],
  writeReviewUrl = "https://www.google.com/maps",
}) {
  const [cardsPerView, setCardsPerView] = useState(4);
  const [startIndex, setStartIndex] = useState(0);

  useEffect(() => {
    function handleResize() {
      setCardsPerView(getCardsPerView(window.innerWidth));
    }

    handleResize();
    window.addEventListener("resize", handleResize, { passive: true });
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const maxStartIndex = Math.max(0, reviews.length - cardsPerView);
  const visibleReviews = useMemo(
    () => reviews.slice(startIndex, startIndex + cardsPerView),
    [reviews, startIndex, cardsPerView],
  );

  useEffect(() => {
    setStartIndex((current) => Math.min(current, maxStartIndex));
  }, [maxStartIndex]);

  function handlePrevious() {
    setStartIndex((current) => (current === 0 ? maxStartIndex : current - 1));
  }

  function handleNext() {
    setStartIndex((current) => (current >= maxStartIndex ? 0 : current + 1));
  }

  return (
    <div className="relative mt-8">
      {reviews.length > cardsPerView ? (
        <>
          <button
            type="button"
            onClick={handlePrevious}
            aria-label="Previous reviews"
            className="absolute -left-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-[#d8d8d8] bg-white text-[18px] text-[#555555] shadow-sm transition hover:bg-[#f2f2f2]"
          >
            <span aria-hidden="true">&#8249;</span>
          </button>
          <button
            type="button"
            onClick={handleNext}
            aria-label="Next reviews"
            className="absolute -right-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-[#d8d8d8] bg-white text-[18px] text-[#555555] shadow-sm transition hover:bg-[#f2f2f2]"
          >
            <span aria-hidden="true">&#8250;</span>
          </button>
        </>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {visibleReviews.map((review) => (
          <article key={review.id} className="min-h-[300px] rounded-[18px] bg-[#f2f2f2] p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                {review.imageUrl ? (
                  <img
                    src={review.imageUrl}
                    alt={`${review.name} profile`}
                    width={56}
                    height={56}
                    className="h-14 w-14 rounded-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#d35400] text-[26px] font-semibold leading-none text-white">
                    {getInitial(review.name)}
                  </div>
                )}
                <div>
                  <h4 className="text-[17px] font-bold leading-tight text-black">{review.name}</h4>
                  <p className="mt-1 text-[14px] text-[#666666]">{review.relativeTime || "recently"}</p>
                </div>
              </div>
              <img
                src="https://cdn.trustindex.io/assets/platform/Google/icon.svg"
                alt="Google"
                width={28}
                height={28}
                className="h-7 w-7 object-contain"
                loading="lazy"
              />
            </div>

            <div className="mt-4 flex items-center gap-1 text-[24px] leading-none text-[#f4b400]">
              <span>{"\u2605".repeat(5)}</span>
              <span className="ml-1 text-[14px] text-[#4285f4]">&#10004;</span>
            </div>

            <p
              className="mt-4 text-[15px] leading-[1.5] text-[#111111]"
              style={{
                display: "-webkit-box",
                WebkitLineClamp: 4,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }}
            >
              {review.text}
            </p>
            <a
              href={writeReviewUrl}
              target="_blank"
              rel="noreferrer"
              aria-label={`Read full Google review by ${review.name || "customer"}`}
              className="mt-5 inline-flex text-[16px] text-[#777777] transition hover:text-[#333333]"
            >
              Read full review
            </a>
          </article>
        ))}
      </div>
    </div>
  );
}
