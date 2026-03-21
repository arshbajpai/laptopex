import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import InventoryActivity from "@/models/InventoryActivity";
import InventoryItem from "@/models/InventoryItem";
import InventoryPartStock from "@/models/InventoryPartStock";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  asPositiveMoney,
  loadInventoryMasterOptions,
  normalizeInventoryActivityDoc,
  normalizeInventoryItemDoc,
  normalizePartStockDoc,
  normalizeText,
} from "@/utils/inventoryServer";

const ITEM_POPULATE = [
  { path: "laptopModelId", select: "label brand" },
  { path: "vendorId", select: "name" },
  { path: "ramSlot1.partId", select: "name label type" },
  { path: "ramSlot2.partId", select: "name label type" },
  { path: "storageSlot1.partId", select: "name label type" },
  { path: "storageSlot2.partId", select: "name label type" },
  { path: "batterySlot1.partId", select: "name label type" },
  { path: "batterySlot2.partId", select: "name label type" },
  { path: "ramSlot1.sourceStockId", select: "quantityAvailable unitCost purchaseRef" },
  { path: "ramSlot2.sourceStockId", select: "quantityAvailable unitCost purchaseRef" },
  { path: "storageSlot1.sourceStockId", select: "quantityAvailable unitCost purchaseRef" },
  { path: "storageSlot2.sourceStockId", select: "quantityAvailable unitCost purchaseRef" },
  { path: "batterySlot1.sourceStockId", select: "quantityAvailable unitCost purchaseRef" },
  { path: "batterySlot2.sourceStockId", select: "quantityAvailable unitCost purchaseRef" },
];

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

async function loadItemBundle(itemId) {
  const [item, activities, partStock, masterOptions] = await Promise.all([
    InventoryItem.findById(itemId).populate(ITEM_POPULATE).lean(),
    InventoryActivity.find({ itemId })
      .sort({ createdAt: -1 })
      .limit(80)
      .populate("partId", "name label type")
      .populate("expenseTypeId", "title")
      .lean(),
    InventoryPartStock.find({ quantityAvailable: { $gt: 0 } })
      .sort({ receivedDate: -1 })
      .populate("partId", "name label type")
      .populate("vendorId", "name")
      .lean(),
    loadInventoryMasterOptions(),
  ]);

  return { item, activities, partStock, masterOptions };
}

export async function GET(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const itemId = normalizeText(params?.id);
    if (!itemId) {
      return NextResponse.json(
        { success: false, message: "Inventory item id is required." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const bundle = await loadItemBundle(itemId);
    if (!bundle.item) {
      return NextResponse.json(
        { success: false, message: "Inventory item not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      item: normalizeInventoryItemDoc(bundle.item),
      activities: bundle.activities.map(normalizeInventoryActivityDoc),
      partStock: bundle.partStock.map(normalizePartStockDoc),
      ...bundle.masterOptions,
    });
  } catch (error) {
    return handleDatabaseError(error, "Failed to load inventory item.");
  }
}

export async function PUT(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const itemId = normalizeText(params?.id);
    if (!itemId) {
      return NextResponse.json(
        { success: false, message: "Inventory item id is required." },
        { status: 400 },
      );
    }

    const body = await request.json();
    await connectToDatabase();

    const existing = await InventoryItem.findById(itemId);
    if (!existing) {
      return NextResponse.json(
        { success: false, message: "Inventory item not found." },
        { status: 404 },
      );
    }

    existing.laptopModelId = normalizeText(body?.laptopModelId) || existing.laptopModelId;
    existing.vendorId = normalizeText(body?.vendorId) || null;
    existing.purchaseDate = normalizeText(body?.purchaseDate) || existing.purchaseDate;
    existing.buyingPrice = asPositiveMoney(body?.buyingPrice);
    existing.carryingPrice = asPositiveMoney(body?.carryingPrice);
    existing.suggestedSellPrice = asPositiveMoney(body?.suggestedSellPrice);
    existing.status = normalizeText(body?.status) || existing.status;
    existing.notes = normalizeText(body?.notes);
    await existing.save();

    const refreshed = await InventoryItem.findById(itemId).populate(ITEM_POPULATE).lean();

    return NextResponse.json({
      success: true,
      message: "Inventory unit updated successfully.",
      item: normalizeInventoryItemDoc(refreshed),
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }
    return handleDatabaseError(error, "Failed to update inventory item.");
  }
}
