import mongoose from "mongoose";

const participantSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, trim: true, required: true, default: "" },
    phone: { type: String, trim: true, required: true, default: "" },
    weight: { type: Number, required: true, min: 1, max: 100 },
  },
  { _id: false, strict: true },
);

const regionDistributionSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      enum: ["north", "south", "west", "east", "default"],
      required: true,
    },
    label: { type: String, trim: true, default: "" },
    participants: { type: [participantSchema], default: [] },
    queue: { type: [String], default: [] },
    pointer: { type: Number, default: 0, min: 0 },
  },
  { _id: false, strict: true },
);

const whatsAppDistributionConfigSchema = new mongoose.Schema(
  {
    method: {
      type: String,
      enum: ["weighted_round_robin"],
      default: "weighted_round_robin",
      index: true,
    },
    defaultPhone: { type: String, trim: true, default: "917983990134" },
    enabled: { type: Boolean, default: true },
    participants: { type: [participantSchema], default: [] },
    queue: { type: [String], default: [] },
    pointer: { type: Number, default: 0, min: 0 },
    regions: { type: [regionDistributionSchema], default: [] },
    updatedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  {
    strict: true,
    timestamps: true,
  },
);

whatsAppDistributionConfigSchema.index({ updatedAt: -1 });

export default mongoose.models.WhatsAppDistributionConfig ||
  mongoose.model("WhatsAppDistributionConfig", whatsAppDistributionConfigSchema);
