import {
  cloneDefaultFormConfiguration,
  DEFAULT_FORM_CONFIGURATIONS,
  FORM_FIELD_INPUT_TYPES,
  FORM_FIELD_PURPOSES,
  normalizeFormConfigurationKey,
} from "@/config/form-configurations-defaults";

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeBoolean(value, fallback = false) {
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true") {
      return true;
    }
    if (normalized === "false") {
      return false;
    }
  }
  return fallback;
}

function normalizeFieldKey(value) {
  return normalizeText(value)
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

function normalizeFieldPurpose(value, fallback = "custom") {
  const purpose = normalizeText(value).toLowerCase();
  if (!FORM_FIELD_PURPOSES.includes(purpose)) {
    return fallback;
  }
  return purpose;
}

function normalizeInputType(value, fallback = "text") {
  const inputType = normalizeText(value).toLowerCase();
  if (!FORM_FIELD_INPUT_TYPES.includes(inputType)) {
    return fallback;
  }
  return inputType;
}

function normalizeRedirectPath(value) {
  const path = normalizeText(value);
  if (!path) {
    return "";
  }

  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  if (path.startsWith("/")) {
    return path;
  }
  return `/${path.replace(/^\/+/, "")}`;
}

function normalizeTrustPoints(value) {
  const values = Array.isArray(value)
    ? value
    : normalizeText(value)
        .split(/[\n,]+/g)
        .map((item) => item.trim());

  return Array.from(new Set(values.map(normalizeText).filter(Boolean))).slice(0, 10);
}

function normalizeFields(value) {
  const rawFields = Array.isArray(value) ? value : [];
  const fields = [];
  const keySet = new Set();

  for (const rawField of rawFields) {
    const key = normalizeFieldKey(rawField?.key);
    if (!key || keySet.has(key)) {
      continue;
    }

    const purpose = normalizeFieldPurpose(rawField?.purpose);
    fields.push({
      key,
      purpose,
      label: normalizeText(rawField?.label) || key.replace(/_/g, " "),
      placeholder: normalizeText(rawField?.placeholder),
      inputType: normalizeInputType(rawField?.inputType),
      required: normalizeBoolean(rawField?.required, purpose === "name" || purpose === "phone"),
      enabled: normalizeBoolean(rawField?.enabled, true),
    });
    keySet.add(key);
  }

  return fields;
}

export function normalizeFormConfigurationDoc(doc) {
  const defaultConfig = cloneDefaultFormConfiguration(doc?.key);
  const fields = normalizeFields(doc?.fields);
  const mergedFields = fields.length > 0 ? fields : defaultConfig.fields;

  return {
    key: normalizeFormConfigurationKey(doc?.key || defaultConfig.key),
    name: normalizeText(doc?.name) || defaultConfig.name,
    description: normalizeText(doc?.description) || defaultConfig.description,
    source: normalizeText(doc?.source) || defaultConfig.source,
    enabled: normalizeBoolean(doc?.enabled, defaultConfig.enabled),
    redirectPath: normalizeRedirectPath(doc?.redirectPath || defaultConfig.redirectPath),
    submitLabel: normalizeText(doc?.submitLabel) || defaultConfig.submitLabel,
    submittingLabel: normalizeText(doc?.submittingLabel) || defaultConfig.submittingLabel,
    successMessage: normalizeText(doc?.successMessage) || defaultConfig.successMessage,
    content: {
      heading: normalizeText(doc?.content?.heading) || defaultConfig.content.heading,
      description: normalizeText(doc?.content?.description) || defaultConfig.content.description,
      formHeading: normalizeText(doc?.content?.formHeading) || defaultConfig.content.formHeading,
      formDescription:
        normalizeText(doc?.content?.formDescription) || defaultConfig.content.formDescription,
      bottomNote: normalizeText(doc?.content?.bottomNote) || defaultConfig.content.bottomNote,
      trustPoints:
        normalizeTrustPoints(doc?.content?.trustPoints).length > 0
          ? normalizeTrustPoints(doc?.content?.trustPoints)
          : defaultConfig.content.trustPoints,
    },
    fields: mergedFields,
    updatedAt: doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : "",
  };
}

export function ensureValidFormConfiguration(payload) {
  const normalized = normalizeFormConfigurationDoc(payload);
  const enabledFields = normalized.fields.filter((field) => field.enabled !== false);
  if (enabledFields.length === 0) {
    return { error: "At least one enabled field is required." };
  }

  const hasName = enabledFields.some((field) => field.purpose === "name");
  const hasPhone = enabledFields.some((field) => field.purpose === "phone");
  if (!hasName || !hasPhone) {
    return { error: "Every form must have enabled Name and Phone fields." };
  }

  return { value: normalized };
}

export function getDefaultFormConfigurationList() {
  return DEFAULT_FORM_CONFIGURATIONS.map((item) => normalizeFormConfigurationDoc(item));
}
