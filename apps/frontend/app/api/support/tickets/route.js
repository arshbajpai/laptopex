import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import SupportTicket from "@/models/SupportTicket";
import User from "@/models/User";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";
import { uploadBufferToS3 } from "@/utils/s3Storage";
import {
  DEFAULT_SUPPORT_SETTINGS,
  generateNextTicketNumber,
  getSupportSettings,
  isValidEmail,
  isValidPhone,
  normalizeEmail,
  normalizeIssueCategory,
  normalizePriority,
  normalizeText,
  normalizeTicketNumber,
  sanitizeMessage,
  serializeSupportTicket,
} from "@/utils/supportTicket";
import { SUPPORT_TICKET_STATUS } from "@/models/SupportTicket";
import { ROLE_IDS } from "@/config/user-access";
import { sendSupportTicketCreatedEmails } from "@/utils/supportTicketEmail";
import { assessRecaptchaToken } from "@/lib/recaptchaServer";
import { normalizePincode } from "@/utils/checkoutRules";

const ALLOWED_STATUS_IN_PUBLIC_TRACK = new Set(SUPPORT_TICKET_STATUS);
const SUPPORT_UPLOAD_FOLDER = "support/tickets";

function normalizeRfid(value) {
  const text = normalizeText(value).toUpperCase();
  if (!text) {
    return "";
  }
  if (!/^LAPX-[A-Z0-9]{6,32}$/.test(text)) {
    return "";
  }
  return text;
}

function normalizePageUrl(value) {
  return normalizeText(value).slice(0, 1024);
}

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
      fileName: file.name || "support-attachment.bin",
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

async function pickSupportAssigneeIfEnabled(supportSettings) {
  if (!supportSettings?.autoAssignEnabled) {
    return {
      assignedUserId: null,
      assignedUserName: "",
      assignedUserEmail: "",
      assignedUserPhone: "",
    };
  }

  const assignee = await User.findOne({
    status: "active",
    isActive: true,
    $or: [
      { roleId: ROLE_IDS.operation },
      { accessRoleId: ROLE_IDS.operation },
      { role: ROLE_IDS.operation },
      { roleId: ROLE_IDS.superAdmin },
      { accessRoleId: ROLE_IDS.superAdmin },
      { role: ROLE_IDS.superAdmin },
      { roleId: ROLE_IDS.legacyAdmin },
      { accessRoleId: ROLE_IDS.legacyAdmin },
      { role: ROLE_IDS.legacyAdmin },
    ],
  })
    .select("_id name email mobileNumber whatsappNumber phone")
    .sort({ updatedAt: 1 })
    .lean();

  if (!assignee) {
    return {
      assignedUserId: null,
      assignedUserName: "",
      assignedUserEmail: "",
      assignedUserPhone: "",
    };
  }

  return {
    assignedUserId: assignee._id,
    assignedUserName: normalizeText(assignee.name),
    assignedUserEmail: normalizeEmail(assignee.email),
    assignedUserPhone:
      normalizeText(assignee.mobileNumber) || normalizeText(assignee.whatsappNumber) || normalizeText(assignee.phone),
  };
}

