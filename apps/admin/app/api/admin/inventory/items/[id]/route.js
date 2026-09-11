import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import InventoryActivity from "@/models/InventoryActivity";
import InventoryCostEntry from "@/models/InventoryCostEntry";
import InventoryItem from "@/models/InventoryItem";
import InventoryNote from "@/models/InventoryNote";
import InventoryPartStock from "@/models/InventoryPartStock";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  INVENTORY_ITEM_POPULATE,
  asPositiveMoney,
  createInventoryActivity,
  evaluateUnitQc,
  handleInventoryDatabaseError,
  loadActiveQcPoints,
  loadInventoryMasterOptions,
  loadInventoryPeopleOptions,
  normalizeCostEntryDoc,
  normalizeInventoryActivityDoc,
  normalizeInventoryItemDoc,
  normalizeNoteDoc,
  normalizePartStockDoc,
  normalizeText,
  serializeId,
  stripCostDataFromItem,
} from "@/utils/inventoryServer";
import {
  INVENTORY_QC_GATED_STATUS,
  INVENTORY_SLOT_FIELDS,
  INVENTORY_STATUS_LABELS,
} from "@/utils/inventoryConstants";

function databaseErrorResponse(error, fallbackMessage) {
  const { status, body } = handleInventoryDatabaseError(error, fallbackMessage);
  return NextResponse.json(body, { status });
}

async function loadItemBundle(itemId) {
  const [item, activities, costEntries, partStock, masterOptions, peopleOptions, notes] = await Promise.all([
    InventoryItem.findById(itemId).populate(INVENTORY_ITEM_POPULATE).lean(),
    InventoryActivity.find({ itemId })
      .sort({ createdAt: -1 })
      .limit(80)
      .populate("partId", "name label type")
      .populate("expenseTypeId", "title")
      .lean(),
    InventoryCostEntry.find({ itemId })
      .sort({ createdAt: -1 })
      .populate("expenseTypeId", "title")
      .populate("partId", "name label type")
      .lean(),
    InventoryPartStock.find({ quantityAvailable: { $gt: 0 } })
      .sort({ receivedDate: -1 })
      .populate("partId", "name label type")
      .populate("vendorId", "name")
      .lean(),
    loadInventoryMasterOptions(),
    loadInventoryPeopleOptions(),
    InventoryNote.find({ itemId }).sort({ createdAt: -1 }).limit(200).lean(),
  ]);

  return { item, activities, costEntries, partStock, masterOptions, peopleOptions, notes };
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
      return NextResponse.json({ success: false, message: "Inventory item not found." }, { status: 404 });
    }

    const isSuperAdmin = auth.admin.isSuperAdmin;
    const normalizedItem = normalizeInventoryItemDoc(bundle.item);

    return NextResponse.json({
      success: true,
      item: isSuperAdmin ? normalizedItem : stripCostDataFromItem(normalizedItem),
      activities: bundle.activities.map(normalizeInventoryActivityDoc),
      // The ledger is pure cost, so it is withheld outright rather than blanked out.
      costEntries: isSuperAdmin ? bundle.costEntries.map(normalizeCostEntryDoc) : [],
      partStock: isSuperAdmin ? bundle.partStock.map(normalizePartStockDoc) : [],
      notes: bundle.notes.map(normalizeNoteDoc),
      qcSummary: evaluateUnitQc(bundle.item, bundle.masterOptions.qcPoints),
      permissions: {
        isSuperAdmin,
        canViewCosts: isSuperAdmin,
        canEditComponents: isSuperAdmin,
        canEditUnit: isSuperAdmin,
        canDeleteUnit: isSuperAdmin,
        canAssign: isSuperAdmin,
      },
      ...bundle.masterOptions,
      ...bundle.peopleOptions,
    });
  } catch (error) {
    return databaseErrorResponse(error, "Failed to load inventory item.");
  }
}

