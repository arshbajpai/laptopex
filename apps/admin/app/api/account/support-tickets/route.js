import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Order from "@/models/Order";
import SupportTicket from "@/models/SupportTicket";
import User from "@/models/User";
import { ROLE_IDS } from "@/config/user-access";
import { getCustomerFromRequest } from "@/utils/customerAuth";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";
import {
  generateNextTicketNumber,
  getSupportSettings,
  normalizeEmail,
  normalizeIssueCategory,
  normalizePriority,
  normalizeText,
  sanitizeMessage,
  serializeSupportTicket,
} from "@/utils/supportTicket";
import { sendSupportTicketCreatedEmails } from "@/utils/supportTicketEmail";
import { normalizePincode } from "@/utils/checkoutRules";

export const dynamic = "force-dynamic";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }
  return parsed;
}

function buildOrderOwnershipQuery(customer, normalizedEmail) {
  if (customer?._id) {
    return {
      $or: [{ customerUserId: customer._id }, { "customerDetails.email": normalizedEmail }],
    };
  }

  return { "customerDetails.email": normalizedEmail };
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
      normalizeText(assignee.mobileNumber) ||
      normalizeText(assignee.whatsappNumber) ||
      normalizeText(assignee.phone),
  };
}

export async function GET(request) {
  try {
    const customer = await getCustomerFromRequest(request);
    if (!customer) {
      return NextResponse.json({ success: false, message: "Unauthorized." }, { status: 401 });
    }

    const customerEmail = normalizeEmail(customer.email);
    const searchParams = request.nextUrl.searchParams;
    const page = parsePositiveInt(searchParams.get("page"), 1);
    const limit = Math.min(parsePositiveInt(searchParams.get("limit"), DEFAULT_LIMIT), MAX_LIMIT);
    const skip = (page - 1) * limit;

    await connectToDatabase();

    const query = {
      "customer.email": customerEmail,
    };

    const [rows, totalCount] = await Promise.all([
      SupportTicket.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      SupportTicket.countDocuments(query),
    ]);

    return NextResponse.json({
      success: true,
      tickets: (Array.isArray(rows) ? rows : []).map((item) =>
        serializeSupportTicket(item, { includeInternal: false }),
      ),
      totalCount,
      totalPages: totalCount === 0 ? 0 : Math.ceil(totalCount / limit),
      currentPage: page,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch support tickets." },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  try {
    const customer = await getCustomerFromRequest(request);
    if (!customer) {
      return NextResponse.json({ success: false, message: "Unauthorized." }, { status: 401 });
    }

    const customerEmail = normalizeEmail(customer.email);
    const customerName = normalizeText(customer.name).slice(0, 120) || "Customer";
    const customerPhone = normalizeText(customer.phone).slice(0, 40);
    const ipAddress = getRequestIp(request);

    const limiter = consumeRateLimit({
      key: `account-support-ticket-create:${customer?._id?.toString?.() || customerEmail}:${ipAddress}`,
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

    const body = await request.json().catch(() => ({}));
    const subject = normalizeText(body?.subject).slice(0, 220);
    const description = sanitizeMessage(body?.description, 5000);
    const city = normalizeText(body?.city).slice(0, 120);
    const state = normalizeText(body?.state).slice(0, 120);
    const pincode = normalizePincode(body?.pincode);
    const address = normalizeText(body?.address).slice(0, 500);
    const orderNumber = normalizeText(body?.orderNumber).toUpperCase().slice(0, 80);
    const supportSettings = await getSupportSettings();

    if (!supportSettings.enabled) {
      return NextResponse.json(
        { success: false, message: "Support ticketing is currently unavailable." },
        { status: 503 },
      );
    }

    if (!subject) {
      return NextResponse.json({ success: false, message: "Subject is required." }, { status: 400 });
    }

    if (!description) {
      return NextResponse.json({ success: false, message: "Description is required." }, { status: 400 });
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

    const issueCategory = normalizeIssueCategory(body?.issueCategory, supportSettings.issueCategories);
    const priority = normalizePriority(body?.priority, "medium");

    await connectToDatabase();

    let linkedOrder = null;
    if (orderNumber) {
      linkedOrder = await Order.findOne({
        orderNumber,
        ...buildOrderOwnershipQuery(customer, customerEmail),
      })
        .select("_id orderNumber")
        .lean();

      if (!linkedOrder) {
        return NextResponse.json(
          { success: false, message: "Order not found in your account." },
          { status: 400 },
        );
      }
    }

    const [ticketNumber, assignee] = await Promise.all([
      generateNextTicketNumber(),
      pickSupportAssigneeIfEnabled(supportSettings),
    ]);

    const now = new Date();
    const created = await SupportTicket.create({
      ticketNumber,
      source: "website",
      status: "new",
      priority,
      subject,
      description,
      issueCategory,
      orderNumber: linkedOrder?.orderNumber || orderNumber,
      customer: {
        name: customerName,
        email: customerEmail,
        mobile: customerPhone,
        company: "",
        city,
        state,
        pincode,
        address,
      },
      pageUrl: "/customer-dashboard",
      ipAddress,
      assignedUserId: assignee.assignedUserId,
      assignedUserName: assignee.assignedUserName,
      assignedUserEmail: assignee.assignedUserEmail,
      assignedUserPhone: assignee.assignedUserPhone,
      replies: [
        {
          conversationType: "client",
          authorType: "customer",
          authorName: customerName,
          authorEmail: customerEmail,
          message: description,
          ticketStatus: "new",
          source: "website",
          ipAddress,
        },
      ],
      lastReplyAt: now,
      lastCustomerReplyAt: now,
      unreadForCustomer: false,
      unreadForAgent: true,
      metadata: {
        issueCategory,
        clientSource: "customer-dashboard",
        customerUserId: customer?._id?.toString?.() || "",
        linkedOrderId: linkedOrder?._id?.toString?.() || "",
      },
    });

    try {
      await sendSupportTicketCreatedEmails(created.toObject());
    } catch {
      // Do not block ticket flow on email failures.
    }

    return NextResponse.json(
      {
        success: true,
        message: "Support ticket created successfully.",
        ticket: serializeSupportTicket(created.toObject(), { includeInternal: false }),
      },
      { status: 201 },
    );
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
