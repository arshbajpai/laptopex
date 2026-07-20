import mongoose from "mongoose";

const crmOptionSchema = new mongoose.Schema(
  {
    key: { type: String, trim: true, required: true },
    label: { type: String, trim: true, required: true },
    isActive: { type: Boolean, default: true },
    isDefault: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0 },
  },
  { _id: false, strict: true },
);

const crmConfigSchema = new mongoose.Schema(
  {
    leadStatuses: { type: [crmOptionSchema], default: [] },
    leadQualities: { type: [crmOptionSchema], default: [] },
    leadBudgets: { type: [crmOptionSchema], default: [] },
    clientTypes: { type: [crmOptionSchema], default: [] },
    shortNoteOptions: { type: [crmOptionSchema], default: [] },
    lostReasonOptions: { type: [crmOptionSchema], default: [] },
    updatedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  {
    strict: true,
    timestamps: true,
  },
);

crmConfigSchema.index({ updatedAt: -1 });

export default mongoose.models.CrmConfig || mongoose.model("CrmConfig", crmConfigSchema);
