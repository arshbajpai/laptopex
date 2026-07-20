export const ROLE_IDS = {
  buyer: "buyer",
  superAdmin: "super_admin",
  sales: "sales",
  manager: "manager",
  marketing: "marketing",
  operation: "operation",
  // Legacy role id kept for backward compatibility with existing data.
  marketingManager: "marketing_manager",
  // Legacy roles kept for backward compatibility with existing data.
  legacyAdmin: "admin",
  legacyCustomer: "customer",
  reseller: "reseller",
};

export const ROLE_LABELS = {
  [ROLE_IDS.buyer]: "Buyer",
  [ROLE_IDS.superAdmin]: "Super Admin",
  [ROLE_IDS.sales]: "Sales",
  [ROLE_IDS.manager]: "Manager",
  [ROLE_IDS.marketing]: "Marketing",
  [ROLE_IDS.operation]: "Operation",
  [ROLE_IDS.marketingManager]: "Marketing",
  [ROLE_IDS.legacyAdmin]: "Super Admin",
  [ROLE_IDS.legacyCustomer]: "Buyer",
  [ROLE_IDS.reseller]: "Reseller",
};

export const USER_STATUS_VALUES = ["active", "inactive"];

export const ADMIN_PERMISSION_KEYS = [
  "orders_view",
  "orders_edit",
  "users_manage",
  "products_manage",
  "reports_view",
  "marketing_manage",
];

export const ADMIN_ROLE_IDS = [
  ROLE_IDS.superAdmin,
  ROLE_IDS.sales,
  ROLE_IDS.manager,
  ROLE_IDS.marketing,
  ROLE_IDS.operation,
  ROLE_IDS.marketingManager,
  ROLE_IDS.legacyAdmin,
];

export const BUYER_ROLE_IDS = [ROLE_IDS.buyer, ROLE_IDS.legacyCustomer];
export const SUPER_ADMIN_ROLE_IDS = [ROLE_IDS.superAdmin, ROLE_IDS.legacyAdmin];

export const CREATABLE_ADMIN_ROLE_IDS = [
  ROLE_IDS.superAdmin,
  ROLE_IDS.sales,
  ROLE_IDS.manager,
  ROLE_IDS.marketing,
  ROLE_IDS.operation,
];

export const WHATSAPP_DISTRIBUTION_ASSIGNABLE_ROLE_IDS = [
  ROLE_IDS.sales,
];

export const WHATSAPP_DISTRIBUTION_CONFIG_ROLE_IDS = [
  ROLE_IDS.superAdmin,
  ROLE_IDS.manager,
  ROLE_IDS.legacyAdmin,
];

export const FORM_SUBMISSION_DISTRIBUTION_ASSIGNABLE_ROLE_IDS = [
  ROLE_IDS.sales,
];

export const CRM_LEAD_ASSIGNABLE_ROLE_IDS = [ROLE_IDS.sales];

export const SUPPORT_ASSIGNABLE_ROLE_IDS = [
  ROLE_IDS.operation,
  ROLE_IDS.superAdmin,
  ROLE_IDS.legacyAdmin,
];

export const FORM_SUBMISSION_DISTRIBUTION_CONFIG_ROLE_IDS = [
  ROLE_IDS.superAdmin,
  ROLE_IDS.manager,
  ROLE_IDS.legacyAdmin,
];

export const POPUP_SETTINGS_CONFIG_ROLE_IDS = [
  ROLE_IDS.superAdmin,
  ROLE_IDS.manager,
  ROLE_IDS.legacyAdmin,
];

export const FORM_CONFIGURATION_CONFIG_ROLE_IDS = [
  ROLE_IDS.superAdmin,
  ROLE_IDS.manager,
  ROLE_IDS.legacyAdmin,
];

export const VISITOR_CRM_ACCESS_ROLE_IDS = [
  ROLE_IDS.superAdmin,
  ROLE_IDS.sales,
  ROLE_IDS.manager,
  ROLE_IDS.marketing,
  ROLE_IDS.marketingManager,
  ROLE_IDS.legacyAdmin,
];

export const CRM_ACCESS_ROLE_IDS = [...VISITOR_CRM_ACCESS_ROLE_IDS];
export const CRM_ASSIGNMENT_MANAGER_ROLE_IDS = [
  ROLE_IDS.superAdmin,
  ROLE_IDS.manager,
  ROLE_IDS.legacyAdmin,
];

export const SEO_REDIRECT_MANAGER_ROLE_IDS = [
  ROLE_IDS.superAdmin,
  ROLE_IDS.marketing,
  ROLE_IDS.marketingManager,
  ROLE_IDS.legacyAdmin,
];

