export const USER_ROLES = [
  "buyer",
  "super_admin",
  "sales",
  "manager",
  "marketing",
  "operation",
  "marketing_manager",
  // Legacy compatibility roles
  "admin",
  "customer",
  "reseller",
];
export const USER_STATUS = ["active", "inactive"];
export const PAGE_TYPES = ["home", "static"];
export const PAYMENT_STATUS = ["pending", "paid", "failed", "refunded"];
export const ORDER_STATUS = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
];

export const SEO_FIELDS = {
  metaTitle: { type: String, trim: true, default: "" },
  metaDescription: { type: String, trim: true, default: "" },
  ogTitle: { type: String, trim: true, default: "" },
  ogDescription: { type: String, trim: true, default: "" },
  ogImage: { type: String, trim: true, default: "" },
  canonical: { type: String, trim: true, default: "" },
  index: { type: Boolean, default: true },
};
