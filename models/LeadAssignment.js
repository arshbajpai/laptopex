import mongoose from "mongoose";

const leadAssignmentSchema = new mongoose.Schema(
  {
    source: {
      type: String,
      enum: ["whatsapp", "form", "order"],
      required: true,
      default: "whatsapp",
      index: true,
    },
    rfid: { type: String, trim: true, default: "", index: true },
    pageUrl: { type: String, trim: true, default: "" },
    assignedUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    assignedUserName: { type: String, trim: true, default: "" },
    assignedPhone: { type: String, trim: true, default: "" },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  {
    strict: true,
    timestamps: true,
  },
);

leadAssignmentSchema.index({ source: 1, createdAt: -1 });
leadAssignmentSchema.index({ assignedUserId: 1, createdAt: -1 });
leadAssignmentSchema.index({ rfid: 1, createdAt: -1 });

export default mongoose.models.LeadAssignment ||
  mongoose.model("LeadAssignment", leadAssignmentSchema);
