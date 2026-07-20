import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import SupportTicket from "@/models/SupportTicket";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { ROLE_IDS, canAccessSupportDesk, normalizeRoleId } from "@/config/user-access";
import {
  canViewSupportInternalConversation,
  generateNextTicketNumber,
  isValidEmail,
  isValidPhone,
  normalizeEmail,
  normalizeIssueCategory,
  normalizePriority,
  normalizeStatus,
  normalizeText,
  parsePositiveInt,
  serializeSupportTicket,
  sanitizeMessage,
  getSupportSettings,
  toObjectId,
} from "@/utils/supportTicket";
import User from "@/models/User";
import { normalizePincode } from "@/utils/checkoutRules";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function resolveUserBaseRole(user) {
  return normalizeRoleId(user?.roleId || user?.accessRoleId || user?.role);
}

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

function isSupportAssignee(user) {
  const baseRole = resolveUserBaseRole(user);
  return (
    baseRole === ROLE_IDS.operation ||
    baseRole === ROLE_IDS.superAdmin ||
    baseRole === ROLE_IDS.legacyAdmin
  );
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canAccessSupportDesk(auth.admin?.role || auth.admin?.roleId)) {
    return NextResponse.json({ success: false, message: "Forbidden." }, { status: 403 });
  }

  try {
    const searchParams = request.nextUrl.searchParams;
    const page = parsePositiveInt(searchParams.get("page"), 1);
    const limit = Math.min(parsePositiveInt(searchParams.get("limit"), DEFAULT_LIMIT), MAX_LIMIT);
    const skip = (page - 1) * limit;
    const status = normalizeStatus(searchParams.get("status"), "");
    const priority = normalizePriority(searchParams.get("priority"), "");
    const assigned = normalizeText(searchParams.get("assigned"));
    const assigneeId = normalizeText(searchParams.get("assigneeId"));
    const city = normalizeText(searchParams.get("city"));
    const state = normalizeText(searchParams.get("state"));
    const search = normalizeText(searchParams.get("search"));
    const canViewAllTickets = canViewAllSupportTickets(auth.admin);
    const adminObjectId = toObjectId(auth.admin?.id);

    const filter = {};
    if (status) {
      filter.status = status;
    }
    if (priority) {
      filter.priority = priority;
    }
    if (assigned === "assigned") {
      filter.assignedUserId = { $ne: null };
    } else if (assigned === "unassigned") {
      filter.assignedUserId = null;
    }
    if (assigneeId) {
      const objectId = toObjectId(assigneeId);
      if (objectId) {
        filter.assignedUserId = objectId;
      }
    }
    if (city) {
      filter["customer.city"] = city;
    }
    if (state) {
      filter["customer.state"] = state;
    }
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [
        { ticketNumber: regex },
        { subject: regex },
        { "customer.name": regex },
        { "customer.email": regex },
        { "customer.mobile": regex },
        { "customer.city": regex },
        { "customer.state": regex },
        { "customer.pincode": regex },
        { "customer.address": regex },
      ];
    }
    if (!canViewAllTickets) {
      if (!adminObjectId) {
        return NextResponse.json({ success: false, message: "Forbidden." }, { status: 403 });
      }
      filter.assignedUserId = adminObjectId;
    }

    await connectToDatabase();
    const optionFilter = { ...filter };
    delete optionFilter["customer.city"];
    delete optionFilter["customer.state"];

    const [rows, totalCount, byStatus, assignees, supportSettings, cityOptions, stateOptions] = await Promise.all([
      SupportTicket.find(filter)
        .sort({ lastReplyAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      SupportTicket.countDocuments(filter),
      SupportTicket.aggregate([
        { $match: filter },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      User.find({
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
        .select("_id name email role roleId accessRoleId")
        .sort({ name: 1 })
        .lean(),
      getSupportSettings(),
      SupportTicket.distinct("customer.city", optionFilter),
      SupportTicket.distinct("customer.state", optionFilter),
    ]);

    const totalPages = totalCount > 0 ? Math.ceil(totalCount / limit) : 0;
    const counts = {
      new: 0,
      open: 0,
      pending_customer: 0,
      pending_agent: 0,
      resolved: 0,
      closed: 0,
    };
    byStatus.forEach((item) => {
      const key = normalizeText(item?._id).toLowerCase();
      if (Object.prototype.hasOwnProperty.call(counts, key)) {
        counts[key] = Number(item?.count) || 0;
      }
    });

    return NextResponse.json({
      success: true,
      tickets: rows.map((row) =>
        serializeSupportTicket(row, {
          includeInternal: true,
          canViewInternalConversation: canViewSupportInternalConversation(row, auth?.admin),
        }),
      ),
      totalCount,
      totalPages,
      currentPage: page,
      counts,
      assignees: assignees.filter(isSupportAssignee).map((user) => ({
        id: user._id?.toString() || "",
        name: normalizeText(user.name),
        email: normalizeEmail(user.email),
        role: resolveUserBaseRole(user),
      })),
      issueCategories: Array.isArray(supportSettings?.issueCategories)
        ? supportSettings.issueCategories
        : [],
      cityOptions: (Array.isArray(cityOptions) ? cityOptions : [])
        .map((item) => normalizeText(item))
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b)),
      stateOptions: (Array.isArray(stateOptions) ? stateOptions : [])
        .map((item) => normalizeText(item))
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b)),
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch support tickets." },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canAccessSupportDesk(auth.admin?.role || auth.admin?.roleId)) {
    return NextResponse.json({ success: false, message: "Forbidden." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const supportSettings = await getSupportSettings();

    const name = normalizeText(body?.name).slice(0, 120);
    const email = normalizeEmail(body?.email);
    const mobile = normalizeText(body?.mobile).slice(0, 40);
    const company = normalizeText(body?.company).slice(0, 160);
    const city = normalizeText(body?.city).slice(0, 120);
    const state = normalizeText(body?.state).slice(0, 120);
    const pincodeInput = normalizeText(body?.pincode);
    const pincode = normalizePincode(pincodeInput);
    const address = normalizeText(body?.address).slice(0, 500);
    const subject = normalizeText(body?.subject).slice(0, 220);
    const description = sanitizeMessage(body?.description, 5000);
    const issueCategory = normalizeIssueCategory(body?.issueCategory, supportSettings.issueCategories);
    const priority = normalizePriority(body?.priority, "medium");
    const status = normalizeStatus(body?.status, "new");
    const orderNumber = normalizeText(body?.orderNumber).slice(0, 80);
    const assignedUserId = toObjectId(body?.assignedUserId);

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
    if (pincodeInput && !pincode) {
      return NextResponse.json(
        { success: false, message: "Pincode must be a valid 6 digit pincode." },
        { status: 400 },
      );
    }
    if (!subject) {
      return NextResponse.json({ success: false, message: "Subject is required." }, { status: 400 });
    }
    if (!description) {
      return NextResponse.json({ success: false, message: "Description is required." }, { status: 400 });
    }

    await connectToDatabase();

    let assignedUserName = "";
    let assignedUserEmail = "";
    let assignedUserPhone = "";
    if (assignedUserId) {
      const assignee = await User.findById(assignedUserId)
        .select("_id name email mobileNumber whatsappNumber phone role roleId accessRoleId")
        .lean();
      if (assignee) {
        if (!isSupportAssignee(assignee)) {
          return NextResponse.json(
            { success: false, message: "Assigned user must have base role Operation or Super Admin." },
            { status: 400 },
          );
        }
        assignedUserName = normalizeText(assignee.name);
        assignedUserEmail = normalizeEmail(assignee.email);
        assignedUserPhone =
          normalizeText(assignee.mobileNumber) ||
          normalizeText(assignee.whatsappNumber) ||
          normalizeText(assignee.phone);
      }
    }

    const ticketNumber = await generateNextTicketNumber();
    const created = await SupportTicket.create({
      ticketNumber,
      source: "admin",
      status,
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
      assignedUserId: assignedUserId || null,
      assignedUserName,
      assignedUserEmail,
      assignedUserPhone,
      replies: [
        {
          conversationType: "client",
          authorType: "agent",
          authorId: toObjectId(auth.admin?.id),
          authorName: normalizeText(auth.admin?.name),
          authorEmail: normalizeEmail(auth.admin?.email),
          message: description,
          ticketStatus: status,
          source: "admin",
        },
      ],
      unreadForCustomer: true,
      unreadForAgent: false,
      lastReplyAt: new Date(),
      lastAgentReplyAt: new Date(),
      metadata: {
        createdByAdminId: auth.admin?.id || "",
      },
    });

    return NextResponse.json({
      success: true,
      message: "Support ticket created.",
      ticket: serializeSupportTicket(created.toObject(), { includeInternal: true }),
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to create support ticket." },
      { status: 500 },
    );
  }
}
