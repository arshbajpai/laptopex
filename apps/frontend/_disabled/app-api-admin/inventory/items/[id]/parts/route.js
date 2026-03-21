import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import InventoryItem from "@/models/InventoryItem";
import InventoryPart from "@/models/InventoryPart";
import InventoryPartStock from "@/models/InventoryPartStock";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  asPositiveMoney,
  createInventoryActivity,
  normalizeText,
} from "@/utils/inventoryServer";
import { INVENTORY_SLOT_FIELDS, INVENTORY_SLOT_LABELS } from "@/utils/inventoryConstants";

const SLOT_MAP = INVENTORY_SLOT_FIELDS.reduce((accumulator, slot) => {
  accumulator[slot.key] = slot;
  return accumulator;
}, {});

function handleDatabaseError(error, fallbackMessage) {
  console.error("[inventory-slot-update]", error);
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

function getPlaceholderState(slotDefinition, currentSlot, currentPart) {
  const slotLabel = normalizeText(currentSlot?.label || currentPart?.label || currentPart?.name);
  const normalizedSlotLabel = slotLabel.toLowerCase();
  const isKnownPlaceholderLabel =
    normalizedSlotLabel === "slot not available" || normalizedSlotLabel.startsWith("no ");
  const isPlaceholder = currentPart?.isSlotPlaceholder === true || isKnownPlaceholderLabel;
  const isUnavailablePlaceholder = normalizedSlotLabel === "slot not available";
  const isEmptyPlaceholder =
    isPlaceholder &&
    (normalizedSlotLabel === "no battery" ||
      normalizedSlotLabel === `no ${normalizeText(slotDefinition?.type).toLowerCase()}`);

  return {
    isPlaceholder,
    isUnavailablePlaceholder,
    isEmptyPlaceholder,
    slotLabel,
  };
}

export async function POST(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const itemId = normalizeText(params?.id);
    const body = await request.json();
    const slotKey = normalizeText(body?.slotKey);
    const action = normalizeText(body?.action);
    const slotDefinition = SLOT_MAP[slotKey];

    if (!itemId || !slotDefinition || !["install", "remove"].includes(action)) {
      return NextResponse.json(
        { success: false, message: "Invalid slot update request." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const item = await InventoryItem.findById(itemId);
    if (!item) {
      return NextResponse.json(
        { success: false, message: "Inventory item not found." },
        { status: 404 },
      );
    }

    const currentSlot = item[slotKey] || {};
    const currentPart = currentSlot?.partId
      ? await InventoryPart.findById(currentSlot.partId).select("name label isSlotPlaceholder").lean()
      : null;
    const placeholderState = getPlaceholderState(slotDefinition, currentSlot, currentPart);

    if (action === "install") {
      if (placeholderState.isUnavailablePlaceholder) {
        return NextResponse.json(
          {
            success: false,
            message: `${INVENTORY_SLOT_LABELS[slotKey] || slotKey} is not available on this laptop unit.`,
          },
          { status: 400 },
        );
      }

      if (currentSlot?.partId && !placeholderState.isEmptyPlaceholder) {
        return NextResponse.json(
          { success: false, message: "Slot already has a component. Remove it first." },
          { status: 400 },
        );
      }

      const stockId = normalizeText(body?.stockId);
      if (!stockId) {
        return NextResponse.json(
          { success: false, message: "Please select a stock batch to install." },
          { status: 400 },
        );
      }

      const stock = await InventoryPartStock.findById(stockId).populate("partId", "name label type");
      if (!stock || !stock.partId) {
        return NextResponse.json(
          { success: false, message: "Selected stock batch was not found." },
          { status: 404 },
        );
      }
      if (stock.partId.type !== slotDefinition.type) {
        return NextResponse.json(
          { success: false, message: "Selected part type does not match the slot." },
          { status: 400 },
        );
      }
      if (Number(stock.quantityAvailable || 0) <= 0) {
        return NextResponse.json(
          { success: false, message: "Selected stock batch is out of stock." },
          { status: 400 },
        );
      }

      stock.quantityAvailable = Math.max(0, Number(stock.quantityAvailable || 0) - 1);
      await stock.save();

      item[slotKey] = {
        partId: stock.partId._id,
        label: stock.partId.label || stock.partId.name,
        sourceStockId: stock._id,
        unitCost: asPositiveMoney(stock.unitCost),
      };
      item.totalExpense = asPositiveMoney(Number(item.totalExpense || 0) + Number(stock.unitCost || 0));
      await item.save();

      await createInventoryActivity({
        itemId,
        type: "part_installed",
        title: `Installed ${stock.partId.label || stock.partId.name}`,
        description: `${INVENTORY_SLOT_LABELS[slotKey] || slotKey} updated from parts stock.`,
        amount: asPositiveMoney(stock.unitCost),
        slotKey,
        partId: stock.partId._id,
        stockId: stock._id,
        actor: auth.admin,
        metadata: {
          serialNumber: item.serialNumber,
          slotLabel: INVENTORY_SLOT_LABELS[slotKey] || slotKey,
        },
      });

      return NextResponse.json({
        success: true,
        message: "Part installed successfully.",
      });
    }

    if (!currentSlot?.partId || placeholderState.isEmptyPlaceholder || placeholderState.isUnavailablePlaceholder) {
      return NextResponse.json(
        { success: false, message: "Selected slot is already empty." },
        { status: 400 },
      );
    }

    const recoveryValue = asPositiveMoney(body?.recoveryValue || currentSlot?.unitCost || 0);
    let returnStockId = normalizeText(currentSlot?.sourceStockId);
    let returnBatchRef = "";
    let returnedToExistingBatch = false;

    if (returnStockId) {
      const sourceStock = await InventoryPartStock.findById(returnStockId);
      if (sourceStock) {
        sourceStock.quantityAvailable = Math.max(0, Number(sourceStock.quantityAvailable || 0) + 1);
        await sourceStock.save();
        returnBatchRef = normalizeText(sourceStock.purchaseRef);
        returnedToExistingBatch = true;
      } else {
        returnStockId = "";
      }
    }

    if (!returnStockId) {
      const createdStock = await InventoryPartStock.create({
        partId: currentSlot.partId,
        vendorId: null,
        quantityPurchased: 1,
        quantityAvailable: 1,
        unitCost: recoveryValue,
        paymentMode: "internal",
        purchaseRef: `Recovered from ${item.serialNumber}`,
        notes: `${INVENTORY_SLOT_LABELS[slotKey] || slotKey} removed from ${item.serialNumber}`,
        receivedDate: new Date(),
        createdBy: {
          id: auth.admin.id,
          name: auth.admin.name,
        },
      });
      returnStockId = String(createdStock._id);
      returnBatchRef = normalizeText(createdStock.purchaseRef);
    }

    const partId = currentSlot.partId;
    const partLabel = normalizeText(currentSlot.label);
    item[slotKey] = {
      partId: null,
      label: "",
      sourceStockId: null,
      unitCost: 0,
    };
    item.totalExpense = asPositiveMoney(Math.max(0, Number(item.totalExpense || 0) - recoveryValue));
    await item.save();

    await createInventoryActivity({
      itemId,
      type: "part_removed",
      title: `Removed ${partLabel || "component"}`,
      description: returnedToExistingBatch
        ? `${INVENTORY_SLOT_LABELS[slotKey] || slotKey} returned to stock batch ${returnBatchRef || "existing batch"}.`
        : `${INVENTORY_SLOT_LABELS[slotKey] || slotKey} recovered into internal stock batch ${returnBatchRef || "without reference"}.`,
      amount: recoveryValue,
      slotKey,
      partId,
      stockId: returnStockId,
      actor: auth.admin,
      metadata: {
        serialNumber: item.serialNumber,
        slotLabel: INVENTORY_SLOT_LABELS[slotKey] || slotKey,
        returnBatchRef,
        returnedToExistingBatch,
      },
    });

    return NextResponse.json({
      success: true,
      message: returnedToExistingBatch
        ? `Part removed successfully. Returned to stock batch ${returnBatchRef || "existing batch"}.`
        : `Part removed successfully. Added to internal stock batch ${returnBatchRef || "without reference"}.`,
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }
    return handleDatabaseError(error, "Failed to update slot component.");
  }
}
