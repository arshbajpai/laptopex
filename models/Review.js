import mongoose from "mongoose";

const reviewMediaSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true },
    key: { type: String, trim: true, default: "" },
    fileName: { type: String, trim: true, default: "" },
    contentType: { type: String, trim: true, default: "" },
    sizeBytes: { type: Number, min: 0, default: 0 },
    width: { type: Number, min: 0, default: 0 },
    height: { type: Number, min: 0, default: 0 },
  },
  {
    _id: false,
    strict: true,
  },
);

const reviewSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 255 },
    ratingProductQuality: { type: Number, required: true, min: 1, max: 5 },
    ratingService: { type: Number, required: true, min: 1, max: 5 },
    ratingDelivery: { type: Number, required: true, min: 1, max: 5 },
    ratingSupport: { type: Number, required: true, min: 1, max: 5 },
    ratingCondition: { type: Number, min: 1, max: 5, default: null },
    ratingPerformance: { type: Number, min: 1, max: 5, default: null },
    ratingBattery: { type: Number, min: 1, max: 5, default: null },
    experienceText: { type: String, trim: true, default: "", maxlength: 1000 },
    valueForMoneyText: { type: String, trim: true, default: "", maxlength: 1000 },
    averageRating: { type: Number, required: true, min: 1, max: 5, index: true },
    comment: { type: String, trim: true, default: "", maxlength: 5000 },
    images: { type: [reviewMediaSchema], default: [] },
    videos: { type: [reviewMediaSchema], default: [] },
    verifiedPurchase: { type: Boolean, default: false, index: true },
    consent: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
      index: true,
    },
    source: {
      platform: { type: String, trim: true, default: "manual" },
      wpCommentId: { type: Number, index: true, sparse: true },
    },
  },
  {
    strict: true,
    timestamps: true,
  },
);

reviewSchema.index({ productId: 1, status: 1, createdAt: -1 });
reviewSchema.index({ productId: 1, email: 1 }, { unique: true });
reviewSchema.index({ createdAt: -1 });
reviewSchema.index({ "source.wpCommentId": 1 }, { unique: true, sparse: true });

reviewSchema.pre("validate", function reviewPreValidate(next) {
  const values = [
    Number(this.ratingProductQuality) || 0,
    Number(this.ratingService) || 0,
    Number(this.ratingDelivery) || 0,
    Number(this.ratingSupport) || 0,
  ];

  const valid = values.every((value) => value >= 1 && value <= 5);
  if (!valid) {
    return next(new Error("All rating categories must be between 1 and 5."));
  }

  const total = values.reduce((sum, value) => sum + value, 0);
  this.averageRating = Number((total / values.length).toFixed(2));
  return next();
});

export default mongoose.models.Review || mongoose.model("Review", reviewSchema);

