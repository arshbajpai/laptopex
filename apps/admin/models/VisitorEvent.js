import mongoose from "mongoose";

const EVENT_TYPES = [
  "session_start",
  "page_view",
  "page_exit",
  "scroll",
  "click",
  "product_view",
  "category_view",
  "cart_view",
  "checkout_view",
  "add_to_cart",
  "buy_click",
  "video_call_click",
  "whatsapp_click",
  "form_submit",
  "order_created",
  "sales_qualified",
  "search_query",
  "blog_read",
  "city_page_view",
  "landing_page_view",
  "exit_page_view",
];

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

/**
 * The click identity carried forward from earlier visits.
 *
 * `attribution` above is what THIS visit actually carried; this is what the
 * visitor is still credited to. A visitor who arrives on a Search ad and comes
 * back organically gets attribution.trafficType "organic" with carried.gclid
 * still holding the ad click, so the journey stays honest while the conversion
 * still reaches the campaign that paid for it. A later ad click overwrites
 * these, which is what makes the newest campaign win.
 */
const carriedAttributionSchema = new mongoose.Schema(
  {
    gclid: { type: String, trim: true, default: "" },
    gbraid: { type: String, trim: true, default: "" },
    wbraid: { type: String, trim: true, default: "" },
    msclkid: { type: String, trim: true, default: "" },
    campaignId: { type: String, trim: true, default: "" },
    utmSource: { type: String, trim: true, default: "" },
    utmMedium: { type: String, trim: true, default: "" },
    utmCampaign: { type: String, trim: true, default: "" },
    trafficType: { type: String, trim: true, default: "" },
    isPaid: { type: Boolean, default: false },
    landingPage: { type: String, trim: true, default: "" },
    referrerUrl: { type: String, trim: true, default: "" },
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
    // User agent is parsed into device/browser/OS before persistence. Keeping
    // the full raw string on every event duplicates large, low-value data.
    userAgent: { type: String, trim: true, default: undefined },
  },
  { _id: false, strict: true },
);

const visitorEventSchema = new mongoose.Schema(
  {
    rfid: { type: String, trim: true, default: "", index: true },
    sessionId: { type: String, trim: true, default: "", index: true },
    eventType: {
      type: String,
      trim: true,
      default: "page_view",
      enum: EVENT_TYPES,
      index: true,
    },
    eventAt: { type: Date, default: Date.now, index: true },
    pageUrl: { type: String, trim: true, default: "" },
    pagePath: { type: String, trim: true, default: "", index: true },
    pageTitle: { type: String, trim: true, default: "" },
    durationMs: { type: Number, min: 0, default: 0 },
    scrollDepth: { type: Number, min: 0, max: 100, default: 0 },
    attribution: { type: visitorAttributionSchema, default: () => ({}) },
    carried: { type: carriedAttributionSchema, default: () => ({}) },

    // Consent state at the moment the event fired.
    //
    // Events, not just leads, because a provisional WhatsApp lead is created
    // from a click and has no form submission to carry an answer. Without this
    // the only rows that could ever be attributed by hashed identifiers would
    // be the ones that already had a click id, which is the wrong way round.
    // "unknown" means the banner had not been answered yet, not refused.
    adUserDataConsent: {
      type: String,
      trim: true,
      enum: ["granted", "denied", "unknown"],
      default: "unknown",
    },
    adPersonalizationConsent: {
      type: String,
      trim: true,
      enum: ["granted", "denied", "unknown"],
      default: "unknown",
    },
    consentPolicyVersion: { type: String, trim: true, default: "" },
    location: { type: visitorLocationSchema, default: () => ({}) },
    visitor: { type: visitorDeviceSchema, default: () => ({}) },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  {
    strict: true,
    timestamps: true,
  },
);

visitorEventSchema.index({ eventType: 1, eventAt: -1 });
visitorEventSchema.index({ rfid: 1, eventType: 1, eventAt: -1 });
// Serves both the journey timeline (one visitor, every event, in order) and the
// last-touch click lookup, which sorts the same key the other way.
visitorEventSchema.index({ rfid: 1, eventAt: -1 });
visitorEventSchema.index({ eventType: 1, "metadata.whatsappCountable": 1, eventAt: -1 });
visitorEventSchema.index({ pagePath: 1, eventAt: -1 });
visitorEventSchema.index({ "metadata.productSlug": 1, eventAt: -1 });
visitorEventSchema.index({ "metadata.categorySlug": 1, eventAt: -1 });
visitorEventSchema.index({ "attribution.utmCampaign": 1, eventAt: -1 });
visitorEventSchema.index({ "attribution.utmSource": 1, eventAt: -1 });

export default mongoose.models.VisitorEvent || mongoose.model("VisitorEvent", visitorEventSchema);
