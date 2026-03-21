import mongoose from "mongoose";

const cityModuleSchema = new mongoose.Schema(
  {
    cityName: { type: String, required: true, trim: true },
    href: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true, index: true },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  {
    strict: true,
    timestamps: true,
  },
);

cityModuleSchema.index({ isDeleted: 1, createdAt: -1 });
cityModuleSchema.index({ isActive: 1, isDeleted: 1 });
cityModuleSchema.index({ cityName: 1, href: 1 });

export default mongoose.models.CityModule || mongoose.model("CityModule", cityModuleSchema);
