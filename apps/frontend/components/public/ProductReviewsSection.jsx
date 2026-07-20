"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  fetchFormConfiguration,
  getDefaultFormConfiguration,
} from "@/utils/formConfigurationClient";

const CATEGORY_KEYS = [
  { id: "ratingProductQuality", label: "Product Quality" },
  { id: "ratingService", label: "LaptopEx Service" },
  { id: "ratingDelivery", label: "Delivery Experience" },
  { id: "ratingSupport", label: "After Sales Support" },
];
const REVIEW_FORM_KEY = "product-review-form";

const SORT_OPTIONS = [
  { value: "recent", label: "Most Recent" },
  { value: "highest", label: "Highest Rating" },
  { value: "lowest", label: "Lowest Rating" },
];

const EMPTY_SUMMARY = {
  averageRating: 0,
  totalReviews: 0,
  categoryAverages: {
    productQuality: 0,
    service: 0,
    delivery: 0,
    support: 0,
  },
  breakdown: {
    5: 0,
    4: 0,
    3: 0,
    2: 0,
    1: 0,
  },
};

function toNumber(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return 0;
  }
  return parsed;
}

function normalizeText(value) {
  return String(value || "").trim();
}

function mergeSummary(summary) {
  if (!summary || typeof summary !== "object") {
    return { ...EMPTY_SUMMARY };
  }

  return {
    averageRating: toNumber(summary.averageRating),
    totalReviews: toNumber(summary.totalReviews),
    categoryAverages: {
      productQuality: toNumber(summary?.categoryAverages?.productQuality),
      service: toNumber(summary?.categoryAverages?.service),
      delivery: toNumber(summary?.categoryAverages?.delivery),
      support: toNumber(summary?.categoryAverages?.support),
    },
    breakdown: {
      5: toNumber(summary?.breakdown?.[5]),
      4: toNumber(summary?.breakdown?.[4]),
      3: toNumber(summary?.breakdown?.[3]),
      2: toNumber(summary?.breakdown?.[2]),
      1: toNumber(summary?.breakdown?.[1]),
    },
  };
}

function formatDate(value) {
  if (!value) {
    return "";
  }

  try {
    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(new Date(value));
  } catch {
    return "";
  }
}

