import CrmConfig from "@/models/CrmConfig";

export const LOCKED_CRM_STATUS_KEY = "sales_qualified";

export const DEFAULT_CRM_STATUSES = [
  { key: "new", label: "New Lead", isActive: true, isDefault: true, sortOrder: 0 },
  { key: "contacted", label: "Contacted", isActive: true, isDefault: false, sortOrder: 10 },
  { key: "interested", label: "Interested", isActive: true, isDefault: false, sortOrder: 20 },
  { key: "follow_up", label: "Follow Up", isActive: true, isDefault: false, sortOrder: 30 },
  { key: "negotiation", label: "Negotiation", isActive: true, isDefault: false, sortOrder: 40 },
  { key: LOCKED_CRM_STATUS_KEY, label: "Sales Qualified", isActive: true, isDefault: false, sortOrder: 50 },
  { key: "converted", label: "Converted", isActive: true, isDefault: false, sortOrder: 60 },
  { key: "not_interested", label: "Not Interested", isActive: true, isDefault: false, sortOrder: 70 },
  { key: "lost", label: "Lost", isActive: true, isDefault: false, sortOrder: 80 },
];

export const DEFAULT_CRM_QUALITIES = [
  { key: "hot", label: "Hot", isActive: true, isDefault: false, sortOrder: 0 },
  { key: "warm", label: "Warm", isActive: true, isDefault: true, sortOrder: 10 },
  { key: "cold", label: "Cold", isActive: true, isDefault: false, sortOrder: 20 },
  { key: "spam", label: "Spam", isActive: true, isDefault: false, sortOrder: 30 },
];

export const DEFAULT_CRM_BUDGETS = [
  {
    key: "budget_not_specified",
    label: "Budget Not Specified",
    isActive: true,
    isDefault: true,
    sortOrder: 0,
  },
  { key: "below_5k", label: "Below 5K", isActive: true, isDefault: false, sortOrder: 10 },
  { key: "5k_to_10k", label: "5K to 10K", isActive: true, isDefault: false, sortOrder: 20 },
  { key: "10k_to_15k", label: "10K to 15K", isActive: true, isDefault: false, sortOrder: 30 },
  { key: "15k_to_20k", label: "15K to 20K", isActive: true, isDefault: false, sortOrder: 40 },
  { key: "20k_to_25k", label: "20K to 25K", isActive: true, isDefault: false, sortOrder: 50 },
  { key: "25k_to_30k", label: "25K to 30K", isActive: true, isDefault: false, sortOrder: 60 },
  { key: "30k_to_35k", label: "30K to 35K", isActive: true, isDefault: false, sortOrder: 70 },
  { key: "35k_to_40k", label: "35K to 40K", isActive: true, isDefault: false, sortOrder: 80 },
  { key: "above_40k", label: "Above 40K", isActive: true, isDefault: false, sortOrder: 90 },
];

export const DEFAULT_CRM_CLIENT_TYPES = [
  { key: "not_specified", label: "Not Specified", isActive: true, isDefault: true, sortOrder: 0 },
  { key: "individual", label: "Individual", isActive: true, isDefault: false, sortOrder: 10 },
  { key: "corporate", label: "Corporate", isActive: true, isDefault: false, sortOrder: 20 },
  { key: "reseller", label: "Reseller", isActive: true, isDefault: false, sortOrder: 30 },
];

export const DEFAULT_CRM_SHORT_NOTE_OPTIONS = [
  { key: "low_budget", label: "Low budget", isActive: true, isDefault: false, sortOrder: 0 },
  {
    key: "want_to_sell_his_laptop",
    label: "Want to sell his laptop",
    isActive: true,
    isDefault: false,
    sortOrder: 10,
  },
  { key: "want_mac_m1_m2", label: "Want Mac M1 m2", isActive: true, isDefault: false, sortOrder: 20 },
];

