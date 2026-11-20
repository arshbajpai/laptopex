import mongoose from "mongoose";
const schema = new mongoose.Schema({
  _id: String, kind: String, payload_hash: String, payload: mongoose.Schema.Types.Mixed,
  status: { type: String, default: "pending" }, attempts: { type: Number, default: 0 },
  next_attempt_at: { type: Date, default: Date.now }, lease_until: Date,
  result: mongoose.Schema.Types.Mixed, last_error: String,
}, { timestamps: true, collection: "chatbot_capture_jobs" });
export default mongoose.models.ChatbotCaptureJob || mongoose.model("ChatbotCaptureJob", schema);
