import mongoose from "mongoose";

const googleReviewSchema = new mongoose.Schema(
  {
    sourceId: { type: String, trim: true, required: true, unique: true, index: true },
    sourceType: { type: String, trim: true, default: "local_cache" },
    reviewerName: { type: String, trim: true, default: "" },
    reviewerPhotoUrl: { type: String, trim: true, default: "" },
    reviewerProfileUrl: { type: String, trim: true, default: "" },
    rating: { type: Number, min: 1, max: 5, default: 5 },
    text: { type: String, trim: true, default: "" },
    publishedAt: { type: Date, default: null, index: true },
    sortTimestamp: { type: Number, min: 0, default: 0, index: true },
    relativeTimeDescription: { type: String, trim: true, default: "" },
    googleMapsUri: { type: String, trim: true, default: "" },
    isApproved: { type: Boolean, default: true, index: true },
    showOnHome: { type: Boolean, default: false, index: true },
    showOnReviewsPage: { type: Boolean, default: true, index: true },
    showOnCorporates: { type: Boolean, default: false, index: true },
    displayOrder: { type: Number, min: 0, default: 9999, index: true },
    syncSource: { type: String, trim: true, default: "local_cache" },
    lastSyncedAt: { type: Date, default: null },
    rawPayload: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  {
    strict: true,
    timestamps: true,
  },
);

googleReviewSchema.index({ isApproved: 1, showOnHome: 1, displayOrder: 1, publishedAt: -1 });
googleReviewSchema.index({
  isApproved: 1,
  showOnReviewsPage: 1,
  displayOrder: 1,
  publishedAt: -1,
});
googleReviewSchema.index({
  isApproved: 1,
  showOnCorporates: 1,
  displayOrder: 1,
  publishedAt: -1,
});

export default mongoose.models.GoogleReview ||
  mongoose.model("GoogleReview", googleReviewSchema);
