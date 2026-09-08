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
    // Google sends gbraid/wbraid instead of gclid on iOS/app inventory, and
    // auto-tags gad_campaignid on NCR traffic where utm_campaign is empty.
    // Each identifier is stored separately - never merged into one column.
    gbraid: { type: String, trim: true, default: "" },
    wbraid: { type: String, trim: true, default: "" },
    msclkid: { type: String, trim: true, default: "" },
    srsltid: { type: String, trim: true, default: "" },
    utmId: { type: String, trim: true, default: "" },
    gadCampaignId: { type: String, trim: true, default: "" },
    gadSource: { type: String, trim: true, default: "" },
    adGroupId: { type: String, trim: true, default: "" },
    // Resolved: utmId -> utmCampaign -> gadCampaignId.
    campaignId: { type: String, trim: true, default: "" },
    campaignName: { type: String, trim: true, default: "" },
    adGroupName: { type: String, trim: true, default: "" },
    landingPage: { type: String, trim: true, default: "" },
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
    gbraid: { type: String, trim: true, default: "" },
    wbraid: { type: String, trim: true, default: "" },
    // Stamped when a later ad click replaced the stored click identity. Blank on
    // a lead whose attribution never moved off its first touch.
    attributionUpdatedAt: { type: Date, default: null },
    googleConversionSent: { type: Boolean, default: false },
    googleConversionSentAt: { type: Date, default: null },
    googleOfflineConversionSent: { type: Boolean, default: false },
    googleOfflineConversionSentAt: { type: Date, default: null },
    // Skips used to be silent; they are now persisted so the gap is queryable.
    googleConversionSkipReason: { type: String, trim: true, default: "", index: true },
    googleConversionLastAttemptAt: { type: Date, default: null },
    googleConversionAttempts: { type: Number, min: 0, default: 0 },
    // PotentialLead_Offline is a SEPARATE conversion action from
    // SalesQualified_Offline. One lead can legitimately send both, so it needs
    // its own sent flag, skip reason and attempt counter - reusing the
    // googleConversion* fields would let each conversion erase the other
    // failure state, which is the exact class of silent gap this pipeline
    // already had once.
    potentialLeadConversionSent: { type: Boolean, default: false, index: true },
    // The moment the agent pressed "Mark as Potential Lead". This IS the
    // conversion time reported to Google - never the upload time.
    potentialLeadMarkedAt: { type: Date, default: null },
    // When Google actually accepted the upload.
    potentialLeadSentAt: { type: Date, default: null },
    potentialLeadSkipReason: { type: String, trim: true, default: "", index: true },
    potentialLeadLastAttemptAt: { type: Date, default: null },
    potentialLeadAttempts: { type: Number, min: 0, default: 0 },
    // WhatsApp Offline Conversion — fires when an agent's manually entered RFID
    // matches the provisional lead banked at click time. Its own column set for
    // the same reason as the block above: shared state lets one conversion erase
    // the other's failure.
    //
    // whatsappMappedAt IS the conversion time reported to Google (the merge
    // moment), and it doubles as the idempotency guard. The sent flag alone
    // cannot guard: the upload is queued and drained out of band, so between the
    // merge and the drain the flag is still false.
    whatsappMappedAt: { type: Date, default: null, index: true },
    whatsappMappedConversionSent: { type: Boolean, default: false, index: true },
    whatsappMappedConversionSentAt: { type: Date, default: null },
    whatsappMappedSkipReason: { type: String, trim: true, default: "", index: true },
    whatsappMappedLastAttemptAt: { type: Date, default: null },
    whatsappMappedAttempts: { type: Number, min: 0, default: 0 },
    // The Data Manager API has no retraction method (events:ingest is its only
    // event method), so a lead that fires Potential and later SalesQualified is
    // knowingly double counted in Phase 1. This flag marks exactly those leads
    // so the Phase 2 retraction backfill works from a real list rather than
    // re-deriving one. potentialLeadRetractedAt then makes the retraction
    // itself idempotent.
    potentialLeadDoubleCounted: { type: Boolean, default: false, index: true },
    potentialLeadRetractedAt: { type: Date, default: null },
    // Conversion time for the offline upload. Never derived from createdAt.
    qualifiedAt: { type: Date, default: null, index: true },
    // How qualifiedAt was derived, so every uploaded conversion is auditable:
    // qualifiedAt | timeline | convertedAt | created_at_at_qualification
    qualifiedAtSource: { type: String, trim: true, default: "" },
    // A WhatsApp click captured before the customer identified themselves.
    // Holds the click attribution but has no mobile yet, so it is kept out of
    // the sales queue until one arrives. Cleared the moment mobile is known.
    isProvisional: { type: Boolean, default: false, index: true },
    // Set when a provisional lead ages out without ever gaining a mobile.
    // Archived, never deleted - the attribution history has to survive.
    provisionalArchivedAt: { type: Date, default: null, index: true },
    sessionId: { type: String, trim: true, default: "", index: true },

    // What this person agreed to at the moment the lead was captured.
    //
    // Stored per lead, not read live from a cookie at upload time: the upload
    // happens minutes to days later, from a cron on a different machine, and by
    // then the browser that gave the answer is long gone. A conversion has to
    // carry the consent that existed when the data was collected.
    //
    // "unknown" is the default and is a real third state - a lead typed in by
    // an agent, or captured before the banner shipped, never answered the
    // question. Only "granted" unlocks sending hashed identifiers to Google.
    adUserDataConsent: {
      type: String,
      trim: true,
      enum: ["granted", "denied", "unknown"],
      default: "unknown",
      index: true,
    },
    adPersonalizationConsent: {
      type: String,
      trim: true,
      enum: ["granted", "denied", "unknown"],
      default: "unknown",
    },
    consentTimestamp: { type: Date, default: null },
    consentPolicyVersion: { type: String, trim: true, default: "" },
    // banner_explicit | agent_confirmed_on_call | implied_privacy_policy_pre_banner
    // Kept so an audit can separate a banner click from a decision made on
    // someone's behalf, which is the distinction that matters if it is ever
    // questioned.
    consentBasis: { type: String, trim: true, default: "", index: true },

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
