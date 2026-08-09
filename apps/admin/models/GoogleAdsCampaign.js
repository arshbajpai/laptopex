import mongoose from "mongoose";

/**
 * Google Ads campaign id -> name lookup.
 *
 * Auto-tagged traffic gives us only a numeric campaign id (gad_campaignid), so
 * a bare id is useless in a report. REMOVED and PAUSED campaigns matter as much
 * as ENABLED ones: historical events reference ids that no longer serve.
 */
const googleAdsCampaignSchema = new mongoose.Schema(
  {
    campaignId: { type: String, trim: true, required: true, unique: true, index: true },
    campaignName: { type: String, trim: true, default: "" },
    status: { type: String, trim: true, default: "", index: true },
    advertisingChannelType: { type: String, trim: true, default: "" },
    customerId: { type: String, trim: true, default: "" },
    syncedAt: { type: Date, default: Date.now },
    source: { type: String, trim: true, default: "csv_import" },
  },
  { strict: true, timestamps: true },
);

export default mongoose.models.GoogleAdsCampaign ||
  mongoose.model("GoogleAdsCampaign", googleAdsCampaignSchema);
