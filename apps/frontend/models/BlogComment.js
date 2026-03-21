import mongoose from "mongoose";

const blogCommentSchema = new mongoose.Schema(
  {
    blogId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Blog",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 255 },
    website: { type: String, trim: true, default: "", maxlength: 500 },
    comment: { type: String, required: true, trim: true, maxlength: 3000 },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
      index: true,
    },
    ipAddress: { type: String, trim: true, default: "", maxlength: 120 },
  },
  {
    strict: true,
    timestamps: true,
  },
);

blogCommentSchema.index({ blogId: 1, status: 1, createdAt: -1 });
blogCommentSchema.index({ status: 1, createdAt: -1 });

export default mongoose.models.BlogComment || mongoose.model("BlogComment", blogCommentSchema);
