import {
  DEFAULT_POPUP_SETTINGS,
  POPUP_DEVICE_MODES,
  POPUP_FIELD_PURPOSES,
  POPUP_INPUT_TYPES,
} from "@/config/popup-settings-defaults";

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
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

function normalizeInteger(value, fallback, min, max) {
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, parsed));
}

function normalizeDeviceMode(value) {
  const mode = normalizeText(value).toLowerCase();
  if (!POPUP_DEVICE_MODES.includes(mode)) {
    return DEFAULT_POPUP_SETTINGS.deviceMode;
  }
  return mode;
}

function normalizeRedirectPath(value) {
  const path = normalizeText(value);
  if (!path) {
    return DEFAULT_POPUP_SETTINGS.redirectPath;
  }
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  if (path.startsWith("/")) {
    return path;
  }
  return `/${path.replace(/^\/+/, "")}`;
}

function normalizeUrlContainsRules(value) {
  const rawValues = Array.isArray(value)
    ? value
    : normalizeText(value)
        .split(/[\n,]+/g)
        .map((item) => item.trim());

  const normalized = rawValues
    .map((item) => normalizeText(item).toLowerCase())
    .filter(Boolean)
    .map((item) => (item.startsWith("/") ? item : `/${item.replace(/^\/+/, "")}`));

  return Array.from(new Set(normalized)).slice(0, 25);
}

function normalizeTrustPoints(value) {
  const rawValues = Array.isArray(value)
    ? value
    : normalizeText(value)
        .split(/[\n,]+/g)
        .map((item) => item.trim());

  const normalized = rawValues.map(normalizeText).filter(Boolean);
  if (normalized.length === 0) {
    return [...DEFAULT_POPUP_SETTINGS.trustPoints];
  }
  return Array.from(new Set(normalized)).slice(0, 8);
}

