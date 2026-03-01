import mongoose from "mongoose";

const seoSettingsSchema = new mongoose.Schema(
  {
    robotsContent: { type: String, default: "", trim: false },
  },
  {
    strict: true,
    timestamps: { createdAt: false, updatedAt: true },
  },
);

export default mongoose.models.SeoSettings || mongoose.model("SeoSettings", seoSettingsSchema);
