import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import InventoryPartStock from "@/models/InventoryPartStock";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  buildInventoryDashboardSnapshot,
  handleInventoryDatabaseError,
  normalizePartStockDoc,
} from "@/utils/inventoryServer";

const LOW_STOCK_THRESHOLD = 3;

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    await connectToDatabase();

    const [snapshot, lowStockRows] = await Promise.all([
      buildInventoryDashboardSnapshot(),
      InventoryPartStock.find({ quantityAvailable: { $gt: 0, $lte: LOW_STOCK_THRESHOLD } })
        .sort({ quantityAvailable: 1, receivedDate: -1 })
        .limit(12)
        .populate("partId", "name label type")
        .populate("vendorId", "name")
        .lean(),
    ]);

    return NextResponse.json({
      success: true,
      ...snapshot,
      lowStockThreshold: LOW_STOCK_THRESHOLD,
      lowStock: lowStockRows.map(normalizePartStockDoc),
    });
  } catch (error) {
    const { status, body } = handleInventoryDatabaseError(error, "Failed to load inventory dashboard.");
    return NextResponse.json(body, { status });
  }
}
