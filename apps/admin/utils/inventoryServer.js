import InventoryActivity from "@/models/InventoryActivity";
import InventoryExpenseType from "@/models/InventoryExpenseType";
import InventoryItem from "@/models/InventoryItem";
import InventoryLaptopModel from "@/models/InventoryLaptopModel";
import InventoryPart from "@/models/InventoryPart";
import InventoryPartStock from "@/models/InventoryPartStock";
import InventoryVendor from "@/models/InventoryVendor";
import {
  INVENTORY_PART_TYPE_LABELS,
  INVENTORY_SLOT_FIELDS,
  INVENTORY_SLOT_LABELS,
  INVENTORY_STATUS_LABELS,
} from "@/utils/inventoryConstants";

export function normalizeText(value) {
  return String(value || "").trim();
}

export function toFiniteNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function asPositiveMoney(value) {
  return Math.max(0, Number(toFiniteNumber(value, 0).toFixed(2)));
}

export function serializeId(value) {
  return value ? String(value) : "";
}

export function toIsoDate(value) {
  if (!value) {
    return "";
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "";
  }
  return parsed.toISOString();
}

export function normalizeVendorDoc(doc) {
  return {
    id: serializeId(doc?._id),
    name: normalizeText(doc?.name),
    code: normalizeText(doc?.code),
    city: normalizeText(doc?.city),
    contactPerson: normalizeText(doc?.contactPerson),
    phone: normalizeText(doc?.phone),
    email: normalizeText(doc?.email),
    address: normalizeText(doc?.address),
    notes: normalizeText(doc?.notes),
    isActive: doc?.isActive !== false,
    createdAt: toIsoDate(doc?.createdAt),
    updatedAt: toIsoDate(doc?.updatedAt),
  };
}

export function normalizeLaptopModelDoc(doc) {
  return {
    id: serializeId(doc?._id),
    label: normalizeText(doc?.label),
    brand: normalizeText(doc?.brand),
    webUrl: normalizeText(doc?.webUrl),
    notes: normalizeText(doc?.notes),
    isActive: doc?.isActive !== false,
    createdAt: toIsoDate(doc?.createdAt),
    updatedAt: toIsoDate(doc?.updatedAt),
  };
}

export function normalizePartDoc(doc) {
  const type = normalizeText(doc?.type);
  return {
    id: serializeId(doc?._id),
    type,
    typeLabel: INVENTORY_PART_TYPE_LABELS[type] || type || "Other",
    name: normalizeText(doc?.name),
    label: normalizeText(doc?.label) || normalizeText(doc?.name),
    notes: normalizeText(doc?.notes),
    isSlotPlaceholder: Boolean(doc?.isSlotPlaceholder),
    isStockTracked: doc?.isStockTracked !== false,
    isActive: doc?.isActive !== false,
    createdAt: toIsoDate(doc?.createdAt),
    updatedAt: toIsoDate(doc?.updatedAt),
  };
}

export function normalizeExpenseTypeDoc(doc) {
  return {
    id: serializeId(doc?._id),
    title: normalizeText(doc?.title),
    description: normalizeText(doc?.description),
    isActive: doc?.isActive !== false,
    createdAt: toIsoDate(doc?.createdAt),
    updatedAt: toIsoDate(doc?.updatedAt),
  };
}

export function normalizeSlotDoc(slot, fallbackType = "") {
  return {
    partId: serializeId(slot?.partId?._id || slot?.partId),
    partName:
      normalizeText(slot?.partId?.label) ||
      normalizeText(slot?.partId?.name) ||
      normalizeText(slot?.label),
    partType: normalizeText(slot?.partId?.type) || fallbackType,
    sourceStockId: serializeId(slot?.sourceStockId?._id || slot?.sourceStockId),
    unitCost: asPositiveMoney(slot?.unitCost),
  };
}

