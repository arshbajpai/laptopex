import InventoryActivity from "@/models/InventoryActivity";
import InventoryExpenseType from "@/models/InventoryExpenseType";
import InventoryItem from "@/models/InventoryItem";
import InventoryLaptopModel from "@/models/InventoryLaptopModel";
import InventoryPart from "@/models/InventoryPart";
import InventoryPartStock from "@/models/InventoryPartStock";
import InventoryVendor from "@/models/InventoryVendor";

function daysAgo(days, hour = 11, minute = 0) {
  const now = new Date();
  now.setDate(now.getDate() - days);
  now.setHours(hour, minute, 0, 0);
  return now;
}

function actorPayload(actor) {
  return {
    id: String(actor?.id || ""),
    name: String(actor?.name || "Inventory Demo Seeder"),
  };
}

async function clearInventoryCollections() {
  await Promise.all([
    InventoryActivity.deleteMany({}),
    InventoryItem.deleteMany({}),
    InventoryPartStock.deleteMany({}),
    InventoryExpenseType.deleteMany({}),
    InventoryPart.deleteMany({}),
    InventoryLaptopModel.deleteMany({}),
    InventoryVendor.deleteMany({}),
  ]);
}

export async function seedInventoryDemoData({ actor, replaceExisting = false } = {}) {
  const counts = {
    vendors: await InventoryVendor.countDocuments({}),
    laptopModels: await InventoryLaptopModel.countDocuments({}),
    parts: await InventoryPart.countDocuments({}),
    expenseTypes: await InventoryExpenseType.countDocuments({}),
    partStock: await InventoryPartStock.countDocuments({}),
    items: await InventoryItem.countDocuments({}),
    activities: await InventoryActivity.countDocuments({}),
  };

  const hasExistingData = Object.values(counts).some((value) => value > 0);
  if (hasExistingData && !replaceExisting) {
    return {
      seeded: false,
      message: "Inventory demo data already exists.",
      counts,
    };
  }

  if (replaceExisting) {
    await clearInventoryCollections();
  }

  const actorInfo = actorPayload(actor);

  const vendors = await InventoryVendor.insertMany([
    {
      name: "Tech Reboot Gurgaon",
      code: "TRG",
      city: "Gurgaon",
      contactPerson: "Sandeep Rana",
      phone: "9810011101",
      email: "sandeep@techreboot.example",
      address: "Udyog Vihar Phase 4, Gurgaon",
      notes: "Regular enterprise refurb supplier",
      isActive: true,
      createdAt: daysAgo(40, 10, 15),
      updatedAt: daysAgo(6, 12, 10),
    },
    {
      name: "OfficeLift Mumbai",
      code: "OLM",
      city: "Mumbai",
      contactPerson: "Mehul Shah",
      phone: "9820022202",
      email: "mehul@officelift.example",
      address: "Andheri East, Mumbai",
      notes: "Preferred source for premium corporate units",
      isActive: true,
      createdAt: daysAgo(39, 11, 0),
      updatedAt: daysAgo(8, 10, 40),
    },
    {
      name: "Prime Device Traders Delhi",
      code: "PDT",
      city: "Delhi",
      contactPerson: "Rajat Bhatia",
      phone: "9899033303",
      email: "rajat@primedevice.example",
      address: "Nehru Place, New Delhi",
      notes: "High volume mixed stock vendor",
      isActive: true,
      createdAt: daysAgo(38, 12, 10),
      updatedAt: daysAgo(7, 11, 35),
    },
  ]);

  const vendorByCode = Object.fromEntries(vendors.map((doc) => [doc.code, doc]));

  const laptopModels = await InventoryLaptopModel.insertMany([
    {
      label: 'Dell Latitude 5400 i5 / 14" FHD',
      brand: "Dell",
      webUrl: "/product/refurbished-dell-latitude-5400-i5",
      notes: "Standard office refurbishment line",
      isActive: true,
      createdAt: daysAgo(35, 10, 30),
      updatedAt: daysAgo(5, 11, 10),
    },
    {
      label: 'Dell Latitude 7400 i7 / 14" FHD',
      brand: "Dell",
      webUrl: "/product/second-hand-dell-latitude-e7400-i7",
      notes: "Higher performance corporate segment",
      isActive: true,
      createdAt: daysAgo(34, 10, 45),
      updatedAt: daysAgo(5, 11, 12),
    },
    {
      label: 'HP EliteBook 840 G5 / 14" FHD',
      brand: "HP",
      webUrl: "/product/refurbished-hp-elitebook-840-g5",
      notes: "Balanced business laptop profile",
      isActive: true,
      createdAt: daysAgo(33, 11, 5),
      updatedAt: daysAgo(4, 12, 0),
    },
    {
      label: 'Lenovo ThinkPad T480 / 14" FHD',
      brand: "Lenovo",
      webUrl: "/product/refurbished-lenovo-thinkpad-t480",
      notes: "Durable field deployment series",
      isActive: true,
      createdAt: daysAgo(32, 11, 20),
      updatedAt: daysAgo(4, 12, 10),
    },
  ]);

  const modelByLabel = Object.fromEntries(laptopModels.map((doc) => [doc.label, doc]));

  const parts = await InventoryPart.insertMany([
    { type: "ram", name: "8 GB DDR4 RAM", label: "8 GB DDR4 RAM", isStockTracked: true, isActive: true },
    { type: "ram", name: "16 GB DDR4 RAM", label: "16 GB DDR4 RAM", isStockTracked: true, isActive: true },
    { type: "storage", name: "256 GB SATA SSD", label: "256 GB SATA SSD", isStockTracked: true, isActive: true },
    { type: "storage", name: "512 GB NVMe SSD", label: "512 GB NVMe SSD", isStockTracked: true, isActive: true },
    { type: "battery", name: "3 Cell OEM Battery", label: "3 Cell OEM Battery", isStockTracked: true, isActive: true },
    { type: "battery", name: "4 Cell Long Life Battery", label: "4 Cell Long Life Battery", isStockTracked: true, isActive: true },
    { type: "charger", name: "65W Type-C Charger", label: "65W Type-C Charger", isStockTracked: true, isActive: true },
    { type: "bag", name: "Laptop Carry Bag", label: "Laptop Carry Bag", isStockTracked: true, isActive: true },
    {
      type: "battery",
      name: "No Battery",
      label: "No Battery",
      isSlotPlaceholder: true,
      isStockTracked: false,
      isActive: true,
    },
    {
      type: "storage",
      name: "Slot Not Available",
      label: "Slot Not Available",
      isSlotPlaceholder: true,
      isStockTracked: false,
      isActive: true,
    },
  ]);

  const partByName = Object.fromEntries(parts.map((doc) => [doc.name, doc]));

  const expenseTypes = await InventoryExpenseType.insertMany([
    { title: "Cleaning & QC", description: "Initial cleaning, testing and checklist verification", isActive: true },
    { title: "Body Polish", description: "Chassis cleaning and body polishing", isActive: true },
    { title: "Keyboard Replacement", description: "Keyboard repair or replacement", isActive: true },
    { title: "Battery Service", description: "Battery calibration or service work", isActive: true },
    { title: "SSD Upgrade Labour", description: "Labour for SSD cloning and installation", isActive: true },
    { title: "Packaging", description: "Packing, bubble wrap and dispatch preparation", isActive: true },
  ]);

  const expenseTypeByTitle = Object.fromEntries(expenseTypes.map((doc) => [doc.title, doc]));

  const partStocks = await InventoryPartStock.insertMany([
    {
      partId: partByName["8 GB DDR4 RAM"]._id,
      vendorId: vendorByCode.TRG._id,
      quantityPurchased: 24,
      quantityAvailable: 21,
      unitCost: 450,
      paymentMode: "bank",
      purchaseRef: "PO-TRG-2401",
      notes: "Core RAM batch for Dell and HP units",
      receivedDate: daysAgo(25, 15, 0),
      createdBy: actorInfo,
      createdAt: daysAgo(25, 15, 0),
      updatedAt: daysAgo(5, 13, 0),
    },
    {
      partId: partByName["16 GB DDR4 RAM"]._id,
      vendorId: vendorByCode.OLM._id,
      quantityPurchased: 14,
      quantityAvailable: 11,
      unitCost: 850,
      paymentMode: "bank",
      purchaseRef: "PO-OLM-1820",
      notes: "Premium RAM batch for high value units",
      receivedDate: daysAgo(24, 12, 10),
      createdBy: actorInfo,
      createdAt: daysAgo(24, 12, 10),
      updatedAt: daysAgo(4, 10, 25),
    },
    {
      partId: partByName["256 GB SATA SSD"]._id,
      vendorId: vendorByCode.PDT._id,
      quantityPurchased: 18,
      quantityAvailable: 14,
      unitCost: 1200,
      paymentMode: "cash",
      purchaseRef: "PO-PDT-8812",
      notes: "Fast moving SSD batch for business units",
      receivedDate: daysAgo(23, 11, 50),
      createdBy: actorInfo,
      createdAt: daysAgo(23, 11, 50),
      updatedAt: daysAgo(3, 16, 20),
    },
    {
      partId: partByName["512 GB NVMe SSD"]._id,
      vendorId: vendorByCode.OLM._id,
      quantityPurchased: 8,
      quantityAvailable: 6,
      unitCost: 2100,
      paymentMode: "bank",
      purchaseRef: "PO-OLM-1842",
      notes: "Higher performance SSD batch",
      receivedDate: daysAgo(22, 10, 35),
      createdBy: actorInfo,
      createdAt: daysAgo(22, 10, 35),
      updatedAt: daysAgo(2, 11, 40),
    },
    {
      partId: partByName["3 Cell OEM Battery"]._id,
      vendorId: vendorByCode.TRG._id,
      quantityPurchased: 10,
      quantityAvailable: 8,
      unitCost: 900,
      paymentMode: "bank",
      purchaseRef: "PO-TRG-2406",
      notes: "Standard battery replacement stock",
      receivedDate: daysAgo(21, 14, 20),
      createdBy: actorInfo,
      createdAt: daysAgo(21, 14, 20),
      updatedAt: daysAgo(3, 12, 0),
    },
    {
      partId: partByName["4 Cell Long Life Battery"]._id,
      vendorId: vendorByCode.OLM._id,
      quantityPurchased: 6,
      quantityAvailable: 4,
      unitCost: 1450,
      paymentMode: "credit",
      purchaseRef: "PO-OLM-1861",
      notes: "Long backup battery batch",
      receivedDate: daysAgo(20, 16, 10),
      createdBy: actorInfo,
      createdAt: daysAgo(20, 16, 10),
      updatedAt: daysAgo(2, 12, 15),
    },
    {
      partId: partByName["65W Type-C Charger"]._id,
      vendorId: vendorByCode.PDT._id,
      quantityPurchased: 3,
      quantityAvailable: 2,
      unitCost: 550,
      paymentMode: "cash",
      purchaseRef: "PO-PDT-8891",
      notes: "Low stock charger batch for urgent replenishment example",
      receivedDate: daysAgo(15, 12, 40),
      createdBy: actorInfo,
      createdAt: daysAgo(15, 12, 40),
      updatedAt: daysAgo(1, 13, 0),
    },
    {
      partId: partByName["Laptop Carry Bag"]._id,
      vendorId: vendorByCode.PDT._id,
      quantityPurchased: 5,
      quantityAvailable: 1,
      unitCost: 300,
      paymentMode: "cash",
      purchaseRef: "PO-PDT-8892",
      notes: "Packing accessories batch to illustrate low stock",
      receivedDate: daysAgo(14, 11, 20),
      createdBy: actorInfo,
      createdAt: daysAgo(14, 11, 20),
      updatedAt: daysAgo(1, 13, 5),
    },
  ]);

  const stockByRef = Object.fromEntries(partStocks.map((doc) => [doc.purchaseRef, doc]));

  const seededItems = [
    {
      serialNumber: "LT5400-A101",
      laptopModelId: modelByLabel['Dell Latitude 5400 i5 / 14" FHD']._id,
      vendorId: vendorByCode.TRG._id,
      purchaseDate: daysAgo(34, 10, 0),
      buyingPrice: 11800,
      carryingPrice: 450,
      totalExpense: 2950,
      suggestedSellPrice: 17900,
      status: "ready",
      notes: "Windows 11 Pro installed and final QA passed.",
      ramSlot1: {
        partId: partByName["8 GB DDR4 RAM"]._id,
        label: "8 GB DDR4 RAM",
        sourceStockId: stockByRef["PO-TRG-2401"]._id,
        unitCost: 450,
      },
      storageSlot1: {
        partId: partByName["256 GB SATA SSD"]._id,
        label: "256 GB SATA SSD",
        sourceStockId: stockByRef["PO-PDT-8812"]._id,
        unitCost: 1200,
      },
      storageSlot2: {
        partId: partByName["Slot Not Available"]._id,
        label: "Slot Not Available",
        sourceStockId: null,
        unitCost: 0,
      },
      batterySlot1: {
        partId: partByName["3 Cell OEM Battery"]._id,
        label: "3 Cell OEM Battery",
        sourceStockId: stockByRef["PO-TRG-2406"]._id,
        unitCost: 900,
      },
      createdBy: actorInfo,
      createdAt: daysAgo(34, 10, 30),
      updatedAt: daysAgo(4, 17, 15),
    },
    {
      serialNumber: "LT7400-B204",
      laptopModelId: modelByLabel['Dell Latitude 7400 i7 / 14" FHD']._id,
      vendorId: vendorByCode.OLM._id,
      purchaseDate: daysAgo(33, 11, 0),
      buyingPrice: 15200,
      carryingPrice: 700,
      totalExpense: 4700,
      suggestedSellPrice: 24900,
      status: "refurbishing",
      notes: "Palmrest polish pending before final listing.",
      ramSlot1: {
        partId: partByName["16 GB DDR4 RAM"]._id,
        label: "16 GB DDR4 RAM",
        sourceStockId: stockByRef["PO-OLM-1820"]._id,
        unitCost: 850,
      },
      storageSlot1: {
        partId: partByName["512 GB NVMe SSD"]._id,
        label: "512 GB NVMe SSD",
        sourceStockId: stockByRef["PO-OLM-1842"]._id,
        unitCost: 2100,
      },
      batterySlot1: {
        partId: partByName["4 Cell Long Life Battery"]._id,
        label: "4 Cell Long Life Battery",
        sourceStockId: stockByRef["PO-OLM-1861"]._id,
        unitCost: 1450,
      },
      createdBy: actorInfo,
      createdAt: daysAgo(33, 11, 15),
      updatedAt: daysAgo(2, 16, 20),
    },
    {
      serialNumber: "HP840-C088",
      laptopModelId: modelByLabel['HP EliteBook 840 G5 / 14" FHD']._id,
      vendorId: vendorByCode.PDT._id,
      purchaseDate: daysAgo(32, 10, 30),
      buyingPrice: 12100,
      carryingPrice: 550,
      totalExpense: 2250,
      suggestedSellPrice: 18900,
      status: "ready",
      notes: "Thermal paste refreshed and BIOS diagnostics complete.",
      ramSlot1: {
        partId: partByName["8 GB DDR4 RAM"]._id,
        label: "8 GB DDR4 RAM",
        sourceStockId: stockByRef["PO-TRG-2401"]._id,
        unitCost: 450,
      },
      storageSlot1: {
        partId: partByName["256 GB SATA SSD"]._id,
        label: "256 GB SATA SSD",
        sourceStockId: stockByRef["PO-PDT-8812"]._id,
        unitCost: 1200,
      },
      batterySlot1: {
        partId: partByName["3 Cell OEM Battery"]._id,
        label: "3 Cell OEM Battery",
        sourceStockId: stockByRef["PO-TRG-2406"]._id,
        unitCost: 900,
      },
      createdBy: actorInfo,
      createdAt: daysAgo(32, 10, 50),
      updatedAt: daysAgo(3, 15, 40),
    },
    {
      serialNumber: "TP480-D019",
      laptopModelId: modelByLabel['Lenovo ThinkPad T480 / 14" FHD']._id,
      vendorId: vendorByCode.TRG._id,
      purchaseDate: daysAgo(31, 12, 0),
      buyingPrice: 16500,
      carryingPrice: 750,
      totalExpense: 4600,
      suggestedSellPrice: 25900,
      status: "reserved",
      notes: "Reserved against internal sales quotation INV-RSV-2203.",
      ramSlot1: {
        partId: partByName["16 GB DDR4 RAM"]._id,
        label: "16 GB DDR4 RAM",
        sourceStockId: stockByRef["PO-OLM-1820"]._id,
        unitCost: 850,
      },
      storageSlot1: {
        partId: partByName["512 GB NVMe SSD"]._id,
        label: "512 GB NVMe SSD",
        sourceStockId: stockByRef["PO-OLM-1842"]._id,
        unitCost: 2100,
      },
      batterySlot1: {
        partId: partByName["4 Cell Long Life Battery"]._id,
        label: "4 Cell Long Life Battery",
        sourceStockId: stockByRef["PO-OLM-1861"]._id,
        unitCost: 1450,
      },
      createdBy: actorInfo,
      createdAt: daysAgo(31, 12, 20),
      updatedAt: daysAgo(2, 14, 10),
    },
    {
      serialNumber: "LT5400-E311",
      laptopModelId: modelByLabel['Dell Latitude 5400 i5 / 14" FHD']._id,
      vendorId: vendorByCode.PDT._id,
      purchaseDate: daysAgo(30, 11, 30),
      buyingPrice: 11600,
      carryingPrice: 500,
      totalExpense: 2850,
      suggestedSellPrice: 18400,
      status: "sold",
      notes: "Used for sample dispatch and later converted into a completed sale.",
      ramSlot1: {
        partId: partByName["8 GB DDR4 RAM"]._id,
        label: "8 GB DDR4 RAM",
        sourceStockId: stockByRef["PO-TRG-2401"]._id,
        unitCost: 450,
      },
      storageSlot1: {
        partId: partByName["256 GB SATA SSD"]._id,
        label: "256 GB SATA SSD",
        sourceStockId: stockByRef["PO-PDT-8812"]._id,
        unitCost: 1200,
      },
      batterySlot1: {
        partId: partByName["3 Cell OEM Battery"]._id,
        label: "3 Cell OEM Battery",
        sourceStockId: stockByRef["PO-TRG-2406"]._id,
        unitCost: 900,
      },
      createdBy: actorInfo,
      createdAt: daysAgo(30, 11, 45),
      updatedAt: daysAgo(1, 17, 45),
    },
    {
      serialNumber: "LT7400-F512",
      laptopModelId: modelByLabel['Dell Latitude 7400 i7 / 14" FHD']._id,
      vendorId: vendorByCode.OLM._id,
      purchaseDate: daysAgo(29, 12, 0),
      buyingPrice: 14900,
      carryingPrice: 650,
      totalExpense: 2700,
      suggestedSellPrice: 23900,
      status: "issue",
      notes: "Battery connector under observation before release.",
      ramSlot1: {
        partId: partByName["16 GB DDR4 RAM"]._id,
        label: "16 GB DDR4 RAM",
        sourceStockId: stockByRef["PO-OLM-1820"]._id,
        unitCost: 850,
      },
      storageSlot1: {
        partId: partByName["256 GB SATA SSD"]._id,
        label: "256 GB SATA SSD",
        sourceStockId: stockByRef["PO-PDT-8812"]._id,
        unitCost: 1200,
      },
      batterySlot1: {
        partId: partByName["No Battery"]._id,
        label: "No Battery",
        sourceStockId: null,
        unitCost: 0,
      },
      createdBy: actorInfo,
      createdAt: daysAgo(29, 12, 15),
      updatedAt: daysAgo(1, 18, 10),
    },
  ];

  const items = await InventoryItem.insertMany(seededItems, { ordered: true });
  const itemBySerial = Object.fromEntries(items.map((doc) => [doc.serialNumber, doc]));

  const activities = [];

  const pushActivity = (serialNumber, type, title, description, options = {}) => {
    activities.push({
      itemId: itemBySerial[serialNumber]._id,
      type,
      title,
      description,
      amount: Number(options.amount || 0),
      slotKey: options.slotKey || "",
      partId: options.partId || null,
      stockId: options.stockId || null,
      expenseTypeId: options.expenseTypeId || null,
      actor: actorInfo,
      metadata: options.metadata || {},
      createdAt: options.createdAt || new Date(),
      updatedAt: options.updatedAt || options.createdAt || new Date(),
    });
  };

  pushActivity("LT5400-A101", "created", "Unit intake created", "Laptop unit added into intake register.", {
    createdAt: daysAgo(34, 10, 30),
  });
  pushActivity("LT5400-A101", "part_installed", "Installed 8 GB DDR4 RAM", "Primary RAM slot upgraded from stock batch.", {
    amount: 450,
    slotKey: "ramSlot1",
    partId: partByName["8 GB DDR4 RAM"]._id,
    stockId: stockByRef["PO-TRG-2401"]._id,
    createdAt: daysAgo(28, 14, 20),
  });
  pushActivity("LT5400-A101", "part_installed", "Installed 256 GB SATA SSD", "Primary storage upgraded from stock batch.", {
    amount: 1200,
    slotKey: "storageSlot1",
    partId: partByName["256 GB SATA SSD"]._id,
    stockId: stockByRef["PO-PDT-8812"]._id,
    createdAt: daysAgo(27, 12, 10),
  });
  pushActivity("LT5400-A101", "expense_added", "Cleaning & QC", "Final diagnostics and cleaning completed.", {
    amount: 250,
    expenseTypeId: expenseTypeByTitle["Cleaning & QC"]._id,
    createdAt: daysAgo(6, 13, 30),
  });
  pushActivity("LT5400-A101", "status_changed", "Marked ready for sale", "Unit moved from refurb queue to ready stock.", {
    createdAt: daysAgo(4, 17, 15),
  });

  pushActivity("LT7400-B204", "created", "Unit intake created", "Premium unit added for refurbishment.", {
    createdAt: daysAgo(33, 11, 15),
  });
  pushActivity("LT7400-B204", "part_installed", "Installed 16 GB DDR4 RAM", "Primary RAM slot upgraded from premium batch.", {
    amount: 850,
    slotKey: "ramSlot1",
    partId: partByName["16 GB DDR4 RAM"]._id,
    stockId: stockByRef["PO-OLM-1820"]._id,
    createdAt: daysAgo(24, 15, 0),
  });
  pushActivity("LT7400-B204", "part_installed", "Installed 512 GB NVMe SSD", "High-speed SSD fitted for corporate workload.", {
    amount: 2100,
    slotKey: "storageSlot1",
    partId: partByName["512 GB NVMe SSD"]._id,
    stockId: stockByRef["PO-OLM-1842"]._id,
    createdAt: daysAgo(22, 16, 30),
  });
  pushActivity("LT7400-B204", "expense_added", "Body Polish", "Outer body polishing still in progress.", {
    amount: 300,
    expenseTypeId: expenseTypeByTitle["Body Polish"]._id,
    createdAt: daysAgo(2, 16, 20),
  });

  pushActivity("HP840-C088", "created", "Unit intake created", "HP business unit added to active refurb lane.", {
    createdAt: daysAgo(32, 10, 50),
  });
  pushActivity("HP840-C088", "expense_added", "SSD Upgrade Labour", "Cloning and migration labour posted.", {
    amount: 350,
    expenseTypeId: expenseTypeByTitle["SSD Upgrade Labour"]._id,
    createdAt: daysAgo(7, 11, 10),
  });
  pushActivity("HP840-C088", "status_changed", "Marked ready for sale", "HP unit approved after QA checklist.", {
    createdAt: daysAgo(3, 15, 40),
  });

  pushActivity("TP480-D019", "created", "Unit intake created", "ThinkPad unit opened for enterprise quote pipeline.", {
    createdAt: daysAgo(31, 12, 20),
  });
  pushActivity("TP480-D019", "expense_added", "Packaging", "Reserved unit packed for dispatch planning.", {
    amount: 200,
    expenseTypeId: expenseTypeByTitle["Packaging"]._id,
    createdAt: daysAgo(2, 14, 10),
  });
  pushActivity("TP480-D019", "status_changed", "Marked reserved", "Linked to upcoming quote conversion.", {
    createdAt: daysAgo(2, 14, 15),
  });

  pushActivity("LT5400-E311", "created", "Unit intake created", "Laptop unit used in demo-to-sale flow.", {
    createdAt: daysAgo(30, 11, 45),
  });
  pushActivity("LT5400-E311", "expense_added", "Battery Service", "Battery cycle calibration completed.", {
    amount: 300,
    expenseTypeId: expenseTypeByTitle["Battery Service"]._id,
    createdAt: daysAgo(5, 10, 20),
  });
  pushActivity("LT5400-E311", "status_changed", "Marked sold", "Unit exited ready stock against sale closure.", {
    createdAt: daysAgo(1, 17, 45),
  });

  pushActivity("LT7400-F512", "created", "Unit intake created", "Issue-case unit created for service diagnosis.", {
    createdAt: daysAgo(29, 12, 15),
  });
  pushActivity("LT7400-F512", "expense_added", "Keyboard Replacement", "Keyboard top row replaced after QC rejection.", {
    amount: 650,
    expenseTypeId: expenseTypeByTitle["Keyboard Replacement"]._id,
    createdAt: daysAgo(4, 12, 0),
  });
  pushActivity("LT7400-F512", "status_changed", "Moved to issue queue", "Battery connector under observation before release.", {
    createdAt: daysAgo(1, 18, 10),
  });

  await InventoryActivity.insertMany(activities, { ordered: true });

  return {
    seeded: true,
    message: "Inventory demo data loaded successfully.",
    counts: {
      vendors: vendors.length,
      laptopModels: laptopModels.length,
      parts: parts.length,
      expenseTypes: expenseTypes.length,
      partStock: partStocks.length,
      items: items.length,
      activities: activities.length,
    },
  };
}

