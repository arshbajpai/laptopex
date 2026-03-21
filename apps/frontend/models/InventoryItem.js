import mongoose from "mongoose";
import { INVENTORY_ITEM_STATUSES } from "@/utils/inventoryConstants";

function normalizeSerial(value) {
  return String(value || "").trim().toUpperCase();
}

const inventoryItemSlotSchema = new mongoose.Schema(
  {
    partId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryPart", default: null },
    label: { type: String, trim: true, default: "" },
    sourceStockId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryPartStock", default: null },
    unitCost: { type: Number, min: 0, default: 0 },
  },
  { _id: false, strict: true },
);

const inventoryItemSchema = new mongoose.Schema(
  {
    serialNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      set: normalizeSerial,
    },
    laptopModelId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InventoryLaptopModel",
      required: true,
      index: true,
    },
    vendorId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryVendor", default: null, index: true },
    purchaseDate: { type: Date, default: Date.now, index: true },
    buyingPrice: { type: Number, min: 0, default: 0 },
    carryingPrice: { type: Number, min: 0, default: 0 },
    totalExpense: { type: Number, min: 0, default: 0 },
    finalCost: { type: Number, min: 0, default: 0 },
    suggestedSellPrice: { type: Number, min: 0, default: 0 },
    status: { type: String, enum: INVENTORY_ITEM_STATUSES, default: "intake", index: true },
    notes: { type: String, trim: true, default: "" },
    ramSlot1: { type: inventoryItemSlotSchema, default: () => ({}) },
    ramSlot2: { type: inventoryItemSlotSchema, default: () => ({}) },
    storageSlot1: { type: inventoryItemSlotSchema, default: () => ({}) },
    storageSlot2: { type: inventoryItemSlotSchema, default: () => ({}) },
    batterySlot1: { type: inventoryItemSlotSchema, default: () => ({}) },
    batterySlot2: { type: inventoryItemSlotSchema, default: () => ({}) },
    createdBy: {
      id: { type: String, trim: true, default: "" },
      name: { type: String, trim: true, default: "" },
    },
  },
  {
    strict: true,
    timestamps: true,
  },
);

inventoryItemSchema.pre("validate", function recomputeFinalCost() {
  const computed =
    Number(this.buyingPrice || 0) + Number(this.carryingPrice || 0) + Number(this.totalExpense || 0);
  this.finalCost = Math.max(0, Number(computed.toFixed(2)));
});

inventoryItemSchema.index({ createdAt: -1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.InventoryItem) {
  delete mongoose.models.InventoryItem;
}

const InventoryItemModel = mongoose.models.InventoryItem || mongoose.model("InventoryItem", inventoryItemSchema);

export default InventoryItemModel;
