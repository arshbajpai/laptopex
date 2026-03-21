import mongoose from "mongoose";

const inventoryVendorSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, trim: true, default: "" },
    city: { type: String, trim: true, default: "" },
    contactPerson: { type: String, trim: true, default: "" },
    phone: { type: String, trim: true, default: "" },
    email: { type: String, trim: true, lowercase: true, default: "" },
    address: { type: String, trim: true, default: "" },
    notes: { type: String, trim: true, default: "" },
    isActive: { type: Boolean, default: true },
  },
  {
    strict: true,
    timestamps: true,
  },
);

inventoryVendorSchema.index({ name: 1 });
inventoryVendorSchema.index({ isActive: 1, name: 1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.InventoryVendor) {
  delete mongoose.models.InventoryVendor;
}

const InventoryVendorModel =
  mongoose.models.InventoryVendor || mongoose.model("InventoryVendor", inventoryVendorSchema);

export default InventoryVendorModel;
