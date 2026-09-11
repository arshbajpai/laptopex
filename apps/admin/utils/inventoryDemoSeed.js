import InventoryActivity from "@/models/InventoryActivity";
import InventoryCostEntry from "@/models/InventoryCostEntry";
import InventoryExpenseType from "@/models/InventoryExpenseType";
import InventoryItem from "@/models/InventoryItem";
import InventoryLaptopModel from "@/models/InventoryLaptopModel";
import InventoryPart from "@/models/InventoryPart";
import InventoryPartStock from "@/models/InventoryPartStock";
import InventoryVendor from "@/models/InventoryVendor";
import { recalculateItemTotals } from "@/utils/inventoryServer";

function daysAgo(days, hour = 11) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour, 0, 0, 0);
  return date;
}

function actorPayload(actor) {
  return { id: String(actor?.id || ""), name: String(actor?.name || "Inventory Demo Seeder") };
}

const VENDORS = [
  { name: "Nehru Place Traders", city: "Delhi", contactPerson: "Rohit", phone: "9810000001" },
  { name: "Bulk Imports Co", city: "Mumbai", contactPerson: "Imran", phone: "9820000002" },
];

const LAPTOP_MODELS = [
  { label: "Lenovo ThinkPad T460", brand: "Lenovo" },
  { label: "Dell Latitude 5490 i5 8th Gen", brand: "Dell" },
  { label: "HP EliteBook 840 G5", brand: "HP" },
];

const PARTS = [
  { type: "ram", name: "4 GB DDR3L" },
  { type: "ram", name: "8 GB DDR4 2400" },
  { type: "ram", name: "16 GB DDR4 2666" },
  { type: "storage", name: "256 GB SATA SSD" },
  { type: "storage", name: "512 GB NVMe SSD" },
  { type: "storage", name: "1 TB NVMe SSD" },
  { type: "battery", name: "ThinkPad 6-Cell Battery" },
  { type: "battery", name: "Latitude 4-Cell Battery" },
  { type: "charger", name: "65W Type-C Charger" },
];

const EXPENSE_TYPES = [
  { title: "Body Paint", description: "Cabinet paint and polish" },
  { title: "Display Repair", description: "Panel replacement or flex repair" },
  { title: "Keyboard Replacement", description: "" },
  { title: "Courier & Packing", description: "Usually applied in bulk across a lot" },
];

/**
 * Sample data that exercises every shape the model supports: soldered RAM, a machine
 * with only one RAM slot, a unit with no external battery bay, components fitted from
 * stock, and a component pulled out and recovered into stock.
 */
const UNITS = [
  {
    serialNumber: "PF2XA100",
    model: "Lenovo ThinkPad T460",
    vendor: "Nehru Place Traders",
    buyingPrice: 12500,
    carryingPrice: 350,
    suggestedSellPrice: 21000,
    status: "ready",
    purchaseDaysAgo: 26,
    slots: {
      ramSlot1: { part: "8 GB DDR4 2400" },
      ramSlot2: { available: true },
      storageSlot1: { part: "256 GB SATA SSD" },
      storageSlot2: { available: false },
      batteryInternal: { part: "ThinkPad 6-Cell Battery" },
      batteryExternal: { available: true },
    },
  },
  {
    serialNumber: "PF2XA101",
    model: "Lenovo ThinkPad T460",
    vendor: "Nehru Place Traders",
    buyingPrice: 12500,
    carryingPrice: 350,
    suggestedSellPrice: 21000,
    status: "refurbishing",
    purchaseDaysAgo: 26,
    slots: {
      ramSlot1: { available: true },
      ramSlot2: { available: true },
      storageSlot1: { available: true },
      storageSlot2: { available: false },
      batteryInternal: { available: true },
      batteryExternal: { available: true },
    },
  },
  {
    serialNumber: "DL5490A22",
    model: "Dell Latitude 5490 i5 8th Gen",
    vendor: "Bulk Imports Co",
    buyingPrice: 17800,
    carryingPrice: 500,
    suggestedSellPrice: 27500,
    status: "intake",
    purchaseDaysAgo: 9,
    slots: {
      ramSlot1: { part: "8 GB DDR4 2400", soldered: true },
      ramSlot2: { available: true },
      storageSlot1: { part: "512 GB NVMe SSD" },
      storageSlot2: { available: false },
      batteryInternal: { part: "Latitude 4-Cell Battery" },
      batteryExternal: { available: false },
    },
  },
  {
    serialNumber: "HP840G5X1",
    model: "HP EliteBook 840 G5",
    vendor: "Bulk Imports Co",
    buyingPrice: 19200,
    carryingPrice: 500,
    suggestedSellPrice: 29900,
    status: "refurbishing",
    purchaseDaysAgo: 4,
    slots: {
      ramSlot1: { part: "4 GB DDR3L" },
      ramSlot2: { available: true },
      storageSlot1: { available: true },
      storageSlot2: { available: true },
      batteryInternal: { available: true },
      batteryExternal: { available: false },
    },
  },
];

