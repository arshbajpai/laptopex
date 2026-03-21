import mongoose from "mongoose";
import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import SupportTicket from "@/models/SupportTicket";
import { getCustomerFromRequest } from "@/utils/customerAuth";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";
import {
  getSupportSettings,
  normalizeEmail,
  normalizeStatus,
  normalizeText,
  sanitizeMessage,
  serializeSupportTicket,
} from "@/utils/supportTicket";
import { sendSupportCustomerReplyAdminEmail } from "@/utils/supportTicketEmail";

export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  try {
    const customer = await getCustomerFromRequest(request);
    if (!customer) {
      return NextResponse.json({ success: false, message: "Unauthorized." }, { status: 401 });
    }

    const ticketId = normalizeText(params?.ticketId);
    if (!mongoose.Types.ObjectId.isValid(ticketId)) {
      return NextResponse.json({ success: false, message: "Invalid ticket id." }, { status: 400 });
    }

    const customerEmail = normalizeEmail(customer.email);
    const customerName = normalizeText(customer.name).slice(0, 120) || "Customer";
    const ipAddress = getRequestIp(request);

    const limiter = consumeRateLimit({
      key: `account-support-ticket-reply:${ticketId}:${customer?._id?.toString?.() || customerEmail}:${ipAddress}`,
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

    const body = await request.json().catch(() => ({}));
    const message = sanitizeMessage(body?.message, 5000);
    if (!message) {
      return NextResponse.json({ success: false, message: "Reply message is required." }, { status: 400 });
    }

    const supportSettings = await getSupportSettings();
    if (!supportSettings.enabled) {
      return NextResponse.json(
        { success: false, message: "Support ticketing is currently unavailable." },
        { status: 503 },
      );
    }

    await connectToDatabase();
    const ticket = await SupportTicket.findOne({
      _id: ticketId,
      "customer.email": customerEmail,
    });

    if (!ticket) {
      return NextResponse.json({ success: false, message: "Ticket not found." }, { status: 404 });
    }

    const currentStatus = normalizeStatus(ticket.status);
    if ((currentStatus === "closed" || currentStatus === "resolved") && !supportSettings.customerCanReopen) {
      return NextResponse.json(
        { success: false, message: "This ticket is closed. Please create a new ticket." },
        { status: 400 },
      );
    }

    ticket.replies.push({
      authorType: "customer",
      authorName: customerName,
      authorEmail: customerEmail,
      message,
      source: "website",
      ipAddress,
    });

    if (currentStatus === "closed" || currentStatus === "resolved") {
      ticket.status = "open";
      ticket.closedAt = null;
      ticket.resolvedAt = null;
    } else if (currentStatus === "pending_customer") {
      ticket.status = "open";
    }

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
