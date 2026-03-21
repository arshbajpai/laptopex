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

export const INVENTORY_PAYMENT_MODES = [
  "cash",
  "bank",
  "credit",
  "internal",
  "other",
];

export const INVENTORY_PAYMENT_MODE_LABELS = {
  cash: "Cash",
  bank: "Bank",
  credit: "Credit",
  internal: "Internal",
  other: "Other",
};

export const INVENTORY_ACTIVITY_TYPES = [
  "created",
  "updated",
  "expense_added",
  "expense_reverted",
  "part_installed",
  "part_removed",
  "status_changed",
  "bulk_expense",
];

export const INVENTORY_SLOT_FIELDS = [
  { key: "ramSlot1", label: "RAM Slot 1", type: "ram" },
  { key: "ramSlot2", label: "RAM Slot 2", type: "ram" },
  { key: "storageSlot1", label: "Storage Slot 1", type: "storage" },
  { key: "storageSlot2", label: "Storage Slot 2", type: "storage" },
  { key: "batterySlot1", label: "Battery Slot 1", type: "battery" },
  { key: "batterySlot2", label: "Battery Slot 2", type: "battery" },
];

export const INVENTORY_SLOT_LABELS = INVENTORY_SLOT_FIELDS.reduce((accumulator, slot) => {
  accumulator[slot.key] = slot.label;
  return accumulator;
}, {});

