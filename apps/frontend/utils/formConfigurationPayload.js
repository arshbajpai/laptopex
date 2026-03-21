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
    .slice(0, 60);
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

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function normalizeEmailList(value) {
  const items = Array.isArray(value)
    ? value
    : String(value || "")
        .split(/[\n,;]+/g)
        .map((item) => item.trim());

  return Array.from(
    new Set(
      items
        .map((item) => normalizeText(item).toLowerCase())
        .filter((item) => item && isValidEmail(item)),
    ),
  ).slice(0, 20);
}

function normalizeHtml(value) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeEmailTemplate(value, fallback) {
  const normalized = {
    enabled: normalizeBoolean(value?.enabled, fallback?.enabled),
    subject: normalizeText(value?.subject) || fallback?.subject || "",
    html: normalizeHtml(value?.html) || fallback?.html || "",
    recipientEmails: normalizeEmailList(value?.recipientEmails),
  };

  if (normalized.recipientEmails.length === 0 && Array.isArray(fallback?.recipientEmails)) {
    normalized.recipientEmails = normalizeEmailList(fallback.recipientEmails);
  }

  return normalized;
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
      required: normalizeBoolean(rawField?.required, false),
      enabled: normalizeBoolean(rawField?.enabled, true),
    });
    keySet.add(key);
  }

  return fields;
}

function normalizeNotificationMap(value, defaultConfig) {
  const source =
    value instanceof Map ? Object.fromEntries(value.entries()) : value || {};
  const definitions = Array.isArray(defaultConfig?.templateDefinitions)
    ? defaultConfig.templateDefinitions
    : [];
  const output = {};

  definitions.forEach((definition) => {
    output[definition.key] = normalizeEmailTemplate(
      source?.[definition.key],
      defaultConfig?.emailNotifications?.[definition.key],
    );
  });

  return output;
}

function getDefaultMetadata(defaultConfig) {
  return {
    ui: defaultConfig?.ui || {},
    templateDefinitions: Array.isArray(defaultConfig?.templateDefinitions)
      ? defaultConfig.templateDefinitions
      : [],
  };
}

function normalizeFixedFields(fields, defaultFields, { preserveStructureOnly = false } = {}) {
  const normalizedInput = normalizeFields(fields);
  const byKey = new Map(normalizedInput.map((field) => [field.key, field]));

  return (Array.isArray(defaultFields) ? defaultFields : []).map((defaultField) => {
    const current = byKey.get(defaultField.key) || {};

    return {
      key: defaultField.key,
      purpose: defaultField.purpose,
      label: normalizeText(current.label) || defaultField.label,
      placeholder: preserveStructureOnly
        ? defaultField.placeholder
        : normalizeText(current.placeholder) || defaultField.placeholder,
      inputType: defaultField.inputType,
      required: defaultField.required,
      enabled: defaultField.enabled,
    };
  });
}

function hasEnabledEmailField(fields) {
  return (Array.isArray(fields) ? fields : []).some(
    (field) => field.enabled !== false && field.purpose === "email",
  );
}

export function normalizeFormConfigurationDoc(doc) {
  const defaultConfig = cloneDefaultFormConfiguration(doc?.key);
  const metadata = getDefaultMetadata(defaultConfig);
  const ui = metadata.ui || {};
  const rawFields = normalizeFields(doc?.fields);

  let mergedFields = [];
  if (ui.allowFields === false || ui.fieldManagement === "none") {
    mergedFields = [];
  } else if (ui.fieldManagement === "labels_only") {
    mergedFields = normalizeFixedFields(rawFields, defaultConfig.fields, {
      preserveStructureOnly: true,
    });
  } else {
    mergedFields = rawFields.length > 0 ? rawFields : defaultConfig.fields;
  }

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
    emailNotifications: normalizeNotificationMap(doc?.emailNotifications || {}, defaultConfig),
    fields: mergedFields,
    ui,
    templateDefinitions: metadata.templateDefinitions,
    updatedAt: doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : "",
  };
}

export function ensureValidFormConfiguration(payload) {
  const normalized = normalizeFormConfigurationDoc(payload);
  const defaultConfig = cloneDefaultFormConfiguration(normalized.key);
  const ui = normalized.ui || {};
  const enabledFields = normalized.fields.filter((field) => field.enabled !== false);

  if (ui.allowFields !== false && ui.fieldManagement !== "none") {
    if (enabledFields.length === 0) {
      return { error: "At least one enabled field is required." };
    }
  }

  if (ui.fieldManagement === "labels_only") {
    const expectedFields = Array.isArray(defaultConfig.fields) ? defaultConfig.fields : [];
    if (normalized.fields.length !== expectedFields.length) {
      return { error: "This form supports label updates only. Fields cannot be added or removed." };
    }

    for (let index = 0; index < expectedFields.length; index += 1) {
      const expected = expectedFields[index];
      const current = normalized.fields[index];
      if (!current || current.key !== expected.key) {
        return { error: "Field mapping is fixed for this form and cannot be changed." };
      }
      if (!normalizeText(current.label)) {
        return { error: `Field label is required for ${expected.key}.` };
      }
    }
  }

  if (ui.category === "visitor") {
    const hasName = enabledFields.some((field) => field.purpose === "name");
    const hasPhone = enabledFields.some((field) => field.purpose === "phone");
    if (!hasName || !hasPhone) {
      return { error: "Every visitor form must have enabled Name and Phone fields." };
    }
  }

  for (const definition of normalized.templateDefinitions || []) {
    const template = normalized.emailNotifications?.[definition.key];
    if (!template?.enabled) {
      continue;
    }

    if (definition.recipientMode === "manual_recipients") {
      const recipients = normalizeEmailList(template.recipientEmails);
      if (recipients.length === 0) {
        return {
          error: `At least one recipient email is required when ${definition.title} is enabled.`,
        };
      }
    }

    if (
      definition.recipientMode === "submitted_email" &&
      ui.allowFields !== false &&
      !hasEnabledEmailField(enabledFields)
    ) {
      return {
        error: `${definition.title} requires an enabled Email field.`,
      };
    }
  }

  return { value: normalized };
}

export function getDefaultFormConfigurationList() {
  return DEFAULT_FORM_CONFIGURATIONS.map((item) => normalizeFormConfigurationDoc(item));
}
