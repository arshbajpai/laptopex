import { DEFAULT_SMTP_SETTINGS } from "@/config/smtp-settings-defaults";

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

function isValidEmail(value) {
  const email = normalizeEmail(value);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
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

function normalizePort(value, fallback = DEFAULT_SMTP_SETTINGS.port) {
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    return fallback;
  }
  return parsed;
}

export function toServerSmtpSettings(settingsDoc) {
  return {
    enabled: normalizeBoolean(settingsDoc?.smtpEnabled, DEFAULT_SMTP_SETTINGS.enabled),
    host: normalizeText(settingsDoc?.smtpHost) || DEFAULT_SMTP_SETTINGS.host,
    port: normalizePort(settingsDoc?.smtpPort),
    secure: normalizeBoolean(settingsDoc?.smtpSecure, DEFAULT_SMTP_SETTINGS.secure),
    username: normalizeText(settingsDoc?.smtpUsername),
    password: normalizeText(settingsDoc?.smtpPassword),
    fromName: normalizeText(settingsDoc?.smtpFromName) || DEFAULT_SMTP_SETTINGS.fromName,
    fromEmail:
      normalizeEmail(settingsDoc?.smtpFromEmail) || DEFAULT_SMTP_SETTINGS.fromEmail,
    replyToEmail: normalizeEmail(settingsDoc?.smtpReplyToEmail),
  };
}

export function toAdminSmtpSettings(settingsDoc) {
  return toServerSmtpSettings(settingsDoc);
}

export function buildSmtpSettingsPayload(body) {
  const enabled = normalizeBoolean(body?.enabled, DEFAULT_SMTP_SETTINGS.enabled);
  const host = normalizeText(body?.host);
  const port = normalizePort(body?.port);
  const secure = normalizeBoolean(body?.secure, DEFAULT_SMTP_SETTINGS.secure);
  const username = normalizeText(body?.username);
  const password = normalizeText(body?.password);
  const fromName = normalizeText(body?.fromName) || DEFAULT_SMTP_SETTINGS.fromName;
  const fromEmail = normalizeEmail(body?.fromEmail) || DEFAULT_SMTP_SETTINGS.fromEmail;
  const replyToEmail = normalizeEmail(body?.replyToEmail);

  if (enabled && !host) {
    return { error: "SMTP host is required when SMTP is enabled." };
  }
  if (enabled && !port) {
    return { error: "SMTP port is required when SMTP is enabled." };
  }
  if (port === 587 && secure) {
    return { error: "Port 587 requires secure to be off. Use STARTTLS with secure unchecked." };
  }
  if (port === 465 && !secure) {
    return { error: "Port 465 requires secure to be on." };
  }
  if ((username && !password) || (!username && password)) {
    return { error: "SMTP username and password must be provided together." };
  }
  if (!fromEmail || !isValidEmail(fromEmail)) {
    return { error: "Valid from email is required." };
  }
  if (replyToEmail && !isValidEmail(replyToEmail)) {
    return { error: "Reply-to email is invalid." };
  }

  return {
    value: {
      smtpEnabled: enabled,
      smtpHost: host,
      smtpPort: port,
      smtpSecure: secure,
      smtpUsername: username,
      smtpPassword: password,
      smtpFromName: fromName,
      smtpFromEmail: fromEmail,
      smtpReplyToEmail: replyToEmail,
    },
  };
}
