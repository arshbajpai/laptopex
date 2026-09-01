import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import SupportTicket from "@/models/SupportTicket";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";
import {
  isClosedTicketStatus,
  isValidEmail,
  normalizeEmail,
  normalizeStatus,
  normalizeText,
  normalizeTicketNumber,
  serializeSupportTicket,
} from "@/utils/supportTicket";
import { sendSupportCustomerTicketClosedEmail } from "@/utils/supportTicketEmail";
import { assessRecaptchaToken } from "@/lib/recaptchaServer";

export async function POST(request) {
  try {
    const ipAddress = getRequestIp(request);
    const body = await request.json().catch(() => ({}));
    const ticketNumber = normalizeTicketNumber(body?.ticketNumber);
    const email = normalizeEmail(body?.email);
    const name = normalizeText(body?.name).slice(0, 120);
    const recaptchaToken = normalizeText(body?.recaptchaToken || body?.captchaToken);

    const limiter = consumeRateLimit({
      key: `support-ticket-close:${ipAddress}:${ticketNumber || email || "anonymous"}`,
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

    const captcha = await assessRecaptchaToken({
      request,
      token: recaptchaToken,
      action: "support_ticket_close",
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
        {
          success: true,
          message: "Ticket is already closed.",
          ticket: serializeSupportTicket(ticket.toObject(), { includeInternal: false }),
        },
        { status: 200 },
      );
    }
    if (currentStatus !== "resolved") {
      return NextResponse.json(
        { success: false, message: "Only resolved tickets can be closed by customer." },
        { status: 400 },
      );
    }

    const now = new Date();
    ticket.replies.push({
      conversationType: "client",
      authorType: "customer",
      authorName: name || normalizeText(ticket.customer?.name),
      authorEmail: email,
      message: "Customer closed the ticket.",
      ticketStatus: "closed",
      source: "website",
      ipAddress,
    });
    ticket.status = "closed";
    ticket.closedAt = now;
    ticket.lastReplyAt = now;
    ticket.lastCustomerReplyAt = now;
    ticket.unreadForAgent = true;
    ticket.unreadForCustomer = false;

    await ticket.save();

    try {
      await sendSupportCustomerTicketClosedEmail(ticket.toObject());
    } catch {
      // Do not block close flow on email failures.
    }

    return NextResponse.json({
      success: true,
      message: "Ticket closed successfully.",
      ticket: serializeSupportTicket(ticket.toObject(), { includeInternal: false }),
    });
  } catch (error) {
    const message = normalizeText(error?.message);
    if (message) {
      return NextResponse.json({ success: false, message }, { status: 400 });
    }

    return NextResponse.json(
      { success: false, message: "Failed to close ticket." },
      { status: 500 },
    );
  }
}
