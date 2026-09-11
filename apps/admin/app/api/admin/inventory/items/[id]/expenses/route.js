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
  normalizeCostEntryDoc,
  normalizeText,
  recalculateItemTotals,
} from "@/utils/inventoryServer";

function databaseErrorResponse(error, fallbackMessage) {
  const { status, body } = handleInventoryDatabaseError(error, fallbackMessage);
  return NextResponse.json(body, { status });
}

export async function POST(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  // The cost ledger is Super Admin only to read, so it is Super Admin only to write.
  if (!auth.admin.isSuperAdmin) {
    return NextResponse.json(
      { success: false, message: "Only Super Admin can post costs against a unit." },
      { status: 403 },
    );
  }

  try {
    const itemId = normalizeText(params?.id);
    const body = await request.json();
    const amount = asPositiveMoney(body?.amount);
    const expenseTypeId = normalizeText(body?.expenseTypeId);
    const note = normalizeText(body?.note);

    if (!itemId || !expenseTypeId || amount <= 0) {
      return NextResponse.json(
        { success: false, message: "Expense type and a non-zero amount are required." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const [item, expenseType] = await Promise.all([
      InventoryItem.findById(itemId),
      InventoryExpenseType.findById(expenseTypeId).lean(),
    ]);

    if (!item) {
      return NextResponse.json({ success: false, message: "Inventory item not found." }, { status: 404 });
    }
    if (!expenseType) {
      return NextResponse.json({ success: false, message: "Expense type not found." }, { status: 404 });
    }

    const entry = await InventoryCostEntry.create({
      itemId: item._id,
      kind: "expense",
      expenseTypeId,
      title: normalizeText(expenseType.title),
      note,
      amount,
      createdBy: { id: auth.admin.id, name: auth.admin.name },
    });

    await recalculateItemTotals(item);

    await createInventoryActivity({
      itemId: item._id,
      type: "expense_added",
      title: normalizeText(expenseType.title),
      description: note || normalizeText(expenseType.description) || "Expense added to unit cost.",
      amount,
      expenseTypeId,
      actor: auth.admin,
      metadata: { serialNumber: item.serialNumber, costEntryId: String(entry._id) },
    });

    return NextResponse.json({
      success: true,
      message: "Expense added successfully.",
      entry: normalizeCostEntryDoc(entry.toObject()),
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ success: false, message: "Invalid JSON payload." }, { status: 400 });
    }
    return databaseErrorResponse(error, "Failed to add inventory expense.");
  }
}

/**
 * Reverts an expense row instead of deleting it, so the unit keeps an audit trail of
 * what was charged and later taken back.
 *
 * Recovery rows are deliberately not revertable: undoing one means the component is
 * physically back in the laptop, which is exactly what installing it again from parts
 * stock does - and that path also keeps the stock count right.
 */
export async function DELETE(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!auth.admin.isSuperAdmin) {
    return NextResponse.json(
      { success: false, message: "Only Super Admin can revert a cost entry." },
      { status: 403 },
    );
  }

  try {
    const itemId = normalizeText(params?.id);
    const url = new URL(request.url);
    const entryId = normalizeText(url.searchParams.get("entryId"));

    if (!itemId || !entryId) {
      return NextResponse.json(
        { success: false, message: "Cost entry id is required." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const [item, entry] = await Promise.all([
      InventoryItem.findById(itemId),
      InventoryCostEntry.findOne({ _id: entryId, itemId }),
    ]);

    if (!item) {
      return NextResponse.json({ success: false, message: "Inventory item not found." }, { status: 404 });
    }
    if (!entry) {
      return NextResponse.json({ success: false, message: "Cost entry not found." }, { status: 404 });
    }
    if (entry.isReverted) {
      return NextResponse.json(
        { success: false, message: "This entry is already reverted." },
        { status: 400 },
      );
    }
    if (entry.kind !== "expense") {
      return NextResponse.json(
        {
          success: false,
          message:
            "Part recovery entries cannot be reverted. Install the component back into the slot from parts stock instead.",
        },
        { status: 400 },
      );
    }

    entry.isReverted = true;
    entry.revertedAt = new Date();
    entry.revertedBy = { id: auth.admin.id, name: auth.admin.name };
    await entry.save();

    await recalculateItemTotals(item);

    await createInventoryActivity({
      itemId: item._id,
      type: "expense_reverted",
      title: `Reverted: ${normalizeText(entry.title) || "Expense"}`,
      description: "Expense reverted and removed from the unit cost.",
      amount: asPositiveMoney(entry.amount),
      expenseTypeId: entry.expenseTypeId || null,
      actor: auth.admin,
      metadata: { serialNumber: item.serialNumber, costEntryId: String(entry._id) },
    });

    return NextResponse.json({ success: true, message: "Entry reverted successfully." });
  } catch (error) {
    return databaseErrorResponse(error, "Failed to revert the cost entry.");
  }
}
