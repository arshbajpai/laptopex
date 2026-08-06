import mongoose from "mongoose";

const participantSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, trim: true, required: true, default: "" },
    email: { type: String, trim: true, lowercase: true, default: "" },
    phone: { type: String, trim: true, default: "" },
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

const formSubmissionDistributionConfigSchema = new mongoose.Schema(
  {
    method: {
      type: String,
      enum: ["weighted_round_robin"],
      default: "weighted_round_robin",
      index: true,
    },
    enabled: { type: Boolean, default: true },
    defaultAssigneeUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    defaultAssigneeName: { type: String, trim: true, default: "" },
    defaultAssigneeEmail: { type: String, trim: true, lowercase: true, default: "" },
    defaultAssigneePhone: { type: String, trim: true, default: "" },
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

formSubmissionDistributionConfigSchema.index({ updatedAt: -1 });

export default mongoose.models.FormSubmissionDistributionConfig ||
  mongoose.model("FormSubmissionDistributionConfig", formSubmissionDistributionConfigSchema);
