import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import SupportTicket from "@/models/SupportTicket";
import User from "@/models/User";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { ROLE_IDS, canAccessSupportDesk, normalizeRoleId } from "@/config/user-access";
import {
  canSetTicketStatus,
  canViewSupportInternalConversation,
  normalizeEmail,
  normalizePriority,
  normalizeStatus,
  normalizeText,
  serializeSupportTicket,
  toObjectId,
} from "@/utils/supportTicket";
import { normalizePincode } from "@/utils/checkoutRules";

function getTicketId(params) {
  return normalizeText(params?.id);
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

function isSupportAssignee(user) {
  const baseRole = resolveUserBaseRole(user);
  return (
    baseRole === ROLE_IDS.operation ||
    baseRole === ROLE_IDS.superAdmin ||
    baseRole === ROLE_IDS.legacyAdmin
  );
}

export async function GET(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canAccessSupportDesk(auth.admin?.role || auth.admin?.roleId)) {
    return NextResponse.json({ success: false, message: "Forbidden." }, { status: 403 });
  }

  try {
    const id = getTicketId(params);
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid ticket id." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const [ticket, assignees] = await Promise.all([
      SupportTicket.findById(id).lean(),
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
        .select("_id name email role roleId accessRoleId mobileNumber whatsappNumber phone")
        .sort({ name: 1 })
        .lean(),
    ]);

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
    const serializedTicket = serializeSupportTicket(ticket, {
      includeInternal: true,
      canViewInternalConversation,
    });

    return NextResponse.json({
      success: true,
      ticket: serializedTicket,
      permissions: serializedTicket.permissions,
      assignees: assignees.filter(isSupportAssignee).map((user) => ({
        id: user._id?.toString() || "",
        name: normalizeText(user.name),
        email: normalizeEmail(user.email),
        role: resolveUserBaseRole(user),
        phone:
          normalizeText(user.mobileNumber) ||
          normalizeText(user.whatsappNumber) ||
          normalizeText(user.phone),
      })),
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch support ticket." },
      { status: 500 },
    );
  }
}

