"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

function formatDate(value) {
  if (!value) {
    return "-";
  }
  try {
    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(value));
  } catch {
    return "-";
  }
}

function StatusBadge({ value }) {
  const normalized = String(value || "").toLowerCase();
  const className =
    normalized === "approved"
      ? "border-emerald-200 bg-emerald-100 text-emerald-700"
      : normalized === "rejected"
        ? "border-rose-200 bg-rose-100 text-rose-700"
        : "border-amber-200 bg-amber-100 text-amber-700";
  return <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${className}`}>{normalized || "pending"}</span>;
}

export default function ReviewsManager() {
  const [status, setStatus] = useState("pending");
  const [search, setSearch] = useState("");
  const [reviews, setReviews] = useState([]);
  const [counts, setCounts] = useState({ pending: 0, approved: 0, rejected: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoadingId, setActionLoadingId] = useState("");
  const [refreshId, setRefreshId] = useState(0);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams();
        params.set("status", status);
        if (search.trim()) {
          params.set("search", search.trim());
        }
        params.set("limit", "50");

        const response = await fetch(`/api/admin/reviews?${params.toString()}`, {
          cache: "no-store",
        });
        const payload = await response.json();
        if (!active) {
          return;
        }
        if (!response.ok || !payload?.success) {
          throw new Error(payload?.message || "Failed to load reviews.");
        }
        setReviews(Array.isArray(payload?.reviews) ? payload.reviews : []);
        setCounts(payload?.counts || { pending: 0, approved: 0, rejected: 0 });
      } catch (loadError) {
        if (active) {
          setError(loadError?.message || "Failed to load reviews.");
          setReviews([]);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [status, search, refreshId]);

  async function updateReview(reviewId, updates) {
    setActionLoadingId(reviewId);
    setError("");
    try {
      const response = await fetch(`/api/admin/reviews/${reviewId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
      const payload = await response.json();
      if (!response.ok || !payload?.success) {
        throw new Error(payload?.message || "Failed to update review.");
      }
      setRefreshId((previous) => previous + 1);
    } catch (updateError) {
      setError(updateError?.message || "Failed to update review.");
    } finally {
      setActionLoadingId("");
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-slate-900">Product Reviews</h1>
        <p className="text-sm text-slate-500">Moderate customer reviews before publishing.</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setStatus("pending")} className={`rounded-lg px-3 py-2 text-sm font-medium ${status === "pending" ? "bg-slate-900 text-white" : "border border-slate-300 text-slate-700"}`}>Pending ({counts.pending || 0})</button>
          <button type="button" onClick={() => setStatus("approved")} className={`rounded-lg px-3 py-2 text-sm font-medium ${status === "approved" ? "bg-slate-900 text-white" : "border border-slate-300 text-slate-700"}`}>Approved ({counts.approved || 0})</button>
          <button type="button" onClick={() => setStatus("rejected")} className={`rounded-lg px-3 py-2 text-sm font-medium ${status === "rejected" ? "bg-slate-900 text-white" : "border border-slate-300 text-slate-700"}`}>Rejected ({counts.rejected || 0})</button>

          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name/email/comment"
            className="ml-auto w-full max-w-[280px] rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/20"
          />
        </div>
      </div>

      {error ? <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p> : null}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {reviews.map((review) => (
            <article key={review.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-slate-900">{review.name}</h2>
                    <StatusBadge value={review.status} />
                    {review.verifiedPurchase ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">Verified</span> : null}
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{review.email}</p>
                  <p className="mt-1 text-xs text-slate-500">{formatDate(review.createdAt)}</p>
                  <p className="mt-2 text-sm font-medium text-slate-800">
                    Product:{" "}
                    <Link href={`/product/${review.productSlug}`} className="text-[#0B3C5D] hover:underline" target="_blank">
                      {review.productTitle || "View Product"}
                    </Link>
                  </p>
                  {review?.source?.platform === "wordpress" && review?.source?.wpCommentId ? (
                    <p className="mt-1 text-xs text-slate-500">Source: WordPress #{review.source.wpCommentId}</p>
                  ) : null}
                </div>

                <div className="text-right">
                  <p className="text-xl font-bold text-slate-900">{Number(review.averageRating || 0).toFixed(1)}â˜…</p>
                  <p className="text-xs text-slate-500">PQ {review.ratings?.productQuality || 0} Â· Service {review.ratings?.service || 0} Â· Delivery {review.ratings?.delivery || 0} Â· Support {review.ratings?.support || 0}</p>
                </div>
              </div>

              {review.comment ? <p className="mt-3 whitespace-pre-line rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{review.comment}</p> : null}
              {(review?.customFeedback?.condition ||
                review?.customFeedback?.performance ||
                review?.customFeedback?.battery ||
                review?.customFeedback?.experience ||
                review?.customFeedback?.valueForMoney) ? (
                <div className="mt-3 grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 sm:grid-cols-2">
                  {review?.customFeedback?.condition ? <p>Condition: <span className="font-semibold">{review.customFeedback.condition}/5</span></p> : null}
                  {review?.customFeedback?.performance ? <p>Performance: <span className="font-semibold">{review.customFeedback.performance}/5</span></p> : null}
                  {review?.customFeedback?.battery ? <p>Battery: <span className="font-semibold">{review.customFeedback.battery}/5</span></p> : null}
                  {review?.customFeedback?.experience ? <p>Experiance: <span className="font-semibold">{review.customFeedback.experience}</span></p> : null}
                  {review?.customFeedback?.valueForMoney ? <p>Value for money: <span className="font-semibold">{review.customFeedback.valueForMoney}</span></p> : null}
                </div>
              ) : null}

              {Array.isArray(review.images) && review.images.length > 0 ? (
                <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {review.images.map((item, index) => (
                    <a key={`${item.url}-${index}`} href={item.url} target="_blank" rel="noreferrer" className="overflow-hidden rounded-lg border border-slate-200">
                      <Image
                        src={item.url}
                        alt={item.fileName || `review-${index + 1}`}
                        width={160}
                        height={64}
                        unoptimized
                        className="h-16 w-full object-cover"
                      />
                    </a>
                  ))}
                </div>
              ) : null}

              {Array.isArray(review.videos) && review.videos.length > 0 ? (
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {review.videos.map((item, index) => (
                    <video key={`${item.url}-${index}`} src={item.url} controls className="h-28 w-full rounded-lg border border-slate-200 bg-black object-cover" />
                  ))}
                </div>
              ) : null}

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateReview(review.id, { status: "approved" })}
                  disabled={actionLoadingId === review.id}
                  className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => updateReview(review.id, { status: "rejected" })}
                  disabled={actionLoadingId === review.id}
                  className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
                >
                  Reject
                </button>
                <button
                  type="button"
                  onClick={() => updateReview(review.id, { verifiedPurchase: !Boolean(review.verifiedPurchase) })}
                  disabled={actionLoadingId === review.id}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
                >
                  {review.verifiedPurchase ? "Unmark Verified" : "Mark Verified"}
                </button>
              </div>
            </article>
          ))}

          {!loading && reviews.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
              No reviews found.
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
