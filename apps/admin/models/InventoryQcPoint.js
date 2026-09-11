import mongoose from "mongoose";

/**
 * One quality checkpoint in the master list, e.g. "All keys working" under
 * "Keyboard & Trackpad". Marking a point mandatory means no unit can be moved to
 * Ready for Sale until that point has been checked and did not fail.
 */
const inventoryQcPointSchema = new mongoose.Schema(
  {
    section: { type: String, required: true, trim: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
    isMandatory: { type: Boolean, default: false, index: true },
    // Some checks carry a reading rather than a plain pass/fail - battery health, for one.
    expectsValue: { type: Boolean, default: false },
    valueLabel: { type: String, trim: true, default: "" },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
  },
  {
    strict: true,
    timestamps: true,
  },
);

inventoryQcPointSchema.index({ isActive: 1, section: 1, sortOrder: 1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.InventoryQcPoint) {
  delete mongoose.models.InventoryQcPoint;
}

const InventoryQcPointModel =
  mongoose.models.InventoryQcPoint || mongoose.model("InventoryQcPoint", inventoryQcPointSchema);

export default InventoryQcPointModel;
