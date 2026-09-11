import mongoose from "mongoose";
import { INVENTORY_LOCATION_TYPES } from "@/utils/inventoryConstants";

/**
 * A place a laptop can physically be: a warehouse, a store, or the transit state while
 * it moves between the two. Every unit points at one of these, so stock can be counted
 * per location rather than as one undifferentiated pile.
 */
const inventoryLocationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: INVENTORY_LOCATION_TYPES, default: "store", index: true },
    city: { type: String, trim: true, default: "" },
    address: { type: String, trim: true, default: "" },
    notes: { type: String, trim: true, default: "" },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
  },
  {
    strict: true,
    timestamps: true,
  },
);

inventoryLocationSchema.index({ isActive: 1, sortOrder: 1, name: 1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.InventoryLocation) {
  delete mongoose.models.InventoryLocation;
}

const InventoryLocationModel =
  mongoose.models.InventoryLocation || mongoose.model("InventoryLocation", inventoryLocationSchema);

export default InventoryLocationModel;
