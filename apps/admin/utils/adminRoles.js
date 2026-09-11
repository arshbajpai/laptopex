import { CREATABLE_ADMIN_ROLE_IDS, ROLE_IDS, ROLE_LABELS, normalizeRoleId } from "@/config/user-access";
import AdminRole from "@/models/AdminRole";

let defaultsEnsured = false;

export const ADMIN_PERMISSION_CATALOG = [
  {
    section: "Dashboard",
    items: [{ key: "dashboard.overview", label: "Overview" }],
  },
  {
    section: "Catalogue",
    items: [
      { key: "catalogue.products", label: "All Products" },
      { key: "catalogue.product_datasets", label: "Product Data Set" },
      { key: "catalogue.categories", label: "Category" },
      { key: "catalogue.attributes", label: "Attribute" },
      { key: "catalogue.attribute_sets", label: "Attribute Set" },
    ],
  },
  {
    section: "CMS",
    items: [
      { key: "cms.city", label: "City" },
      { key: "cms.pages", label: "Pages" },
      { key: "cms.city_pages", label: "City Pages" },
      { key: "cms.common_sections", label: "Common Sections" },
      { key: "cms.header", label: "Header" },
      { key: "cms.footer", label: "Footer" },
    ],
  },
  {
    section: "Modules",
    items: [
      { key: "module.happy_customers", label: "#HappyCustomers" },
      { key: "module.google_reviews", label: "Google Reviews" },
      { key: "module.checkout_payments", label: "Checkout & Payments" },
      { key: "module.smtp_settings", label: "SMTP Settings" },
      { key: "module.captcha_settings", label: "Captcha Setting" },
      { key: "module.media_library", label: "Media Library" },
    ],
  },
  {
    section: "Inventory",
    items: [
      { key: "inventory.dashboard", label: "Dashboard" },
      { key: "inventory.items", label: "Laptops Inventory" },
      { key: "inventory.procurements", label: "Order Create" },
      { key: "inventory.part_stock", label: "Parts Stock" },
      { key: "inventory.masters", label: "Masters" },
    ],
  },
  {
    section: "Blog Management",
    items: [
      { key: "blog.blogs", label: "Blogs" },
      { key: "blog.comments", label: "Blog Comments" },
    ],
  },
  {
    section: "Lead Configuration",
    items: [
      { key: "lead.whatsapp_distribution", label: "WhatsApp Leads Distribution" },
      { key: "lead.form_submission_distribution", label: "Form Submission Distribution" },
      { key: "lead.form_settings", label: "Form Settings" },
      { key: "lead.popup_settings", label: "Popup Settings" },
    ],
  },
  {
    section: "Support",
    items: [
      { key: "support.tickets", label: "Support Tickets" },
      { key: "support.settings", label: "Support Settings" },
    ],
  },
  {
    section: "Commerce",
    items: [
      { key: "commerce.orders", label: "Web Orders" },
      { key: "commerce.reviews", label: "Reviews" },
    ],
  },
  {
    section: "SEO Management",
    items: [
      { key: "seo.settings", label: "SEO Settings" },
      { key: "seo.redirects", label: "Redirect Manager" },
      { key: "seo.not_found_logs", label: "404 Errors" },
    ],
  },
  {
    section: "CRM",
    items: [
      { key: "crm.dashboard", label: "Dashboard" },
      { key: "crm.all_leads", label: "All Leads" },
      { key: "crm.form_leads", label: "Form Leads" },
      { key: "crm.whatsapp_leads", label: "WhatsApp Leads" },
      { key: "crm.orders", label: "Orders" },
      { key: "crm.follow_ups", label: "Follow Ups" },
      { key: "crm.sales_pipeline", label: "Sales Pipeline" },
      { key: "crm.reports", label: "Reports" },
      { key: "crm.google_conversions", label: "Google Conversions" },
      { key: "crm.visitor_analytics", label: "Visitor Attribution + CRM Analytics" },
      { key: "crm.tracking_ip_exclusions", label: "Tracking IP Exclusions" },
      { key: "crm.settings", label: "CRM Settings" },
    ],
  },
  {
    section: "Admin",
    items: [
      { key: "admin.users", label: "User Management" },
      { key: "admin.roles", label: "Role Management" },
      { key: "admin.profile", label: "My Profile" },
    ],
  },
];

const PERMISSION_KEY_SET = new Set(
  ADMIN_PERMISSION_CATALOG.flatMap((group) => group.items.map((item) => item.key)),
);

function normalizeText(value) {
  return String(value || "").trim();
}

