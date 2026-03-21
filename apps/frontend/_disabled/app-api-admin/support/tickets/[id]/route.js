import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import SupportTicket from "@/models/SupportTicket";
import User from "@/models/User";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessSupportDesk } from "@/config/user-access";
import {
  normalizeEmail,
  normalizePriority,
  normalizeStatus,
  normalizeText,
  serializeSupportTicket,
  toObjectId,
} from "@/utils/supportTicket";

function getTicketId(params) {
  return normalizeText(params?.id);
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
        role: { $in: ["super_admin", "sales", "manager", "marketing_manager", "admin"] },
        status: "active",
        isActive: true,
      })
        .select("_id name email role mobileNumber whatsappNumber phone")
        .sort({ name: 1 })
        .lean(),
    ]);

    if (!ticket) {
      return NextResponse.json(
        { success: false, message: "Ticket not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      ticket: serializeSupportTicket(ticket, { includeInternal: true }),
      assignees: assignees.map((user) => ({
        id: user._id?.toString() || "",
        name: normalizeText(user.name),
        email: normalizeEmail(user.email),
        role: normalizeText(user.role),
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
    const update = {};
    const nextStatus = normalizeStatus(body?.status, "");
    const nextPriority = normalizePriority(body?.priority, "");
    const assignedUserId = normalizeText(body?.assignedUserId);
    const issueCategory = normalizeText(body?.issueCategory).toLowerCase();

    if (nextStatus) {
      update.status = nextStatus;
      if (nextStatus === "closed") {
        update.closedAt = new Date();
      }
      if (nextStatus === "resolved") {
        update.resolvedAt = new Date();
      }
      if (nextStatus !== "closed") {
        update.closedAt = null;
      }
      if (nextStatus !== "resolved") {
        update.resolvedAt = null;
      }
    }

    if (nextPriority) {
      update.priority = nextPriority;
    }
    if (issueCategory) {
      update.issueCategory = issueCategory;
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
        .select("_id name email mobileNumber whatsappNumber phone")
        .lean();
      if (!assignee) {
        return NextResponse.json(
          { success: false, message: "Assigned user not found." },
          { status: 404 },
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
    const ticket = await SupportTicket.findByIdAndUpdate(
      id,
      { $set: update },
      { returnDocument: "after" },
    ).lean();

    if (!ticket) {
      return NextResponse.json(
        { success: false, message: "Ticket not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      message: "Ticket updated successfully.",
      ticket: serializeSupportTicket(ticket, { includeInternal: true }),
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
    const deleted = await SupportTicket.findByIdAndDelete(id).lean();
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
