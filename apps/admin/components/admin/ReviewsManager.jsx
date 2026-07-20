"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { buildStorefrontUrl } from "@/utils/siteBaseUrl";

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

function toDateTimeLocal(value) {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 16);
}

function mediaUrlsToText(items) {
  return Array.isArray(items)
    ? items
        .map((item) => String(item?.url || "").trim())
        .filter(Boolean)
        .join("\n")
    : "";
}

function mediaTextToItems(value) {
  return String(value || "")
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean)
    .map((url) => ({ url }));
}

function buildEditForm(review) {
  return {
    name: review?.name || "",
    email: review?.email || "",
    status: review?.status || "pending",
    createdAt: toDateTimeLocal(review?.createdAt),
    verifiedPurchase: Boolean(review?.verifiedPurchase),
    ratingProductQuality: String(review?.ratings?.productQuality || 5),
    ratingService: String(review?.ratings?.service || 5),
    ratingDelivery: String(review?.ratings?.delivery || 5),
    ratingSupport: String(review?.ratings?.support || 5),
    ratingCondition: review?.customFeedback?.condition ? String(review.customFeedback.condition) : "",
    ratingPerformance: review?.customFeedback?.performance ? String(review.customFeedback.performance) : "",
    ratingBattery: review?.customFeedback?.battery ? String(review.customFeedback.battery) : "",
    comment: review?.comment || "",
    experienceText: review?.customFeedback?.experience || "",
    valueForMoneyText: review?.customFeedback?.valueForMoney || "",
    imageUrls: mediaUrlsToText(review?.images),
    videoUrls: mediaUrlsToText(review?.videos),
  };
}

