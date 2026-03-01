import mongoose from "mongoose";

const contactLeadSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, required: true },
    email: { type: String, trim: true, lowercase: true, required: true },
    phone: { type: String, trim: true, required: true },
    subject: { type: String, trim: true, default: "" },
    message: { type: String, trim: true, required: true },
    source: { type: String, trim: true, default: "contact-page" },
  },
  {
    strict: true,
    timestamps: true,
  },
);

export default mongoose.models.ContactLead || mongoose.model("ContactLead", contactLeadSchema);
