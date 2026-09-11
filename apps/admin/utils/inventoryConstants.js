export const INVENTORY_ITEM_STATUSES = [
  "intake",
  "refurbishing",
  "ready",
  "reserved",
  "sold",
  "issue",
];

export const INVENTORY_STATUS_LABELS = {
  intake: "New Intake",
  refurbishing: "Refurbishing",
  ready: "Ready for Sale",
  reserved: "Reserved",
  sold: "Sold",
  issue: "Issue",
};

export const INVENTORY_PART_TYPES = [
  "ram",
  "storage",
  "battery",
  "charger",
  "bag",
  "mouse",
  "adapter",
  "display",
  "keyboard",
  "other",
];

export const INVENTORY_PART_TYPE_LABELS = {
  ram: "RAM",
  storage: "Storage",
  battery: "Battery",
  charger: "Charger",
  bag: "Bag",
  mouse: "Mouse",
  adapter: "Adapter",
  display: "Display",
  keyboard: "Keyboard",
  other: "Other",
};

export const INVENTORY_ACTIVITY_TYPES = [
  "created",
  "updated",
  "expense_added",
  "expense_reverted",
  "part_installed",
  "part_removed",
  "slot_configured",
  "status_changed",
  "bulk_expense",
  "qc_recorded",
  "assigned",
  "unassigned",
  "note_added",
];

/** Outcome recorded against a single quality checkpoint. */
export const INVENTORY_QC_RESULTS = ["pending", "pass", "fail", "na"];

export const INVENTORY_QC_RESULT_LABELS = {
  pending: "Not checked",
  pass: "Pass",
  fail: "Fail",
  na: "N/A",
};

/** Roll-up of a unit's quality testing, derived from its checkpoint results. */
export const INVENTORY_QC_STATUSES = ["pending", "in_progress", "passed", "failed"];

export const INVENTORY_QC_STATUS_LABELS = {
  pending: "QC not started",
  in_progress: "QC in progress",
  passed: "QC passed",
  failed: "QC failed",
};

/** Suggested groupings for quality checkpoints; the master accepts any section name. */
export const INVENTORY_QC_SECTIONS = [
  "Physical & Body",
  "Display",
  "Keyboard & Trackpad",
  "Power & Battery",
  "Performance",
  "Ports & Connectivity",
];

/**
 * A unit can only be marked ready for sale once its mandatory quality checks are done,
 * so this is the one status the QC gate guards.
 */
export const INVENTORY_QC_GATED_STATUS = "ready";

/**
 * Statuses a unit can be created with. Everything past this point is earned: a machine
 * reaches Ready for Sale through quality testing, and Reserved/Sold through a buyer.
 */
export const INVENTORY_INTAKE_STATUSES = ["intake", "refurbishing", "issue"];

export const INVENTORY_CUSTOMER_TYPES = ["individual", "corporate"];

export const INVENTORY_CUSTOMER_TYPE_LABELS = {
  individual: "Individual",
  corporate: "Corporate",
};

export const INVENTORY_DISCOUNT_TYPES = ["amount", "percent"];

/** GST charged to the customer when a procurement is raised with GST. */
export const INVENTORY_SALES_GST_PERCENT = 18;

/**
 * Statuses whose units count as quotable stock. Sold units are excluded; everything
 * else is fair game, since the sales team quotes against what the warehouse holds.
 */
export const INVENTORY_SELLABLE_STATUSES = ["ready", "refurbishing", "intake", "reserved", "issue"];

/** Loaded in one click while the warranty master is still empty. */
export const INVENTORY_DEFAULT_WARRANTY_PLANS = [
  {
    title: "1 Year Warranty",
    description:
      "6 Month Part warranty + 6 Month doorstep service. 6-month warranty on battery & charger.",
    months: 12,
  },
  {
    title: "3 Year Warranty",
    description:
      "1 Year Part warranty + 2 Year doorstep service. 6-month warranty on battery & charger.",
    months: 36,
  },
];

