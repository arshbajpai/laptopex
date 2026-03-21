import mongoose from "mongoose";
import { INVENTORY_PART_TYPES } from "@/utils/inventoryConstants";

const inventoryPartSchema = new mongoose.Schema(
  {
    type: { type: String, required: true, enum: INVENTORY_PART_TYPES },
    name: { type: String, required: true, trim: true },
    label: { type: String, trim: true, default: "" },
    notes: { type: String, trim: true, default: "" },
    isSlotPlaceholder: { type: Boolean, default: false },
    isStockTracked: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
  },
  {
    strict: true,
    timestamps: true,
  },
);

inventoryPartSchema.index({ type: 1, name: 1 });
inventoryPartSchema.index({ isActive: 1, type: 1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.InventoryPart) {
  delete mongoose.models.InventoryPart;
}

const InventoryPartModel = mongoose.models.InventoryPart || mongoose.model("InventoryPart", inventoryPartSchema);

export default InventoryPartModel;
