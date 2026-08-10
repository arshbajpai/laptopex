import CrmConfig from "@/models/CrmConfig";

export const DEFAULT_CRM_STATUSES = [
  { key: "new", label: "New Lead", isActive: true, isDefault: true, sortOrder: 0 },
  { key: "contacted", label: "Contacted", isActive: true, isDefault: false, sortOrder: 10 },
  { key: "interested", label: "Interested", isActive: true, isDefault: false, sortOrder: 20 },
  { key: "follow_up", label: "Follow Up", isActive: true, isDefault: false, sortOrder: 30 },
  { key: "negotiation", label: "Negotiation", isActive: true, isDefault: false, sortOrder: 40 },
  { key: "converted", label: "Converted", isActive: true, isDefault: false, sortOrder: 50 },
  { key: "not_interested", label: "Not Interested", isActive: true, isDefault: false, sortOrder: 60 },
  { key: "lost", label: "Lost", isActive: true, isDefault: false, sortOrder: 70 },
];

export const DEFAULT_CRM_QUALITIES = [
  { key: "hot", label: "Hot", isActive: true, isDefault: false, sortOrder: 0 },
  { key: "warm", label: "Warm", isActive: true, isDefault: true, sortOrder: 10 },
  { key: "cold", label: "Cold", isActive: true, isDefault: false, sortOrder: 20 },
  { key: "spam", label: "Spam", isActive: true, isDefault: false, sortOrder: 30 },
];

function normalizeText(value) {
  return String(value || "").trim();
}

/**
 * This copy of crmConfig is a reduced, older fork of the admin one and had no
 * concept of client types. The conversion pipeline shared by both apps needs
 * them, so the client-type surface is mirrored here.
 *
 * The rest of the divergence (budgets, short notes, lost reasons, the locked
 * sales_qualified status) is untouched and still tracked in
 * reports/FOLLOW-UP-shared-attribution-module.md.
 */
export const DEFAULT_CRM_CLIENT_TYPES = [
  { key: "not_specified", label: "Not Specified", isActive: true, isDefault: true, sortOrder: 0 },
  { key: "individual", label: "Individual", isActive: true, isDefault: false, sortOrder: 10 },
  { key: "corporate", label: "Corporate", isActive: true, isDefault: false, sortOrder: 20 },
  { key: "reseller", label: "Reseller", isActive: true, isDefault: false, sortOrder: 30 },
];

export function normalizeCrmOptionKey(value) {
  const key = normalizeText(value).toLowerCase().replace(/\s+/g, "_");
  if (!key) {
    return "";
  }
  if (!/^[a-z0-9_]{2,40}$/.test(key)) {
    return "";
  }
  return key;
}

function normalizeLabel(value, fallback = "") {
  const label = normalizeText(value);
  return label || fallback;
}

function normalizeOptionList(rawOptions, fallbackOptions) {
  const list = Array.isArray(rawOptions) ? rawOptions : [];
  const fallback = Array.isArray(fallbackOptions) ? fallbackOptions : [];

  const output = [];
  const seen = new Set();

  list.forEach((item, index) => {
    const key = normalizeCrmOptionKey(item?.key);
    const label = normalizeLabel(item?.label, key);
    if (!key || !label || seen.has(key)) {
      return;
    }

    seen.add(key);
    output.push({
      key,
      label,
      isActive: item?.isActive !== false,
      isDefault: Boolean(item?.isDefault),
      sortOrder: Number.isFinite(Number(item?.sortOrder)) ? Number(item.sortOrder) : index,
    });
  });

  if (output.length === 0) {
    return fallback.map((item) => ({ ...item }));
  }

  output.sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label));

  const activeOptions = output.filter((item) => item.isActive !== false);
  if (activeOptions.length === 0) {
    output[0].isActive = true;
  }

  let defaultFound = false;
  output.forEach((item) => {
    if (item.isActive && item.isDefault && !defaultFound) {
      defaultFound = true;
      return;
    }
    item.isDefault = false;
  });

  if (!defaultFound) {
    const firstActive = output.find((item) => item.isActive);
    if (firstActive) {
      firstActive.isDefault = true;
    }
  }

  return output;
}

