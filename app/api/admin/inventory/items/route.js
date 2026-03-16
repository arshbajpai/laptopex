import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import InventoryItem from "@/models/InventoryItem";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  asPositiveMoney,
  normalizeInventoryItemDoc,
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

function buildSlotPayload(body, key) {
  return {
    partId: normalizeText(body?.[`${key}PartId`]) || null,
    label: normalizeText(body?.[`${key}Label`]),
    sourceStockId: null,
    unitCost: 0,
  };
}

async function listItems(request) {
  const url = new URL(request.url);
  const search = normalizeText(url.searchParams.get("search"));
  const status = normalizeText(url.searchParams.get("status"));
  const vendorId = normalizeText(url.searchParams.get("vendorId"));
  const laptopModelId = normalizeText(url.searchParams.get("laptopModelId"));
  const query = {};

  if (search) {
    query.$or = [
      { serialNumber: { $regex: search, $options: "i" } },
      { notes: { $regex: search, $options: "i" } },
    ];
  }
  if (status) {
    query.status = status;
  }
  if (vendorId) {
    query.vendorId = vendorId;
  }
  if (laptopModelId) {
    query.laptopModelId = laptopModelId;
  }

  const rows = await InventoryItem.find(query)
    .sort({ createdAt: -1 })
    .populate(ITEM_POPULATE)
    .lean();

  return rows.map(normalizeInventoryItemDoc);
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    await connectToDatabase();
    const rows = await listItems(request);
    return NextResponse.json({ success: true, rows });
  } catch (error) {
    return handleDatabaseError(error, "Failed to load inventory units.");
  }
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json();
    await connectToDatabase();

    const serials = Array.from(
      new Set(
        normalizeText(body?.serials)
          .split(/\r?\n|,/)
          .map((value) => value.trim().toUpperCase())
          .filter(Boolean),
      ),
    );

    if (serials.length === 0) {
      return NextResponse.json(
        { success: false, message: "At least one serial number is required." },
        { status: 400 },
      );
    }

    const existingRows = await InventoryItem.find({ serialNumber: { $in: serials } })
      .select("serialNumber")
      .lean();
    const existingSerials = new Set(
      existingRows.map((row) => normalizeText(row?.serialNumber).toUpperCase()),
    );
    const newSerials = serials.filter((serial) => !existingSerials.has(serial));

    if (newSerials.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "All submitted serial numbers already exist.",
          skippedSerials: serials,
        },
        { status: 409 },
      );
    }

    const laptopModelId = normalizeText(body?.laptopModelId);
    if (!laptopModelId) {
      return NextResponse.json(
        { success: false, message: "Laptop model is required." },
        { status: 400 },
      );
    }

    const commonPayload = {
      laptopModelId,
      vendorId: normalizeText(body?.vendorId) || null,
      purchaseDate: normalizeText(body?.purchaseDate) || new Date().toISOString(),
      buyingPrice: asPositiveMoney(body?.buyingPrice),
      carryingPrice: asPositiveMoney(body?.carryingPrice),
      totalExpense: 0,
      suggestedSellPrice: asPositiveMoney(body?.suggestedSellPrice),
      status: normalizeText(body?.status) || "intake",
      notes: normalizeText(body?.notes),
      ramSlot1: buildSlotPayload(body, "ramSlot1"),
      ramSlot2: buildSlotPayload(body, "ramSlot2"),
      storageSlot1: buildSlotPayload(body, "storageSlot1"),
      storageSlot2: buildSlotPayload(body, "storageSlot2"),
      batterySlot1: buildSlotPayload(body, "batterySlot1"),
      batterySlot2: buildSlotPayload(body, "batterySlot2"),
      createdBy: {
        id: auth.admin.id,
        name: auth.admin.name,
      },
    };

    const docs = await InventoryItem.insertMany(
      newSerials.map((serialNumber) => ({
        ...commonPayload,
        serialNumber,
      })),
      { ordered: true },
    );

    const createdIds = docs.map((doc) => doc._id);
    const createdRows = await InventoryItem.find({ _id: { $in: createdIds } })
      .sort({ createdAt: -1 })
      .populate(ITEM_POPULATE)
      .lean();

    return NextResponse.json({
      success: true,
      message: `${createdRows.length} inventory unit(s) created successfully.`,
      created: createdRows.map(normalizeInventoryItemDoc),
      skippedSerials: Array.from(existingSerials),
      rows: await listItems(request),
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }
    return handleDatabaseError(error, "Failed to create inventory units.");
  }
}
