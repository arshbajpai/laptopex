import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import InventoryItem from "@/models/InventoryItem";
import User from "@/models/User";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { ROLE_IDS } from "@/config/user-access";
import {
  createInventoryActivity,
  handleInventoryDatabaseError,
  normalizeText,
} from "@/utils/inventoryServer";

function databaseErrorResponse(error, fallbackMessage) {
  const { status, body } = handleInventoryDatabaseError(error, fallbackMessage);
  return NextResponse.json(body, { status });
}

/**
 * Hands a unit to an operation team member, or clears the assignment when `userId` is
 * blank. Only a Super Admin decides who works on which machine, and only active
 * operation staff can be picked.
 */
export async function POST(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!auth.admin.isSuperAdmin) {
    return NextResponse.json(
      { success: false, message: "Only Super Admin can assign inventory units." },
      { status: 403 },
    );
  }

  try {
    const itemId = normalizeText(params?.id);
    const body = await request.json();
    const userId = normalizeText(body?.userId);

    if (!itemId) {
      return NextResponse.json(
        { success: false, message: "Inventory unit id is required." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const item = await InventoryItem.findById(itemId);
    if (!item) {
      return NextResponse.json({ success: false, message: "Inventory unit not found." }, { status: 404 });
    }

    if (!userId) {
      const previousName = normalizeText(item.assignedTo?.name);
      if (!item.assignedTo?.userId) {
        return NextResponse.json(
          { success: false, message: "This unit is not assigned to anyone." },
          { status: 400 },
        );
      }

      item.assignedTo = {};
      await item.save();

      await createInventoryActivity({
        itemId: item._id,
        type: "unassigned",
        title: `Unassigned from ${previousName || "team member"}`,
        description: "This unit is back in the unassigned pool.",
        actor: auth.admin,
        metadata: { serialNumber: item.serialNumber },
      });

      return NextResponse.json({ success: true, message: "Unit unassigned successfully." });
    }

    const user = await User.findById(userId).select("_id name email role isActive status").lean();
    if (!user) {
      return NextResponse.json({ success: false, message: "Selected team member was not found." }, { status: 404 });
    }
    if (normalizeText(user.role) !== ROLE_IDS.operation) {
      return NextResponse.json(
        { success: false, message: "Units can only be assigned to the operation team." },
        { status: 400 },
      );
    }
    if (user.isActive === false || user.status === "inactive") {
      return NextResponse.json(
        { success: false, message: "Selected team member's account is inactive." },
        { status: 400 },
      );
    }

    item.assignedTo = {
      userId: user._id,
      name: normalizeText(user.name),
      email: normalizeText(user.email),
      assignedAt: new Date(),
      assignedBy: { id: auth.admin.id, name: auth.admin.name },
    };
    await item.save();

    await createInventoryActivity({
      itemId: item._id,
      type: "assigned",
      title: `Assigned to ${normalizeText(user.name) || normalizeText(user.email)}`,
      description: "Operation team member is responsible for this unit.",
      actor: auth.admin,
      metadata: { serialNumber: item.serialNumber, assigneeId: String(user._id) },
    });

    return NextResponse.json({
      success: true,
      message: `Unit assigned to ${normalizeText(user.name) || normalizeText(user.email)}.`,
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ success: false, message: "Invalid JSON payload." }, { status: 400 });
    }
    return databaseErrorResponse(error, "Failed to assign the inventory unit.");
  }
}
