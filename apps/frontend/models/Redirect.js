import mongoose from "mongoose";

export const REDIRECT_TYPE_VALUES = [301, 302, 410];
export const REDIRECT_STATUS_VALUES = ["active", "inactive"];

const redirectSchema = new mongoose.Schema(
  {
    oldUrl: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      minlength: 1,
      maxlength: 2048,
    },
    newUrl: {
      type: String,
      trim: true,
      default: "",
      maxlength: 2048,
    },
    redirectType: {
      type: Number,
      enum: REDIRECT_TYPE_VALUES,
      default: 301,
      index: true,
    },
    status: {
      type: String,
      enum: REDIRECT_STATUS_VALUES,
      default: "active",
      index: true,
    },
    hitsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
  },
  {
    strict: true,
    timestamps: true,
  },
);

redirectSchema.index({ status: 1, oldUrl: 1 });
redirectSchema.index({ createdAt: -1 });

export default mongoose.models.Redirect || mongoose.model("Redirect", redirectSchema);
