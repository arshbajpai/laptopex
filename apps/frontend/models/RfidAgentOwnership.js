import mongoose from "mongoose";

const rfidAgentOwnershipSchema = new mongoose.Schema(
  {
    rfid: { type: String, trim: true, required: true, unique: true, index: true },
    assignedUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    assignedUserName: { type: String, trim: true, default: "" },
    assignedUserEmail: { type: String, trim: true, lowercase: true, default: "" },
    assignedUserPhone: { type: String, trim: true, default: "" },
    firstAssignedSource: { type: String, trim: true, default: "", index: true },
    lastSource: { type: String, trim: true, default: "", index: true },
    firstAssignedAt: { type: Date, default: Date.now },
    lastSeenAt: { type: Date, default: Date.now, index: true },
    usageCount: { type: Number, min: 0, default: 1 },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  {
    strict: true,
    timestamps: true,
  },
);

rfidAgentOwnershipSchema.index({ assignedUserId: 1, lastSeenAt: -1 });
rfidAgentOwnershipSchema.index({ firstAssignedSource: 1, createdAt: -1 });

export default mongoose.models.RfidAgentOwnership ||
  mongoose.model("RfidAgentOwnership", rfidAgentOwnershipSchema);