export const DEFAULT_CRM_LOST_REASON_OPTIONS = [
  { key: "low_budget", label: "Low budget", isActive: true, isDefault: false, sortOrder: 0 },
  {
    key: "purchased_elsewhere",
    label: "Purchased elsewhere",
    isActive: true,
    isDefault: false,
    sortOrder: 10,
  },
  { key: "not_interested", label: "Not interested", isActive: true, isDefault: false, sortOrder: 20 },
];

function normalizeText(value) {
  return String(value || "").trim();
}

export function normalizeCrmOptionKey(value) {
  const key = normalizeText(value).toLowerCase().replace(/\s+/g, "_");
  if (!key) {
    return "";
  }
  if (!/^[a-z0-9_]{2,80}$/.test(key)) {
    return "";
  }
  return key;
}

function normalizeLabel(value, fallback = "") {
  const label = normalizeText(value);
  return label || fallback;
}

function normalizeOptionList(rawOptions, fallbackOptions, { requireDefault = true } = {}) {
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

  if (requireDefault) {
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

function ensureMandatoryLeadStatusOption(list) {
  const options = Array.isArray(list) ? [...list] : [];
  const lockedIndex = options.findIndex((item) => item?.key === LOCKED_CRM_STATUS_KEY);

  if (lockedIndex >= 0) {
    options[lockedIndex] = {
      ...options[lockedIndex],
      key: LOCKED_CRM_STATUS_KEY,
      label: normalizeLabel(options[lockedIndex]?.label, "Sales Qualified"),
      isActive: true,
    };
    return options;
  }

  const lastSortOrder = options.reduce((max, item) => {
    const sortOrder = Number(item?.sortOrder);
    return Number.isFinite(sortOrder) ? Math.max(max, sortOrder) : max;
  }, 0);

  options.push({
    key: LOCKED_CRM_STATUS_KEY,
    label: "Sales Qualified",
    isActive: true,
    isDefault: false,
    sortOrder: lastSortOrder + 10,
  });
  return options;
}

export function normalizeCrmConfigPayload(payload = {}) {
  const leadStatuses = ensureMandatoryLeadStatusOption(
    normalizeOptionList(payload?.leadStatuses, DEFAULT_CRM_STATUSES),
  );
  const leadQualities = normalizeOptionList(payload?.leadQualities, DEFAULT_CRM_QUALITIES);
  const leadBudgets = normalizeOptionList(payload?.leadBudgets, DEFAULT_CRM_BUDGETS);
  const clientTypes = normalizeOptionList(payload?.clientTypes, DEFAULT_CRM_CLIENT_TYPES);
  const shortNoteOptions = normalizeOptionList(
    payload?.shortNoteOptions,
    DEFAULT_CRM_SHORT_NOTE_OPTIONS,
    { requireDefault: false },
  );
  const lostReasonOptions = normalizeOptionList(
    payload?.lostReasonOptions,
    DEFAULT_CRM_LOST_REASON_OPTIONS,
    { requireDefault: false },
  );

  return {
    leadStatuses,
    leadQualities,
    leadBudgets,
    clientTypes,
    shortNoteOptions,
    lostReasonOptions,
    defaults: {
      status: getDefaultKey(leadStatuses, "new"),
      quality: getDefaultKey(leadQualities, "warm"),
      budget: getDefaultKey(leadBudgets, "budget_not_specified"),
      clientType: getDefaultKey(clientTypes, "not_specified"),
    },
  };
}

function toConfigResponse(doc) {
  const normalized = normalizeCrmConfigPayload(doc || {});
  return {
    leadStatuses: normalized.leadStatuses,
    leadQualities: normalized.leadQualities,
    leadBudgets: normalized.leadBudgets,
    clientTypes: normalized.clientTypes,
    shortNoteOptions: normalized.shortNoteOptions,
    lostReasonOptions: normalized.lostReasonOptions,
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
        leadBudgets: DEFAULT_CRM_BUDGETS,
        clientTypes: DEFAULT_CRM_CLIENT_TYPES,
        shortNoteOptions: DEFAULT_CRM_SHORT_NOTE_OPTIONS,
        lostReasonOptions: DEFAULT_CRM_LOST_REASON_OPTIONS,
      },
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
  ).lean();

  return toConfigResponse(base || {});
}

export async function saveCrmConfig({
  leadStatuses,
  leadQualities,
  leadBudgets,
  clientTypes,
  shortNoteOptions,
  lostReasonOptions,
  updatedByUserId = null,
} = {}) {
  const current = await getCrmConfig();
  const normalized = normalizeCrmConfigPayload({
    leadStatuses: leadStatuses ?? current?.leadStatuses,
    leadQualities: leadQualities ?? current?.leadQualities,
    leadBudgets: leadBudgets ?? current?.leadBudgets,
    clientTypes: clientTypes ?? current?.clientTypes,
    shortNoteOptions: shortNoteOptions ?? current?.shortNoteOptions,
    lostReasonOptions: lostReasonOptions ?? current?.lostReasonOptions,
  });

  const updated = await CrmConfig.findOneAndUpdate(
    {},
    {
      $set: {
        leadStatuses: normalized.leadStatuses,
        leadQualities: normalized.leadQualities,
        leadBudgets: normalized.leadBudgets,
        clientTypes: normalized.clientTypes,
        shortNoteOptions: normalized.shortNoteOptions,
        lostReasonOptions: normalized.lostReasonOptions,
        updatedByUserId: updatedByUserId || null,
      },
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
  ).lean();

  return toConfigResponse(updated || {});
}

function hasActiveOption(list, key) {
  return (Array.isArray(list) ? list : []).some((item) => item.isActive && item.key === key);
}

export function isAllowedStatus(statusKey, config) {
  const key = normalizeCrmOptionKey(statusKey);
  if (!key) {
    return false;
  }
  return hasActiveOption(config?.leadStatuses, key);
}

export function isAllowedQuality(qualityKey, config) {
  const key = normalizeCrmOptionKey(qualityKey);
  if (!key) {
    return false;
  }
  return hasActiveOption(config?.leadQualities, key);
}

export function isAllowedBudget(budgetKey, config) {
  const key = normalizeCrmOptionKey(budgetKey);
  if (!key) {
    return false;
  }
  return hasActiveOption(config?.leadBudgets, key);
}

export function isAllowedClientType(clientTypeKey, config) {
  const key = normalizeCrmOptionKey(clientTypeKey);
  if (!key) {
    return false;
  }
  return hasActiveOption(config?.clientTypes, key);
}

/**
 * The placeholder that means "nobody has answered this question yet". It is a
 * valid stored value, but never a valid answer for a conversion-bearing action.
 */
export const UNSPECIFIED_CLIENT_TYPE_KEY = "not_specified";

export const CLIENT_TYPE_REQUIRED_MESSAGE =
  "Select a client type (Individual, Corporate or Reseller) before marking this lead as Potential or Sales Qualified.";

/**
 * clientType decides whether a conversion is worth Rs 2,000/5,000 or Rs
 * 500/1,000, so an unanswered client type silently reports every corporate
 * lead as an ordinary one. 224 of 562 leads (40%) were sitting on the
 * placeholder when this gate was added.
 */
export function isUsableClientType(value) {
  const key = normalizeCrmOptionKey(value);
  return Boolean(key) && key !== UNSPECIFIED_CLIENT_TYPE_KEY;
}

/**
 * Website orders auto-qualify server-side, inside the order webhook, with no
 * agent in the request to answer a dialog. Blocking those would trade a
 * tracked conversion for an untracked one, so they are exempt and report at
 * the standard (non-corporate) value.
 */
export function requiresClientTypeForConversion(lead) {
  return normalizeText(lead?.source).toLowerCase() !== "order";
}

export function isAllowedLostReason(lostReasonKey, config) {
  const key = normalizeCrmOptionKey(lostReasonKey);
  if (!key) {
    return false;
  }
  return hasActiveOption(config?.lostReasonOptions, key);
}
