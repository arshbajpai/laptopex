import mongoose from "mongoose";
import { USER_ROLES } from "../config/model-constants";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    password: { type: String, required: true },
    role: {
      type: String,
      enum: USER_ROLES,
      default: "customer",
      index: true,
    },
    phone: { type: String, trim: true },
    isActive: { type: Boolean, default: true, index: true },
  },
  {
    strict: true,
    timestamps: true,
  },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ role: 1, isActive: 1 });
userSchema.index({ phone: 1 }, { sparse: true });

export default mongoose.models.User || mongoose.model("User", userSchema);
