import crypto from "node:crypto";
import ChatbotCaptureJob from "@/models/ChatbotCaptureJob";
import routing from "@/utils/leadCaptureRouting.cjs";

export async function enqueueChatbotCapture(kind, id, payload) {
  if (kind === 'form' && routing.category(payload) === null) return { skipped: true, reason: 'admin_only_form' };
  if (!/^[A-Za-z0-9_.:-]{8,160}$/.test(id)) throw Object.assign(new Error("Invalid submission ID."), { status: 400 });
  const hash = crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  const key = `${kind}:${id}`;
  let prior = await ChatbotCaptureJob.findById(key).lean();
  if (!prior) {
    try { await ChatbotCaptureJob.create({ _id: key, kind, payload_hash: hash, payload }); }
    catch (error) { if (error.code !== 11000) throw error; }
    prior = await ChatbotCaptureJob.findById(key).lean();
  }
  // A submission ID identifies one enquiry. Its immutable payload wins on retry;
  // timestamps / location estimates may change while a browser retries.
  if (kind === "form" && prior.payload?.phone !== payload.phone) throw Object.assign(new Error("Submission ID already belongs to another enquiry."), { status: 409 });
  return { id: key, duplicate: prior.status === "completed" };
}