function getDefaultKey(list, fallbackKey) {
  const defaultItem = list.find((item) => item.isActive && item.isDefault);
  if (defaultItem?.key) {
    return defaultItem.key;
  }

  const firstActive = list.find((item) => item.isActive);
  if (firstActive?.key) {
    return firstActive.key;
  }

  return fallbackKey;
}

export function normalizeCrmConfigPayload(payload = {}) {
  const leadStatuses = normalizeOptionList(payload?.leadStatuses, DEFAULT_CRM_STATUSES);
  const leadQualities = normalizeOptionList(payload?.leadQualities, DEFAULT_CRM_QUALITIES);
  const clientTypes = normalizeOptionList(payload?.clientTypes, DEFAULT_CRM_CLIENT_TYPES);

  return {
    leadStatuses,
    leadQualities,
    clientTypes,
    defaults: {
      status: getDefaultKey(leadStatuses, "new"),
      quality: getDefaultKey(leadQualities, "warm"),
      clientType: getDefaultKey(clientTypes, "not_specified"),
    },
  };
}

function toConfigResponse(doc) {
  const normalized = normalizeCrmConfigPayload(doc || {});
  return {
    leadStatuses: normalized.leadStatuses,
    leadQualities: normalized.leadQualities,
    clientTypes: normalized.clientTypes,
    defaults: normalized.defaults,
    updatedAt: doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : "",
  };
}

export async function getCrmConfig() {
  const base = await CrmConfig.findOneAndUpdate(
    {},
    {
      $setOnInsert: {
        leadStatuses: DEFAULT_CRM_STATUSES,
        leadQualities: DEFAULT_CRM_QUALITIES,
      },
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
  ).lean();

  return toConfigResponse(base || {});
}

export async function saveCrmConfig({ leadStatuses = [], leadQualities = [], updatedByUserId = null } = {}) {
  const normalized = normalizeCrmConfigPayload({ leadStatuses, leadQualities });

  const updated = await CrmConfig.findOneAndUpdate(
    {},
    {
      $set: {
        leadStatuses: normalized.leadStatuses,
        leadQualities: normalized.leadQualities,
        updatedByUserId: updatedByUserId || null,
      },
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
  ).lean();

  return toConfigResponse(updated || {});
}

export const UNSPECIFIED_CLIENT_TYPE_KEY = "not_specified";

export const CLIENT_TYPE_REQUIRED_MESSAGE =
  "Select a client type (Individual, Corporate or Reseller) before marking this lead as Potential or Sales Qualified.";

export function isAllowedClientType(clientTypeKey, config) {
  const key = normalizeCrmOptionKey(clientTypeKey);
  if (!key) {
    return false;
  }
  return (Array.isArray(config?.clientTypes) ? config.clientTypes : []).some(
    (item) => item.isActive && item.key === key,
  );
}

/**
 * clientType decides whether a conversion reports Rs 2,000/5,000 or Rs
 * 500/1,000, so the placeholder is never a valid answer for an action that
 * fires one.
 */
export function isUsableClientType(value) {
  const key = normalizeCrmOptionKey(value);
  return Boolean(key) && key !== UNSPECIFIED_CLIENT_TYPE_KEY;
}

/**
 * Website orders auto-qualify server-side with no agent in the request to
 * answer a prompt, so they are exempt and report at the standard value.
 */
export function requiresClientTypeForConversion(lead) {
  return String(lead?.source || "").trim().toLowerCase() !== "order";
}

export function isAllowedStatus(statusKey, config) {
  const key = normalizeCrmOptionKey(statusKey);
  if (!key) {
    return false;
  }
  return (Array.isArray(config?.leadStatuses) ? config.leadStatuses : []).some(
    (item) => item.isActive && item.key === key,
  );
}

export function isAllowedQuality(qualityKey, config) {
  const key = normalizeCrmOptionKey(qualityKey);
  if (!key) {
    return false;
  }
  return (Array.isArray(config?.leadQualities) ? config.leadQualities : []).some(
    (item) => item.isActive && item.key === key,
  );
}
