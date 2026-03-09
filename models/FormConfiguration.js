import mongoose from "mongoose";

const formFieldSchema = new mongoose.Schema(
  {
    key: { type: String, trim: true, required: true },
    purpose: {
      type: String,
      trim: true,
      enum: ["name", "phone", "email", "message", "subject", "custom"],
      default: "custom",
    },
    label: { type: String, trim: true, default: "" },
    placeholder: { type: String, trim: true, default: "" },
    inputType: {
      type: String,
      trim: true,
      enum: ["text", "tel", "email", "textarea"],
      default: "text",
    },
    required: { type: Boolean, default: false },
    enabled: { type: Boolean, default: true },
  },
  { _id: false, strict: true },
);

const formContentSchema = new mongoose.Schema(
  {
    heading: { type: String, trim: true, default: "" },
    description: { type: String, trim: true, default: "" },
    formHeading: { type: String, trim: true, default: "" },
    formDescription: { type: String, trim: true, default: "" },
    bottomNote: { type: String, trim: true, default: "" },
    trustPoints: { type: [String], default: [] },
  },
  { _id: false, strict: true },
);

const formConfigurationSchema = new mongoose.Schema(
  {
    key: { type: String, trim: true, required: true, unique: true, index: true },
    name: { type: String, trim: true, required: true },
    description: { type: String, trim: true, default: "" },
    source: { type: String, trim: true, default: "" },
    enabled: { type: Boolean, default: true },
    redirectPath: { type: String, trim: true, default: "" },
    submitLabel: { type: String, trim: true, default: "Submit" },
    submittingLabel: { type: String, trim: true, default: "Submitting..." },
    successMessage: { type: String, trim: true, default: "" },
    content: { type: formContentSchema, default: {} },
    fields: { type: [formFieldSchema], default: [] },
    updatedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  {
    strict: true,
    timestamps: true,
  },
);

formConfigurationSchema.index({ updatedAt: -1 });

export default mongoose.models.FormConfiguration ||
  mongoose.model("FormConfiguration", formConfigurationSchema);
