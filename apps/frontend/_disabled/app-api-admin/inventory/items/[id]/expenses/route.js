import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import InventoryExpenseType from "@/models/InventoryExpenseType";
import InventoryItem from "@/models/InventoryItem";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  asPositiveMoney,
  createInventoryActivity,
  normalizeText,
} from "@/utils/inventoryServer";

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

export async function POST(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const itemId = normalizeText(params?.id);
    const body = await request.json();
    const amount = asPositiveMoney(body?.amount);
    const expenseTypeId = normalizeText(body?.expenseTypeId);
    const note = normalizeText(body?.note);

    if (!itemId || !expenseTypeId || amount <= 0) {
      return NextResponse.json(
        { success: false, message: "Expense type and amount are required." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const [item, expenseType] = await Promise.all([
      InventoryItem.findById(itemId),
      InventoryExpenseType.findById(expenseTypeId).lean(),
    ]);

    if (!item) {
      return NextResponse.json(
        { success: false, message: "Inventory item not found." },
        { status: 404 },
      );
    }
    if (!expenseType) {
      return NextResponse.json(
        { success: false, message: "Expense type not found." },
        { status: 404 },
      );
    }

    item.totalExpense = asPositiveMoney(Number(item.totalExpense || 0) + amount);
    await item.save();

    await createInventoryActivity({
      itemId,
      type: "expense_added",
      title: expenseType.title,
      description: note || expenseType.description || "Expense added",
      amount,
      expenseTypeId,
      actor: auth.admin,
    });

    return NextResponse.json({
      success: true,
      message: "Expense added successfully.",
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }
    return handleDatabaseError(error, "Failed to add inventory expense.");
  }
}

