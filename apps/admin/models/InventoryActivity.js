import mongoose from "mongoose";
import { INVENTORY_ACTIVITY_TYPES } from "@/utils/inventoryConstants";

const inventoryActivitySchema = new mongoose.Schema(
  {
    itemId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryItem", required: true, index: true },
    type: { type: String, enum: INVENTORY_ACTIVITY_TYPES, required: true },
    title: { type: String, trim: true, default: "" },
    description: { type: String, trim: true, default: "" },
    amount: { type: Number, default: 0 },
    slotKey: { type: String, trim: true, default: "" },
    partId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryPart", default: null },
    stockId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryPartStock", default: null },
    expenseTypeId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryExpenseType", default: null },
    actor: {
      id: { type: String, trim: true, default: "" },
      name: { type: String, trim: true, default: "" },
    },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  {
    strict: true,
    timestamps: true,
  },
);

inventoryActivitySchema.index({ itemId: 1, createdAt: -1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.InventoryActivity) {
  delete mongoose.models.InventoryActivity;
}

const InventoryActivityModel =
  mongoose.models.InventoryActivity || mongoose.model("InventoryActivity", inventoryActivitySchema);

export default InventoryActivityModel;