function formatFileSize(bytes) {
  const value = Number(bytes) || 0;
  if (value >= 1024 * 1024) {
    return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (value >= 1024) {
    return `${(value / 1024).toFixed(1)} KB`;
  }
  return `${value} B`;
}

function normalizeReview(item) {
  const images = Array.isArray(item?.images)
    ? item.images
        .map((media) => ({ ...media, type: "image" }))
        .filter((media) => typeof media?.url === "string" && media.url.trim())
    : [];

  const videos = Array.isArray(item?.videos)
    ? item.videos
        .map((media) => ({ ...media, type: "video" }))
        .filter((media) => typeof media?.url === "string" && media.url.trim())
    : [];

  return {
    id: String(item?.id || ""),
    name: String(item?.name || "Customer").trim() || "Customer",
    createdAt: item?.createdAt || null,
    verifiedPurchase: Boolean(item?.verifiedPurchase),
    averageRating: toNumber(item?.averageRating),
    ratings: {
      productQuality: toNumber(item?.ratings?.productQuality),
      service: toNumber(item?.ratings?.service),
      delivery: toNumber(item?.ratings?.delivery),
      support: toNumber(item?.ratings?.support),
    },
    customFeedback: {
      condition: toNumber(item?.customFeedback?.condition),
      performance: toNumber(item?.customFeedback?.performance),
      battery: toNumber(item?.customFeedback?.battery),
      experience: String(item?.customFeedback?.experience || "").trim(),
      valueForMoney: String(item?.customFeedback?.valueForMoney || "").trim(),
    },
    comment: String(item?.comment || "").trim(),
    media: [...images, ...videos],
  };
}

function resolveConfigField(fields, key) {
  return Array.isArray(fields) ? fields.find((field) => field?.key === key) || null : null;
}

function resolveFieldLabel(fields, key, fallback) {
  return normalizeText(resolveConfigField(fields, key)?.label) || fallback;
}

function resolveFieldPlaceholder(fields, key, fallback) {
  return normalizeText(resolveConfigField(fields, key)?.placeholder) || fallback;
}

function getReviewSubmitErrorMessage(error) {
  const message = normalizeText(error?.message);
  if (/is not a function/i.test(message)) {
    return "Captcha verification could not be completed. Please refresh the page and try again.";
  }
  return message || "Failed to submit review.";
}

function StarDisplay({ value = 0, size = "normal" }) {
  const safe = Math.max(0, Math.min(5, Number(value) || 0));
  const classes = size === "large" ? "h-5 w-5" : "h-4 w-4";

  return (
    <div className="inline-flex items-center gap-0.5">
      {Array.from({ length: 5 }).map((_, index) => (
        <svg
          key={index}
          viewBox="0 0 20 20"
          className={`${classes} ${safe >= index + 1 ? "fill-amber-400 text-amber-400" : "fill-slate-200 text-slate-200"}`}
          aria-hidden="true"
        >
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 0 0 .95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.035a1 1 0 0 0-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.539 1.118l-2.8-2.034a1 1 0 0 0-1.176 0l-2.8 2.034c-.783.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 0 0-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81H7.03a1 1 0 0 0 .95-.69l1.07-3.292Z" />
        </svg>
      ))}
    </div>
  );
}

function RatingInput({ label, value, onChange }) {
  const [hoverValue, setHoverValue] = useState(0);

  return (
    <div>
      <p className="text-sm font-medium text-slate-700">{label}</p>
      <div className="mt-2 flex items-center gap-1" onMouseLeave={() => setHoverValue(0)}>
        {Array.from({ length: 5 }).map((_, index) => {
          const current = index + 1;
          const active = (hoverValue || value) >= current;
          return (
            <button
              key={current}
              type="button"
              onMouseEnter={() => setHoverValue(current)}
              onClick={() => onChange(current)}
              className="rounded-md p-1.5 transition-transform hover:scale-110"
              aria-label={`${label}: ${current} star`}
            >
              <svg
                viewBox="0 0 20 20"
                aria-hidden="true"
                className={`h-4 w-4 transition-transform duration-150 ${active ? "fill-amber-400 text-amber-400" : "fill-slate-200 text-slate-200"}`}
              >
                <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 0 0 .95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.035a1 1 0 0 0-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.539 1.118l-2.8-2.034a1 1 0 0 0-1.176 0l-2.8 2.034c-.783.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 0 0-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81H7.03a1 1 0 0 0 .95-.69l1.07-3.292Z" />
              </svg>
            </button>
          );
        })}
        <span className="ml-2 text-xs font-semibold text-slate-500">{value}/5</span>
      </div>
    </div>
  );
}

function MediaLightbox({ open, items, index, title, onClose, onNext, onPrevious }) {
  if (!open || !items.length) {
    return null;
  }

  const activeItem = items[index];

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/80 p-4" role="dialog" aria-modal="true">
      <button type="button" className="absolute inset-0" aria-label="Close" onClick={onClose} />
      <div className="relative z-10 w-full max-w-5xl rounded-2xl bg-white p-3 shadow-2xl sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-sm font-medium text-slate-600">{title}</p>
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100">Close</button>
        </div>

        <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
          {activeItem?.type === "video" ? (
            <video src={activeItem.url} controls className="h-[60vh] w-full bg-black object-contain" />
          ) : (
            <Image src={activeItem?.url} alt={activeItem?.fileName || "Review media"} width={640} height={360} unoptimized className="h-[60vh] w-full object-contain" />
          )}
        </div>

        {items.length > 1 ? (
          <>
            <button type="button" onClick={onPrevious} className="absolute left-4 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2 text-slate-900 shadow transition hover:bg-white" aria-label="Previous">
              <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5"><path fillRule="evenodd" d="M12.78 4.22a.75.75 0 0 1 0 1.06L8.06 10l4.72 4.72a.75.75 0 1 1-1.06 1.06l-5.25-5.25a.75.75 0 0 1 0-1.06l5.25-5.25a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
            </button>
            <button type="button" onClick={onNext} className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2 text-slate-900 shadow transition hover:bg-white" aria-label="Next">
              <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5"><path fillRule="evenodd" d="M7.22 15.78a.75.75 0 0 1 0-1.06L11.94 10 7.22 5.28a.75.75 0 1 1 1.06-1.06l5.25 5.25a.75.75 0 0 1 0 1.06l-5.25 5.25a.75.75 0 0 1-1.06 0Z" clipRule="evenodd" /></svg>
            </button>
          </>
        ) : null}

        {activeItem ? (
          <p className="mt-3 text-xs text-slate-500">
            {activeItem.fileName || "Media"} {activeItem.sizeBytes ? `Ã¢â‚¬Â¢ ${formatFileSize(activeItem.sizeBytes)}` : ""}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export default function ProductReviewsSection({ productId, productTitle, initialSummary }) {
  const [reviewFormConfig, setReviewFormConfig] = useState(() =>
    getDefaultFormConfiguration(REVIEW_FORM_KEY),
  );
  const [summary, setSummary] = useState(() => mergeSummary(initialSummary));
  const [reviews, setReviews] = useState([]);
  const [gallery, setGallery] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  const [sortBy, setSortBy] = useState("recent");
  const [withPhotos, setWithPhotos] = useState(false);
  const [withVideos, setWithVideos] = useState(false);
  const [ratingFilter, setRatingFilter] = useState(false);
  const [pagination, setPagination] = useState({ page: 1, hasMore: false });

  const [form, setForm] = useState({
    name: "",
    email: "",
    comment: "",
    consent: false,
    ratingProductQuality: 0,
    ratingService: 0,
    ratingDelivery: 0,
    ratingSupport: 0,
    experienceText: "",
    valueForMoneyText: "",
  });
  const [imageFiles, setImageFiles] = useState([]);
  const [videoFile, setVideoFile] = useState(null);
  const [submitError, setSubmitError] = useState("");
  const [submitSuccess, setSubmitSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [lightbox, setLightbox] = useState({ open: false, items: [], index: 0, title: "" });
  const requestIdRef = useRef(0);

  const imagePreviewUrls = useMemo(
    () => imageFiles.map((file) => ({ file, url: URL.createObjectURL(file) })),
    [imageFiles],
  );

  const videoPreviewUrl = useMemo(() => (videoFile ? URL.createObjectURL(videoFile) : ""), [videoFile]);

  useEffect(() => {
    return () => {
      imagePreviewUrls.forEach((item) => URL.revokeObjectURL(item.url));
      if (videoPreviewUrl) {
        URL.revokeObjectURL(videoPreviewUrl);
      }
    };
  }, [imagePreviewUrls, videoPreviewUrl]);

  useEffect(() => {
    let mounted = true;

    async function loadFormConfig() {
      const resolved = await fetchFormConfiguration(REVIEW_FORM_KEY);
      if (mounted) {
        setReviewFormConfig(resolved);
      }
    }

    loadFormConfig();

    return () => {
      mounted = false;
    };
  }, []);

  async function loadReviews({ page = 1, append = false } = {}) {
    if (!productId) {
      return;
    }

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;

    if (append) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }

    try {
      const params = new URLSearchParams();
      params.set("productId", productId);
      params.set("page", String(page));
      params.set("limit", "6");
      params.set("sort", sortBy);
      if (withPhotos) {
        params.set("withPhotos", "true");
      }
      if (withVideos) {
        params.set("withVideos", "true");
      }
      if (ratingFilter) {
        params.set("rating", "5");
      }

      const response = await fetch(`/api/reviews?${params.toString()}`, { cache: "no-store" });
      const payload = await response.json();

      if (requestIdRef.current !== requestId) {
        return;
      }

      if (!response.ok || !payload?.success) {
        throw new Error(payload?.message || "Failed to load reviews.");
      }

      const next = Array.isArray(payload?.reviews) ? payload.reviews.map(normalizeReview) : [];
      setSummary(mergeSummary(payload?.summary));
      setReviews((previous) => (append ? [...previous, ...next] : next));
      if (!append) {
        setGallery(Array.isArray(payload?.gallery) ? payload.gallery : []);
      }

      setPagination({
        page: Number(payload?.pagination?.page) || page,
        hasMore: Boolean(payload?.pagination?.hasMore),
      });
      setError("");
    } catch (loadError) {
      setError(loadError?.message || "Failed to load reviews.");
      if (!append) {
        setReviews([]);
      }
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    loadReviews({ page: 1, append: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, sortBy, withPhotos, withVideos, ratingFilter]);

  const reviewFormEnabled = reviewFormConfig?.enabled !== false;
  const sectionHeading =
    normalizeText(reviewFormConfig?.content?.formHeading) || "Ratings & Reviews";
  const sectionDescription =
    normalizeText(reviewFormConfig?.content?.formDescription) ||
    `Real buyer feedback for ${productTitle}`;
  const formHeading = normalizeText(reviewFormConfig?.content?.heading) || "Write a Review";
  const formDescription = normalizeText(reviewFormConfig?.content?.description);
  const submitLabel = normalizeText(reviewFormConfig?.submitLabel) || "Submit Review";
  const submittingLabel =
    normalizeText(reviewFormConfig?.submittingLabel) || "Submitting...";
  const reviewSuccessMessage =
    normalizeText(reviewFormConfig?.successMessage) ||
    "Thank you! Your review will be published after admin approval.";
  const fieldLabels = {
    name: resolveFieldLabel(reviewFormConfig?.fields, "name", "Name *"),
    email: resolveFieldLabel(reviewFormConfig?.fields, "email", "Email *"),
    comment: resolveFieldLabel(reviewFormConfig?.fields, "comment", "Comment (optional)"),
    experienceText: resolveFieldLabel(
      reviewFormConfig?.fields,
      "experienceText",
      "Experience (optional)",
    ),
    valueForMoneyText: resolveFieldLabel(
      reviewFormConfig?.fields,
      "valueForMoneyText",
      "Value for Money (optional)",
    ),
    images: resolveFieldLabel(reviewFormConfig?.fields, "images", "Images (max 5)"),
    videos: resolveFieldLabel(reviewFormConfig?.fields, "videos", "Video (max 1, 20MB)"),
    consent: resolveFieldLabel(
      reviewFormConfig?.fields,
      "consent",
      "I confirm this review is based on my purchase.",
    ),
  };
  const ratingCategories = CATEGORY_KEYS.map((item) => ({
    ...item,
    label: resolveFieldLabel(reviewFormConfig?.fields, item.id, item.label),
  }));

  function setFormField(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  function onSelectImages(event) {
    const files = Array.from(event.target.files || []);
    const valid = files.filter((file) => ["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(String(file.type || "").toLowerCase()));
    setImageFiles((previous) => [...previous, ...valid].slice(0, 5));
  }

  function onSelectVideo(event) {
    setSubmitError("");
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    const type = String(file.type || "").toLowerCase();
    if (!["video/mp4", "video/webm", "video/quicktime"].includes(type)) {
      setSubmitError("Only MP4, WEBM or MOV videos are allowed.");
      return;
    }

    if ((Number(file.size) || 0) > 20 * 1024 * 1024) {
      setSubmitError("Video must be 20MB or less.");
      return;
    }

    setVideoFile(file);
  }

  async function submitReview(event) {
    event.preventDefault();
    setSubmitError("");
    setSubmitSuccess("");

    if (!form.name.trim()) {
      setSubmitError(`${fieldLabels.name} is required.`);
      return;
    }
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setSubmitError(`Valid ${fieldLabels.email.toLowerCase()} is required.`);
      return;
    }
    if (!ratingCategories.every((item) => Number(form[item.id]) >= 1 && Number(form[item.id]) <= 5)) {
      setSubmitError("Please rate all categories.");
      return;
    }
    if (!form.consent) {
      setSubmitError(`Please confirm: ${fieldLabels.consent}`);
      return;
    }

    setSubmitting(true);

    try {
      const payload = new FormData();
      payload.set("productId", productId);
      payload.set("name", form.name.trim());
      payload.set("email", form.email.trim());
      payload.set("comment", form.comment.trim());
      payload.set("consent", form.consent ? "true" : "false");
      payload.set("ratingProductQuality", String(form.ratingProductQuality));
      payload.set("ratingService", String(form.ratingService));
      payload.set("ratingDelivery", String(form.ratingDelivery));
      payload.set("ratingSupport", String(form.ratingSupport));
      payload.set("ratingCondition", String(form.ratingProductQuality));
      payload.set("ratingPerformance", String(form.ratingService));
      payload.set("ratingBattery", String(form.ratingDelivery));
      payload.set("experienceText", form.experienceText.trim());
      payload.set("valueForMoneyText", form.valueForMoneyText.trim());

      imageFiles.forEach((file) => payload.append("images", file));
      if (videoFile) {
        payload.append("videos", videoFile);
      }

      const response = await fetch("/api/reviews", { method: "POST", body: payload });
      const data = await response.json();
      if (!response.ok || !data?.success) {
        throw new Error(data?.message || "Failed to submit review.");
      }

      setSubmitSuccess(data?.message || reviewSuccessMessage);
      setForm({
        name: "",
        email: "",
        comment: "",
        consent: false,
        ratingProductQuality: 0,
        ratingService: 0,
        ratingDelivery: 0,
        ratingSupport: 0,
        experienceText: "",
        valueForMoneyText: "",
      });
      setImageFiles([]);
      setVideoFile(null);
    } catch (reviewError) {
      setSubmitError(getReviewSubmitErrorMessage(reviewError));
    } finally {
      setSubmitting(false);
    }
  }

  const averageLabel = summary.totalReviews > 0 ? summary.averageRating.toFixed(1) : "0.0";

  function openMediaModal(items, index, title) {
    if (!Array.isArray(items) || items.length === 0) {
      return;
    }
    setLightbox({ open: true, items, index, title });
  }

  return (
    <section id="product-reviews" className="mt-8 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 md:rounded-2xl md:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 sm:text-2xl">{sectionHeading}</h2>
          <p className="mt-1 text-sm text-slate-600">{sectionDescription}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <p className="text-3xl font-bold text-slate-900">{averageLabel}</p>
          <div className="mt-1 flex items-center gap-2">
            <StarDisplay value={Math.round(summary.averageRating)} size="large" />
            <p className="text-sm text-slate-600">({summary.totalReviews} reviews)</p>
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_1fr]">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-700">Rating Breakdown</h3>
          <div className="mt-3 space-y-2">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = Number(summary?.breakdown?.[star]) || 0;
              const total = Number(summary?.totalReviews) || 0;
              const width = total > 0 ? Math.round((count / total) * 100) : 0;
              return (
                <div key={star} className="grid grid-cols-[38px_1fr_42px] items-center gap-2 text-sm">
                  <span className="font-medium text-slate-700">{star}?</span>
                  <div className="h-2 rounded-full bg-slate-200">
                    <div className="h-2 rounded-full bg-amber-400 transition-all duration-300" style={{ width: `${width}%` }} />
                  </div>
                  <span className="text-right text-xs text-slate-500">{count}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-700">Category Rating</h3>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2"><p className="text-xs uppercase tracking-wide text-slate-500">{ratingCategories[0].label}</p><p className="mt-1 text-sm font-semibold text-slate-900">{summary.categoryAverages.productQuality.toFixed(1)}/5</p></div>
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2"><p className="text-xs uppercase tracking-wide text-slate-500">{ratingCategories[1].label}</p><p className="mt-1 text-sm font-semibold text-slate-900">{summary.categoryAverages.service.toFixed(1)}/5</p></div>
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2"><p className="text-xs uppercase tracking-wide text-slate-500">{ratingCategories[2].label}</p><p className="mt-1 text-sm font-semibold text-slate-900">{summary.categoryAverages.delivery.toFixed(1)}/5</p></div>
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2"><p className="text-xs uppercase tracking-wide text-slate-500">{ratingCategories[3].label}</p><p className="mt-1 text-sm font-semibold text-slate-900">{summary.categoryAverages.support.toFixed(1)}/5</p></div>
          </div>
        </div>
      </div>

      {gallery.length > 0 ? (
        <div className="mt-6">
          <h3 className="text-base font-semibold text-slate-900">Customer Media</h3>
          <div className="mt-3 flex gap-3 overflow-x-auto pb-2">
            {gallery.map((item, index) => (
              <button type="button" key={`${item.url}-${index}`} onClick={() => openMediaModal(gallery, index, "Customer Media")} className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 transition hover:scale-[1.03]">
                {item.type === "video" ? <video src={item.url} className="h-full w-full object-cover" muted /> : <Image src={item.url} alt={item.fileName || "Customer media"} width={640} height={360} unoptimized className="h-full w-full object-cover" />}
                <span className="absolute inset-0 bg-slate-900/0 transition group-hover:bg-slate-900/20" />
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className={`mt-7 grid gap-6 ${reviewFormEnabled ? "xl:grid-cols-[1.1fr_1fr]" : ""}`}>
        {reviewFormEnabled ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
            <div className="space-y-1">
              <h3 className="text-lg font-semibold text-slate-900">{formHeading}</h3>
              {formDescription ? <p className="text-sm text-slate-600">{formDescription}</p> : null}
            </div>
          <form className="mt-4 space-y-4" onSubmit={submitReview}>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">{fieldLabels.name}</label>
                <input type="text" value={form.name} onChange={(event) => setFormField("name", event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-[#0B3C5D] focus:ring-2 focus:ring-[#0B3C5D]/20" placeholder={resolveFieldPlaceholder(reviewFormConfig?.fields, "name", "Name")} required />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">{fieldLabels.email}</label>
                <input type="email" value={form.email} onChange={(event) => setFormField("email", event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-[#0B3C5D] focus:ring-2 focus:ring-[#0B3C5D]/20" placeholder={resolveFieldPlaceholder(reviewFormConfig?.fields, "email", "Email")} required />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {ratingCategories.map((item) => (
                <RatingInput key={item.id} label={item.label} value={Number(form[item.id]) || 0} onChange={(value) => setFormField(item.id, value)} />
              ))}
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">{fieldLabels.comment}</label>
              <textarea rows={4} value={form.comment} onChange={(event) => setFormField("comment", event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-[#0B3C5D] focus:ring-2 focus:ring-[#0B3C5D]/20" placeholder={resolveFieldPlaceholder(reviewFormConfig?.fields, "comment", "Share your experience")} />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">{fieldLabels.experienceText}</label>
                <input type="text" value={form.experienceText} onChange={(event) => setFormField("experienceText", event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-[#0B3C5D] focus:ring-2 focus:ring-[#0B3C5D]/20" placeholder={resolveFieldPlaceholder(reviewFormConfig?.fields, "experienceText", "Very smooth")} />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">{fieldLabels.valueForMoneyText}</label>
                <input type="text" value={form.valueForMoneyText} onChange={(event) => setFormField("valueForMoneyText", event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-[#0B3C5D] focus:ring-2 focus:ring-[#0B3C5D]/20" placeholder={resolveFieldPlaceholder(reviewFormConfig?.fields, "valueForMoneyText", "Yes")} />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">{fieldLabels.images}</label>
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={onSelectImages} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900" />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">{fieldLabels.videos}</label>
                <input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={onSelectVideo} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900" />
              </div>
            </div>

            {imagePreviewUrls.length > 0 ? (
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                {imagePreviewUrls.map((item, index) => (
                  <div key={`${item.file.name}-${index}`} className="relative overflow-hidden rounded-lg border border-slate-200 bg-white">
                    <Image src={item.url} alt={item.file.name} width={640} height={360} unoptimized className="h-16 w-full object-cover" />
                    <button type="button" onClick={() => setImageFiles((previous) => previous.filter((_, itemIndex) => itemIndex !== index))} className="absolute right-1 top-1 rounded-full bg-slate-900/80 px-1.5 py-0.5 text-[10px] text-white">X</button>
                  </div>
                ))}
              </div>
            ) : null}

            {videoPreviewUrl ? <div className="rounded-lg border border-slate-200 bg-white p-2"><video src={videoPreviewUrl} controls className="h-28 w-full rounded-md object-cover" /></div> : null}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={form.consent} onChange={(event) => setFormField("consent", event.target.checked)} className="h-4 w-4 rounded border-slate-300 text-[#0B3C5D]" />
                {fieldLabels.consent}
              </label>

              <button type="submit" disabled={submitting} className="inline-flex w-full items-center justify-center rounded-lg bg-[#ead585] px-5 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-[#dbc56f] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:shrink-0">{submitting ? submittingLabel : submitLabel}</button>
            </div>

            {submitError ? <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{submitError}</p> : null}
            {submitSuccess ? <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{submitSuccess}</p> : null}
          </form>
          </div>
        ) : null}

        <div>
          <div className="flex flex-wrap items-center gap-2">
            <select value={sortBy} onChange={(event) => setSortBy(event.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-[#0B3C5D] focus:ring-2 focus:ring-[#0B3C5D]/20">
              {SORT_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
            <label className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"><input type="checkbox" checked={withPhotos} onChange={(event) => setWithPhotos(event.target.checked)} />With Photos</label>
            <label className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"><input type="checkbox" checked={withVideos} onChange={(event) => setWithVideos(event.target.checked)} />With Videos</label>
            <label className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"><input type="checkbox" checked={ratingFilter} onChange={(event) => setRatingFilter(event.target.checked)} />5 Star only</label>
          </div>

          {error ? <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p> : null}

          {loading ? (
            <div className="mt-4 space-y-3">{Array.from({ length: 3 }).map((_, index) => <div key={index} className="h-32 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />)}</div>
          ) : (
            <div className="mt-4 space-y-3">
              {reviews.map((review) => (
                <article key={review.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4 shadow-sm transition duration-200 hover:shadow">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-semibold text-slate-900">{review.name}</h4>
                        {review.verifiedPurchase ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">Verified</span> : null}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">{formatDate(review.createdAt)}</p>
                  </div>
                  <div className="text-right"><p className="text-sm font-bold text-slate-900">{review.averageRating.toFixed(1)}</p><StarDisplay value={Math.round(review.averageRating)} /></div>
                  </div>
                  <div className="mt-3 grid gap-2 text-xs text-slate-600 sm:grid-cols-2">
                    <p>{ratingCategories[0].label}: <span className="font-semibold text-slate-800">{review.ratings.productQuality}/5</span></p>
                    <p>{ratingCategories[1].label}: <span className="font-semibold text-slate-800">{review.ratings.service}/5</span></p>
                    <p>{ratingCategories[2].label}: <span className="font-semibold text-slate-800">{review.ratings.delivery}/5</span></p>
                    <p>{ratingCategories[3].label}: <span className="font-semibold text-slate-800">{review.ratings.support}/5</span></p>
                    {review.customFeedback.condition > 0 ? <p>Condition: <span className="font-semibold text-slate-800">{review.customFeedback.condition}/5</span></p> : null}
                    {review.customFeedback.performance > 0 ? <p>Performance: <span className="font-semibold text-slate-800">{review.customFeedback.performance}/5</span></p> : null}
                    {review.customFeedback.battery > 0 ? <p>Battery: <span className="font-semibold text-slate-800">{review.customFeedback.battery}/5</span></p> : null}
                    {review.customFeedback.experience ? <p>Experiance: <span className="font-semibold text-slate-800">{review.customFeedback.experience}</span></p> : null}
                    {review.customFeedback.valueForMoney ? <p>Value for money: <span className="font-semibold text-slate-800">{review.customFeedback.valueForMoney}</span></p> : null}
                  </div>
                  {review.comment ? <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-700">{review.comment}</p> : null}
                  {review.media.length > 0 ? <div className="mt-3 grid grid-cols-2 gap-2">{review.media.map((media, mediaIndex) => <button type="button" key={`${media.url}-${mediaIndex}`} onClick={() => openMediaModal(review.media, mediaIndex, `Review by ${review.name}`)} className="group relative overflow-hidden rounded-lg border border-slate-200 bg-white">{media.type === "video" ? <video src={media.url} className="h-28 w-full object-cover" muted /> : <Image src={media.url} alt={media.fileName || "Review media"} width={640} height={360} unoptimized className="h-28 w-full object-cover" />}<span className="absolute inset-0 bg-slate-900/0 transition group-hover:bg-slate-900/15" /></button>)}</div> : null}
                </article>
              ))}
              {!loading && reviews.length === 0 ? <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">No reviews found for selected filters.</div> : null}
              {pagination.hasMore ? <button type="button" onClick={() => loadReviews({ page: pagination.page + 1, append: true })} disabled={loadingMore} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60">{loadingMore ? "Loading..." : "Load More Reviews"}</button> : null}
            </div>
          )}
        </div>
      </div>

      <MediaLightbox
        open={lightbox.open}
        items={lightbox.items}
        index={lightbox.index}
        title={lightbox.title}
        onClose={() => setLightbox({ open: false, items: [], index: 0, title: "" })}
        onNext={() => setLightbox((previous) => ({ ...previous, index: previous.items.length ? (previous.index + 1) % previous.items.length : previous.index }))}
        onPrevious={() => setLightbox((previous) => ({ ...previous, index: previous.items.length ? (previous.index - 1 + previous.items.length) % previous.items.length : previous.index }))}
      />
    </section>
  );
}


