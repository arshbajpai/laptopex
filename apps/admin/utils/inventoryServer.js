import InventoryActivity from "@/models/InventoryActivity";
import InventoryCostEntry from "@/models/InventoryCostEntry";
import InventoryExpenseType from "@/models/InventoryExpenseType";
import InventoryItem from "@/models/InventoryItem";
import InventoryLaptopModel from "@/models/InventoryLaptopModel";
import InventoryLocation from "@/models/InventoryLocation";
import InventoryPart from "@/models/InventoryPart";
import InventoryPartStock from "@/models/InventoryPartStock";
import InventoryQcPoint from "@/models/InventoryQcPoint";
import InventoryVendor from "@/models/InventoryVendor";
import InventoryWarrantyPlan from "@/models/InventoryWarrantyPlan";
import User from "@/models/User";
import { ADMIN_ROLE_IDS, ROLE_IDS } from "@/config/user-access";
import {
  INVENTORY_COMPONENT_SOURCE_LABELS,
  INVENTORY_COST_ENTRY_KIND_LABELS,
  INVENTORY_CUSTOMER_TYPE_LABELS,
  INVENTORY_LOCATION_TYPE_LABELS,
  INVENTORY_PART_TYPE_LABELS,
  INVENTORY_QC_RESULT_LABELS,
  INVENTORY_QC_STATUS_LABELS,
  INVENTORY_SLOT_FIELDS,
  INVENTORY_SLOT_LABELS,
  INVENTORY_STATUS_LABELS,
} from "@/utils/inventoryConstants";

export function normalizeText(value) {
  return String(value || "").trim();
}

/** Populate spec that resolves the part (and originating stock batch) inside every slot. */
export const INVENTORY_ITEM_POPULATE = [
  { path: "laptopModelId", select: "label brand" },
  { path: "vendorId", select: "name" },
  { path: "locationId", select: "name type city" },
  ...INVENTORY_SLOT_FIELDS.map((slot) => ({ path: `${slot.key}.partId`, select: "name label type" })),
  ...INVENTORY_SLOT_FIELDS.map((slot) => ({
    path: `${slot.key}.sourceStockId`,
    select: "quantityAvailable unitCost purchaseRef",
  })),
];

export function toFiniteNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function asPositiveMoney(value) {
  return Math.max(0, Number(toFiniteNumber(value, 0).toFixed(2)));
}

export function asPositiveInteger(value, fallback = 0) {
  return Math.max(0, Math.trunc(toFiniteNumber(value, fallback)));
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

export function handleInventoryDatabaseError(error, fallbackMessage) {
  const isMongoSelectionError =
    error?.name === "MongooseServerSelectionError" ||
    /Could not connect to any servers/i.test(String(error?.message || ""));

  if (isMongoSelectionError) {
    return {
      status: 503,
      body: {
        success: false,
        message:
          "Database connection failed. Please whitelist your current IP in MongoDB Atlas Network Access and try again.",
      },
    };
  }

  return { status: 500, body: { success: false, message: fallbackMessage } };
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
    isStockTracked: doc?.isStockTracked !== false,
    isActive: doc?.isActive !== false,
    createdAt: toIsoDate(doc?.createdAt),
    updatedAt: toIsoDate(doc?.updatedAt),
  };
}

export function normalizeLocationDoc(doc) {
  const type = normalizeText(doc?.type) || "store";
  return {
    id: serializeId(doc?._id),
    name: normalizeText(doc?.name),
    type,
    typeLabel: INVENTORY_LOCATION_TYPE_LABELS[type] || type,
    city: normalizeText(doc?.city),
    address: normalizeText(doc?.address),
    notes: normalizeText(doc?.notes),
    sortOrder: toFiniteNumber(doc?.sortOrder, 0),
    isActive: doc?.isActive !== false,
    createdAt: toIsoDate(doc?.createdAt),
    updatedAt: toIsoDate(doc?.updatedAt),
  };
}

