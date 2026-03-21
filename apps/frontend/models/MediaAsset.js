import mongoose from "mongoose";

const mediaAssetSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, index: true, trim: true },
    url: { type: String, required: true, unique: true, index: true, trim: true },
    fileName: { type: String, required: true, trim: true },
    fileExtension: { type: String, trim: true, default: "", index: true },
    contentType: { type: String, trim: true, default: "" },
    sizeBytes: { type: Number, default: 0, min: 0, index: true },
    width: { type: Number, default: 0, min: 0 },
    height: { type: Number, default: 0, min: 0 },
    folder: { type: String, trim: true, default: "images", index: true },
    alt: { type: String, trim: true, default: "" },
    uploadedBy: { type: String, trim: true, default: "", index: true },
  },
  {
    strict: true,
    timestamps: true,
  },
);

mediaAssetSchema.index({ createdAt: -1 });
mediaAssetSchema.index({ fileName: 1 });
mediaAssetSchema.index({ folder: 1, createdAt: -1 });

export default mongoose.models.MediaAsset || mongoose.model("MediaAsset", mediaAssetSchema);