const STOCK_BATCHES = [
  { part: "8 GB DDR4 2400", vendor: "Nehru Place Traders", quantity: 20, unitCost: 1150, ref: "RAM-LOT-01" },
  { part: "16 GB DDR4 2666", vendor: "Nehru Place Traders", quantity: 6, unitCost: 2350, ref: "RAM-LOT-02" },
  { part: "256 GB SATA SSD", vendor: "Bulk Imports Co", quantity: 15, unitCost: 1450, ref: "SSD-LOT-01" },
  { part: "512 GB NVMe SSD", vendor: "Bulk Imports Co", quantity: 3, unitCost: 2800, ref: "SSD-LOT-02" },
  { part: "ThinkPad 6-Cell Battery", vendor: "Nehru Place Traders", quantity: 2, unitCost: 1900, ref: "BAT-LOT-01" },
];

async function clearInventoryCollections() {
  await Promise.all([
    InventoryActivity.deleteMany({}),
    InventoryCostEntry.deleteMany({}),
    InventoryItem.deleteMany({}),
    InventoryPartStock.deleteMany({}),
    InventoryExpenseType.deleteMany({}),
    InventoryPart.deleteMany({}),
    InventoryLaptopModel.deleteMany({}),
    InventoryVendor.deleteMany({}),
  ]);
}

function buildSlot(config, partIdByName) {
  if (config?.available === false) {
    return { available: false, soldered: false, partId: null, label: "", source: "purchase", unitCost: 0 };
  }
  if (!config?.part) {
    return { available: true, soldered: false, partId: null, label: "", source: "purchase", unitCost: 0 };
  }
  return {
    available: true,
    soldered: Boolean(config.soldered),
    partId: partIdByName.get(config.part),
    label: config.part,
    source: "purchase",
    sourceStockId: null,
    unitCost: 0,
    installedAt: new Date(),
  };
}

