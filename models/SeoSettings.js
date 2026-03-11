import mongoose from "mongoose";

const seoIntegrationsSchema = new mongoose.Schema(
  {
    googleTagManagerId: { type: String, trim: true, default: "" },
    googleAnalyticsId: { type: String, trim: true, default: "" },
    googleAdsId: { type: String, trim: true, default: "" },
    facebookPixelId: { type: String, trim: true, default: "" },
    microsoftClarityId: { type: String, trim: true, default: "" },
    googleSearchConsoleVerification: { type: String, trim: true, default: "" },
    googleMerchantVerification: { type: String, trim: true, default: "" },
    bingSiteVerification: { type: String, trim: true, default: "" },
    facebookDomainVerification: { type: String, trim: true, default: "" },
    recaptchaSiteKey: { type: String, trim: true, default: "" },
    customScriptUrls: { type: [String], default: [] },
    customInlineHeadScript: { type: String, trim: false, default: "" },
    customInlineBodyScript: { type: String, trim: false, default: "" },
  },
  { _id: false, strict: true },
);

const seoSettingsSchema = new mongoose.Schema(
  {
    robotsContent: { type: String, default: "", trim: false },
    integrations: { type: seoIntegrationsSchema, default: () => ({}) },
  },
  {
    strict: true,
    timestamps: { createdAt: false, updatedAt: true },
  },
);

export default mongoose.models.SeoSettings || mongoose.model("SeoSettings", seoSettingsSchema);
