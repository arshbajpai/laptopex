import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import InventoryCostEntry from "@/models/InventoryCostEntry";
import InventoryItem from "@/models/InventoryItem";
import InventoryPart from "@/models/InventoryPart";
import InventoryPartStock from "@/models/InventoryPartStock";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  asPositiveMoney,
  createInventoryActivity,
  handleInventoryDatabaseError,
  normalizeText,
  recalculateItemTotals,
} from "@/utils/inventoryServer";
import { INVENTORY_SLOT_FIELDS } from "@/utils/inventoryConstants";

const SLOT_MAP = INVENTORY_SLOT_FIELDS.reduce((accumulator, slot) => {
  accumulator[slot.key] = slot;
  return accumulator;
}, {});

const SLOT_ACTIONS = ["configure", "install", "remove"];

function databaseErrorResponse(error, fallbackMessage) {
  console.error("[inventory-slot-update]", error);
  const { status, body } = handleInventoryDatabaseError(error, fallbackMessage);
  return NextResponse.json(body, { status });
}

function emptySlot(available) {
  return {
    available,
    soldered: false,
    partId: null,
    label: "",
    source: "purchase",
    sourceStockId: null,
    unitCost: 0,
    installedAt: null,
  };
}

/**
 * Rewrites what the slot physically is: whether the laptop has this slot at all,
 * whether the chip is soldered on, and which component arrived inside the machine.
 * Only valid while the slot holds nothing from parts stock, so stock counts stay honest.
 */
async function configureSlot({ item, slotKey, slotDefinition, body, admin }) {
  const currentSlot = item[slotKey] || {};
  if (currentSlot?.partId && currentSlot?.source === "stock") {
    return {
      status: 400,
      body: {
        success: false,
        message: "This slot holds a component installed from stock. Remove it before reconfiguring.",
      },
    };
  }

  const available = body?.available !== false;
  if (!available) {
    item[slotKey] = emptySlot(false);
    await item.save();
    await createInventoryActivity({
      itemId: item._id,
      type: "slot_configured",
      title: `${slotDefinition.label} marked as not available`,
      description: "This unit does not have this slot.",
      slotKey,
      actor: admin,
      metadata: { serialNumber: item.serialNumber },
    });
    return { status: 200, body: { success: true, message: `${slotDefinition.label} marked as not available.` } };
  }

  const partId = normalizeText(body?.partId);
  if (!partId) {
    item[slotKey] = emptySlot(true);
    await item.save();
    await createInventoryActivity({
      itemId: item._id,
      type: "slot_configured",
      title: `${slotDefinition.label} marked as empty`,
      description: "Slot is available and currently has no component.",
      slotKey,
      actor: admin,
      metadata: { serialNumber: item.serialNumber },
    });
    return { status: 200, body: { success: true, message: `${slotDefinition.label} marked as empty.` } };
  }

  const part = await InventoryPart.findById(partId).select("name label type").lean();
  if (!part) {
    return { status: 404, body: { success: false, message: "Selected component was not found." } };
  }
  if (part.type !== slotDefinition.type) {
    return {
      status: 400,
      body: { success: false, message: "Selected component does not match this slot type." },
    };
  }

  const label = normalizeText(part.label) || normalizeText(part.name);
  item[slotKey] = {
    available: true,
    soldered: Boolean(body?.soldered),
    partId: part._id,
    label,
    source: "purchase",
    sourceStockId: null,
    unitCost: 0,
    installedAt: currentSlot?.installedAt || new Date(),
  };
  await item.save();

  await createInventoryActivity({
    itemId: item._id,
    type: "slot_configured",
    title: `${slotDefinition.label} set to ${label}`,
    description: body?.soldered
      ? "Recorded as onboard/soldered - came with the laptop purchase."
      : "Recorded as came with the laptop purchase, so no extra cost was added.",
    slotKey,
    partId: part._id,
    actor: admin,
    metadata: { serialNumber: item.serialNumber },
  });

  return { status: 200, body: { success: true, message: `${slotDefinition.label} updated.` } };
}