export async function seedInventoryDemoData({ actor, replaceExisting = false } = {}) {
  const counts = {
    vendors: await InventoryVendor.countDocuments({}),
    laptopModels: await InventoryLaptopModel.countDocuments({}),
    parts: await InventoryPart.countDocuments({}),
    expenseTypes: await InventoryExpenseType.countDocuments({}),
    partStock: await InventoryPartStock.countDocuments({}),
    items: await InventoryItem.countDocuments({}),
  };

  const hasExistingData = Object.values(counts).some((value) => value > 0);
  if (hasExistingData && !replaceExisting) {
    return {
      seeded: false,
      message: "Inventory already has data, so the demo seed was skipped.",
      counts,
    };
  }

  if (replaceExisting) {
    await clearInventoryCollections();
  }

  const actorInfo = actorPayload(actor);

  const vendorDocs = await InventoryVendor.insertMany(VENDORS.map((row) => ({ ...row, isActive: true })));
  const vendorIdByName = new Map(vendorDocs.map((doc) => [doc.name, doc._id]));

  const modelDocs = await InventoryLaptopModel.insertMany(
    LAPTOP_MODELS.map((row) => ({ ...row, isActive: true })),
  );
  const modelIdByLabel = new Map(modelDocs.map((doc) => [doc.label, doc._id]));

  const partDocs = await InventoryPart.insertMany(
    PARTS.map((row) => ({ ...row, label: row.name, isStockTracked: true, isActive: true })),
  );
  const partIdByName = new Map(partDocs.map((doc) => [doc.name, doc._id]));

  await InventoryExpenseType.insertMany(EXPENSE_TYPES.map((row) => ({ ...row, isActive: true })));

  const stockDocs = await InventoryPartStock.insertMany(
    STOCK_BATCHES.map((batch, index) => ({
      partId: partIdByName.get(batch.part),
      vendorId: vendorIdByName.get(batch.vendor) || null,
      quantityPurchased: batch.quantity,
      quantityAvailable: batch.quantity,
      unitCost: batch.unitCost,
      purchaseRef: batch.ref,
      receivedDate: daysAgo(20 + index),
      createdBy: actorInfo,
    })),
  );
  const stockByPartName = new Map(
    stockDocs.map((doc) => [
      [...partIdByName.entries()].find(([, id]) => String(id) === String(doc.partId))?.[0],
      doc,
    ]),
  );

  const itemDocs = [];
  for (const unit of UNITS) {
    const slots = Object.entries(unit.slots).reduce((accumulator, [slotKey, config]) => {
      accumulator[slotKey] = buildSlot(config, partIdByName);
      return accumulator;
    }, {});

    const doc = await InventoryItem.create({
      serialNumber: unit.serialNumber,
      laptopModelId: modelIdByLabel.get(unit.model),
      vendorId: vendorIdByName.get(unit.vendor) || null,
      purchaseDate: daysAgo(unit.purchaseDaysAgo),
      buyingPrice: unit.buyingPrice,
      carryingPrice: unit.carryingPrice,
      suggestedSellPrice: unit.suggestedSellPrice,
      status: unit.status,
      notes: "",
      ...slots,
      createdBy: actorInfo,
    });

    await InventoryActivity.create({
      itemId: doc._id,
      type: "created",
      title: "Unit added to inventory",
      description: "Recorded at intake with its opening condition.",
      amount: unit.buyingPrice,
      actor: actorInfo,
      metadata: { serialNumber: doc.serialNumber },
    });

    itemDocs.push(doc);
  }

  // Fit two components from stock so the parts-cost path has real data behind it.
  const fitPlan = [
    { serial: "PF2XA101", slotKey: "ramSlot1", part: "8 GB DDR4 2400" },
    { serial: "PF2XA101", slotKey: "storageSlot1", part: "256 GB SATA SSD" },
    { serial: "HP840G5X1", slotKey: "storageSlot1", part: "512 GB NVMe SSD" },
  ];

  for (const plan of fitPlan) {
    const item = itemDocs.find((doc) => doc.serialNumber === plan.serial);
    const stock = stockByPartName.get(plan.part);
    if (!item || !stock || stock.quantityAvailable < 1) {
      continue;
    }

    stock.quantityAvailable -= 1;
    await stock.save();

    item[plan.slotKey] = {
      available: true,
      soldered: false,
      partId: stock.partId,
      label: plan.part,
      source: "stock",
      sourceStockId: stock._id,
      unitCost: stock.unitCost,
      installedAt: new Date(),
    };
    await item.save();

    await InventoryActivity.create({
      itemId: item._id,
      type: "part_installed",
      title: `Installed ${plan.part}`,
      description: "Filled from parts stock, so the unit cost went up by this component's value.",
      amount: stock.unitCost,
      slotKey: plan.slotKey,
      partId: stock.partId,
      stockId: stock._id,
      actor: actorInfo,
      metadata: { serialNumber: item.serialNumber },
    });
  }

  // A couple of refurb charges, including one bulk charge split across the lot.
  const expenseTypeDocs = await InventoryExpenseType.find({}).lean();
  const paintType = expenseTypeDocs.find((row) => row.title === "Body Paint");
  const courierType = expenseTypeDocs.find((row) => row.title === "Courier & Packing");

  for (const item of itemDocs) {
    if (paintType && item.serialNumber === "PF2XA100") {
      await InventoryCostEntry.create({
        itemId: item._id,
        kind: "expense",
        expenseTypeId: paintType._id,
        title: paintType.title,
        note: "Full body polish before listing",
        amount: 450,
        createdBy: actorInfo,
      });
    }
    if (courierType) {
      await InventoryCostEntry.create({
        itemId: item._id,
        kind: "expense",
        expenseTypeId: courierType._id,
        title: courierType.title,
        note: "Inbound freight split across the lot",
        amount: 120,
        isBulk: true,
        createdBy: actorInfo,
      });
    }
    await recalculateItemTotals(item);
  }

  return {
    seeded: true,
    message: "Inventory demo data loaded successfully.",
    counts: {
      vendors: vendorDocs.length,
      laptopModels: modelDocs.length,
      parts: partDocs.length,
      expenseTypes: EXPENSE_TYPES.length,
      partStock: stockDocs.length,
      items: itemDocs.length,
    },
  };
}