export async function PUT(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  // Unit details carry pricing and the status that decides whether a machine is
  // sellable, so editing them stays with Super Admin. Other roles still record
  // quality checks and notes, which is their part of the workflow.
  if (!auth.admin.isSuperAdmin) {
    return NextResponse.json(
      { success: false, message: "Only Super Admin can edit unit details." },
      { status: 403 },
    );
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
      return NextResponse.json({ success: false, message: "Inventory item not found." }, { status: 404 });
    }

    const previousStatus = existing.status;
    const previousLocationId = serializeId(existing.locationId);
    const nextStatus = normalizeText(body?.status) || existing.status;

    // Quality gate: a unit only reaches Ready for Sale once every mandatory checkpoint
    // has been tested and none of them failed.
    if (nextStatus === INVENTORY_QC_GATED_STATUS && previousStatus !== INVENTORY_QC_GATED_STATUS) {
      const qcSummary = evaluateUnitQc(existing, await loadActiveQcPoints());
      if (!qcSummary.canMarkReady) {
        const pending = qcSummary.blocking
          .filter((row) => row.reason === "not_checked")
          .map((row) => row.title);
        const failed = qcSummary.blocking.filter((row) => row.reason === "failed").map((row) => row.title);
        const parts = [];
        if (pending.length > 0) {
          parts.push(`not checked yet: ${pending.join(", ")}`);
        }
        if (failed.length > 0) {
          parts.push(`failed: ${failed.join(", ")}`);
        }

        return NextResponse.json(
          {
            success: false,
            message: `This unit cannot be marked Ready for Sale until its mandatory quality checks are clear (${parts.join("; ")}).`,
            qcSummary,
          },
          { status: 400 },
        );
      }
    }

    existing.laptopModelId = normalizeText(body?.laptopModelId) || existing.laptopModelId;
    existing.vendorId = normalizeText(body?.vendorId) || null;
    existing.locationId = normalizeText(body?.locationId) || null;
    existing.purchaseDate = normalizeText(body?.purchaseDate) || existing.purchaseDate;
    existing.status = nextStatus;
    existing.notes = normalizeText(body?.notes);
    existing.buyingPrice = asPositiveMoney(body?.buyingPrice);
    existing.carryingPrice = asPositiveMoney(body?.carryingPrice);
    existing.suggestedSellPrice = asPositiveMoney(body?.suggestedSellPrice);
    await existing.save();

    if (previousStatus !== existing.status) {
      await createInventoryActivity({
        itemId,
        type: "status_changed",
        title: `Status changed to ${INVENTORY_STATUS_LABELS[existing.status] || existing.status}`,
        description: `Previous status: ${INVENTORY_STATUS_LABELS[previousStatus] || previousStatus}.`,
        actor: auth.admin,
        metadata: { serialNumber: existing.serialNumber, from: previousStatus, to: existing.status },
      });
    } else {
      await createInventoryActivity({
        itemId,
        type: "updated",
        title: "Unit details updated",
        description: "Purchase or pricing details were edited.",
        actor: auth.admin,
        metadata: { serialNumber: existing.serialNumber },
      });
    }

    const refreshed = await InventoryItem.findById(itemId).populate(INVENTORY_ITEM_POPULATE).lean();

    // Moving a machine between a warehouse, a store and transit is worth its own
    // trail entry - "where was this unit last month" is a real question.
    if (previousLocationId !== serializeId(existing.locationId)) {
      await createInventoryActivity({
        itemId,
        type: "updated",
        title: refreshed?.locationId?.name
          ? `Moved to ${refreshed.locationId.name}`
          : "Location cleared",
        description: "Unit location was changed.",
        actor: auth.admin,
        metadata: { serialNumber: existing.serialNumber, locationId: serializeId(existing.locationId) },
      });
    }

    return NextResponse.json({
      success: true,
      message: "Inventory unit updated successfully.",
      item: normalizeInventoryItemDoc(refreshed),
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ success: false, message: "Invalid JSON payload." }, { status: 400 });
    }
    return databaseErrorResponse(error, "Failed to update inventory item.");
  }
}

export async function DELETE(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  // Deleting a unit throws away its cost history and pushes components back into
  // stock, so it stays with Super Admin.
  if (!auth.admin.isSuperAdmin) {
    return NextResponse.json(
      { success: false, message: "Only Super Admin can delete a unit." },
      { status: 403 },
    );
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
    const item = await InventoryItem.findById(itemId);
    if (!item) {
      return NextResponse.json({ success: false, message: "Inventory item not found." }, { status: 404 });
    }
    if (item.status === "sold") {
      return NextResponse.json(
        { success: false, message: "A sold unit cannot be deleted." },
        { status: 400 },
      );
    }

    // Put every component that came from parts stock back before dropping the unit,
    // otherwise those pieces would silently vanish from stock.
    const returns = INVENTORY_SLOT_FIELDS.map((slot) => item[slot.key]).filter(
      (slot) => slot?.partId && slot?.source === "stock" && slot?.sourceStockId,
    );

    await Promise.all(
      returns.map((slot) =>
        InventoryPartStock.updateOne(
          { _id: slot.sourceStockId },
          { $inc: { quantityAvailable: 1 } },
        ),
      ),
    );

    await Promise.all([
      InventoryCostEntry.deleteMany({ itemId }),
      InventoryActivity.deleteMany({ itemId }),
      InventoryNote.deleteMany({ itemId }),
      InventoryItem.deleteOne({ _id: itemId }),
    ]);

    const returnNote =
      returns.length > 0 ? ` ${returns.length} component(s) returned to parts stock.` : "";

    return NextResponse.json({
      success: true,
      message: `Inventory unit deleted successfully.${returnNote}`,
    });
  } catch (error) {
    return databaseErrorResponse(error, "Failed to delete inventory item.");
  }
}
