import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import InventoryExpenseType from "@/models/InventoryExpenseType";
import InventoryItem from "@/models/InventoryItem";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { asPositiveMoney, createInventoryActivity, normalizeText } from "@/utils/inventoryServer";

function handleDatabaseError(error, fallbackMessage) {
  const isMongoSelectionError =
    error?.name === "MongooseServerSelectionError" ||
    /Could not connect to any servers/i.test(String(error?.message || ""));

  if (isMongoSelectionError) {
    return NextResponse.json(
      {
        success: false,
        message:
          "Database connection failed. Please whitelist your current IP in MongoDB Atlas Network Access and try again.",
      },
      { status: 503 },
    );
  }

  return NextResponse.json({ success: false, message: fallbackMessage }, { status: 500 });
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json();
    const itemIds = Array.isArray(body?.itemIds)
      ? body.itemIds.map((value) => normalizeText(value)).filter(Boolean)
      : [];
    const amount = asPositiveMoney(body?.amount);
    const expenseTypeId = normalizeText(body?.expenseTypeId);
    const note = normalizeText(body?.note);

    if (itemIds.length === 0) {
      return NextResponse.json(
        { success: false, message: "Please select at least one inventory unit." },
        { status: 400 },
      );
    }

    if (!expenseTypeId || amount <= 0) {
      return NextResponse.json(
        { success: false, message: "Expense type and amount are required." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const expenseType = await InventoryExpenseType.findById(expenseTypeId).lean();
    if (!expenseType) {
      return NextResponse.json(
        { success: false, message: "Expense type not found." },
        { status: 404 },
      );
    }

    const items = await InventoryItem.find({ _id: { $in: itemIds } });
    await Promise.all(
      items.map(async (item) => {
        item.totalExpense = asPositiveMoney(Number(item.totalExpense || 0) + amount);
        await item.save();
        await createInventoryActivity({
          itemId: item._id,
          type: "bulk_expense",
          title: expenseType.title || "Bulk expense",
          description: note || `Bulk expense applied: ${expenseType.title || "Expense"}`,
          amount,
          expenseTypeId: expenseType._id,
          actor: auth.admin,
          metadata: { serialNumber: item.serialNumber },
        });
      }),
    );

    return NextResponse.json({
      success: true,
      message: `Expense applied to ${items.length} inventory unit(s).`,
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }
    return handleDatabaseError(error, "Failed to apply bulk expense.");
  }
}

