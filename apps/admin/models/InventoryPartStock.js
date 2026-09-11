import mongoose from "mongoose";

/**
 * A batch of loose components bought in bulk (RAM sticks, SSDs, batteries, chargers).
 * `unitCost` is the per-piece cost that gets pushed into a laptop unit when the part
 * is installed.
 */
const inventoryPartStockSchema = new mongoose.Schema(
  {
    partId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryPart", required: true, index: true },
    vendorId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryVendor", default: null, index: true },
    quantityPurchased: { type: Number, required: true, min: 1 },
    quantityAvailable: { type: Number, required: true, min: 0 },
    unitCost: { type: Number, required: true, min: 0 },
    purchaseRef: { type: String, trim: true, default: "" },
    notes: { type: String, trim: true, default: "" },
    receivedDate: { type: Date, default: Date.now },
    // Set when the batch was created by pulling a component out of a laptop unit.
    recoveredFromItemId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryItem", default: null },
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

inventoryPartStockSchema.pre("validate", function updateAvailabilityBounds() {
  const purchased = Number(this.quantityPurchased || 0);
  const available = Number(this.quantityAvailable || 0);
  if (available > purchased) {
    this.quantityAvailable = purchased;
  }
});

inventoryPartStockSchema.index({ receivedDate: -1 });
inventoryPartStockSchema.index({ quantityAvailable: 1 });
inventoryPartStockSchema.index({ partId: 1, quantityAvailable: -1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.InventoryPartStock) {
  delete mongoose.models.InventoryPartStock;
}

const InventoryPartStockModel =
  mongoose.models.InventoryPartStock || mongoose.model("InventoryPartStock", inventoryPartStockSchema);

export default InventoryPartStockModel;