export function normalizeRoleKey(value) {
  return normalizeText(value)
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function buildFullPermissionMatrix() {
  return Array.from(PERMISSION_KEY_SET).map((key) => ({
    key,
    canView: true,
    canEdit: true,
  }));
}

export function normalizePermissionMatrix(input) {
  const sourceRows = Array.isArray(input) ? input : [];
  const map = new Map();

  sourceRows.forEach((row) => {
    const key = normalizeText(row?.key);
    if (!PERMISSION_KEY_SET.has(key)) {
      return;
    }
    const canEdit = Boolean(row?.canEdit);
    map.set(key, {
      key,
      canView: Boolean(row?.canView) || canEdit,
      canEdit,
    });
  });

  return Array.from(PERMISSION_KEY_SET).map((key) => {
    const row = map.get(key);
    return {
      key,
      canView: Boolean(row?.canView),
      canEdit: Boolean(row?.canEdit),
    };
  });
}

export function flattenPermissionTokens(permissionMatrix) {
  return normalizePermissionMatrix(permissionMatrix).flatMap((row) => {
    if (!row.canView) {
      return [];
    }
    const tokens = [`${row.key}:view`];
    if (row.canEdit) {
      tokens.push(`${row.key}:edit`);
    }
    return tokens;
  });
}

function toRoleDocPayload(doc) {
  return {
    id: doc?._id?.toString() || "",
    key: normalizeText(doc?.key),
    name: normalizeText(doc?.name),
    description: normalizeText(doc?.description),
    baseRole: normalizeRoleId(doc?.baseRole) || ROLE_IDS.sales,
    isSystem: Boolean(doc?.isSystem),
    isActive: doc?.isActive !== false,
    permissions: normalizePermissionMatrix(doc?.permissions || []),
    createdAt: doc?.createdAt ? new Date(doc.createdAt).toISOString() : "",
    updatedAt: doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : "",
  };
}

function buildDefaultRoleDocuments() {
  const defaults = [
    { key: "super_admin", name: "Super Admin", baseRole: ROLE_IDS.superAdmin, isSystem: true },
    { key: "sales", name: "Sales", baseRole: ROLE_IDS.sales, isSystem: true },
    { key: "manager", name: "Manager", baseRole: ROLE_IDS.manager, isSystem: true },
    {
      key: "marketing_manager",
      name: "Marketing",
      baseRole: ROLE_IDS.marketing,
      isSystem: true,
    },
    {
      key: "operation",
      name: "Operation",
      baseRole: ROLE_IDS.operation,
      isSystem: true,
    },
  ];

  return defaults.map((item) => ({
    ...item,
    permissions: buildFullPermissionMatrix(),
    isActive: true,
    description: "",
  }));
}

export async function ensureDefaultAdminRoles() {
  if (defaultsEnsured) {
    return;
  }

  const defaults = buildDefaultRoleDocuments();
  if (defaults.length > 0) {
    await Promise.all(
      defaults.map((roleDoc) =>
        AdminRole.updateOne({ key: roleDoc.key }, { $setOnInsert: roleDoc }, { upsert: true }),
      ),
    );
  }

  defaultsEnsured = true;
}

export async function listAdminRoles() {
  await ensureDefaultAdminRoles();
  const rows = await AdminRole.find({}).sort({ isSystem: -1, name: 1 }).lean();
  return rows.map(toRoleDocPayload);
}

export async function listActiveAdminRoleOptions() {
  await ensureDefaultAdminRoles();
  const rows = await AdminRole.find({ isActive: true })
    .sort({ isSystem: -1, name: 1 })
    .select("_id key name baseRole")
    .lean();

  return rows.map((row) => ({
    id: row?._id?.toString() || "",
    roleId: normalizeText(row?.key),
    roleName: normalizeText(row?.name),
    baseRole: normalizeRoleId(row?.baseRole) || ROLE_IDS.sales,
  }));
}

export async function findAdminRoleByKey(key) {
  await ensureDefaultAdminRoles();
  const normalizedKey = normalizeRoleKey(key);
  if (!normalizedKey) {
    return null;
  }
  const doc = await AdminRole.findOne({ key: normalizedKey, isActive: true }).lean();
  return doc ? toRoleDocPayload(doc) : null;
}

export function getBaseRoleOptions() {
  return CREATABLE_ADMIN_ROLE_IDS.map((roleId) => ({
    roleId,
    roleName: ROLE_LABELS[roleId] || roleId,
  }));
}

export function canUserViewPermission(userPermissions, permissionKey) {
  const normalized = normalizeText(permissionKey);
  if (!normalized) {
    return true;
  }
  const tokens = Array.isArray(userPermissions) ? userPermissions : [];
  return tokens.includes(`${normalized}:view`) || tokens.includes(`${normalized}:edit`);
}
