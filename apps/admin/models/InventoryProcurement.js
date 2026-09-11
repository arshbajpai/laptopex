import mongoose from "mongoose";
import { INVENTORY_CUSTOMER_TYPES, INVENTORY_DISCOUNT_TYPES } from "@/utils/inventoryConstants";

const customerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: INVENTORY_CUSTOMER_TYPES, default: "individual" },
    companyName: { type: String, trim: true, default: "" },
    mobile: { type: String, trim: true, default: "" },
    email: { type: String, trim: true, lowercase: true, default: "" },
    gstNumber: { type: String, trim: true, uppercase: true, default: "" },
    deliveryAddress: { type: String, trim: true, default: "" },
    billingAddress: { type: String, trim: true, default: "" },
  },
  { _id: false, strict: true },
);

/**
 * One product line on a procurement.
 *
 * Quoted at model + configuration level with a quantity, which is how the sales team
 * actually works: they check what is on the shelf and put a proposal together. Nothing
 * here reserves stock - `availableAtCreation` only records how many units of this
 * configuration were free at the moment of quoting, so the reader knows the proposal
 * was grounded in real availability.
 */
const procurementLineSchema = new mongoose.Schema(
  {
    laptopModelId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryLaptopModel", default: null },
    modelName: { type: String, trim: true, default: "" },
    ram: { type: String, trim: true, default: "" },
    storage: { type: String, trim: true, default: "" },
    quantity: { type: Number, min: 1, default: 1 },
    unitPrice: { type: Number, min: 0, default: 0 },
    discountType: { type: String, enum: INVENTORY_DISCOUNT_TYPES, default: "amount" },
    discountValue: { type: Number, min: 0, default: 0 },
    warrantyPlanId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryWarrantyPlan", default: null },
    warrantyTitle: { type: String, trim: true, default: "" },
    warrantyDescription: { type: String, trim: true, default: "" },
    includesBag: { type: Boolean, default: false },
    includesCharger: { type: Boolean, default: true },
    includesMouse: { type: Boolean, default: false },
    notes: { type: String, trim: true, default: "" },
    availableAtCreation: { type: Number, min: 0, default: 0 },
    // Derived on save so the register never recomputes line maths.
    lineDiscount: { type: Number, min: 0, default: 0 },
    lineTotal: { type: Number, min: 0, default: 0 },
  },
  { _id: false, strict: true },
);

/**
 * A procurement proposal put together by the sales team against current stock.
 *
 * It stops at the proposal: no inventory is reserved, no payment is captured and there
 * is no fulfilment workflow yet - that comes in a later phase.
 */
const inventoryProcurementSchema = new mongoose.Schema(
  {
    procurementNumber: { type: String, required: true, unique: true, trim: true, uppercase: true },
    customer: { type: customerSchema, required: true },
    withGst: { type: Boolean, default: false },
    gstPercent: { type: Number, min: 0, max: 100, default: 0 },
    lines: { type: [procurementLineSchema], default: [] },
    notes: { type: String, trim: true, default: "" },

    // All derived from the lines; stored so the register can sort and total cheaply.
    subTotal: { type: Number, min: 0, default: 0 },
    totalDiscount: { type: Number, min: 0, default: 0 },
    taxableAmount: { type: Number, min: 0, default: 0 },
    gstAmount: { type: Number, min: 0, default: 0 },
    grandTotal: { type: Number, min: 0, default: 0 },
    totalQuantity: { type: Number, min: 0, default: 0 },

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

inventoryProcurementSchema.index({ createdAt: -1 });
inventoryProcurementSchema.index({ "customer.mobile": 1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.InventoryProcurement) {
  delete mongoose.models.InventoryProcurement;
}

const InventoryProcurementModel =
  mongoose.models.InventoryProcurement ||
  mongoose.model("InventoryProcurement", inventoryProcurementSchema);

export default InventoryProcurementModel;