export function normalizePartStockDoc(doc) {
  const part = doc?.partId;
  const vendor = doc?.vendorId;
  return {
    id: serializeId(doc?._id),
    partId: serializeId(part?._id || doc?.partId),
    partName: normalizeText(part?.label) || normalizeText(part?.name),
    partType: normalizeText(part?.type),
    vendorId: serializeId(vendor?._id || doc?.vendorId),
    vendorName: normalizeText(vendor?.name),
    quantityPurchased: Math.max(0, Math.trunc(toFiniteNumber(doc?.quantityPurchased, 0))),
    quantityAvailable: Math.max(0, Math.trunc(toFiniteNumber(doc?.quantityAvailable, 0))),
    unitCost: asPositiveMoney(doc?.unitCost),
    totalCost: asPositiveMoney(toFiniteNumber(doc?.quantityPurchased, 0) * toFiniteNumber(doc?.unitCost, 0)),
    paymentMode: normalizeText(doc?.paymentMode),
    purchaseRef: normalizeText(doc?.purchaseRef),
    notes: normalizeText(doc?.notes),
    receivedDate: toIsoDate(doc?.receivedDate),
    createdBy: {
      id: normalizeText(doc?.createdBy?.id),
      name: normalizeText(doc?.createdBy?.name),
    },
    createdAt: toIsoDate(doc?.createdAt),
    updatedAt: toIsoDate(doc?.updatedAt),
  };
}

export function normalizeInventoryItemDoc(doc) {
  const laptopModel = doc?.laptopModelId;
  const vendor = doc?.vendorId;
  const slots = {};
  INVENTORY_SLOT_FIELDS.forEach((slot) => {
    slots[slot.key] = normalizeSlotDoc(doc?.[slot.key], slot.type);
  });

  return {
    id: serializeId(doc?._id),
    serialNumber: normalizeText(doc?.serialNumber),
    laptopModelId: serializeId(laptopModel?._id || doc?.laptopModelId),
    laptopModelName: normalizeText(laptopModel?.label),
    brand: normalizeText(laptopModel?.brand),
    vendorId: serializeId(vendor?._id || doc?.vendorId),
    vendorName: normalizeText(vendor?.name),
    purchaseDate: toIsoDate(doc?.purchaseDate),
    buyingPrice: asPositiveMoney(doc?.buyingPrice),
    carryingPrice: asPositiveMoney(doc?.carryingPrice),
    totalExpense: asPositiveMoney(doc?.totalExpense),
    finalCost: asPositiveMoney(doc?.finalCost),
    suggestedSellPrice: asPositiveMoney(doc?.suggestedSellPrice),
    status: normalizeText(doc?.status),
    statusLabel: INVENTORY_STATUS_LABELS[normalizeText(doc?.status)] || normalizeText(doc?.status),
    notes: normalizeText(doc?.notes),
    slots,
    createdBy: {
      id: normalizeText(doc?.createdBy?.id),
      name: normalizeText(doc?.createdBy?.name),
    },
    createdAt: toIsoDate(doc?.createdAt),
    updatedAt: toIsoDate(doc?.updatedAt),
  };
}

export function normalizeInventoryActivityDoc(doc) {
  return {
    id: serializeId(doc?._id),
    itemId: serializeId(doc?.itemId?._id || doc?.itemId),
    type: normalizeText(doc?.type),
    title: normalizeText(doc?.title),
    description: normalizeText(doc?.description),
    amount: asPositiveMoney(doc?.amount),
    slotKey: normalizeText(doc?.slotKey),
    slotLabel: INVENTORY_SLOT_LABELS[normalizeText(doc?.slotKey)] || normalizeText(doc?.slotKey),
    partId: serializeId(doc?.partId?._id || doc?.partId),
    partName: normalizeText(doc?.partId?.label) || normalizeText(doc?.partId?.name),
    expenseTypeId: serializeId(doc?.expenseTypeId?._id || doc?.expenseTypeId),
    expenseTypeTitle: normalizeText(doc?.expenseTypeId?.title),
    stockId: serializeId(doc?.stockId?._id || doc?.stockId),
    actor: {
      id: normalizeText(doc?.actor?.id),
      name: normalizeText(doc?.actor?.name),
    },
    metadata: doc?.metadata || {},
    createdAt: toIsoDate(doc?.createdAt),
    updatedAt: toIsoDate(doc?.updatedAt),
  };
}

