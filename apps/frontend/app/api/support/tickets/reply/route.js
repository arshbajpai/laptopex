import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import SupportTicket from "@/models/SupportTicket";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";
import { uploadBufferToS3 } from "@/utils/s3Storage";
import {
  DEFAULT_SUPPORT_SETTINGS,
  getAutoTicketStatusForCustomerReply,
  getSupportSettings,
  isClosedTicketStatus,
  isValidEmail,
  normalizeEmail,
  normalizeStatus,
  normalizeText,
  normalizeTicketNumber,
  sanitizeMessage,
  serializeSupportTicket,
} from "@/utils/supportTicket";
import { sendSupportCustomerReplyAdminEmail } from "@/utils/supportTicketEmail";
import { assessRecaptchaToken } from "@/lib/recaptchaServer";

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
      fileName: file.name || "support-reply.bin",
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

export async function POST(request) {
  try {
    const supportSettings = await getSupportSettings();
    if (!supportSettings.enabled) {
      return NextResponse.json(
        { success: false, message: "Support ticketing is currently unavailable." },
        { status: 503 },
      );
    }

    const ipAddress = getRequestIp(request);
    const formData = await request.formData();
    const ticketNumber = normalizeTicketNumber(formData.get("ticketNumber"));
    const email = normalizeEmail(formData.get("email"));
    const name = normalizeText(formData.get("name")).slice(0, 120);
    const message = sanitizeMessage(formData.get("message"), 5000);
    const recaptchaToken = normalizeText(formData.get("recaptchaToken") || formData.get("captchaToken"));
    const files = formData.getAll("attachments");

    const limiter = consumeRateLimit({
      key: `support-ticket-reply:${ipAddress}:${ticketNumber || email || "anonymous"}`,
      limit: 15,
      windowMs: 10 * 60 * 1000,
    });

    if (!limiter.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many requests. Please try again shortly." },
        {
          status: 429,
          headers: { "Retry-After": String(limiter.retryAfterSeconds) },
        },
      );
    }

    const captcha = await assessRecaptchaToken({
      request,
      token: recaptchaToken,
      action: "support_ticket_reply",
      blockOnLowScore: false,
    });
    if (captcha.response) {
      return captcha.response;
    }

    if (!ticketNumber) {
      return NextResponse.json(
        { success: false, message: "ticketNumber is required." },
        { status: 400 },
      );
    }
    if (!isValidEmail(email)) {
      return NextResponse.json({ success: false, message: "Valid email is required." }, { status: 400 });
    }
    if (!message) {
      return NextResponse.json({ success: false, message: "Reply message is required." }, { status: 400 });
    }

    const attachments = await uploadAttachments(files, supportSettings);

    await connectToDatabase();
    const ticket = await SupportTicket.findOne({
      ticketNumber,
      "customer.email": email,
    });

    if (!ticket) {
      return NextResponse.json(
        { success: false, message: "Ticket not found for provided email." },
        { status: 404 },
      );
    }

    const currentStatus = normalizeStatus(ticket.status);
    if (isClosedTicketStatus(currentStatus)) {
      return NextResponse.json(
        { success: false, message: "This ticket is closed and cannot be reopened." },
        { status: 400 },
      );
    }
    const nextStatus = getAutoTicketStatusForCustomerReply(currentStatus);

    ticket.replies.push({
      conversationType: "client",
      authorType: "customer",
      authorName: name || normalizeText(ticket.customer?.name),
      authorEmail: email,
      message,
      ticketStatus: nextStatus,
      attachments,
      source: "website",
      ipAddress,
    });
    ticket.status = nextStatus;
    ticket.closedAt = null;
    ticket.resolvedAt = null;

    const now = new Date();
    ticket.lastReplyAt = now;
    ticket.lastCustomerReplyAt = now;
    ticket.unreadForAgent = true;
    ticket.unreadForCustomer = false;
    await ticket.save();

    try {
      await sendSupportCustomerReplyAdminEmail(ticket.toObject(), message);
    } catch {
      // Do not block customer reply flow on email failures.
    }

    return NextResponse.json({
      success: true,
      message: "Reply submitted successfully.",
      ticket: serializeSupportTicket(ticket.toObject(), { includeInternal: false }),
    });
  } catch (error) {
    const message = normalizeText(error?.message);
    if (message) {
      return NextResponse.json({ success: false, message }, { status: 400 });
    }

    return NextResponse.json(
      { success: false, message: "Failed to submit reply." },
      { status: 500 },
    );
  }
}