export async function GET(request) {
  try {
    const ticketNumber = normalizeTicketNumber(request.nextUrl.searchParams.get("ticketNumber"));
    const email = normalizeEmail(request.nextUrl.searchParams.get("email"));

    if (!ticketNumber || !email) {
      return NextResponse.json(
        { success: false, message: "ticketNumber and email are required." },
        { status: 400 },
      );
    }

    if (!isValidEmail(email)) {
      return NextResponse.json({ success: false, message: "Invalid email address." }, { status: 400 });
    }

    await connectToDatabase();
    const ticket = await SupportTicket.findOne({
      ticketNumber,
      "customer.email": email,
    })
      .sort({ createdAt: -1 })
      .lean();

    if (!ticket) {
      return NextResponse.json(
        { success: false, message: "Ticket not found for provided email." },
        { status: 404 },
      );
    }

    if (!ALLOWED_STATUS_IN_PUBLIC_TRACK.has(normalizeText(ticket.status).toLowerCase())) {
      return NextResponse.json(
        { success: false, message: "This ticket is not available for tracking." },
        { status: 403 },
      );
    }

    return NextResponse.json({
      success: true,
      ticket: serializeSupportTicket(ticket, { includeInternal: false }),
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch support ticket." },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  try {
    const ipAddress = getRequestIp(request);
    const supportSettings = await getSupportSettings();
    if (!supportSettings.enabled) {
      return NextResponse.json(
        { success: false, message: "Support ticketing is currently unavailable." },
        { status: 503 },
      );
    }

    const formData = await request.formData();

    const name = normalizeText(formData.get("name")).slice(0, 120);
    const email = normalizeEmail(formData.get("email"));
    const mobile = normalizeText(formData.get("mobile")).slice(0, 40);
    const company = normalizeText(formData.get("company")).slice(0, 160);
    const city = normalizeText(formData.get("city")).slice(0, 120);
    const state = normalizeText(formData.get("state")).slice(0, 120);
    const pincode = normalizePincode(formData.get("pincode"));
    const address = normalizeText(formData.get("address")).slice(0, 500);
    const subject = normalizeText(formData.get("subject")).slice(0, 220);
    const description = sanitizeMessage(formData.get("description"), 5000);
    const issueCategory = normalizeIssueCategory(formData.get("issueCategory"), supportSettings.issueCategories);
    const priority = normalizePriority(formData.get("priority"), "medium");
    const orderNumber = normalizeText(formData.get("orderNumber")).slice(0, 80);
    const rfid = normalizeRfid(formData.get("rfid"));
    const pageUrl = normalizePageUrl(formData.get("pageUrl"));
    const recaptchaToken = normalizeText(formData.get("recaptchaToken") || formData.get("captchaToken"));
    const files = formData.getAll("attachments");

    const limiter = consumeRateLimit({
      key: `support-ticket-create:${ipAddress}:${email || mobile || "anonymous"}`,
      limit: 10,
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

    // A customer with a broken laptop must always be able to reach us, so a weak
    // captcha score flags the ticket instead of turning them away. The token
    // still has to be genuine, and the rate limiter above still applies.
    const captcha = await assessRecaptchaToken({
      request,
      token: recaptchaToken,
      action: "support_ticket_create",
      blockOnLowScore: false,
    });
    if (captcha.response) {
      return captcha.response;
    }

    if (!name) {
      return NextResponse.json({ success: false, message: "Name is required." }, { status: 400 });
    }
    if (!isValidEmail(email)) {
      return NextResponse.json({ success: false, message: "Valid email is required." }, { status: 400 });
    }
    if (!isValidPhone(mobile)) {
      return NextResponse.json(
        { success: false, message: "Valid mobile number is required." },
        { status: 400 },
      );
    }
    if (!city) {
      return NextResponse.json({ success: false, message: "City is required." }, { status: 400 });
    }
    if (!state) {
      return NextResponse.json({ success: false, message: "State is required." }, { status: 400 });
    }
    if (!pincode) {
      return NextResponse.json({ success: false, message: "Valid 6 digit pincode is required." }, { status: 400 });
    }
    if (!address) {
      return NextResponse.json({ success: false, message: "Address is required." }, { status: 400 });
    }
    if (!subject) {
      return NextResponse.json({ success: false, message: "Subject is required." }, { status: 400 });
    }
    if (!description) {
      return NextResponse.json({ success: false, message: "Description is required." }, { status: 400 });
    }

    const [attachments, ticketNumber] = await Promise.all([
      uploadAttachments(files, supportSettings),
      generateNextTicketNumber(),
    ]);

    await connectToDatabase();
    const assignee = await pickSupportAssigneeIfEnabled(supportSettings);
    const created = await SupportTicket.create({
      ticketNumber,
      source: "website",
      status: "new",
      priority,
      subject,
      description,
      issueCategory,
      orderNumber,
      customer: {
        name,
        email,
        mobile,
        company,
        city,
        state,
        pincode,
        address,
      },
      rfid,
      pageUrl,
      ipAddress,
      assignedUserId: assignee.assignedUserId,
      assignedUserName: assignee.assignedUserName,
      assignedUserEmail: assignee.assignedUserEmail,
      assignedUserPhone: assignee.assignedUserPhone,
      attachments,
      replies: [
        {
          conversationType: "client",
          authorType: "customer",
          authorName: name,
          authorEmail: email,
          message: description,
          ticketStatus: "new",
          attachments,
          source: "website",
          ipAddress,
        },
      ],
      lastReplyAt: new Date(),
      lastCustomerReplyAt: new Date(),
      unreadForCustomer: false,
      unreadForAgent: true,
      metadata: {
        issueCategory,
        clientSource: "support-page",
        captchaScore: captcha.score,
        captchaLowScore: captcha.lowScore,
      },
    });

    try {
      await sendSupportTicketCreatedEmails(created.toObject());
    } catch {
      // Do not block support ticket creation on email failures.
    }

    return NextResponse.json({
      success: true,
      message: "Support ticket created successfully.",
      ticket: serializeSupportTicket(created.toObject(), { includeInternal: false }),
    });
  } catch (error) {
    const message = normalizeText(error?.message);
    if (message) {
      return NextResponse.json({ success: false, message }, { status: 400 });
    }

    return NextResponse.json(
      { success: false, message: "Failed to create support ticket." },
      { status: 500 },
    );
  }
}