export function normalizeWarrantyPlanDoc(doc) {
  return {
    id: serializeId(doc?._id),
    title: normalizeText(doc?.title),
    description: normalizeText(doc?.description),
    months: Math.max(0, Math.trunc(toFiniteNumber(doc?.months, 0))),
    sortOrder: toFiniteNumber(doc?.sortOrder, 0),
    isActive: doc?.isActive !== false,
    createdAt: toIsoDate(doc?.createdAt),
    updatedAt: toIsoDate(doc?.updatedAt),
  };
}

export function normalizeProcurementDoc(doc) {
  return {
    id: serializeId(doc?._id),
    procurementNumber: normalizeText(doc?.procurementNumber),
    customer: {
      name: normalizeText(doc?.customer?.name),
      type: normalizeText(doc?.customer?.type) || "individual",
      typeLabel:
        INVENTORY_CUSTOMER_TYPE_LABELS[normalizeText(doc?.customer?.type) || "individual"] || "",
      companyName: normalizeText(doc?.customer?.companyName),
      mobile: normalizeText(doc?.customer?.mobile),
      email: normalizeText(doc?.customer?.email),
      gstNumber: normalizeText(doc?.customer?.gstNumber),
      deliveryAddress: normalizeText(doc?.customer?.deliveryAddress),
      billingAddress: normalizeText(doc?.customer?.billingAddress),
    },
    withGst: Boolean(doc?.withGst),
    gstPercent: toFiniteNumber(doc?.gstPercent, 0),
    lines: (Array.isArray(doc?.lines) ? doc.lines : []).map((line) => ({
      laptopModelId: serializeId(line?.laptopModelId),
      modelName: normalizeText(line?.modelName),
      ram: normalizeText(line?.ram),
      storage: normalizeText(line?.storage),
      quantity: Math.max(1, Math.trunc(toFiniteNumber(line?.quantity, 1))),
      unitPrice: asPositiveMoney(line?.unitPrice),
      discountType: normalizeText(line?.discountType) || "amount",
      discountValue: asPositiveMoney(line?.discountValue),
      warrantyPlanId: serializeId(line?.warrantyPlanId),
      warrantyTitle: normalizeText(line?.warrantyTitle),
      warrantyDescription: normalizeText(line?.warrantyDescription),
      includesBag: Boolean(line?.includesBag),
      includesCharger: Boolean(line?.includesCharger),
      includesMouse: Boolean(line?.includesMouse),
      notes: normalizeText(line?.notes),
      availableAtCreation: Math.max(0, Math.trunc(toFiniteNumber(line?.availableAtCreation, 0))),
      lineDiscount: asPositiveMoney(line?.lineDiscount),
      lineTotal: asPositiveMoney(line?.lineTotal),
    })),
    notes: normalizeText(doc?.notes),
    subTotal: asPositiveMoney(doc?.subTotal),
    totalDiscount: asPositiveMoney(doc?.totalDiscount),
    taxableAmount: asPositiveMoney(doc?.taxableAmount),
    gstAmount: asPositiveMoney(doc?.gstAmount),
    grandTotal: asPositiveMoney(doc?.grandTotal),
    totalQuantity: Math.max(0, Math.trunc(toFiniteNumber(doc?.totalQuantity, 0))),
    createdBy: {
      id: normalizeText(doc?.createdBy?.id),
      name: normalizeText(doc?.createdBy?.name),
    },
    createdAt: toIsoDate(doc?.createdAt),
    updatedAt: toIsoDate(doc?.updatedAt),
  };
}

export function normalizeQcPointDoc(doc) {
  return {
    id: serializeId(doc?._id),
    section: normalizeText(doc?.section),
    title: normalizeText(doc?.title),
    description: normalizeText(doc?.description),
    isMandatory: Boolean(doc?.isMandatory),
    expectsValue: Boolean(doc?.expectsValue),
    valueLabel: normalizeText(doc?.valueLabel),
    sortOrder: toFiniteNumber(doc?.sortOrder, 0),
    isActive: doc?.isActive !== false,
    createdAt: toIsoDate(doc?.createdAt),
    updatedAt: toIsoDate(doc?.updatedAt),
  };
}

