import mongoose from "mongoose";

const inventoryExpenseTypeSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
    isActive: { type: Boolean, default: true },
  },
  {
    strict: true,
    timestamps: true,
  },
);

inventoryExpenseTypeSchema.index({ title: 1 });
inventoryExpenseTypeSchema.index({ isActive: 1, title: 1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.InventoryExpenseType) {
  delete mongoose.models.InventoryExpenseType;
}

const InventoryExpenseTypeModel =
  mongoose.models.InventoryExpenseType || mongoose.model("InventoryExpenseType", inventoryExpenseTypeSchema);

export default InventoryExpenseTypeModel;
