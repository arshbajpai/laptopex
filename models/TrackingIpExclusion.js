import mongoose from "mongoose";

const trackingIpExclusionSchema = new mongoose.Schema(
  {
    ipAddress: { type: String, trim: true, required: true, unique: true },
    note: { type: String, trim: true, default: "" },
    addedBy: {
      id: { type: String, trim: true, default: "" },
      name: { type: String, trim: true, default: "" },
      email: { type: String, trim: true, default: "" },
      role: { type: String, trim: true, default: "" },
    },
    cleanupStats: {
      sessionDeleted: { type: Number, min: 0, default: 0 },
      eventDeleted: { type: Number, min: 0, default: 0 },
      trackingEventDeleted: { type: Number, min: 0, default: 0 },
    },
    lastCleanupAt: { type: Date, default: null },
  },
  {
    strict: true,
    timestamps: true,
  },
);

trackingIpExclusionSchema.index({ createdAt: -1 });

export default mongoose.models.TrackingIpExclusion ||
  mongoose.model("TrackingIpExclusion", trackingIpExclusionSchema);
