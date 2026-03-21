import mongoose from "mongoose";

const contactLeadSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, required: true },
    email: { type: String, trim: true, lowercase: true, default: "" },
    phone: { type: String, trim: true, required: true },
    subject: { type: String, trim: true, default: "" },
    message: { type: String, trim: true, default: "" },
    source: { type: String, trim: true, default: "contact-page" },
    assignedUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    assignedUserName: { type: String, trim: true, default: "" },
    assignedUserEmail: { type: String, trim: true, lowercase: true, default: "" },
    assignedUserPhone: { type: String, trim: true, default: "" },
    distributionFallback: { type: Boolean, default: false },
    rfid: { type: String, trim: true, default: "" },
    pageUrl: { type: String, trim: true, default: "" },
    assignedAtClientTimestamp: { type: Date, default: null },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  {
    strict: true,
    timestamps: true,
  },
);

contactLeadSchema.index({ source: 1, createdAt: -1 });
contactLeadSchema.index({ assignedUserId: 1, createdAt: -1 });
contactLeadSchema.index({ rfid: 1, createdAt: -1 });

export default mongoose.models.ContactLead || mongoose.model("ContactLead", contactLeadSchema);
