import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import InventoryPartStock from "@/models/InventoryPartStock";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  asPositiveMoney,
  normalizePartStockDoc,
  normalizeText,
  toFiniteNumber,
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

async function listPartStock() {
  const rows = await InventoryPartStock.find({})
    .sort({ updatedAt: -1, receivedDate: -1, createdAt: -1 })
    .populate("partId", "name label type")
    .populate("vendorId", "name")
    .lean();
  return rows.map(normalizePartStockDoc);
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    await connectToDatabase();
    const rows = await listPartStock();
    return NextResponse.json({ success: true, rows });
  } catch (error) {
    return handleDatabaseError(error, "Failed to load parts stock.");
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

    const quantityPurchased = Math.max(1, Math.trunc(toFiniteNumber(body?.quantityPurchased, 1)));
    const quantityAvailable = Math.max(
      0,
      Math.min(quantityPurchased, Math.trunc(toFiniteNumber(body?.quantityAvailable, quantityPurchased))),
    );

    const payload = {
      partId: normalizeText(body?.partId) || null,
      vendorId: normalizeText(body?.vendorId) || null,
      quantityPurchased,
      quantityAvailable,
      unitCost: asPositiveMoney(body?.unitCost),
      paymentMode: normalizeText(body?.paymentMode) || "cash",
      purchaseRef: normalizeText(body?.purchaseRef),
      notes: normalizeText(body?.notes),
      receivedDate: normalizeText(body?.receivedDate) || new Date().toISOString(),
      createdBy: {
        id: auth.admin.id,
        name: auth.admin.name,
      },
    };

    if (!payload.partId) {
      return NextResponse.json(
        { success: false, message: "Part is required." },
        { status: 400 },
      );
    }

    let doc;
    const docId = normalizeText(body?.id);
    if (docId) {
      doc = await InventoryPartStock.findByIdAndUpdate(
        docId,
        { $set: payload },
        { new: true, runValidators: true },
      )
        .populate("partId", "name label type")
        .populate("vendorId", "name")
        .lean();
    } else {
      doc = await InventoryPartStock.create(payload);
      doc = await InventoryPartStock.findById(doc._id)
        .populate("partId", "name label type")
        .populate("vendorId", "name")
        .lean();
    }

    return NextResponse.json({
      success: true,
      message: "Part stock saved successfully.",
      row: normalizePartStockDoc(doc),
      rows: await listPartStock(),
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }
    return handleDatabaseError(error, "Failed to save parts stock.");
  }
}