export async function loadInventoryMasterOptions() {
  const [vendors, laptopModels, parts, expenseTypes] = await Promise.all([
    InventoryVendor.find({ isActive: true }).sort({ name: 1 }).lean(),
    InventoryLaptopModel.find({ isActive: true }).sort({ label: 1 }).lean(),
    InventoryPart.find({ isActive: true }).sort({ type: 1, name: 1 }).lean(),
    InventoryExpenseType.find({ isActive: true }).sort({ title: 1 }).lean(),
  ]);

  return {
    vendors: vendors.map(normalizeVendorDoc),
    laptopModels: laptopModels.map(normalizeLaptopModelDoc),
    parts: parts.map(normalizePartDoc),
    expenseTypes: expenseTypes.map(normalizeExpenseTypeDoc),
  };
}

export async function createInventoryActivity(payload) {
  const activity = await InventoryActivity.create({
    itemId: payload.itemId,
    type: payload.type,
    title: payload.title || "",
    description: payload.description || "",
    amount: asPositiveMoney(payload.amount),
    slotKey: payload.slotKey || "",
    partId: payload.partId || null,
    stockId: payload.stockId || null,
    expenseTypeId: payload.expenseTypeId || null,
    actor: {
      id: normalizeText(payload.actor?.id),
      name: normalizeText(payload.actor?.name),
    },
    metadata: payload.metadata || {},
  });

  return activity.toObject();
}

export async function buildInventoryDashboardSnapshot() {
  const [statusCounts, costRows, stockRows, recentActivities] = await Promise.all([
    InventoryItem.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    InventoryItem.aggregate([
      {
        $group: {
          _id: null,
          totalUnits: { $sum: 1 },
          totalBuyingPrice: { $sum: "$buyingPrice" },
          totalExpense: { $sum: "$totalExpense" },
          totalFinalCost: { $sum: "$finalCost" },
          totalSuggestedSellPrice: { $sum: "$suggestedSellPrice" },
        },
      },
    ]),
    InventoryPartStock.aggregate([
      {
        $group: {
          _id: null,
          totalAvailableUnits: { $sum: "$quantityAvailable" },
          totalAvailableValue: { $sum: { $multiply: ["$quantityAvailable", "$unitCost"] } },
        },
      },
    ]),
    InventoryActivity.find({})
      .sort({ createdAt: -1 })
      .limit(12)
      .populate("itemId", "serialNumber")
      .populate("partId", "name label type")
      .populate("expenseTypeId", "title")
      .lean(),
  ]);

  const statusMap = statusCounts.reduce((accumulator, row) => {
    accumulator[normalizeText(row?._id)] = Math.max(0, Math.trunc(toFiniteNumber(row?.count, 0)));
    return accumulator;
  }, {});

  const costSummary = costRows[0] || {};
  const stockSummary = stockRows[0] || {};

  return {
    counts: {
      totalUnits: Math.max(0, Math.trunc(toFiniteNumber(costSummary.totalUnits, 0))),
      readyUnits: Math.max(0, Math.trunc(toFiniteNumber(statusMap.ready, 0))),
      refurbishingUnits: Math.max(0, Math.trunc(toFiniteNumber(statusMap.refurbishing, 0))),
      reservedUnits: Math.max(0, Math.trunc(toFiniteNumber(statusMap.reserved, 0))),
      soldUnits: Math.max(0, Math.trunc(toFiniteNumber(statusMap.sold, 0))),
      issueUnits: Math.max(0, Math.trunc(toFiniteNumber(statusMap.issue, 0))),
    },
    costSummary: {
      totalBuyingPrice: asPositiveMoney(costSummary.totalBuyingPrice),
      totalExpense: asPositiveMoney(costSummary.totalExpense),
      totalFinalCost: asPositiveMoney(costSummary.totalFinalCost),
      totalSuggestedSellPrice: asPositiveMoney(costSummary.totalSuggestedSellPrice),
    },
    partsSummary: {
      totalAvailableUnits: Math.max(0, Math.trunc(toFiniteNumber(stockSummary.totalAvailableUnits, 0))),
      totalAvailableValue: asPositiveMoney(stockSummary.totalAvailableValue),
    },
    recentActivities: recentActivities.map(normalizeInventoryActivityDoc),
  };
}