function normalizeFieldKey(value) {
  const text = normalizeText(value).toLowerCase();
  if (!text) {
    return "";
  }
  return text
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

function normalizeFieldPurpose(value, fallback = "custom") {
  const purpose = normalizeText(value).toLowerCase();
  if (!POPUP_FIELD_PURPOSES.includes(purpose)) {
    return fallback;
  }
  return purpose;
}

function normalizeInputType(value, fallback = "text") {
  const inputType = normalizeText(value).toLowerCase();
  if (!POPUP_INPUT_TYPES.includes(inputType)) {
    return fallback;
  }
  return inputType;
}

function normalizeFormFields(value) {
  const rawFields = Array.isArray(value) ? value : [];
  const fields = [];
  const keySet = new Set();

  for (const rawField of rawFields) {
    const key = normalizeFieldKey(rawField?.key);
    if (!key || keySet.has(key)) {
      continue;
    }

    const purpose = normalizeFieldPurpose(rawField?.purpose);
    const inputType = normalizeInputType(rawField?.inputType);
    const enabled = normalizeBoolean(rawField?.enabled, true);
    const required = normalizeBoolean(rawField?.required, false);

    fields.push({
      key,
      purpose,
      label: normalizeText(rawField?.label) || key.replace(/_/g, " "),
      placeholder: normalizeText(rawField?.placeholder),
      inputType,
      required: required || purpose === "name" || purpose === "phone",
      enabled,
    });
    keySet.add(key);

    if (fields.length >= 8) {
      break;
    }
  }

  if (fields.length === 0) {
    return DEFAULT_POPUP_SETTINGS.formFields.map((field) => ({ ...field }));
  }

  return fields;
}

function ensureMandatoryFields(fields) {
  const enabledFields = fields.filter((field) => field.enabled !== false);
  const hasName = enabledFields.some((field) => field.purpose === "name");
  const hasPhone = enabledFields.some((field) => field.purpose === "phone");

  if (!hasName || !hasPhone) {
    return {
      error: "Popup form must include enabled Name and Phone fields.",
    };
  }

  return { value: fields };
}

function toServerPopupSettings(settingsDoc) {
  return {
    enabled: normalizeBoolean(settingsDoc?.popupEnabled, DEFAULT_POPUP_SETTINGS.enabled),
    delaySeconds: normalizeInteger(
      settingsDoc?.popupDelaySeconds,
      DEFAULT_POPUP_SETTINGS.delaySeconds,
      0,
      120,
    ),
    autoCloseSeconds: normalizeInteger(
      settingsDoc?.popupAutoCloseSeconds,
      DEFAULT_POPUP_SETTINGS.autoCloseSeconds,
      0,
      300,
    ),
    maxDisplayPerUser: normalizeInteger(
      settingsDoc?.popupMaxDisplayPerUser,
      DEFAULT_POPUP_SETTINGS.maxDisplayPerUser,
      1,
      20,
    ),
    stopAfterSubmission: normalizeBoolean(
      settingsDoc?.popupStopAfterSubmission,
      DEFAULT_POPUP_SETTINGS.stopAfterSubmission,
    ),
    deviceMode: normalizeDeviceMode(settingsDoc?.popupDeviceMode),
    exitIntentEnabled: normalizeBoolean(
      settingsDoc?.popupExitIntentEnabled,
      DEFAULT_POPUP_SETTINGS.exitIntentEnabled,
    ),
    scrollTriggerEnabled: normalizeBoolean(
      settingsDoc?.popupScrollTriggerEnabled,
      DEFAULT_POPUP_SETTINGS.scrollTriggerEnabled,
    ),
    scrollTriggerPercent: normalizeInteger(
      settingsDoc?.popupScrollTriggerPercent,
      DEFAULT_POPUP_SETTINGS.scrollTriggerPercent,
      1,
      95,
    ),
    allPages: normalizeBoolean(settingsDoc?.popupAllPages, DEFAULT_POPUP_SETTINGS.allPages),
    targetHomePage: normalizeBoolean(
      settingsDoc?.popupTargetHomePage,
      DEFAULT_POPUP_SETTINGS.targetHomePage,
    ),
    targetCategoryPages: normalizeBoolean(
      settingsDoc?.popupTargetCategoryPages,
      DEFAULT_POPUP_SETTINGS.targetCategoryPages,
    ),
    targetProductPages: normalizeBoolean(
      settingsDoc?.popupTargetProductPages,
      DEFAULT_POPUP_SETTINGS.targetProductPages,
    ),
    urlContainsRules: normalizeUrlContainsRules(settingsDoc?.popupUrlContainsRules),
    excludeUrlContainsRules: normalizeUrlContainsRules(settingsDoc?.popupExcludeUrlContainsRules),
    heading: normalizeText(settingsDoc?.popupHeading) || DEFAULT_POPUP_SETTINGS.heading,
    description: normalizeText(settingsDoc?.popupDescription) || DEFAULT_POPUP_SETTINGS.description,
    formHeading: normalizeText(settingsDoc?.popupFormHeading) || DEFAULT_POPUP_SETTINGS.formHeading,
    formDescription:
      normalizeText(settingsDoc?.popupFormDescription) || DEFAULT_POPUP_SETTINGS.formDescription,
    submitLabel: normalizeText(settingsDoc?.popupSubmitLabel) || DEFAULT_POPUP_SETTINGS.submitLabel,
    submittingLabel:
      normalizeText(settingsDoc?.popupSubmittingLabel) || DEFAULT_POPUP_SETTINGS.submittingLabel,
    bottomNote: normalizeText(settingsDoc?.popupBottomNote) || DEFAULT_POPUP_SETTINGS.bottomNote,
    redirectPath: normalizeRedirectPath(settingsDoc?.popupRedirectPath),
    trustPoints: normalizeTrustPoints(settingsDoc?.popupTrustPoints),
    formFields: normalizeFormFields(settingsDoc?.popupFormFields),
  };
}

export function toPublicPopupSettings(settingsDoc) {
  return toServerPopupSettings(settingsDoc);
}

export function toAdminPopupSettings(settingsDoc) {
  return toServerPopupSettings(settingsDoc);
}

export function buildPopupSettingsPayload(body) {
  const enabled = normalizeBoolean(body?.enabled, DEFAULT_POPUP_SETTINGS.enabled);
  const delaySeconds = normalizeInteger(
    body?.delaySeconds,
    DEFAULT_POPUP_SETTINGS.delaySeconds,
    0,
    120,
  );
  const autoCloseSeconds = normalizeInteger(
    body?.autoCloseSeconds,
    DEFAULT_POPUP_SETTINGS.autoCloseSeconds,
    0,
    300,
  );
  const maxDisplayPerUser = normalizeInteger(
    body?.maxDisplayPerUser,
    DEFAULT_POPUP_SETTINGS.maxDisplayPerUser,
    1,
    20,
  );
  const stopAfterSubmission = normalizeBoolean(
    body?.stopAfterSubmission,
    DEFAULT_POPUP_SETTINGS.stopAfterSubmission,
  );
  const deviceMode = normalizeDeviceMode(body?.deviceMode);
  const exitIntentEnabled = normalizeBoolean(
    body?.exitIntentEnabled,
    DEFAULT_POPUP_SETTINGS.exitIntentEnabled,
  );
  const scrollTriggerEnabled = normalizeBoolean(
    body?.scrollTriggerEnabled,
    DEFAULT_POPUP_SETTINGS.scrollTriggerEnabled,
  );
  const scrollTriggerPercent = normalizeInteger(
    body?.scrollTriggerPercent,
    DEFAULT_POPUP_SETTINGS.scrollTriggerPercent,
    1,
    95,
  );
  const allPages = normalizeBoolean(body?.allPages, DEFAULT_POPUP_SETTINGS.allPages);
  const targetHomePage = normalizeBoolean(
    body?.targetHomePage,
    DEFAULT_POPUP_SETTINGS.targetHomePage,
  );
  const targetCategoryPages = normalizeBoolean(
    body?.targetCategoryPages,
    DEFAULT_POPUP_SETTINGS.targetCategoryPages,
  );
  const targetProductPages = normalizeBoolean(
    body?.targetProductPages,
    DEFAULT_POPUP_SETTINGS.targetProductPages,
  );
  const urlContainsRules = normalizeUrlContainsRules(body?.urlContainsRules);
  const excludeUrlContainsRules = normalizeUrlContainsRules(body?.excludeUrlContainsRules);
  const heading = normalizeText(body?.heading) || DEFAULT_POPUP_SETTINGS.heading;
  const description = normalizeText(body?.description) || DEFAULT_POPUP_SETTINGS.description;
  const formHeading = normalizeText(body?.formHeading) || DEFAULT_POPUP_SETTINGS.formHeading;
  const formDescription =
    normalizeText(body?.formDescription) || DEFAULT_POPUP_SETTINGS.formDescription;
  const submitLabel = normalizeText(body?.submitLabel) || DEFAULT_POPUP_SETTINGS.submitLabel;
  const submittingLabel =
    normalizeText(body?.submittingLabel) || DEFAULT_POPUP_SETTINGS.submittingLabel;
  const bottomNote = normalizeText(body?.bottomNote) || DEFAULT_POPUP_SETTINGS.bottomNote;
  const redirectPath = normalizeRedirectPath(body?.redirectPath);
  const trustPoints = normalizeTrustPoints(body?.trustPoints);
  const formFields = normalizeFormFields(body?.formFields);
  const fieldsCheck = ensureMandatoryFields(formFields);
  if (fieldsCheck.error) {
    return fieldsCheck;
  }

  if (
    !allPages &&
    !targetHomePage &&
    !targetCategoryPages &&
    !targetProductPages &&
    urlContainsRules.length === 0
  ) {
    return {
      error: "Select page targets, add URL contains rule, or enable All Pages.",
    };
  }

  return {
    value: {
      popupEnabled: enabled,
      popupDelaySeconds: delaySeconds,
      popupAutoCloseSeconds: autoCloseSeconds,
      popupMaxDisplayPerUser: maxDisplayPerUser,
      popupStopAfterSubmission: stopAfterSubmission,
      popupDeviceMode: deviceMode,
      popupExitIntentEnabled: exitIntentEnabled,
      popupScrollTriggerEnabled: scrollTriggerEnabled,
      popupScrollTriggerPercent: scrollTriggerPercent,
      popupAllPages: allPages,
      popupTargetHomePage: targetHomePage,
      popupTargetCategoryPages: targetCategoryPages,
      popupTargetProductPages: targetProductPages,
      popupUrlContainsRules: urlContainsRules,
      popupExcludeUrlContainsRules: excludeUrlContainsRules,
      popupHeading: heading,
      popupDescription: description,
      popupFormHeading: formHeading,
      popupFormDescription: formDescription,
      popupSubmitLabel: submitLabel,
      popupSubmittingLabel: submittingLabel,
      popupBottomNote: bottomNote,
      popupRedirectPath: redirectPath,
      popupTrustPoints: trustPoints,
      popupFormFields: formFields,
    },
  };
}
