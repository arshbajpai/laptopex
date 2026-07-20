import mongoose from "mongoose";

const visitorAttributionSchema = new mongoose.Schema(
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
  },
  { _id: false, strict: true },
);

const visitorLocationSchema = new mongoose.Schema(
  {
    city: { type: String, trim: true, default: "" },
    state: { type: String, trim: true, default: "" },
    country: { type: String, trim: true, default: "" },
    pincode: { type: String, trim: true, default: "" },
    locationSource: { type: String, trim: true, default: "" },
  },
  { _id: false, strict: true },
);

const visitorDeviceSchema = new mongoose.Schema(
  {
    ipAddress: { type: String, trim: true, default: "" },
    deviceType: { type: String, trim: true, default: "" },
    browser: { type: String, trim: true, default: "" },
    os: { type: String, trim: true, default: "" },
    userAgent: { type: String, trim: true, default: "" },
  },
  { _id: false, strict: true },
);

const visitorSessionSchema = new mongoose.Schema(
  {
    rfid: { type: String, trim: true, default: "", index: true },
    sessionId: { type: String, trim: true, required: true, unique: true },
    firstSeenAt: { type: Date, default: Date.now, index: true },
    lastSeenAt: { type: Date, default: Date.now, index: true },
    landingPageUrl: { type: String, trim: true, default: "" },
    firstPageUrl: { type: String, trim: true, default: "" },
    lastPageUrl: { type: String, trim: true, default: "" },
    pagePath: { type: String, trim: true, default: "" },
    attribution: { type: visitorAttributionSchema, default: () => ({}) },
    location: { type: visitorLocationSchema, default: () => ({}) },
    visitor: { type: visitorDeviceSchema, default: () => ({}) },
    metrics: {
      pageViews: { type: Number, min: 0, default: 0 },
      totalTimeMs: { type: Number, min: 0, default: 0 },
      maxScrollDepth: { type: Number, min: 0, max: 100, default: 0 },
    },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  {
    strict: true,
    timestamps: true,
  },
);

visitorSessionSchema.index({ rfid: 1, lastSeenAt: -1 });
visitorSessionSchema.index({ "attribution.trafficSource": 1, firstSeenAt: -1 });
visitorSessionSchema.index({ "attribution.utmCampaign": 1, firstSeenAt: -1 });
visitorSessionSchema.index({ "attribution.utmSource": 1, firstSeenAt: -1 });
visitorSessionSchema.index({ "location.city": 1, firstSeenAt: -1 });

export default mongoose.models.VisitorSession ||
  mongoose.model("VisitorSession", visitorSessionSchema);