/** Where a unit physically sits. "Transit" covers stock moving between locations. */
export const INVENTORY_LOCATION_TYPES = ["warehouse", "store", "transit", "other"];

export const INVENTORY_LOCATION_TYPE_LABELS = {
  warehouse: "Warehouse",
  store: "Store",
  transit: "In Transit",
  other: "Other",
};

/** Loaded in one click while the location master is still empty. */
export const INVENTORY_DEFAULT_LOCATIONS = [
  { name: "Noida Warehouse", type: "warehouse", city: "Noida" },
  { name: "Noida Store", type: "store", city: "Noida" },
  { name: "Gurgaon Store", type: "store", city: "Gurgaon" },
  { name: "Bangalore Store", type: "store", city: "Bangalore" },
  { name: "On Transit", type: "transit", city: "" },
];

/**
 * A component sitting in a slot either arrived with the laptop purchase (its cost is
 * already inside `buyingPrice`) or was installed later from our own parts stock
 * (its cost is added on top of `buyingPrice`).
 */
export const INVENTORY_COMPONENT_SOURCES = ["purchase", "stock"];

export const INVENTORY_COMPONENT_SOURCE_LABELS = {
  purchase: "Came with purchase",
  stock: "Installed from stock",
};

/**
 * Slot layout for a laptop unit. RAM and storage each expose two physical slots;
 * a unit may have fewer (or a soldered/onboard chip), which is captured per unit
 * through the slot's `available` / `soldered` flags. Battery is modelled as the
 * built-in bay plus the removable/external bay, because a unit can have either,
 * both, or neither.
 */
export const INVENTORY_SLOT_FIELDS = [
  { key: "ramSlot1", label: "RAM Slot 1", shortLabel: "RAM 1", type: "ram", group: "ram" },
  { key: "ramSlot2", label: "RAM Slot 2", shortLabel: "RAM 2", type: "ram", group: "ram" },
  { key: "storageSlot1", label: "Storage Slot 1", shortLabel: "Storage 1", type: "storage", group: "storage" },
  { key: "storageSlot2", label: "Storage Slot 2", shortLabel: "Storage 2", type: "storage", group: "storage" },
  {
    key: "batteryInternal",
    label: "Internal Battery",
    shortLabel: "Battery (Internal)",
    type: "battery",
    group: "battery",
  },
  {
    key: "batteryExternal",
    label: "External Battery",
    shortLabel: "Battery (External)",
    type: "battery",
    group: "battery",
  },
];

export const INVENTORY_SLOT_KEYS = INVENTORY_SLOT_FIELDS.map((slot) => slot.key);

export const INVENTORY_SLOT_LABELS = INVENTORY_SLOT_FIELDS.reduce((accumulator, slot) => {
  accumulator[slot.key] = slot.label;
  return accumulator;
}, {});

export const INVENTORY_SLOT_GROUPS = [
  { key: "ram", label: "RAM", type: "ram", slotKeys: ["ramSlot1", "ramSlot2"] },
  { key: "storage", label: "Storage", type: "storage", slotKeys: ["storageSlot1", "storageSlot2"] },
  { key: "battery", label: "Battery", type: "battery", slotKeys: ["batteryInternal", "batteryExternal"] },
];

/** Part types that are fitted into a laptop slot rather than sold as a loose accessory. */
export const INVENTORY_SLOT_PART_TYPES = ["ram", "storage", "battery"];

/**
 * Cost ledger entries attached to a unit. `expense` adds to the unit cost (repair,
 * paint, courier); `recovery` subtracts, because a component that came with the
 * purchase was pulled out and its value moved into parts stock.
 */
export const INVENTORY_COST_ENTRY_KINDS = ["expense", "recovery"];

export const INVENTORY_COST_ENTRY_KIND_LABELS = {
  expense: "Expense",
  recovery: "Part Recovery",
};