export default function ReviewsManager() {
  const [status, setStatus] = useState("pending");
  const [search, setSearch] = useState("");
  const [reviews, setReviews] = useState([]);
  const [counts, setCounts] = useState({ pending: 0, approved: 0, rejected: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoadingId, setActionLoadingId] = useState("");
  const [bulkLoading, setBulkLoading] = useState(false);
  const [selectedReviewIds, setSelectedReviewIds] = useState(() => new Set());
  const [editingReview, setEditingReview] = useState(null);
  const [editForm, setEditForm] = useState(() => buildEditForm(null));
  const [editSaving, setEditSaving] = useState(false);
  const [refreshId, setRefreshId] = useState(0);
  const getProductUrl = (slug) => buildStorefrontUrl(`/product/${String(slug || "").trim()}`);
  const selectedIds = Array.from(selectedReviewIds);
  const visibleReviewIds = reviews.map((review) => review.id).filter(Boolean);
  const allVisibleSelected =
    visibleReviewIds.length > 0 && visibleReviewIds.every((id) => selectedReviewIds.has(id));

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
        setSelectedReviewIds(new Set());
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

  function toggleReviewSelection(reviewId) {
    setSelectedReviewIds((previous) => {
      const next = new Set(previous);
      if (next.has(reviewId)) {
        next.delete(reviewId);
      } else {
        next.add(reviewId);
      }
      return next;
    });
  }

  function toggleVisibleSelection() {
    setSelectedReviewIds((previous) => {
      if (allVisibleSelected) {
        return new Set();
      }

      const next = new Set(previous);
      visibleReviewIds.forEach((id) => next.add(id));
      return next;
    });
  }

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

  async function bulkUpdateReviews(updates) {
    if (selectedIds.length === 0) {
      return;
    }

    setBulkLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/reviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ids: selectedIds,
          ...updates,
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload?.success) {
        throw new Error(payload?.message || "Failed to update selected reviews.");
      }
      setSelectedReviewIds(new Set());
      setRefreshId((previous) => previous + 1);
    } catch (updateError) {
      setError(updateError?.message || "Failed to update selected reviews.");
    } finally {
      setBulkLoading(false);
    }
  }

  function openEditReview(review) {
    setError("");
    setEditingReview(review);
    setEditForm(buildEditForm(review));
  }

  function closeEditReview() {
    if (editSaving) {
      return;
    }
    setEditingReview(null);
    setEditForm(buildEditForm(null));
  }

  function setEditField(field, value) {
    setEditForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  async function saveEditReview(event) {
    event.preventDefault();
    if (!editingReview?.id) {
      return;
    }

    setEditSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/reviews/${editingReview.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editForm.name,
          email: editForm.email,
          status: editForm.status,
          createdAt: editForm.createdAt ? new Date(editForm.createdAt).toISOString() : "",
          verifiedPurchase: Boolean(editForm.verifiedPurchase),
          ratingProductQuality: editForm.ratingProductQuality,
          ratingService: editForm.ratingService,
          ratingDelivery: editForm.ratingDelivery,
          ratingSupport: editForm.ratingSupport,
          ratingCondition: editForm.ratingCondition,
          ratingPerformance: editForm.ratingPerformance,
          ratingBattery: editForm.ratingBattery,
          comment: editForm.comment,
          experienceText: editForm.experienceText,
          valueForMoneyText: editForm.valueForMoneyText,
          images: mediaTextToItems(editForm.imageUrls),
          videos: mediaTextToItems(editForm.videoUrls),
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload?.success) {
        throw new Error(payload?.message || "Failed to update review.");
      }
      setEditingReview(null);
      setEditForm(buildEditForm(null));
      setRefreshId((previous) => previous + 1);
    } catch (updateError) {
      setError(updateError?.message || "Failed to update review.");
    } finally {
      setEditSaving(false);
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
          <button type="button" onClick={() => setStatus("rejected")} className={`rounded-lg px-3 py-2 text-sm font-medium ${status === "rejected" ? "bg-slate-900 text-white" : "border border-slate-300 text-slate-700"}`}>Disapproved ({counts.rejected || 0})</button>

          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name/email/comment"
            className="ml-auto w-full max-w-[280px] rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/20"
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
          <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={allVisibleSelected}
              onChange={toggleVisibleSelection}
              disabled={loading || reviews.length === 0 || bulkLoading}
              className="h-4 w-4 rounded border-slate-300"
            />
            Select visible
          </label>
          <span className="text-sm text-slate-500">{selectedIds.length} selected</span>
          <button
            type="button"
            onClick={() => bulkUpdateReviews({ status: "approved" })}
            disabled={selectedIds.length === 0 || bulkLoading}
            className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
          >
            Approve Selected
          </button>
          <button
            type="button"
            onClick={() => bulkUpdateReviews({ status: "rejected" })}
            disabled={selectedIds.length === 0 || bulkLoading}
            className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
          >
            Disapprove Selected
          </button>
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
                <div className="flex min-w-0 gap-3">
                  <input
                    type="checkbox"
                    checked={selectedReviewIds.has(review.id)}
                    onChange={() => toggleReviewSelection(review.id)}
                    disabled={bulkLoading}
                    aria-label={`Select review by ${review.name}`}
                    className="mt-1 h-4 w-4 flex-none rounded border-slate-300"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-slate-900">{review.name}</h2>
                      <StatusBadge value={review.status} />
                      {review.verifiedPurchase ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">Verified</span> : null}
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{review.email}</p>
                    <p className="mt-1 text-xs text-slate-500">{formatDate(review.createdAt)}</p>
                    <p className="mt-2 text-sm font-medium text-slate-800">
                      Product:{" "}
                      <Link
                        href={getProductUrl(review.productSlug)}
                        className="text-[#0B3C5D] hover:underline"
                        target="_blank"
                      >
                        {review.productTitle || "View Product"}
                      </Link>
                    </p>
                    {review?.source?.wpCommentId ? (
                      <p className="mt-1 text-xs text-slate-500">Source: Legacy Import #{review.source.wpCommentId}</p>
                    ) : null}
                  </div>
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
                  onClick={() => openEditReview(review)}
                  disabled={actionLoadingId === review.id || bulkLoading}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
                >
                  Edit
                </button>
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
                  Disapprove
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

      {editingReview ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 px-4 py-8">
          <div className="w-full max-w-4xl rounded-2xl bg-white shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Edit Review</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {editingReview.productTitle || "Product review"}
                </p>
              </div>
              <button
                type="button"
                onClick={closeEditReview}
                disabled={editSaving}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
              >
                Close
              </button>
            </div>

            <form onSubmit={saveEditReview} className="space-y-5 px-5 py-5">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Name</label>
                  <input
                    type="text"
                    value={editForm.name}
                    onChange={(event) => setEditField("name", event.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/20"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Email</label>
                  <input
                    type="email"
                    value={editForm.email}
                    onChange={(event) => setEditField("email", event.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/20"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Status</label>
                  <select
                    value={editForm.status}
                    onChange={(event) => setEditField("status", event.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/20"
                  >
                    <option value="pending">Pending</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Disapproved</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Review Date</label>
                  <input
                    type="datetime-local"
                    value={editForm.createdAt}
                    onChange={(event) => setEditField("createdAt", event.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/20"
                    required
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={editForm.verifiedPurchase}
                  onChange={(event) => setEditField("verifiedPurchase", event.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Verified purchase
              </label>

              <div className="grid gap-4 md:grid-cols-4">
                {[
                  ["ratingProductQuality", "Product Quality"],
                  ["ratingService", "Service"],
                  ["ratingDelivery", "Delivery"],
                  ["ratingSupport", "Support"],
                ].map(([field, label]) => (
                  <div key={field}>
                    <label className="mb-1 block text-sm font-medium text-slate-700">{label}</label>
                    <input
                      type="number"
                      min="1"
                      max="5"
                      step="1"
                      value={editForm[field]}
                      onChange={(event) => setEditField(field, event.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/20"
                      required
                    />
                  </div>
                ))}
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                {[
                  ["ratingCondition", "Condition"],
                  ["ratingPerformance", "Performance"],
                  ["ratingBattery", "Battery"],
                ].map(([field, label]) => (
                  <div key={field}>
                    <label className="mb-1 block text-sm font-medium text-slate-700">{label}</label>
                    <input
                      type="number"
                      min="1"
                      max="5"
                      step="1"
                      value={editForm[field]}
                      onChange={(event) => setEditField(field, event.target.value)}
                      placeholder="Optional"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/20"
                    />
                  </div>
                ))}
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Review Comment</label>
                <textarea
                  rows={5}
                  value={editForm.comment}
                  onChange={(event) => setEditField("comment", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/20"
                />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Experience</label>
                  <textarea
                    rows={3}
                    value={editForm.experienceText}
                    onChange={(event) => setEditField("experienceText", event.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/20"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Value for Money</label>
                  <textarea
                    rows={3}
                    value={editForm.valueForMoneyText}
                    onChange={(event) => setEditField("valueForMoneyText", event.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/20"
                  />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Image URLs</label>
                  <textarea
                    rows={4}
                    value={editForm.imageUrls}
                    onChange={(event) => setEditField("imageUrls", event.target.value)}
                    placeholder="One URL per line"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/20"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Video URLs</label>
                  <textarea
                    rows={4}
                    value={editForm.videoUrls}
                    onChange={(event) => setEditField("videoUrls", event.target.value)}
                    placeholder="One URL per line"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/20"
                  />
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={closeEditReview}
                  disabled={editSaving}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                >
                  {editSaving ? "Saving..." : "Update Review"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </section>
  );
}
