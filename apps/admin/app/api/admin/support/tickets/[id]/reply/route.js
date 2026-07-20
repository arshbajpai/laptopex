import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import SupportTicket from "@/models/SupportTicket";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { ROLE_IDS, canAccessSupportDesk, normalizeRoleId } from "@/config/user-access";
import { uploadBufferToS3 } from "@/utils/s3Storage";
import {
  canSetTicketStatus,
  canViewSupportInternalConversation,
  DEFAULT_SUPPORT_SETTINGS,
  getAutoTicketStatusForAgentReply,
  getSupportSettings,
  isClosedTicketStatus,
  normalizeConversationType,
  normalizeEmail,
  normalizeStatus,
  normalizeText,
  sanitizeMessage,
  serializeSupportTicket,
  toObjectId,
} from "@/utils/supportTicket";
import { sendSupportAgentReplyClientEmail } from "@/utils/supportTicketEmail";

const SUPPORT_UPLOAD_FOLDER = "support/replies";

function resolveAdminBaseRole(admin) {
  return normalizeRoleId(admin?.role || admin?.roleId || admin?.accessRoleId);
}

function canViewAllSupportTickets(admin) {
  const role = resolveAdminBaseRole(admin);
  return (
    admin?.isSuperAdmin ||
    role === ROLE_IDS.superAdmin ||
    role === ROLE_IDS.legacyAdmin ||
    role === ROLE_IDS.manager
  );
}

function isTicketVisibleToAdmin(ticketDoc, admin) {
  if (canViewAllSupportTickets(admin)) {
    return true;
  }
  const adminId = normalizeText(admin?.id);
  const assignedUserId =
    ticketDoc?.assignedUserId?._id?.toString?.() ||
    ticketDoc?.assignedUserId?.toString?.() ||
    normalizeText(ticketDoc?.assignedUserId);
  return Boolean(adminId && assignedUserId && adminId === assignedUserId);
}

function normalizeFileExtension(fileName = "") {
  const lower = String(fileName || "").toLowerCase();
  const idx = lower.lastIndexOf(".");
  if (idx === -1) {
    return "";
  }
  return lower.slice(idx);
}

function parseDateTime(value) {
  const text = normalizeText(value);
  if (!text) {
    return null;
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed;
}

function applyTicketStatusDates(ticket, previousStatus, nextStatus) {
  const normalizedNextStatus = normalizeStatus(nextStatus, "");
  if (!normalizedNextStatus) {
    return;
  }

  const now = new Date();
  const currentStatus = normalizeStatus(previousStatus);

  if (normalizedNextStatus === "resolved") {
    if (currentStatus !== "resolved" || !ticket.resolvedAt) {
      ticket.resolvedAt = now;
    }
  } else {
    ticket.resolvedAt = null;
  }

  if (normalizedNextStatus === "closed") {
    if (currentStatus !== "closed" || !ticket.closedAt) {
      ticket.closedAt = now;
    }
  } else {
    ticket.closedAt = null;
  }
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
    const conversationType = normalizeConversationType(formData.get("conversationType"), "client");
    const nextFollowUpAtInput = normalizeText(formData.get("nextFollowUpAt"));
    const nextFollowUpMode = normalizeText(formData.get("nextFollowUpMode")).toLowerCase().slice(0, 40);
    const nextFollowUpAction = sanitizeMessage(formData.get("nextFollowUpAction"), 500);
    const files = formData.getAll("attachments");
    const nextStatus = normalizeStatus(formData.get("status"), "");
    const attachments = await uploadAttachments(files, supportSettings);
    const nextFollowUpAt = parseDateTime(nextFollowUpAtInput);

    if (!message) {
      return NextResponse.json(
        { success: false, message: "Reply message is required." },
        { status: 400 },
      );
    }

    if (nextFollowUpAtInput && !nextFollowUpAt) {
      return NextResponse.json(
        { success: false, message: "Invalid follow-up date and time." },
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
    if (!isTicketVisibleToAdmin(ticket, auth?.admin)) {
      return NextResponse.json({ success: false, message: "Forbidden." }, { status: 403 });
    }
    const canViewInternalConversation = canViewSupportInternalConversation(ticket, auth?.admin);
    const currentStatus = normalizeStatus(ticket.status);

    if (isClosedTicketStatus(currentStatus) && conversationType === "client") {
      return NextResponse.json(
        { success: false, message: "This ticket is closed and cannot be reopened." },
        { status: 400 },
      );
    }

    if (nextStatus && !canSetTicketStatus(currentStatus, nextStatus)) {
      return NextResponse.json(
        { success: false, message: "Invalid ticket status transition." },
        { status: 400 },
      );
    }

    let effectiveStatus = currentStatus;
    if (nextStatus) {
      effectiveStatus = nextStatus;
    } else if (conversationType === "client") {
      effectiveStatus = getAutoTicketStatusForAgentReply(currentStatus);
    }

    ticket.replies.push({
      conversationType,
      authorType: "agent",
      authorId: toObjectId(auth.admin?.id),
      authorName: normalizeText(auth.admin?.name),
      authorEmail: normalizeEmail(auth.admin?.email),
      message,
      ticketStatus: effectiveStatus,
      nextFollowUpAt: conversationType === "internal" ? nextFollowUpAt : null,
      nextFollowUpMode: conversationType === "internal" ? nextFollowUpMode : "",
      nextFollowUpAction: conversationType === "internal" ? nextFollowUpAction : "",
      attachments,
      source: "admin",
    });

    const previousStatus = normalizeStatus(ticket.status);
    ticket.status = effectiveStatus;
    applyTicketStatusDates(ticket, previousStatus, effectiveStatus);

    const now = new Date();
    ticket.lastReplyAt = now;
    ticket.lastAgentReplyAt = now;
    if (conversationType === "client") {
      ticket.unreadForCustomer = true;
    }
    ticket.unreadForAgent = false;

    await ticket.save();

    let emailDelivery = { attempted: false, sent: false, skipped: true, reason: "" };
    if (conversationType === "client") {
      try {
        const emailResult = await sendSupportAgentReplyClientEmail(ticket.toObject(), message);
        emailDelivery = {
          attempted: true,
          sent: Boolean(emailResult?.sent),
          skipped: Boolean(emailResult?.skipped),
          reason: normalizeText(emailResult?.reason),
        };
      } catch (emailError) {
        emailDelivery = {
          attempted: true,
          sent: false,
          skipped: false,
          reason: normalizeText(emailError?.message) || "Email delivery failed.",
        };
      }
    }

    const serializedTicket = serializeSupportTicket(ticket.toObject(), {
      includeInternal: true,
      canViewInternalConversation,
    });

    return NextResponse.json({
      success: true,
      message:
        conversationType === "internal"
          ? "Internal conversation added successfully."
          : emailDelivery.attempted && !emailDelivery.sent && !emailDelivery.skipped
            ? "Reply added successfully, but email delivery failed."
            : "Reply added successfully.",
      emailDelivery,
      ticket: serializedTicket,
      permissions: serializedTicket.permissions,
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
