"use client";

import { useEffect, useMemo, useState } from "react";

const INITIAL_SETTINGS = {
  googleReviewsLogoUrl: "",
  googleReviewsSubtitle: "",
  googleReviewsWriteReviewUrl: "",
  googleReviewsPlaceId: "",
  googleReviewsApiKey: "",
  googleReviewsAutoSyncEnabled: true,
  googleReviewsSyncIntervalHours: 12,
  googleReviewsLastSyncedAt: "",
  googleReviewsLastSyncStatus: "",
  googleReviewsLastSyncMessage: "",
  googleReviewsPageName: "",
  googleReviewsPageMapsUrl: "",
  googleReviewsPageRatingScore: "",
  googleReviewsPageRatingCount: "",
};

function normalizeText(value) {
  return String(value || "").trim();
}

function formatDateTime(value) {
  const text = normalizeText(value);
  if (!text) {
    return "Never";
  }

  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) {
    return text;
  }

  return parsed.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function buildStars(rating) {
  const safe = Math.max(1, Math.min(5, Math.round(toNumber(rating, 5))));
  return "\u2605".repeat(safe);
}

export default function AdminGoogleReviewsPage() {
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [settingsForm, setSettingsForm] = useState(INITIAL_SETTINGS);
  const [stats, setStats] = useState({
    total: 0,
    approved: 0,
    homeVisible: 0,
    reviewsPageVisible: 0,
    corporatesVisible: 0,
  });
  const [reviews, setReviews] = useState([]);
  const [search, setSearch] = useState("");
  const [placementFilter, setPlacementFilter] = useState("all");
  const [rowSavingId, setRowSavingId] = useState("");

  async function loadModule() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/modules/google-reviews", {
        method: "GET",
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to load Google reviews module.");
        return;
      }
      setSettingsForm({ ...INITIAL_SETTINGS, ...(payload?.settings || {}) });
      setStats(payload?.stats || {});
      setReviews(Array.isArray(payload?.reviews) ? payload.reviews : []);
    } catch {
      setError("Failed to load Google reviews module.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadModule();
  }, []);

  const filteredReviews = useMemo(() => {
    const query = normalizeText(search).toLowerCase();
    return reviews.filter((review) => {
      if (placementFilter === "home" && !review.showOnHome) {
        return false;
      }
      if (placementFilter === "reviews-page" && !review.showOnReviewsPage) {
        return false;
      }
      if (placementFilter === "corporates" && !review.showOnCorporates) {
        return false;
      }
      if (placementFilter === "hidden" && review.isApproved) {
        return false;
      }

      if (!query) {
        return true;
      }

      return (
        normalizeText(review?.name).toLowerCase().includes(query) ||
        normalizeText(review?.text).toLowerCase().includes(query)
      );
    });
  }, [placementFilter, reviews, search]);

  function updateReviewLocal(id, patch) {
    setReviews((previous) =>
      previous.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  }

  async function handleSaveSettings() {
    setSavingSettings(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch("/api/admin/modules/google-reviews/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settingsForm),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to save Google review settings.");
        return;
      }
      setSettingsForm((previous) => ({ ...previous, ...(payload?.settings || {}) }));
      setSuccessMessage(payload?.message || "Google review settings saved.");
    } catch {
      setError("Failed to save Google review settings.");
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleSyncNow() {
    setSyncing(true);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch("/api/admin/modules/google-reviews/sync", {
        method: "POST",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to sync Google reviews.");
        return;
      }
      setSettingsForm((previous) => ({ ...previous, ...(payload?.settings || {}) }));
      setStats(payload?.stats || {});
      setReviews(Array.isArray(payload?.reviews) ? payload.reviews : []);
      setSuccessMessage(payload?.message || "Google reviews synced successfully.");
    } catch {
      setError("Failed to sync Google reviews.");
    } finally {
      setSyncing(false);
    }
  }

  async function handleSaveReview(review) {
    setRowSavingId(review.id);
    setError("");
    setSuccessMessage("");
    try {
      const response = await fetch(`/api/admin/modules/google-reviews/${review.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isApproved: review.isApproved,
          showOnHome: review.showOnHome,
          showOnReviewsPage: review.showOnReviewsPage,
          showOnCorporates: review.showOnCorporates,
          displayOrder: review.displayOrder,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to update review visibility.");
        return;
      }

      if (payload?.review) {
        updateReviewLocal(review.id, payload.review);
      }
      await loadModule();
      setSuccessMessage(payload?.message || "Review visibility updated.");
    } catch {
      setError("Failed to update review visibility.");
    } finally {
      setRowSavingId("");
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Module: Google Reviews</h1>
        <p className="mt-1 text-sm text-slate-600">
          Sync Google reviews, review all imported items, and choose which ones appear on Home,
          Reviews page, and Corporate page.
        </p>
      </div>

      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 shadow-sm">
        Official Google Places API usually returns a limited review set per sync. This module keeps
        unique synced reviews in your database over time, so admin can control visibility from one
        place without touching code.
      </section>

      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      ) : null}
      {successMessage ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {successMessage}
        </div>
      ) : null}

      <section className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Connection & Section Settings</h2>
              <p className="mt-1 text-xs text-slate-500">
                Save Google API credentials and public section content from one place.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleSaveSettings}
                disabled={savingSettings}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                {savingSettings ? "Saving..." : "Save Settings"}
              </button>
              <button
                type="button"
                onClick={handleSyncNow}
                disabled={syncing}
                className="rounded-lg bg-[#ead585] px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-[#dbc56f] disabled:opacity-60"
              >
                {syncing ? "Syncing..." : "Sync Now"}
              </button>
            </div>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <label className="space-y-1">
              <span className="text-sm font-medium text-slate-700">Google Reviews Logo URL</span>
              <input
                type="text"
                value={settingsForm.googleReviewsLogoUrl}
                onChange={(event) =>
                  setSettingsForm((previous) => ({
                    ...previous,
                    googleReviewsLogoUrl: event.target.value,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
            </label>
            <label className="space-y-1">
              <span className="text-sm font-medium text-slate-700">Write Review URL Override</span>
              <input
                type="text"
                value={settingsForm.googleReviewsWriteReviewUrl}
                onChange={(event) =>
                  setSettingsForm((previous) => ({
                    ...previous,
                    googleReviewsWriteReviewUrl: event.target.value,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
            </label>
            <label className="space-y-1 md:col-span-2">
              <span className="text-sm font-medium text-slate-700">Subtitle</span>
              <textarea
                rows={2}
                value={settingsForm.googleReviewsSubtitle}
                onChange={(event) =>
                  setSettingsForm((previous) => ({
                    ...previous,
                    googleReviewsSubtitle: event.target.value,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
            </label>
            <label className="space-y-1">
              <span className="text-sm font-medium text-slate-700">Google Place ID</span>
              <input
                type="text"
                value={settingsForm.googleReviewsPlaceId}
                onChange={(event) =>
                  setSettingsForm((previous) => ({
                    ...previous,
                    googleReviewsPlaceId: event.target.value,
                  }))
                }
                placeholder="e.g. ChIJ..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
            </label>
            <label className="space-y-1">
              <span className="text-sm font-medium text-slate-700">Google API Key</span>
              <input
                type="password"
                value={settingsForm.googleReviewsApiKey}
                onChange={(event) =>
                  setSettingsForm((previous) => ({
                    ...previous,
                    googleReviewsApiKey: event.target.value,
                  }))
                }
                placeholder="AIza..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
            </label>
            <label className="space-y-1">
              <span className="text-sm font-medium text-slate-700">Auto Sync Interval (Hours)</span>
              <input
                type="number"
                min={1}
                max={168}
                value={settingsForm.googleReviewsSyncIntervalHours}
                onChange={(event) =>
                  setSettingsForm((previous) => ({
                    ...previous,
                    googleReviewsSyncIntervalHours: event.target.value,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
            </label>
            <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <input
                type="checkbox"
                checked={Boolean(settingsForm.googleReviewsAutoSyncEnabled)}
                onChange={(event) =>
                  setSettingsForm((previous) => ({
                    ...previous,
                    googleReviewsAutoSyncEnabled: event.target.checked,
                  }))
                }
                className="h-4 w-4 rounded border-slate-300"
              />
              <span className="text-sm font-medium text-slate-700">
                Automatically refresh selected Google reviews on live site
              </span>
            </label>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Sync Summary</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
            {[
              { label: "Total Reviews", value: stats.total || 0 },
              { label: "Approved", value: stats.approved || 0 },
              { label: "Home Visible", value: stats.homeVisible || 0 },
              { label: "Reviews Page Visible", value: stats.reviewsPageVisible || 0 },
              { label: "Corporate Visible", value: stats.corporatesVisible || 0 },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {item.label}
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{item.value}</p>
              </div>
            ))}
          </div>

          <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
            <p>
              <span className="font-semibold text-slate-900">Last Sync:</span>{" "}
              {formatDateTime(settingsForm.googleReviewsLastSyncedAt)}
            </p>
            <p>
              <span className="font-semibold text-slate-900">Status:</span>{" "}
              {normalizeText(settingsForm.googleReviewsLastSyncStatus) || "Not synced yet"}
            </p>
            <p>
              <span className="font-semibold text-slate-900">Message:</span>{" "}
              {normalizeText(settingsForm.googleReviewsLastSyncMessage) || "-"}
            </p>
            <p>
              <span className="font-semibold text-slate-900">Google Place:</span>{" "}
              {normalizeText(settingsForm.googleReviewsPageName) || "-"}
            </p>
            <p>
              <span className="font-semibold text-slate-900">Google Rating:</span>{" "}
              {normalizeText(settingsForm.googleReviewsPageRatingScore) || "-"} (
              {normalizeText(settingsForm.googleReviewsPageRatingCount) || "0"} reviews)
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Imported Google Reviews</h2>
            <p className="mt-1 text-xs text-slate-500">
              Choose exactly where each review should appear on the website.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by reviewer or review text"
              className="min-w-[240px] rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
            />
            <select
              value={placementFilter}
              onChange={(event) => setPlacementFilter(event.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
            >
              <option value="all">All Reviews</option>
              <option value="home">Home Selected</option>
              <option value="reviews-page">Reviews Page Selected</option>
              <option value="corporates">Corporate Selected</option>
              <option value="hidden">Hidden / Unapproved</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
            Loading Google reviews...
          </div>
        ) : filteredReviews.length === 0 ? (
          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
            No Google reviews matched the current filter.
          </div>
        ) : (
          <div className="mt-5 grid gap-4 xl:grid-cols-2">
            {filteredReviews.map((review) => (
              <article
                key={review.id}
                className="rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    {review.imageUrl ? (
                      <img
                        src={review.imageUrl}
                        alt={`${review.name} profile`}
                        className="h-12 w-12 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#d35400] text-xl font-semibold text-white">
                        {normalizeText(review.name).slice(0, 1).toUpperCase() || "G"}
                      </div>
                    )}
                    <div>
                      <h3 className="text-lg font-semibold text-slate-900">{review.name}</h3>
                      <p className="text-sm text-slate-500">{review.relativeTime}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-lg leading-none text-[#f4b400]">{buildStars(review.rating)}</p>
                    <p className="mt-1 text-xs text-slate-500">Order #{review.displayOrder}</p>
                  </div>
                </div>

                <p className="mt-4 line-clamp-5 text-sm leading-6 text-slate-700">{review.text}</p>

                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(review.isApproved)}
                      onChange={(event) =>
                        updateReviewLocal(review.id, { isApproved: event.target.checked })
                      }
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    Approved
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(review.showOnHome)}
                      onChange={(event) =>
                        updateReviewLocal(review.id, { showOnHome: event.target.checked })
                      }
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    Show on Home
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(review.showOnReviewsPage)}
                      onChange={(event) =>
                        updateReviewLocal(review.id, {
                          showOnReviewsPage: event.target.checked,
                        })
                      }
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    Show on Reviews Page
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(review.showOnCorporates)}
                      onChange={(event) =>
                        updateReviewLocal(review.id, {
                          showOnCorporates: event.target.checked,
                        })
                      }
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    Show on Corporate Page
                  </label>
                </div>

                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <label className="space-y-1">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Display Order
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={review.displayOrder}
                      onChange={(event) =>
                        updateReviewLocal(review.id, {
                          displayOrder: event.target.value,
                        })
                      }
                      className="w-32 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      handleSaveReview({
                        ...review,
                        displayOrder: toNumber(review.displayOrder, 9999),
                      })
                    }
                    disabled={rowSavingId === review.id}
                    className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                  >
                    {rowSavingId === review.id ? "Saving..." : "Save Review"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
