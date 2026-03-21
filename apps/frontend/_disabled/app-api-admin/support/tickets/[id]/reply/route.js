import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import SupportTicket from "@/models/SupportTicket";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessSupportDesk } from "@/config/user-access";
import { uploadBufferToS3 } from "@/utils/s3Storage";
import {
  DEFAULT_SUPPORT_SETTINGS,
  getSupportSettings,
  normalizeEmail,
  normalizeStatus,
  normalizeText,
  sanitizeMessage,
  serializeSupportTicket,
  toObjectId,
} from "@/utils/supportTicket";
import { sendSupportAgentReplyClientEmail } from "@/utils/supportTicketEmail";

const SUPPORT_UPLOAD_FOLDER = "support/replies";

function normalizeFileExtension(fileName = "") {
  const lower = String(fileName || "").toLowerCase();
  const idx = lower.lastIndexOf(".");
  if (idx === -1) {
    return "";
  }
  return lower.slice(idx);
}

async function uploadAttachments(files, supportSettings) {
  if (!Array.isArray(files) || files.length === 0) {
    return [];
  }

  const maxAllowed = Math.max(
    1,
    Number(supportSettings?.maxAttachmentsPerTicket) || DEFAULT_SUPPORT_SETTINGS.maxAttachmentsPerTicket,
  );
  const maxBytes =
    Math.max(
      1,
      Number(supportSettings?.maxAttachmentSizeMb) || DEFAULT_SUPPORT_SETTINGS.maxAttachmentSizeMb,
    ) * 1024 * 1024;
  const allowedExtensions = Array.isArray(supportSettings?.acceptedAttachmentExtensions)
    ? supportSettings.acceptedAttachmentExtensions.map((item) => String(item || "").toLowerCase()).filter(Boolean)
    : DEFAULT_SUPPORT_SETTINGS.acceptedAttachmentExtensions;

  if (files.length > maxAllowed) {
    throw new Error(`You can upload up to ${maxAllowed} attachments.`);
  }

  const uploadedFiles = [];
  for (const file of files) {
    if (!file || typeof file.arrayBuffer !== "function") {
      continue;
    }

    const extension = normalizeFileExtension(file.name);
    if (extension && !allowedExtensions.includes(extension)) {
      throw new Error(`File type ${extension} is not allowed.`);
    }

    if (Number(file.size || 0) > maxBytes) {
      throw new Error(`Each file must be ${Math.round(maxBytes / (1024 * 1024))}MB or less.`);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const uploaded = await uploadBufferToS3({
      buffer,
      contentType: file.type || "application/octet-stream",
      fileName: file.name || "support-agent-reply.bin",
      folder: SUPPORT_UPLOAD_FOLDER,
    });

    uploadedFiles.push({
      key: uploaded.key,
      url: uploaded.url,
      fileName: normalizeText(file.name),
      contentType: normalizeText(file.type) || "application/octet-stream",
      sizeBytes: Number(file.size) || 0,
    });
  }

  return uploadedFiles;
}

export async function POST(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canAccessSupportDesk(auth.admin?.role || auth.admin?.roleId)) {
    return NextResponse.json({ success: false, message: "Forbidden." }, { status: 403 });
  }

  try {
    const id = normalizeText(params?.id);
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid ticket id." },
        { status: 400 },
      );
    }

    const supportSettings = await getSupportSettings();
    const formData = await request.formData();
    const message = sanitizeMessage(formData.get("message"), 5000);
    const files = formData.getAll("attachments");
    const nextStatus = normalizeStatus(formData.get("status"), "");
    const attachments = await uploadAttachments(files, supportSettings);

    if (!message) {
      return NextResponse.json(
        { success: false, message: "Reply message is required." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const ticket = await SupportTicket.findById(id);
    if (!ticket) {
      return NextResponse.json(
        { success: false, message: "Ticket not found." },
        { status: 404 },
      );
    }

    ticket.replies.push({
      authorType: "agent",
      authorId: toObjectId(auth.admin?.id),
      authorName: normalizeText(auth.admin?.name),
      authorEmail: normalizeEmail(auth.admin?.email),
      message,
      attachments,
      source: "admin",
    });

    if (nextStatus) {
      ticket.status = nextStatus;
      if (nextStatus === "resolved") {
        ticket.resolvedAt = new Date();
      }
      if (nextStatus === "closed") {
        ticket.closedAt = new Date();
      }
      if (nextStatus !== "resolved") {
        ticket.resolvedAt = null;
      }
      if (nextStatus !== "closed") {
        ticket.closedAt = null;
      }
    } else if (ticket.status === "new" || ticket.status === "open") {
      ticket.status = "pending_customer";
    }

    const now = new Date();
    ticket.lastReplyAt = now;
    ticket.lastAgentReplyAt = now;
    ticket.unreadForCustomer = true;
    ticket.unreadForAgent = false;

    await ticket.save();

    try {
      await sendSupportAgentReplyClientEmail(ticket.toObject(), message);
    } catch {
      // Do not block admin reply flow on email failures.
    }

    return NextResponse.json({
      success: true,
      message: "Reply added successfully.",
      ticket: serializeSupportTicket(ticket.toObject(), { includeInternal: true }),
    });
  } catch (error) {
    const message = normalizeText(error?.message);
    if (message) {
      return NextResponse.json({ success: false, message }, { status: 400 });
    }

    return NextResponse.json(
      { success: false, message: "Failed to add reply." },
      { status: 500 },
    );
  }
}
