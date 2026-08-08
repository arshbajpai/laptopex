import mongoose from "mongoose";

/**
 * Live Google Business Profile rating, one document per location.
 *
 * Deliberately its own collection rather than fields on `settings`: that
 * document is admin-editable and already carries 15+ footer keys, so a
 * scheduled job writing into it risks clobbering a concurrent admin save.
 * This collection is written only by scripts/sync-gbp-ratings.cjs.
 *
 * The numbers here are VISIBLE HERO COPY ONLY. They must never be emitted as
 * schema.org `aggregateRating` — the reviews are collected on Google, Google
 * already displays them, and marking up another platform's ratings as our own
 * is against their structured-data guidelines. That rule does not relax because
 * the data is now live rather than hardcoded.
 *
 * `rating` and `userRatingCount` are null until a fetch has succeeded. Null
 * means "we do not know", and the render path falls back to the config seed and
 * then to showing nothing. There is deliberately no default value: a rating we
 * invented is worse than no rating at all.
 */
const gbpRatingSchema = new mongoose.Schema(
  {
    // Matches the key in config/gbp-listings.js — "gurgaon" | "noida" | "bangalore".
    key: { type: String, required: true, unique: true, trim: true },
    // Places API (New) resource id. Not the CID; both are needed for different
    // purposes — CID for Maps URLs, Place ID for the API.
    placeId: { type: String, trim: true, default: "" },
    rating: { type: Number, default: null, min: 0, max: 5 },
    userRatingCount: { type: Number, default: null, min: 0 },
    // Timestamp of the last SUCCESSFUL fetch. A failed run leaves this alone,
    // so a stale value stays visibly stale rather than looking fresh.
    lastFetchedAt: { type: Date, default: null },
    lastStatus: { type: String, enum: ["ok", "failed", "never"], default: "never" },
    lastError: { type: String, trim: true, default: "" },
    lastAttemptedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "gbpratings", strict: true },
);

export default mongoose.models.GbpRating || mongoose.model("GbpRating", gbpRatingSchema);
