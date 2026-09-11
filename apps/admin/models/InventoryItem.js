import mongoose from "mongoose";
import {
  INVENTORY_COMPONENT_SOURCES,
  INVENTORY_ITEM_STATUSES,
  INVENTORY_QC_RESULTS,
  INVENTORY_QC_STATUSES,
  INVENTORY_SLOT_FIELDS,
} from "@/utils/inventoryConstants";

function normalizeSerial(value) {
  return String(value || "").trim().toUpperCase();
}

/**
 * One physical slot on a laptop unit.
 *
 * `available: false` means the unit simply does not have this slot (single RAM slot
 * machines, laptops without a removable battery bay). `soldered: true` means the
 * component is fixed on the motherboard and cannot be pulled out.
 *
 * `unitCost` is only non-zero for `source: "stock"` components, because a component
 * that arrived with the laptop is already priced inside `buyingPrice`.
 */
const inventoryItemSlotSchema = new mongoose.Schema(
  {
    available: { type: Boolean, default: true },
    soldered: { type: Boolean, default: false },
    partId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryPart", default: null },
    label: { type: String, trim: true, default: "" },
    source: { type: String, enum: INVENTORY_COMPONENT_SOURCES, default: "purchase" },
    sourceStockId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryPartStock", default: null },
    unitCost: { type: Number, min: 0, default: 0 },
    installedAt: { type: Date, default: null },
  },
  { _id: false, strict: true },
);

/**
 * One recorded quality check on this unit. The section/title/mandatory flag are copied
 * from the master at the time of checking, so the unit's QC history still reads
 * correctly after the master list is edited or a point is retired.
 */
const inventoryQcResultSchema = new mongoose.Schema(
  {
    qcPointId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryQcPoint", required: true },
    section: { type: String, trim: true, default: "" },
    title: { type: String, trim: true, default: "" },
    isMandatory: { type: Boolean, default: false },
    result: { type: String, enum: INVENTORY_QC_RESULTS, default: "pending" },
    value: { type: String, trim: true, default: "" },
    remark: { type: String, trim: true, default: "" },
    checkedBy: {
      id: { type: String, trim: true, default: "" },
      name: { type: String, trim: true, default: "" },
    },
    checkedAt: { type: Date, default: null },
  },
  { _id: false, strict: true },
);

const inventoryAssignmentSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    name: { type: String, trim: true, default: "" },
    email: { type: String, trim: true, lowercase: true, default: "" },
    assignedAt: { type: Date, default: null },
    assignedBy: {
      id: { type: String, trim: true, default: "" },
      name: { type: String, trim: true, default: "" },
    },
  },
  { _id: false, strict: true },
);

const slotDefaults = INVENTORY_SLOT_FIELDS.reduce((accumulator, slot) => {
  accumulator[slot.key] = {
    type: inventoryItemSlotSchema,
    default: () => ({}),
  };
  return accumulator;
}, {});

const inventoryItemSchema = new mongoose.Schema(
  {
    serialNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      set: normalizeSerial,
    },
    laptopModelId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InventoryLaptopModel",
      required: true,
      index: true,
    },
    vendorId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryVendor", default: null, index: true },
    locationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InventoryLocation",
      default: null,
      index: true,
    },
    purchaseDate: { type: Date, default: Date.now, index: true },

    buyingPrice: { type: Number, min: 0, default: 0 },
    carryingPrice: { type: Number, min: 0, default: 0 },

    // Derived from the slots: total cost of components installed from parts stock.
    partsCost: { type: Number, min: 0, default: 0 },
    // Derived from cost entries of kind "expense".
    totalExpense: { type: Number, min: 0, default: 0 },
    // Derived from cost entries of kind "recovery" - value pulled out of this unit.
    recoveredValue: { type: Number, min: 0, default: 0 },

    finalCost: { type: Number, min: 0, default: 0 },
    suggestedSellPrice: { type: Number, min: 0, default: 0 },
    status: { type: String, enum: INVENTORY_ITEM_STATUSES, default: "intake", index: true },
    notes: { type: String, trim: true, default: "" },

    qcResults: { type: [inventoryQcResultSchema], default: [] },
    qcStatus: { type: String, enum: INVENTORY_QC_STATUSES, default: "pending", index: true },
    qcUpdatedAt: { type: Date, default: null },

    assignedTo: { type: inventoryAssignmentSchema, default: () => ({}) },

    ...slotDefaults,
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

inventoryItemSchema.pre("validate", function recomputeFinalCost() {
  const partsCost = INVENTORY_SLOT_FIELDS.reduce((total, slot) => {
    const value = this[slot.key];
    if (!value?.partId || value.source !== "stock") {
      return total;
    }
    return total + Number(value.unitCost || 0);
  }, 0);

  this.partsCost = Math.max(0, Number(partsCost.toFixed(2)));

  const computed =
    Number(this.buyingPrice || 0) +
    Number(this.carryingPrice || 0) +
    Number(this.partsCost || 0) +
    Number(this.totalExpense || 0) -
    Number(this.recoveredValue || 0);

  this.finalCost = Math.max(0, Number(computed.toFixed(2)));
});

inventoryItemSchema.index({ createdAt: -1 });
inventoryItemSchema.index({ status: 1, createdAt: -1 });
inventoryItemSchema.index({ "assignedTo.userId": 1, status: 1 });
inventoryItemSchema.index({ locationId: 1, status: 1 });
inventoryItemSchema.index({ qcStatus: 1, status: 1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.InventoryItem) {
  delete mongoose.models.InventoryItem;
}

const InventoryItemModel = mongoose.models.InventoryItem || mongoose.model("InventoryItem", inventoryItemSchema);

export default InventoryItemModel;