export function normalizeNoteDoc(doc) {
  return {
    id: serializeId(doc?._id),
    itemId: serializeId(doc?.itemId),
    body: normalizeText(doc?.body),
    author: {
      id: normalizeText(doc?.author?.id),
      name: normalizeText(doc?.author?.name),
      email: normalizeText(doc?.author?.email),
    },
    mentions: (Array.isArray(doc?.mentions) ? doc.mentions : []).map((mention) => ({
      userId: serializeId(mention?.userId),
      name: normalizeText(mention?.name),
    })),
    isResolved: Boolean(doc?.isResolved),
    resolvedAt: toIsoDate(doc?.resolvedAt),
    resolvedBy: {
      id: normalizeText(doc?.resolvedBy?.id),
      name: normalizeText(doc?.resolvedBy?.name),
    },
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

function describeSlotState(slot) {
  if (slot?.available === false) {
    return { state: "unavailable", stateLabel: "Slot not available" };
  }
  if (!slot?.partId) {
    return { state: "empty", stateLabel: "Empty" };
  }
  if (slot?.soldered) {
    return { state: "soldered", stateLabel: "Onboard / soldered" };
  }
  return { state: "filled", stateLabel: "Fitted" };
}

export function normalizeSlotDoc(slot, slotDefinition) {
  const source = normalizeText(slot?.source) || "purchase";
  const { state, stateLabel } = describeSlotState(slot);
  const isFromStock = Boolean(slot?.partId) && source === "stock";

  return {
    key: slotDefinition.key,
    label: slotDefinition.label,
    shortLabel: slotDefinition.shortLabel,
    type: slotDefinition.type,
    group: slotDefinition.group,
    available: slot?.available !== false,
    soldered: Boolean(slot?.soldered),
    partId: serializeId(slot?.partId?._id || slot?.partId),
    partName:
      normalizeText(slot?.partId?.label) ||
      normalizeText(slot?.partId?.name) ||
      normalizeText(slot?.label),
    partType: normalizeText(slot?.partId?.type) || slotDefinition.type,
    source,
    sourceLabel: INVENTORY_COMPONENT_SOURCE_LABELS[source] || source,
    isExternal: isFromStock,
    sourceStockId: serializeId(slot?.sourceStockId?._id || slot?.sourceStockId),
    unitCost: isFromStock ? asPositiveMoney(slot?.unitCost) : 0,
    installedAt: toIsoDate(slot?.installedAt),
    state,
    stateLabel,
  };
}

export function normalizePartStockDoc(doc) {
  const part = doc?.partId;
  const vendor = doc?.vendorId;
  const quantityPurchased = asPositiveInteger(doc?.quantityPurchased, 0);
  const unitCost = asPositiveMoney(doc?.unitCost);
  const quantityAvailable = asPositiveInteger(doc?.quantityAvailable, 0);

  return {
    id: serializeId(doc?._id),
    partId: serializeId(part?._id || doc?.partId),
    partName: normalizeText(part?.label) || normalizeText(part?.name),
    partType: normalizeText(part?.type),
    partTypeLabel: INVENTORY_PART_TYPE_LABELS[normalizeText(part?.type)] || normalizeText(part?.type),
    vendorId: serializeId(vendor?._id || doc?.vendorId),
    vendorName: normalizeText(vendor?.name),
    quantityPurchased,
    quantityAvailable,
    quantityUsed: Math.max(0, quantityPurchased - quantityAvailable),
    unitCost,
    totalCost: asPositiveMoney(quantityPurchased * unitCost),
    availableValue: asPositiveMoney(quantityAvailable * unitCost),
    purchaseRef: normalizeText(doc?.purchaseRef),
    notes: normalizeText(doc?.notes),
    receivedDate: toIsoDate(doc?.receivedDate),
    recoveredFromItemId: serializeId(doc?.recoveredFromItemId),
    createdBy: {
      id: normalizeText(doc?.createdBy?.id),
      name: normalizeText(doc?.createdBy?.name),
    },
    createdAt: toIsoDate(doc?.createdAt),
    updatedAt: toIsoDate(doc?.updatedAt),
  };
}

function buildSlotSummary(slots) {
  return ["ram", "storage", "battery"].reduce((accumulator, group) => {
    const groupSlots = INVENTORY_SLOT_FIELDS.filter((slot) => slot.group === group).map(
      (slot) => slots[slot.key],
    );
    const fitted = groupSlots.filter((slot) => slot?.partId);
    accumulator[group] = {
      text: fitted.length > 0 ? fitted.map((slot) => slot.partName).join(" + ") : "-",
      hasExternal: fitted.some((slot) => slot.isExternal),
      externalCost: asPositiveMoney(
        fitted.reduce((total, slot) => total + (slot.isExternal ? slot.unitCost : 0), 0),
      ),
      availableSlots: groupSlots.filter((slot) => slot?.available).length,
      emptySlots: groupSlots.filter((slot) => slot?.available && !slot?.partId).length,
    };
    return accumulator;
  }, {});
}

/**
 * Works out where a unit stands on quality testing by reading its recorded results
 * against the currently active checkpoints.
 *
 * `blocking` lists the mandatory checks standing between this unit and Ready for Sale -
 * either never checked, or checked and failed. A failed mandatory check counts as
 * blocking because listing a machine whose battery or Wi-Fi is known bad is exactly
 * what quality testing exists to prevent.
 */
export function evaluateUnitQc(doc, activePoints) {
  const points = Array.isArray(activePoints) ? activePoints : [];
  const resultByPointId = new Map(
    (Array.isArray(doc?.qcResults) ? doc.qcResults : []).map((row) => [
      serializeId(row?.qcPointId),
      row,
    ]),
  );

  const mandatoryPoints = points.filter((point) => point.isMandatory);
  const blocking = [];
  let mandatoryDone = 0;

  mandatoryPoints.forEach((point) => {
    const row = resultByPointId.get(point.id);
    const result = normalizeText(row?.result) || "pending";
    if (result === "pending") {
      blocking.push({ id: point.id, title: point.title, section: point.section, reason: "not_checked" });
      return;
    }
    if (result === "fail") {
      blocking.push({ id: point.id, title: point.title, section: point.section, reason: "failed" });
      return;
    }
    mandatoryDone += 1;
  });

  const recorded = points.filter((point) => {
    const result = normalizeText(resultByPointId.get(point.id)?.result) || "pending";
    return result !== "pending";
  });
  const anyFailure = points.some(
    (point) => normalizeText(resultByPointId.get(point.id)?.result) === "fail",
  );

  let qcStatus = "pending";
  if (blocking.some((row) => row.reason === "failed")) {
    qcStatus = "failed";
  } else if (mandatoryPoints.length > 0 && mandatoryDone === mandatoryPoints.length) {
    qcStatus = anyFailure ? "failed" : "passed";
  } else if (recorded.length > 0) {
    qcStatus = "in_progress";
  }

  return {
    qcStatus,
    qcStatusLabel: INVENTORY_QC_STATUS_LABELS[qcStatus] || qcStatus,
    totalPoints: points.length,
    checkedPoints: recorded.length,
    mandatoryTotal: mandatoryPoints.length,
    mandatoryDone,
    blocking,
    canMarkReady: blocking.length === 0,
  };
}

export async function loadActiveQcPoints() {
  const rows = await InventoryQcPoint.find({ isActive: true })
    .sort({ section: 1, sortOrder: 1, title: 1 })
    .lean();
  return rows.map(normalizeQcPointDoc);
}

/** Recomputes and stores the unit's QC roll-up. Call after any QC result change. */
export async function refreshUnitQcStatus(item, activePoints) {
  const points = activePoints || (await loadActiveQcPoints());
  const summary = evaluateUnitQc(item, points);
  item.qcStatus = summary.qcStatus;
  item.qcUpdatedAt = new Date();
  await item.save();
  return summary;
}

export function normalizeInventoryItemDoc(doc) {
  const laptopModel = doc?.laptopModelId;
  const vendor = doc?.vendorId;
  const location = doc?.locationId;
  const slots = {};
  INVENTORY_SLOT_FIELDS.forEach((slotDefinition) => {
    slots[slotDefinition.key] = normalizeSlotDoc(doc?.[slotDefinition.key], slotDefinition);
  });

  const status = normalizeText(doc?.status);

  return {
    id: serializeId(doc?._id),
    serialNumber: normalizeText(doc?.serialNumber),
    laptopModelId: serializeId(laptopModel?._id || doc?.laptopModelId),
    laptopModelName: normalizeText(laptopModel?.label),
    brand: normalizeText(laptopModel?.brand),
    vendorId: serializeId(vendor?._id || doc?.vendorId),
    vendorName: normalizeText(vendor?.name),
    locationId: serializeId(location?._id || doc?.locationId),
    locationName: normalizeText(location?.name),
    locationType: normalizeText(location?.type),
    purchaseDate: toIsoDate(doc?.purchaseDate),
    buyingPrice: asPositiveMoney(doc?.buyingPrice),
    carryingPrice: asPositiveMoney(doc?.carryingPrice),
    partsCost: asPositiveMoney(doc?.partsCost),
    totalExpense: asPositiveMoney(doc?.totalExpense),
    recoveredValue: asPositiveMoney(doc?.recoveredValue),
    finalCost: asPositiveMoney(doc?.finalCost),
    suggestedSellPrice: asPositiveMoney(doc?.suggestedSellPrice),
    margin: asPositiveMoney(
      Math.max(0, asPositiveMoney(doc?.suggestedSellPrice) - asPositiveMoney(doc?.finalCost)),
    ),
    status,
    statusLabel: INVENTORY_STATUS_LABELS[status] || status,
    notes: normalizeText(doc?.notes),
    slots,
    slotSummary: buildSlotSummary(slots),
    qcStatus: normalizeText(doc?.qcStatus) || "pending",
    qcStatusLabel:
      INVENTORY_QC_STATUS_LABELS[normalizeText(doc?.qcStatus) || "pending"] ||
      normalizeText(doc?.qcStatus),
    qcUpdatedAt: toIsoDate(doc?.qcUpdatedAt),
    qcResults: (Array.isArray(doc?.qcResults) ? doc.qcResults : []).map((row) => ({
      qcPointId: serializeId(row?.qcPointId),
      section: normalizeText(row?.section),
      title: normalizeText(row?.title),
      isMandatory: Boolean(row?.isMandatory),
      result: normalizeText(row?.result) || "pending",
      resultLabel: INVENTORY_QC_RESULT_LABELS[normalizeText(row?.result) || "pending"] || "",
      value: normalizeText(row?.value),
      remark: normalizeText(row?.remark),
      checkedBy: {
        id: normalizeText(row?.checkedBy?.id),
        name: normalizeText(row?.checkedBy?.name),
      },
      checkedAt: toIsoDate(row?.checkedAt),
    })),
    assignedTo: {
      userId: serializeId(doc?.assignedTo?.userId),
      name: normalizeText(doc?.assignedTo?.name),
      email: normalizeText(doc?.assignedTo?.email),
      assignedAt: toIsoDate(doc?.assignedTo?.assignedAt),
      assignedBy: {
        id: normalizeText(doc?.assignedTo?.assignedBy?.id),
        name: normalizeText(doc?.assignedTo?.assignedBy?.name),
      },
    },
    createdBy: {
      id: normalizeText(doc?.createdBy?.id),
      name: normalizeText(doc?.createdBy?.name),
    },
    createdAt: toIsoDate(doc?.createdAt),
    updatedAt: toIsoDate(doc?.updatedAt),
  };
}

export function normalizeCostEntryDoc(doc) {
  const kind = normalizeText(doc?.kind) || "expense";
  return {
    id: serializeId(doc?._id),
    itemId: serializeId(doc?.itemId?._id || doc?.itemId),
    kind,
    kindLabel: INVENTORY_COST_ENTRY_KIND_LABELS[kind] || kind,
    expenseTypeId: serializeId(doc?.expenseTypeId?._id || doc?.expenseTypeId),
    expenseTypeTitle: normalizeText(doc?.expenseTypeId?.title),
    title: normalizeText(doc?.title) || normalizeText(doc?.expenseTypeId?.title),
    note: normalizeText(doc?.note),
    amount: asPositiveMoney(doc?.amount),
    slotKey: normalizeText(doc?.slotKey),
    slotLabel: INVENTORY_SLOT_LABELS[normalizeText(doc?.slotKey)] || "",
    partId: serializeId(doc?.partId?._id || doc?.partId),
    partName: normalizeText(doc?.partId?.label) || normalizeText(doc?.partId?.name),
    stockId: serializeId(doc?.stockId),
    isBulk: Boolean(doc?.isBulk),
    isReverted: Boolean(doc?.isReverted),
    revertedAt: toIsoDate(doc?.revertedAt),
    revertedBy: {
      id: normalizeText(doc?.revertedBy?.id),
      name: normalizeText(doc?.revertedBy?.name),
    },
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
    serialNumber: normalizeText(doc?.itemId?.serialNumber) || normalizeText(doc?.metadata?.serialNumber),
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

/**
 * Cost is confidential to Super Admin, so it is removed from the payload rather than
 * merely hidden in the UI - a non-privileged role should not be able to read it out of
 * the network response either. Everything else about the unit stays visible, because
 * operation staff still need to see the machine they are testing.
 */
export function stripCostDataFromItem(item) {
  const slots = Object.entries(item.slots || {}).reduce((accumulator, [key, slot]) => {
    accumulator[key] = { ...slot, unitCost: 0 };
    return accumulator;
  }, {});

  const slotSummary = Object.entries(item.slotSummary || {}).reduce((accumulator, [key, group]) => {
    accumulator[key] = { ...group, externalCost: 0 };
    return accumulator;
  }, {});

  return {
    ...item,
    buyingPrice: null,
    carryingPrice: null,
    partsCost: null,
    totalExpense: null,
    recoveredValue: null,
    finalCost: null,
    suggestedSellPrice: null,
    margin: null,
    slots,
    slotSummary,
  };
}

export async function loadInventoryMasterOptions() {
  const [vendors, laptopModels, parts, expenseTypes, qcPoints, locations, warrantyPlans] = await Promise.all([
    InventoryVendor.find({ isActive: true }).sort({ name: 1 }).lean(),
    InventoryLaptopModel.find({ isActive: true }).sort({ label: 1 }).lean(),
    InventoryPart.find({ isActive: true }).sort({ type: 1, name: 1 }).lean(),
    InventoryExpenseType.find({ isActive: true }).sort({ title: 1 }).lean(),
    InventoryQcPoint.find({ isActive: true }).sort({ section: 1, sortOrder: 1, title: 1 }).lean(),
    InventoryLocation.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean(),
    InventoryWarrantyPlan.find({ isActive: true }).sort({ sortOrder: 1, title: 1 }).lean(),
  ]);

  return {
    vendors: vendors.map(normalizeVendorDoc),
    laptopModels: laptopModels.map(normalizeLaptopModelDoc),
    parts: parts.map(normalizePartDoc),
    expenseTypes: expenseTypes.map(normalizeExpenseTypeDoc),
    qcPoints: qcPoints.map(normalizeQcPointDoc),
    locations: locations.map(normalizeLocationDoc),
    warrantyPlans: warrantyPlans.map(normalizeWarrantyPlanDoc),
  };
}

/**
 * People a unit can be handed to, and people who can be @mentioned on a note.
 * Assignment is deliberately limited to the operation team, who do the physical work;
 * a mention can reach any active admin, since that is how an issue gets escalated.
 */
export async function loadInventoryPeopleOptions() {
  const rows = await User.find({
    role: { $in: ADMIN_ROLE_IDS },
    isActive: { $ne: false },
    $or: [{ status: "active" }, { status: { $exists: false } }, { status: null }],
  })
    .select("_id name email role accessRoleName")
    .sort({ name: 1 })
    .lean();

  const people = rows.map((row) => ({
    id: serializeId(row?._id),
    name: normalizeText(row?.name),
    email: normalizeText(row?.email),
    role: normalizeText(row?.role),
    roleName: normalizeText(row?.accessRoleName),
  }));

  return {
    assignableUsers: people.filter((person) => person.role === ROLE_IDS.operation),
    mentionableUsers: people,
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

/**
 * Rebuilds `totalExpense` and `recoveredValue` from the cost ledger and saves the
 * item, which also re-derives `partsCost` and `finalCost` through the model hook.
 * Every mutation path calls this instead of adjusting totals in place.
 */
export async function recalculateItemTotals(item) {
  if (!item) {
    return null;
  }

  const rows = await InventoryCostEntry.aggregate([
    { $match: { itemId: item._id, isReverted: false } },
    { $group: { _id: "$kind", total: { $sum: "$amount" } } },
  ]);

  const totals = rows.reduce((accumulator, row) => {
    accumulator[normalizeText(row?._id)] = toFiniteNumber(row?.total, 0);
    return accumulator;
  }, {});

  item.totalExpense = asPositiveMoney(totals.expense);
  item.recoveredValue = asPositiveMoney(totals.recovery);
  await item.save();

  return item;
}

export async function buildInventoryDashboardSnapshot() {
  const [statusCounts, costRows, stockRows, recentActivities] = await Promise.all([
    InventoryItem.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    InventoryItem.aggregate([
      {
        $match: { status: { $ne: "sold" } },
      },
      {
        $group: {
          _id: null,
          totalUnits: { $sum: 1 },
          totalBuyingPrice: { $sum: "$buyingPrice" },
          totalPartsCost: { $sum: "$partsCost" },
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
    accumulator[normalizeText(row?._id)] = asPositiveInteger(row?.count, 0);
    return accumulator;
  }, {});

  const costSummary = costRows[0] || {};
  const stockSummary = stockRows[0] || {};

  const totalUnits = Object.values(statusMap).reduce((total, value) => total + value, 0);

  return {
    counts: {
      totalUnits,
      inStockUnits: asPositiveInteger(costSummary.totalUnits, 0),
      intakeUnits: asPositiveInteger(statusMap.intake, 0),
      readyUnits: asPositiveInteger(statusMap.ready, 0),
      refurbishingUnits: asPositiveInteger(statusMap.refurbishing, 0),
      reservedUnits: asPositiveInteger(statusMap.reserved, 0),
      soldUnits: asPositiveInteger(statusMap.sold, 0),
      issueUnits: asPositiveInteger(statusMap.issue, 0),
    },
    costSummary: {
      totalBuyingPrice: asPositiveMoney(costSummary.totalBuyingPrice),
      totalPartsCost: asPositiveMoney(costSummary.totalPartsCost),
      totalExpense: asPositiveMoney(costSummary.totalExpense),
      totalFinalCost: asPositiveMoney(costSummary.totalFinalCost),
      totalSuggestedSellPrice: asPositiveMoney(costSummary.totalSuggestedSellPrice),
    },
    partsSummary: {
      totalAvailableUnits: asPositiveInteger(stockSummary.totalAvailableUnits, 0),
      totalAvailableValue: asPositiveMoney(stockSummary.totalAvailableValue),
    },
    recentActivities: recentActivities.map(normalizeInventoryActivityDoc),
  };
}
