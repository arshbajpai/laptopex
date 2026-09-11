import mongoose from "mongoose";
import { INVENTORY_COST_ENTRY_KINDS } from "@/utils/inventoryConstants";

/**
 * Cost ledger for a laptop unit. Every repair charge and every component recovery is
 * a row here, so `InventoryItem.totalExpense` / `recoveredValue` can always be
 * recomputed from the ledger instead of being incremented in place. Reverting an
 * entry flips `isReverted` and the totals are rebuilt - nothing drifts.
 */
const inventoryCostEntrySchema = new mongoose.Schema(
  {
    itemId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryItem", required: true, index: true },
    kind: { type: String, enum: INVENTORY_COST_ENTRY_KINDS, default: "expense", index: true },
    expenseTypeId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryExpenseType", default: null },
    title: { type: String, trim: true, default: "" },
    note: { type: String, trim: true, default: "" },
    amount: { type: Number, required: true, min: 0 },
    slotKey: { type: String, trim: true, default: "" },
    partId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryPart", default: null },
    stockId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryPartStock", default: null },
    isBulk: { type: Boolean, default: false },
    isReverted: { type: Boolean, default: false, index: true },
    revertedAt: { type: Date, default: null },
    revertedBy: {
      id: { type: String, trim: true, default: "" },
      name: { type: String, trim: true, default: "" },
    },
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

inventoryCostEntrySchema.index({ itemId: 1, createdAt: -1 });
inventoryCostEntrySchema.index({ itemId: 1, isReverted: 1, kind: 1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.InventoryCostEntry) {
  delete mongoose.models.InventoryCostEntry;
}

const InventoryCostEntryModel =
  mongoose.models.InventoryCostEntry || mongoose.model("InventoryCostEntry", inventoryCostEntrySchema);

export default InventoryCostEntryModel;
