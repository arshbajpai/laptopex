import mongoose from "mongoose";
import { INVENTORY_PAYMENT_MODES } from "@/utils/inventoryConstants";

const inventoryPartStockSchema = new mongoose.Schema(
  {
    partId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryPart", required: true, index: true },
    vendorId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryVendor", default: null, index: true },
    quantityPurchased: { type: Number, required: true, min: 1 },
    quantityAvailable: { type: Number, required: true, min: 0 },
    unitCost: { type: Number, required: true, min: 0 },
    paymentMode: { type: String, enum: INVENTORY_PAYMENT_MODES, default: "cash" },
    purchaseRef: { type: String, trim: true, default: "" },
    notes: { type: String, trim: true, default: "" },
    receivedDate: { type: Date, default: Date.now },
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

if (process.env.NODE_ENV !== "production" && mongoose.models.InventoryPartStock) {
  delete mongoose.models.InventoryPartStock;
}

const InventoryPartStockModel =
  mongoose.models.InventoryPartStock || mongoose.model("InventoryPartStock", inventoryPartStockSchema);

export default InventoryPartStockModel;
