import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import InventoryCostEntry from "@/models/InventoryCostEntry";
import InventoryExpenseType from "@/models/InventoryExpenseType";
import InventoryItem from "@/models/InventoryItem";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  asPositiveMoney,
  createInventoryActivity,
  handleInventoryDatabaseError,
  normalizeText,
  recalculateItemTotals,
} from "@/utils/inventoryServer";

function databaseErrorResponse(error, fallbackMessage) {
  const { status, body } = handleInventoryDatabaseError(error, fallbackMessage);
  return NextResponse.json(body, { status });
}

/**
 * Applies the same charge to many units at once - the common case being a shared bill
 * (courier, packing, a technician's day) split across the units it covered. Each unit
 * still gets its own ledger row, so it can be reverted individually later.
 */
export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json();
    const itemIds = Array.isArray(body?.itemIds)
      ? Array.from(new Set(body.itemIds.map((value) => normalizeText(value)).filter(Boolean)))
      : [];
    const expenseTypeId = normalizeText(body?.expenseTypeId);
    const note = normalizeText(body?.note);
    const splitTotal = body?.splitMode === "total";
    const enteredAmount = asPositiveMoney(body?.amount);

    if (itemIds.length === 0) {
      return NextResponse.json(
        { success: false, message: "Please select at least one inventory unit." },
        { status: 400 },
      );
    }
    if (!expenseTypeId || enteredAmount <= 0) {
      return NextResponse.json(
        { success: false, message: "Expense type and a non-zero amount are required." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const expenseType = await InventoryExpenseType.findById(expenseTypeId).lean();
    if (!expenseType) {
      return NextResponse.json({ success: false, message: "Expense type not found." }, { status: 404 });
    }

    const items = await InventoryItem.find({ _id: { $in: itemIds }, status: { $ne: "sold" } });
    if (items.length === 0) {
      return NextResponse.json(
        { success: false, message: "No editable unit found in the selection. Sold units are skipped." },
        { status: 400 },
      );
    }

    const amountPerUnit = splitTotal
      ? asPositiveMoney(enteredAmount / items.length)
      : enteredAmount;

    if (amountPerUnit <= 0) {
      return NextResponse.json(
        { success: false, message: "The split amount per unit works out to zero." },
        { status: 400 },
      );
    }

    for (const item of items) {
      await InventoryCostEntry.create({
        itemId: item._id,
        kind: "expense",
        expenseTypeId,
        title: normalizeText(expenseType.title),
        note,
        amount: amountPerUnit,
        isBulk: true,
        createdBy: { id: auth.admin.id, name: auth.admin.name },
      });
      await recalculateItemTotals(item);
      await createInventoryActivity({
        itemId: item._id,
        type: "bulk_expense",
        title: normalizeText(expenseType.title) || "Bulk expense",
        description: splitTotal
          ? `${note || "Bulk expense"} - total split across ${items.length} unit(s).`
          : note || "Bulk expense applied per unit.",
        amount: amountPerUnit,
        expenseTypeId,
        actor: auth.admin,
        metadata: { serialNumber: item.serialNumber, bulkSize: items.length },
      });
    }

    const skipped = itemIds.length - items.length;
    const skippedNote = skipped > 0 ? ` ${skipped} sold unit(s) skipped.` : "";

    return NextResponse.json({
      success: true,
      message: `Expense of ${amountPerUnit} applied to ${items.length} unit(s).${skippedNote}`,
      amountPerUnit,
      appliedCount: items.length,
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ success: false, message: "Invalid JSON payload." }, { status: 400 });
    }
    return databaseErrorResponse(error, "Failed to apply bulk expense.");
  }
}