/** Moves one piece out of a parts-stock batch into this slot and adds its cost to the unit. */
async function installFromStock({ item, slotKey, slotDefinition, body, admin }) {
  const currentSlot = item[slotKey] || {};

  if (currentSlot?.available === false) {
    return {
      status: 400,
      body: { success: false, message: `${slotDefinition.label} is not available on this unit.` },
    };
  }
  if (currentSlot?.partId) {
    return {
      status: 400,
      body: { success: false, message: "Slot already has a component. Remove it first." },
    };
  }

  const stockId = normalizeText(body?.stockId);
  if (!stockId) {
    return { status: 400, body: { success: false, message: "Please select a stock batch to install." } };
  }

  const stock = await InventoryPartStock.findById(stockId).populate("partId", "name label type");
  if (!stock || !stock.partId) {
    return { status: 404, body: { success: false, message: "Selected stock batch was not found." } };
  }
  if (stock.partId.type !== slotDefinition.type) {
    return {
      status: 400,
      body: { success: false, message: "Selected part type does not match the slot." },
    };
  }

  // Conditional decrement so two people installing the last piece cannot both win.
  const claimed = await InventoryPartStock.updateOne(
    { _id: stock._id, quantityAvailable: { $gt: 0 } },
    { $inc: { quantityAvailable: -1 } },
  );
  if (claimed.modifiedCount !== 1) {
    return { status: 400, body: { success: false, message: "Selected stock batch is out of stock." } };
  }

  const label = normalizeText(stock.partId.label) || normalizeText(stock.partId.name);
  const unitCost = asPositiveMoney(stock.unitCost);

  item[slotKey] = {
    available: true,
    soldered: false,
    partId: stock.partId._id,
    label,
    source: "stock",
    sourceStockId: stock._id,
    unitCost,
    installedAt: new Date(),
  };
  await item.save();

  await createInventoryActivity({
    itemId: item._id,
    type: "part_installed",
    title: `Installed ${label}`,
    description: `${slotDefinition.label} filled from parts stock${
      stock.purchaseRef ? ` (${stock.purchaseRef})` : ""
    }. Unit cost increased by this component's value.`,
    amount: unitCost,
    slotKey,
    partId: stock.partId._id,
    stockId: stock._id,
    actor: admin,
    metadata: { serialNumber: item.serialNumber, slotLabel: slotDefinition.label },
  });

  return {
    status: 200,
    body: { success: true, message: `${label} installed in ${slotDefinition.label}.` },
  };
}

/**
 * Pulls a component out of the slot.
 *
 * A stock-installed component goes straight back to its batch and its cost drops off
 * the unit. A component that came with the purchase is instead valued by the operator:
 * that value moves into a fresh stock batch and is logged as a recovery, which lowers
 * the unit cost by the same amount.
 */
