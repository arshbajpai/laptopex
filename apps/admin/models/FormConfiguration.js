import mongoose from "mongoose";
import {
  FORM_FIELD_INPUT_TYPES,
  FORM_FIELD_PURPOSES,
} from "@/config/form-configurations-defaults";

const formFieldSchema = new mongoose.Schema(
  {
    key: { type: String, trim: true, required: true },
    purpose: {
      type: String,
      trim: true,
      enum: FORM_FIELD_PURPOSES,
      default: "custom",
    },
    label: { type: String, trim: true, default: "" },
    placeholder: { type: String, trim: true, default: "" },
    inputType: {
      type: String,
      trim: true,
      enum: FORM_FIELD_INPUT_TYPES,
      default: "text",
    },
    required: { type: Boolean, default: false },
    enabled: { type: Boolean, default: true },
  },
  { _id: false, strict: true },
);

const formEmailTemplateSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: false },
    subject: { type: String, trim: true, default: "" },
    html: { type: String, default: "" },
    recipientEmails: { type: [String], default: [] },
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
    emailNotifications: {
      type: Map,
      of: formEmailTemplateSchema,
      default: () => new Map(),
    },
    updatedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  {
    strict: true,
    timestamps: true,
  },
);

formConfigurationSchema.index({ updatedAt: -1 });

function shouldRebuildFormConfigurationModel(model) {
  if (!model?.schema) {
    return true;
  }

  return (
    !model.schema.path("emailNotifications") ||
    Boolean(model.schema.path("emailNotifications.client"))
  );
}

let FormConfigurationModel = mongoose.models.FormConfiguration;

// Next dev hot reload can keep an older model alive and silently drop newly added paths.
if (shouldRebuildFormConfigurationModel(FormConfigurationModel)) {
  if (mongoose.models.FormConfiguration) {
    delete mongoose.models.FormConfiguration;
  }
  if (mongoose.connection?.models?.FormConfiguration) {
    delete mongoose.connection.models.FormConfiguration;
  }
  FormConfigurationModel = mongoose.model("FormConfiguration", formConfigurationSchema);
}

export default FormConfigurationModel;
