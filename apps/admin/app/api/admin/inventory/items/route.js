import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import InventoryItem from "@/models/InventoryItem";
import InventoryPart from "@/models/InventoryPart";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  INVENTORY_ITEM_POPULATE,
  asPositiveMoney,
  createInventoryActivity,
  handleInventoryDatabaseError,
  loadInventoryPeopleOptions,
  normalizeInventoryItemDoc,
  normalizeText,
} from "@/utils/inventoryServer";
import { INVENTORY_INTAKE_STATUSES, INVENTORY_SLOT_FIELDS } from "@/utils/inventoryConstants";

function databaseErrorResponse(error, fallbackMessage) {
  const { status, body } = handleInventoryDatabaseError(error, fallbackMessage);
  return NextResponse.json(body, { status });
}

/**
 * Reads one slot out of the intake payload. Anything fitted at intake is marked
 * `source: "purchase"` with zero cost, because the laptop's buying price already
 * covers whatever arrived inside the machine.
 */
function buildIntakeSlot(slotInput, partLabelById) {
  const available = slotInput?.available !== false;
  if (!available) {
    return { available: false, soldered: false, partId: null, label: "", source: "purchase", unitCost: 0 };
  }

  const partId = normalizeText(slotInput?.partId) || null;
  return {
    available: true,
    soldered: Boolean(partId) && Boolean(slotInput?.soldered),
    partId,
    label: partId ? partLabelById.get(partId) || "" : "",
    source: "purchase",
    sourceStockId: null,
    unitCost: 0,
    installedAt: partId ? new Date() : null,
  };
}

async function buildIntakeSlots(slotsInput) {
  const requestedPartIds = INVENTORY_SLOT_FIELDS.map((slot) =>
    normalizeText(slotsInput?.[slot.key]?.partId),
  ).filter(Boolean);

  const partLabelById = new Map();
  if (requestedPartIds.length > 0) {
    const parts = await InventoryPart.find({ _id: { $in: requestedPartIds } })
      .select("name label type")
      .lean();
    parts.forEach((part) => {
      partLabelById.set(String(part._id), normalizeText(part.label) || normalizeText(part.name));
    });

    const invalid = INVENTORY_SLOT_FIELDS.find((slot) => {
      const partId = normalizeText(slotsInput?.[slot.key]?.partId);
      if (!partId) {
        return false;
      }
      const part = parts.find((row) => String(row._id) === partId);
      return !part || part.type !== slot.type;
    });

    if (invalid) {
      return { error: `Selected component for ${invalid.label} does not match the slot type.` };
    }
  }

  const slots = {};
  INVENTORY_SLOT_FIELDS.forEach((slot) => {
    slots[slot.key] = buildIntakeSlot(slotsInput?.[slot.key], partLabelById);
  });

  return { slots };
}

