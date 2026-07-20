import mongoose from "mongoose";

const teamDiscussionDeviceTokenSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    token: { type: String, trim: true, required: true, index: true },
    platform: { type: String, trim: true, default: "android", index: true },
    provider: { type: String, trim: true, default: "fcm", index: true },
    deviceId: { type: String, trim: true, default: "", index: true },
    appVersion: { type: String, trim: true, default: "" },
    buildNumber: { type: String, trim: true, default: "" },
    brand: { type: String, trim: true, default: "" },
    model: { type: String, trim: true, default: "" },
    osVersion: { type: String, trim: true, default: "" },
    lastSeenAt: { type: Date, default: Date.now, index: true },
    isActive: { type: Boolean, default: true, index: true },
    lastError: { type: String, trim: true, default: "" },
  },
  {
    strict: true,
    timestamps: true,
  },
);

teamDiscussionDeviceTokenSchema.index({ token: 1 }, { unique: true });
teamDiscussionDeviceTokenSchema.index({ userId: 1, isActive: 1, lastSeenAt: -1 });
teamDiscussionDeviceTokenSchema.index(
  { userId: 1, deviceId: 1, provider: 1 },
  { unique: true, partialFilterExpression: { deviceId: { $type: "string", $ne: "" } } },
);

if (process.env.NODE_ENV !== "production" && mongoose.models.TeamDiscussionDeviceToken) {
  delete mongoose.models.TeamDiscussionDeviceToken;
}

const TeamDiscussionDeviceTokenModel =
  mongoose.models.TeamDiscussionDeviceToken ||
  mongoose.model("TeamDiscussionDeviceToken", teamDiscussionDeviceTokenSchema);

export default TeamDiscussionDeviceTokenModel;
