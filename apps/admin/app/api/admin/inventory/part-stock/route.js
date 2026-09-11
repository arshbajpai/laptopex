import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import InventoryPart from "@/models/InventoryPart";
import InventoryPartStock from "@/models/InventoryPartStock";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  asPositiveInteger,
  asPositiveMoney,
  handleInventoryDatabaseError,
  normalizePartStockDoc,
  normalizeText,
} from "@/utils/inventoryServer";

function databaseErrorResponse(error, fallbackMessage) {
  const { status, body } = handleInventoryDatabaseError(error, fallbackMessage);
  return NextResponse.json(body, { status });
}

async function listPartStock(request) {
  const url = new URL(request.url);
  const partType = normalizeText(url.searchParams.get("partType"));
  const vendorId = normalizeText(url.searchParams.get("vendorId"));
  const availability = normalizeText(url.searchParams.get("availability"));

  const query = {};
  if (vendorId) {
    query.vendorId = vendorId;
  }
  if (availability === "in_stock") {
    query.quantityAvailable = { $gt: 0 };
  }
  if (availability === "out_of_stock") {
    query.quantityAvailable = { $lte: 0 };
  }
  if (partType) {
    // Narrow by part id up front so the row limit applies after the type filter.
    const partIds = await InventoryPart.find({ type: partType }).select("_id").lean();
    query.partId = { $in: partIds.map((row) => row._id) };
  }

  const rows = await InventoryPartStock.find(query)
    .sort({ receivedDate: -1, createdAt: -1 })
    .limit(500)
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
    const rows = await listPartStock(request);
    return NextResponse.json({ success: true, rows });
  } catch (error) {
    return databaseErrorResponse(error, "Failed to load parts stock.");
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

    const partId = normalizeText(body?.partId);
    if (!partId) {
      return NextResponse.json({ success: false, message: "Part is required." }, { status: 400 });
    }

    const part = await InventoryPart.findById(partId).select("name type").lean();
    if (!part) {
      return NextResponse.json({ success: false, message: "Selected part was not found." }, { status: 404 });
    }

    const quantityPurchased = Math.max(1, asPositiveInteger(body?.quantityPurchased, 1));
    const unitCost = asPositiveMoney(body?.unitCost);
    const docId = normalizeText(body?.id);

    const payload = {
      partId,
      vendorId: normalizeText(body?.vendorId) || null,
      quantityPurchased,
      unitCost,
      purchaseRef: normalizeText(body?.purchaseRef),
      notes: normalizeText(body?.notes),
      receivedDate: normalizeText(body?.receivedDate) || new Date().toISOString(),
    };

    let doc;
    if (docId) {
      const existing = await InventoryPartStock.findById(docId).lean();
      if (!existing) {
        return NextResponse.json({ success: false, message: "Stock batch not found." }, { status: 404 });
      }

      // Pieces already fitted into laptops must stay accounted for, so editing a batch
      // can only raise or lower the purchased quantity by the amount still on the shelf.
      const consumed = Math.max(
        0,
        asPositiveInteger(existing.quantityPurchased, 0) - asPositiveInteger(existing.quantityAvailable, 0),
      );
      if (quantityPurchased < consumed) {
        return NextResponse.json(
          {
            success: false,
            message: `${consumed} piece(s) from this batch are already installed, so the quantity cannot go below ${consumed}.`,
          },
          { status: 400 },
        );
      }

      doc = await InventoryPartStock.findByIdAndUpdate(
        docId,
        { $set: { ...payload, quantityAvailable: quantityPurchased - consumed } },
        { new: true, runValidators: true },
      )
        .populate("partId", "name label type")
        .populate("vendorId", "name")
        .lean();
    } else {
      const created = await InventoryPartStock.create({
        ...payload,
        quantityAvailable: quantityPurchased,
        createdBy: { id: auth.admin.id, name: auth.admin.name },
      });
      doc = await InventoryPartStock.findById(created._id)
        .populate("partId", "name label type")
        .populate("vendorId", "name")
        .lean();
    }

    return NextResponse.json({
      success: true,
      message: docId ? "Stock batch updated successfully." : "Stock batch added successfully.",
      row: normalizePartStockDoc(doc),
      rows: await listPartStock(request),
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ success: false, message: "Invalid JSON payload." }, { status: 400 });
    }
    return databaseErrorResponse(error, "Failed to save parts stock.");
  }
}

export async function DELETE(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const url = new URL(request.url);
    const id = normalizeText(url.searchParams.get("id"));
    if (!id) {
      return NextResponse.json({ success: false, message: "Stock batch id is required." }, { status: 400 });
    }

    await connectToDatabase();
    const existing = await InventoryPartStock.findById(id).lean();
    if (!existing) {
      return NextResponse.json({ success: false, message: "Stock batch not found." }, { status: 404 });
    }

    const consumed = Math.max(
      0,
      asPositiveInteger(existing.quantityPurchased, 0) - asPositiveInteger(existing.quantityAvailable, 0),
    );
    if (consumed > 0) {
      return NextResponse.json(
        {
          success: false,
          message: `${consumed} piece(s) from this batch are installed in laptop units, so it cannot be deleted.`,
        },
        { status: 400 },
      );
    }

    await InventoryPartStock.deleteOne({ _id: id });

    return NextResponse.json({
      success: true,
      message: "Stock batch deleted successfully.",
      rows: await listPartStock(request),
    });
  } catch (error) {
    return databaseErrorResponse(error, "Failed to delete the stock batch.");
  }
}