async function removeFromSlot({ item, slotKey, slotDefinition, body, admin }) {
  const currentSlot = item[slotKey] || {};
  if (!currentSlot?.partId) {
    return { status: 400, body: { success: false, message: "Selected slot is already empty." } };
  }
  if (currentSlot?.soldered) {
    return {
      status: 400,
      body: {
        success: false,
        message: "This component is soldered to the motherboard and cannot be removed.",
      },
    };
  }

  const partId = currentSlot.partId;
  const partLabel = normalizeText(currentSlot.label) || "component";
  const cameFromStock = currentSlot.source === "stock";

  let stockId = "";
  let batchRef = "";
  let recoveredValue = 0;

  if (cameFromStock && currentSlot.sourceStockId) {
    const returned = await InventoryPartStock.findByIdAndUpdate(
      currentSlot.sourceStockId,
      { $inc: { quantityAvailable: 1 } },
      { new: true },
    ).lean();

    if (returned) {
      stockId = String(returned._id);
      batchRef = normalizeText(returned.purchaseRef);
    }
  }

  if (!stockId) {
    // Either the component arrived with the laptop, or its original batch is gone.
    recoveredValue = asPositiveMoney(
      body?.recoveryValue === undefined || body?.recoveryValue === ""
        ? currentSlot.unitCost
        : body.recoveryValue,
    );

    const createdStock = await InventoryPartStock.create({
      partId,
      vendorId: null,
      quantityPurchased: 1,
      quantityAvailable: 1,
      unitCost: recoveredValue,
      purchaseRef: `Recovered from ${item.serialNumber}`,
      notes: `${slotDefinition.label} removed from ${item.serialNumber}`,
      receivedDate: new Date(),
      recoveredFromItemId: item._id,
      createdBy: { id: admin.id, name: admin.name },
    });

    stockId = String(createdStock._id);
    batchRef = normalizeText(createdStock.purchaseRef);
  }

  item[slotKey] = {
    available: true,
    soldered: false,
    partId: null,
    label: "",
    source: "purchase",
    sourceStockId: null,
    unitCost: 0,
    installedAt: null,
  };
  await item.save();

  // Only a purchase-origin component needs a ledger row: its value was inside the
  // buying price, so pulling it out has to reduce the unit cost explicitly.
  if (!cameFromStock && recoveredValue > 0) {
    await InventoryCostEntry.create({
      itemId: item._id,
      kind: "recovery",
      title: `Recovered ${partLabel}`,
      note: `${slotDefinition.label} removed and moved to parts stock.`,
      amount: recoveredValue,
      slotKey,
      partId,
      stockId,
      createdBy: { id: admin.id, name: admin.name },
    });
  }

  await recalculateItemTotals(item);

  await createInventoryActivity({
    itemId: item._id,
    type: "part_removed",
    title: `Removed ${partLabel}`,
    description: cameFromStock
      ? `${slotDefinition.label} emptied. Component returned to stock batch ${batchRef || "it came from"}.`
      : `${slotDefinition.label} emptied. Component moved to parts stock at an estimated value, and the unit cost was reduced by the same amount.`,
    amount: cameFromStock ? asPositiveMoney(currentSlot.unitCost) : recoveredValue,
    slotKey,
    partId,
    stockId,
    actor: admin,
    metadata: {
      serialNumber: item.serialNumber,
      slotLabel: slotDefinition.label,
      returnedToOriginalBatch: cameFromStock,
      batchRef,
    },
  });

  return {
    status: 200,
    body: {
      success: true,
      message: cameFromStock
        ? `${partLabel} removed and returned to its stock batch.`
        : `${partLabel} removed and added to parts stock at ${recoveredValue}.`,
    },
  };
}

export async function POST(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  // Fitting and pulling components moves stock and money, so it stays with Super Admin.
  // Other roles can still see what is inside a machine, just not change it.
  if (!auth.admin.isSuperAdmin) {
    return NextResponse.json(
      { success: false, message: "Only Super Admin can change the components of a unit." },
      { status: 403 },
    );
  }

  try {
    const itemId = normalizeText(params?.id);
    const body = await request.json();
    const slotKey = normalizeText(body?.slotKey);
    const action = normalizeText(body?.action);
    const slotDefinition = SLOT_MAP[slotKey];

    if (!itemId || !slotDefinition || !SLOT_ACTIONS.includes(action)) {
      return NextResponse.json({ success: false, message: "Invalid slot update request." }, { status: 400 });
    }

    await connectToDatabase();
    const item = await InventoryItem.findById(itemId);
    if (!item) {
      return NextResponse.json({ success: false, message: "Inventory item not found." }, { status: 404 });
    }
    if (item.status === "sold") {
      return NextResponse.json(
        { success: false, message: "Components of a sold unit cannot be changed." },
        { status: 400 },
      );
    }

    const context = { item, slotKey, slotDefinition, body, admin: auth.admin };
    const handler =
      action === "configure" ? configureSlot : action === "install" ? installFromStock : removeFromSlot;
    const result = await handler(context);

    return NextResponse.json(result.body, { status: result.status });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ success: false, message: "Invalid JSON payload." }, { status: 400 });
    }
    return databaseErrorResponse(error, "Failed to update slot component.");
  }
}
