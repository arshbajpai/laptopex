import mongoose from "mongoose";

export const CRM_LEAD_STATUS = [
  "new",
  "contacted",
  "interested",
  "follow_up",
  "negotiation",
  "converted",
  "not_interested",
  "lost",
];

export const CRM_LEAD_QUALITY = ["hot", "warm", "cold", "spam"];

const leadAttributionSchema = new mongoose.Schema(
  {
    trafficSource: { type: String, trim: true, default: "direct" },
    sourceType: { type: String, trim: true, default: "direct" },
    trafficType: { type: String, trim: true, default: "direct" },
    isPaid: { type: Boolean, default: false },
    referrerUrl: { type: String, trim: true, default: "" },
    referrerHost: { type: String, trim: true, default: "" },
    searchEngine: { type: String, trim: true, default: "" },
    utmSource: { type: String, trim: true, default: "" },
    utmMedium: { type: String, trim: true, default: "" },
    utmCampaign: { type: String, trim: true, default: "" },
    utmTerm: { type: String, trim: true, default: "" },
    utmContent: { type: String, trim: true, default: "" },
    gclid: { type: String, trim: true, default: "" },
  },
  { _id: false, strict: true },
);

const leadLocationSchema = new mongoose.Schema(
  {
    address: { type: String, trim: true, default: "" },
    city: { type: String, trim: true, default: "" },
    state: { type: String, trim: true, default: "" },
    country: { type: String, trim: true, default: "" },
    pincode: { type: String, trim: true, default: "" },
    locationSource: { type: String, trim: true, default: "" },
  },
  { _id: false, strict: true },
);

const conversionSchema = new mongoose.Schema(
  {
    isConverted: { type: Boolean, default: false },
    conversionType: { type: String, enum: ["", "order", "manual"], default: "" },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order", default: null },
    orderNumber: { type: String, trim: true, default: "" },
    orderValue: { type: Number, min: 0, default: 0 },
    convertedAt: { type: Date, default: null },
  },
  { _id: false, strict: true },
);

const followUpSchema = new mongoose.Schema(
  {
    followUpType: {
      type: String,
      enum: ["call", "whatsapp", "meeting", "demo", "other"],
      default: "call",
      index: true,
    },
    nextFollowUpAt: { type: Date, required: true, index: true },
    note: { type: String, trim: true, default: "" },
    status: { type: String, enum: ["pending", "completed", "cancelled"], default: "pending" },
    completedAt: { type: Date, default: null },
    completedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { strict: true, timestamps: true },
);

const timelineItemSchema = new mongoose.Schema(
  {
    actionType: { type: String, trim: true, default: "note", index: true },
    title: { type: String, trim: true, default: "" },
    description: { type: String, trim: true, default: "" },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false, strict: true },
);

const crmLeadSchema = new mongoose.Schema(
  {
    source: {
      type: String,
      enum: ["form", "whatsapp", "order", "phone_call", "walk_in", "manual"],
      required: true,
      default: "form",
      index: true,
    },
    sourceRefId: { type: String, trim: true, default: "", index: true },
    leadAssignmentId: { type: mongoose.Schema.Types.ObjectId, ref: "LeadAssignment", default: null },
    rfid: { type: String, trim: true, default: "", index: true },
    gclid: { type: String, trim: true, default: "" },
    googleConversionSent: { type: Boolean, default: false },
    googleConversionSentAt: { type: Date, default: null },
    googleOfflineConversionSent: { type: Boolean, default: false },
    googleOfflineConversionSentAt: { type: Date, default: null },
    sessionId: { type: String, trim: true, default: "", index: true },
    name: { type: String, trim: true, default: "" },
    mobile: { type: String, trim: true, default: "", index: true },
    email: { type: String, trim: true, lowercase: true, default: "", index: true },
    pageUrl: { type: String, trim: true, default: "" },
    location: { type: leadLocationSchema, default: () => ({}) },
    attribution: { type: leadAttributionSchema, default: () => ({}) },
    assignedUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    assignedUserName: { type: String, trim: true, default: "" },
    assignedUserPhone: { type: String, trim: true, default: "" },
    requirement: { type: String, trim: true, default: "" },
    clientType: { type: String, trim: true, default: "not_specified", index: true },
    clientBudgets: { type: [String], default: ["budget_not_specified"], index: true },
    shortNotes: { type: [String], default: [] },
    lostReasons: { type: [String], default: [], index: true },
    leadStatus: {
      type: String,
      default: "new",
      index: true,
    },
    leadQuality: {
      type: String,
      default: "warm",
      index: true,
    },
    followUps: { type: [followUpSchema], default: [] },
    timeline: { type: [timelineItemSchema], default: [] },
    conversion: { type: conversionSchema, default: () => ({}) },
    manualLeadSource: { type: String, trim: true, default: "" },
    productSold: { type: String, trim: true, default: "" },
    notes: { type: String, trim: true, default: "" },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    lastStatusUpdatedAt: { type: Date, default: null },
    lastStatusUpdatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  {
    strict: true,
    timestamps: true,
  },
);

crmLeadSchema.index({ source: 1, createdAt: -1 });
crmLeadSchema.index({ assignedUserId: 1, leadStatus: 1, createdAt: -1 });
crmLeadSchema.index({ "attribution.utmCampaign": 1, createdAt: -1 });
crmLeadSchema.index({ "attribution.utmTerm": 1, createdAt: -1 });
crmLeadSchema.index({ "location.city": 1, createdAt: -1 });
crmLeadSchema.index({ leadStatus: 1, leadQuality: 1, createdAt: -1 });
crmLeadSchema.index({ clientType: 1, createdAt: -1 });
crmLeadSchema.index({ clientBudgets: 1, createdAt: -1 });
crmLeadSchema.index({ shortNotes: 1, createdAt: -1 });
crmLeadSchema.index({ lostReasons: 1, createdAt: -1 });
crmLeadSchema.index({ "followUps.nextFollowUpAt": 1, "followUps.status": 1 });

export default mongoose.models.CrmLead || mongoose.model("CrmLead", crmLeadSchema);