export async function PATCH(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canAccessSupportDesk(auth.admin?.role || auth.admin?.roleId)) {
    return NextResponse.json({ success: false, message: "Forbidden." }, { status: 403 });
  }

  try {
    const id = getTicketId(params);
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid ticket id." },
        { status: 400 },
      );
    }

    const body = await request.json();
    const canViewAllTickets = canViewAllSupportTickets(auth?.admin);
    const adminObjectId = toObjectId(auth?.admin?.id);
    if (!canViewAllTickets && !adminObjectId) {
      return NextResponse.json({ success: false, message: "Forbidden." }, { status: 403 });
    }
    const update = {};
    const nextStatus = normalizeStatus(body?.status, "");
    const nextPriority = normalizePriority(body?.priority, "");
    const assignedUserId = normalizeText(body?.assignedUserId);
    const issueCategory = normalizeText(body?.issueCategory).toLowerCase();
    const city = normalizeText(body?.city).slice(0, 120);
    const state = normalizeText(body?.state).slice(0, 120);
    const pincodeInput = normalizeText(body?.pincode);
    const pincode = normalizePincode(pincodeInput);
    const address = normalizeText(body?.address).slice(0, 500);

    if (body?.pincode !== undefined && pincodeInput && !pincode) {
      return NextResponse.json(
        { success: false, message: "Pincode must be a valid 6 digit pincode." },
        { status: 400 },
      );
    }

    if (nextStatus) {
      await connectToDatabase();
      const currentTicket = await SupportTicket.findOne(
        canViewAllTickets ? { _id: id } : { _id: id, assignedUserId: adminObjectId },
      )
        .select("_id status closedAt resolvedAt")
        .lean();
      if (!currentTicket) {
        return NextResponse.json(
          { success: false, message: "Ticket not found." },
          { status: 404 },
        );
      }

      const currentStatus = normalizeStatus(currentTicket.status);
      if (!canSetTicketStatus(currentStatus, nextStatus)) {
        return NextResponse.json(
          { success: false, message: "Invalid ticket status transition." },
          { status: 400 },
        );
      }

      update.status = nextStatus;
      if (nextStatus === "closed") {
        update.closedAt = currentTicket.closedAt || new Date();
      } else {
        update.closedAt = null;
      }

      if (nextStatus === "resolved") {
        update.resolvedAt = currentTicket.resolvedAt || new Date();
      } else {
        update.resolvedAt = null;
      }
    }

    if (nextPriority) {
      update.priority = nextPriority;
    }
    if (issueCategory) {
      update.issueCategory = issueCategory;
    }
    if (body?.city !== undefined) {
      update["customer.city"] = city;
    }
    if (body?.state !== undefined) {
      update["customer.state"] = state;
    }
    if (body?.pincode !== undefined) {
      update["customer.pincode"] = pincodeInput ? pincode : "";
    }
    if (body?.address !== undefined) {
      update["customer.address"] = address;
    }

    if (assignedUserId) {
      const assigneeObjectId = toObjectId(assignedUserId);
      if (!assigneeObjectId) {
        return NextResponse.json(
          { success: false, message: "Invalid assigned user id." },
          { status: 400 },
        );
      }

      await connectToDatabase();
      const assignee = await User.findById(assigneeObjectId)
        .select("_id name email mobileNumber whatsappNumber phone role roleId accessRoleId")
        .lean();
      if (!assignee) {
        return NextResponse.json(
          { success: false, message: "Assigned user not found." },
          { status: 404 },
        );
      }
      if (!isSupportAssignee(assignee)) {
        return NextResponse.json(
          { success: false, message: "Assigned user must have base role Operation or Super Admin." },
          { status: 400 },
        );
      }

      update.assignedUserId = assignee._id;
      update.assignedUserName = normalizeText(assignee.name);
      update.assignedUserEmail = normalizeEmail(assignee.email);
      update.assignedUserPhone =
        normalizeText(assignee.mobileNumber) ||
        normalizeText(assignee.whatsappNumber) ||
        normalizeText(assignee.phone);
    } else if (body?.assignedUserId === "") {
      update.assignedUserId = null;
      update.assignedUserName = "";
      update.assignedUserEmail = "";
      update.assignedUserPhone = "";
    }

    if (Object.keys(update).length === 0) {
      return NextResponse.json(
        { success: false, message: "No valid fields to update." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const ticket = await SupportTicket.findOneAndUpdate(
      canViewAllTickets ? { _id: id } : { _id: id, assignedUserId: adminObjectId },
      { $set: update },
      { returnDocument: "after" },
    ).lean();

    if (!ticket) {
      return NextResponse.json(
        { success: false, message: "Ticket not found." },
        { status: 404 },
      );
    }

    const canViewInternalConversation = canViewSupportInternalConversation(ticket, auth?.admin);
    const serializedTicket = serializeSupportTicket(ticket, {
      includeInternal: true,
      canViewInternalConversation,
    });

    return NextResponse.json({
      success: true,
      message: "Ticket updated successfully.",
      ticket: serializedTicket,
      permissions: serializedTicket.permissions,
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to update ticket." },
      { status: 500 },
    );
  }
}

export async function DELETE(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canAccessSupportDesk(auth.admin?.role || auth.admin?.roleId)) {
    return NextResponse.json({ success: false, message: "Forbidden." }, { status: 403 });
  }

  try {
    const id = getTicketId(params);
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid ticket id." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const canViewAllTickets = canViewAllSupportTickets(auth?.admin);
    const adminObjectId = toObjectId(auth?.admin?.id);
    if (!canViewAllTickets && !adminObjectId) {
      return NextResponse.json({ success: false, message: "Forbidden." }, { status: 403 });
    }

    const deleted = await SupportTicket.findOneAndDelete(
      canViewAllTickets ? { _id: id } : { _id: id, assignedUserId: adminObjectId },
    ).lean();
    if (!deleted) {
      return NextResponse.json(
        { success: false, message: "Ticket not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      message: "Ticket deleted successfully.",
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to delete ticket." },
      { status: 500 },
    );
  }
}
