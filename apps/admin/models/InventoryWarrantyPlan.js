import mongoose from "mongoose";

/**
 * A warranty package offered to a customer at the time of sale. Kept as a master so
 * the wording that goes out on a quotation can be corrected, and new plans added,
 * without touching code.
 */
const inventoryWarrantyPlanSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
    months: { type: Number, min: 0, default: 0 },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
  },
  {
    strict: true,
    timestamps: true,
  },
);

inventoryWarrantyPlanSchema.index({ isActive: 1, sortOrder: 1, title: 1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.InventoryWarrantyPlan) {
  delete mongoose.models.InventoryWarrantyPlan;
}

const InventoryWarrantyPlanModel =
  mongoose.models.InventoryWarrantyPlan ||
  mongoose.model("InventoryWarrantyPlan", inventoryWarrantyPlanSchema);

export default InventoryWarrantyPlanModel;
