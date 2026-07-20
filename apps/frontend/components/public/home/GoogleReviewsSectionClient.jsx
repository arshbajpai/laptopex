"use client";

import { useEffect, useState } from "react";
import GoogleReviewsCarouselClient from "@/components/public/home/GoogleReviewsCarouselClient";

export default function GoogleReviewsSectionClient() {
  const [reviews, setReviews] = useState([]);
  const [subtitle, setSubtitle] = useState(
    "Customer reviews are our strength: Discover our legacy of success today.",
  );
  const [reviewLogoUrl, setReviewLogoUrl] = useState(
    "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2024/03/google-review-logo.webp",
  );
  const [writeReviewUrl, setWriteReviewUrl] = useState("https://www.google.com/maps");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function loadReviews() {
      setIsLoading(true);

      try {
        const response = await fetch("/api/google-reviews?limit=8&placement=home", {
          method: "GET",
          cache: "no-store",
        });
        const payload = await response.json().catch(() => ({}));
        if (cancelled) {
          return;
        }

        setReviews(Array.isArray(payload?.reviews) ? payload.reviews : []);
        setSubtitle(
          String(
            payload?.reviewSubtitle ||
              "Customer reviews are our strength: Discover our legacy of success today.",
          ).trim(),
        );
        setReviewLogoUrl(
          String(
            payload?.reviewLogoUrl ||
              "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2024/03/google-review-logo.webp",
          ).trim(),
        );
        setWriteReviewUrl(
          String(payload?.writeReviewUrlOverride || payload?.pageDetails?.writeReviewUrl || "").trim() ||
            "https://www.google.com/maps",
        );
      } catch {
        if (cancelled) {
          return;
        }
        setReviews([]);
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    loadReviews();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!isLoading && reviews.length === 0) {
    return null;
  }

  return (
    <section className="bg-[#f3f3f3] px-4 py-10">
      <div className="mx-auto max-w-[1200px] rounded-2xl border border-[#d6c07a] bg-[#ead585] px-6 py-10 shadow-[0_10px_30px_rgba(0,0,0,0.06)] md:px-8">
        <div className="text-center">
          <img
            src={reviewLogoUrl}
            alt="Google Reviews"
            width={940}
            height={387}
            className="mx-auto h-auto w-[210px] object-contain"
            loading="lazy"
          />
          <p className="mt-6 text-center text-[20px] font-normal leading-[1.4] text-slate-900">
            {subtitle}
          </p>
        </div>

        {isLoading ? (
          <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={`google-reviews-skeleton-${index + 1}`}
                className="min-h-[300px] rounded-[18px] bg-[#f2f2f2] p-6"
              />
            ))}
          </div>
        ) : (
          <GoogleReviewsCarouselClient reviews={reviews} writeReviewUrl={writeReviewUrl} />
        )}
      </div>
    </section>
  );
}
