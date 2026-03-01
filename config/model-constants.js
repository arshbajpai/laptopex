export const USER_ROLES = ["admin", "customer", "reseller"];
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
  canonical: { type: String, trim: true, default: "" },
  index: { type: Boolean, default: true },
};
