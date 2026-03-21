import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import InventoryPartStock from "@/models/InventoryPartStock";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildInventoryDashboardSnapshot, normalizePartStockDoc } from "@/utils/inventoryServer";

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

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    await connectToDatabase();

    const [snapshot, lowStockRows] = await Promise.all([
      buildInventoryDashboardSnapshot(),
      InventoryPartStock.find({ quantityAvailable: { $lte: 3 } })
        .sort({ quantityAvailable: 1, receivedDate: -1 })
        .limit(12)
        .populate("partId", "name label type")
        .populate("vendorId", "name")
        .lean(),
    ]);

    return NextResponse.json({
      success: true,
      ...snapshot,
      lowStock: lowStockRows.map(normalizePartStockDoc),
    });
  } catch (error) {
    return handleDatabaseError(error, "Failed to load inventory dashboard.");
  }
}

