import mongoose from "mongoose";

const customerRfidLinkSchema = new mongoose.Schema(
  {
    rfid: { type: String, trim: true, required: true, unique: true, index: true },
    customerUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    customerEmail: { type: String, trim: true, lowercase: true, default: "", index: true },
    customerName: { type: String, trim: true, default: "" },
    mapSource: { type: String, trim: true, default: "login", index: true },
    firstMappedAt: { type: Date, default: Date.now },
    lastSeenAt: { type: Date, default: Date.now, index: true },
    lastLoginAt: { type: Date, default: Date.now },
    loginCount: { type: Number, min: 0, default: 0 },
  },
  {
    strict: true,
    timestamps: true,
  },
);

customerRfidLinkSchema.index({ customerUserId: 1, lastSeenAt: -1 });
customerRfidLinkSchema.index({ customerEmail: 1, lastSeenAt: -1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.CustomerRfidLink) {
  delete mongoose.models.CustomerRfidLink;
}

const CustomerRfidLinkModel =
  mongoose.models.CustomerRfidLink || mongoose.model("CustomerRfidLink", customerRfidLinkSchema);

export default CustomerRfidLinkModel;
