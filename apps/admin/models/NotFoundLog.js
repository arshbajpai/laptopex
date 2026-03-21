import mongoose from "mongoose";

const notFoundLogSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      required: true,
      trim: true,
      unique: true,
      minlength: 1,
      maxlength: 2048,
    },
    hits: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastHit: {
      type: Date,
      default: null,
      index: true,
    },
  },
  {
    strict: true,
    timestamps: true,
  },
);

notFoundLogSchema.index({ hits: -1, lastHit: -1 });
notFoundLogSchema.index({ updatedAt: -1 });

export default mongoose.models.NotFoundLog || mongoose.model("NotFoundLog", notFoundLogSchema);
