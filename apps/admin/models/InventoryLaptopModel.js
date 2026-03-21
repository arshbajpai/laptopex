import mongoose from "mongoose";

const inventoryLaptopModelSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true },
    brand: { type: String, trim: true, default: "" },
    webUrl: { type: String, trim: true, default: "" },
    notes: { type: String, trim: true, default: "" },
    isActive: { type: Boolean, default: true },
  },
  {
    strict: true,
    timestamps: true,
  },
);

inventoryLaptopModelSchema.index({ label: 1 });
inventoryLaptopModelSchema.index({ isActive: 1, label: 1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.InventoryLaptopModel) {
  delete mongoose.models.InventoryLaptopModel;
}

const InventoryLaptopModelModel =
  mongoose.models.InventoryLaptopModel || mongoose.model("InventoryLaptopModel", inventoryLaptopModelSchema);

export default InventoryLaptopModelModel;