export const SUPPORT_DESK_ACCESS_ROLE_IDS = [
  ROLE_IDS.superAdmin,
  ROLE_IDS.sales,
  ROLE_IDS.manager,
  ROLE_IDS.marketing,
  ROLE_IDS.operation,
  ROLE_IDS.marketingManager,
  ROLE_IDS.legacyAdmin,
];

export const SUPPORT_DESK_CONFIG_ROLE_IDS = [
  ROLE_IDS.superAdmin,
  ROLE_IDS.manager,
  ROLE_IDS.legacyAdmin,
];

export const CAPTCHA_SETTINGS_CONFIG_ROLE_IDS = [
  ROLE_IDS.superAdmin,
  ROLE_IDS.manager,
  ROLE_IDS.marketing,
  ROLE_IDS.marketingManager,
  ROLE_IDS.legacyAdmin,
];

function normalizeText(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

export function normalizeRoleId(value) {
  return normalizeText(value);
}

export function normalizeUserStatus(value, fallback = "active") {
  const normalized = normalizeText(value);
  if (USER_STATUS_VALUES.includes(normalized)) {
    return normalized;
  }
  return fallback;
}

export function isAdminRole(value) {
  return ADMIN_ROLE_IDS.includes(normalizeRoleId(value));
}

export function isBuyerRole(value) {
  return BUYER_ROLE_IDS.includes(normalizeRoleId(value));
}

export function isSuperAdminRole(value) {
  return SUPER_ADMIN_ROLE_IDS.includes(normalizeRoleId(value));
}

export function canConfigureWhatsAppDistribution(value) {
  return WHATSAPP_DISTRIBUTION_CONFIG_ROLE_IDS.includes(normalizeRoleId(value));
}

export function canConfigureFormSubmissionDistribution(value) {
  return FORM_SUBMISSION_DISTRIBUTION_CONFIG_ROLE_IDS.includes(normalizeRoleId(value));
}

export function canConfigurePopupSettings(value) {
  return POPUP_SETTINGS_CONFIG_ROLE_IDS.includes(normalizeRoleId(value));
}

export function canConfigureFormConfiguration(value) {
  return FORM_CONFIGURATION_CONFIG_ROLE_IDS.includes(normalizeRoleId(value));
}

export function canAccessVisitorCrm(value) {
  return VISITOR_CRM_ACCESS_ROLE_IDS.includes(normalizeRoleId(value));
}

export function canAccessCrm(value) {
  return CRM_ACCESS_ROLE_IDS.includes(normalizeRoleId(value));
}

export function canManageCrmAssignments(value) {
  return CRM_ASSIGNMENT_MANAGER_ROLE_IDS.includes(normalizeRoleId(value));
}

export function canManageSeoRedirects(value) {
  return SEO_REDIRECT_MANAGER_ROLE_IDS.includes(normalizeRoleId(value));
}

export function canAccessSupportDesk(value) {
  return SUPPORT_DESK_ACCESS_ROLE_IDS.includes(normalizeRoleId(value));
}

export function canConfigureSupportDesk(value) {
  return SUPPORT_DESK_CONFIG_ROLE_IDS.includes(normalizeRoleId(value));
}

export function canConfigureCaptchaSettings(value) {
  return CAPTCHA_SETTINGS_CONFIG_ROLE_IDS.includes(normalizeRoleId(value));
}

export function toRoleMetadata(roleValue) {
  const role = normalizeRoleId(roleValue);
  if (!role) {
    return {
      role,
      roleId: "",
      roleName: "",
    };
  }

  if (role === ROLE_IDS.legacyAdmin) {
    return {
      role,
      roleId: ROLE_IDS.superAdmin,
      roleName: ROLE_LABELS[ROLE_IDS.superAdmin],
    };
  }

  if (role === ROLE_IDS.legacyCustomer) {
    return {
      role,
      roleId: ROLE_IDS.buyer,
      roleName: ROLE_LABELS[ROLE_IDS.buyer],
    };
  }

  return {
    role,
    roleId: role,
    roleName: ROLE_LABELS[role] || role,
  };
}

export function getCreatableAdminRoleOptions() {
  return CREATABLE_ADMIN_ROLE_IDS.map((roleId) => ({
    roleId,
    roleName: ROLE_LABELS[roleId] || roleId,
  }));
}

export function getDefaultPermissionsForRole(roleValue) {
  if (isAdminRole(roleValue)) {
    return [...ADMIN_PERMISSION_KEYS];
  }

  return [];
}