async function listItems(request) {
  const url = new URL(request.url);
  const search = normalizeText(url.searchParams.get("search"));
  const status = normalizeText(url.searchParams.get("status"));
  const vendorId = normalizeText(url.searchParams.get("vendorId"));
  const laptopModelId = normalizeText(url.searchParams.get("laptopModelId"));
  const hasExternalParts = normalizeText(url.searchParams.get("hasExternalParts"));
  const qcStatus = normalizeText(url.searchParams.get("qcStatus"));
  const assignedTo = normalizeText(url.searchParams.get("assignedTo"));
  const locationId = normalizeText(url.searchParams.get("locationId"));
  const query = {};

  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    query.$or = [
      { serialNumber: { $regex: escaped, $options: "i" } },
      { notes: { $regex: escaped, $options: "i" } },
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
  if (hasExternalParts === "yes") {
    query.partsCost = { $gt: 0 };
  }
  if (hasExternalParts === "no") {
    query.partsCost = { $lte: 0 };
  }
  if (qcStatus) {
    query.qcStatus = qcStatus;
  }
  if (assignedTo === "unassigned") {
    query["assignedTo.userId"] = null;
  } else if (assignedTo) {
    query["assignedTo.userId"] = assignedTo;
  }
  if (locationId === "none") {
    query.locationId = null;
  } else if (locationId) {
    query.locationId = locationId;
  }

  const rows = await InventoryItem.find(query)
    .sort({ createdAt: -1 })
    .limit(500)
    .populate(INVENTORY_ITEM_POPULATE)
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
    const [rows, people] = await Promise.all([listItems(request), loadInventoryPeopleOptions()]);
    return NextResponse.json({ success: true, rows, assignableUsers: people.assignableUsers });
  } catch (error) {
    return databaseErrorResponse(error, "Failed to load inventory units.");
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

    const laptopModelId = normalizeText(body?.laptopModelId);
    if (!laptopModelId) {
      return NextResponse.json({ success: false, message: "Laptop model is required." }, { status: 400 });
    }

    const existingRows = await InventoryItem.find({ serialNumber: { $in: serials } })
      .select("serialNumber")
      .lean();
    const existingSerials = existingRows.map((row) => normalizeText(row?.serialNumber).toUpperCase());
    const existingSerialSet = new Set(existingSerials);
    const newSerials = serials.filter((serial) => !existingSerialSet.has(serial));

    if (newSerials.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "All submitted serial numbers already exist.",
          skippedSerials: existingSerials,
        },
        { status: 409 },
      );
    }

    const { slots, error: slotError } = await buildIntakeSlots(body?.slots);
    if (slotError) {
      return NextResponse.json({ success: false, message: slotError }, { status: 400 });
    }

    const status = normalizeText(body?.status) || "intake";
    if (!INVENTORY_INTAKE_STATUSES.includes(status)) {
      return NextResponse.json(
        {
          success: false,
          message:
            "A new unit can only start as New Intake, Refurbishing or Issue. Ready for Sale is reached through quality testing.",
        },
        { status: 400 },
      );
    }

    const buyingPrice = asPositiveMoney(body?.buyingPrice);
    const carryingPrice = asPositiveMoney(body?.carryingPrice);
    const commonPayload = {
      laptopModelId,
      vendorId: normalizeText(body?.vendorId) || null,
      locationId: normalizeText(body?.locationId) || null,
      purchaseDate: normalizeText(body?.purchaseDate) || new Date().toISOString(),
      buyingPrice,
      carryingPrice,
      // Everything fitted at intake came with the purchase, so there is no parts cost
      // yet and the opening cost is fully known here.
      partsCost: 0,
      totalExpense: 0,
      recoveredValue: 0,
      finalCost: asPositiveMoney(buyingPrice + carryingPrice),
      suggestedSellPrice: asPositiveMoney(body?.suggestedSellPrice),
      status,
      qcStatus: "pending",
      notes: normalizeText(body?.notes),
      ...slots,
      createdBy: {
        id: auth.admin.id,
        name: auth.admin.name,
      },
    };

    const docs = await InventoryItem.insertMany(
      newSerials.map((serialNumber) => ({ ...commonPayload, serialNumber })),
      { ordered: true },
    );

    await Promise.all(
      docs.map((doc) =>
        createInventoryActivity({
          itemId: doc._id,
          type: "created",
          title: "Unit added to inventory",
          description: "Recorded at intake with its opening condition.",
          amount: buyingPrice,
          actor: auth.admin,
          metadata: { serialNumber: doc.serialNumber },
        }),
      ),
    );

    const createdRows = await InventoryItem.find({ _id: { $in: docs.map((doc) => doc._id) } })
      .sort({ createdAt: -1 })
      .populate(INVENTORY_ITEM_POPULATE)
      .lean();

    const skippedNote =
      existingSerials.length > 0 ? ` ${existingSerials.length} duplicate serial(s) skipped.` : "";

    return NextResponse.json({
      success: true,
      message: `${createdRows.length} inventory unit(s) created successfully.${skippedNote}`,
      created: createdRows.map(normalizeInventoryItemDoc),
      skippedSerials: existingSerials,
      rows: await listItems(request),
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ success: false, message: "Invalid JSON payload." }, { status: 400 });
    }
    return databaseErrorResponse(error, "Failed to create inventory units.");
  }
}
