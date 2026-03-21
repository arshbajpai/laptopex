import nodemailer from "nodemailer";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { DEFAULT_SMTP_SETTINGS } from "@/config/smtp-settings-defaults";
import { toServerSmtpSettings } from "@/utils/smtpSettingsPayload";

const DEFAULT_FROM_EMAIL = "no-reply@laptopex.com";

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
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

function normalizeRecipients(value) {
  const source = Array.isArray(value) ? value : [value];
  return source.map((item) => normalizeEmail(item)).filter(Boolean);
}

function normalizeSmtpConfig(raw = {}) {
  return {
    enabled: normalizeBoolean(raw?.enabled, DEFAULT_SMTP_SETTINGS.enabled),
    host: normalizeText(raw?.host),
    port: normalizePort(raw?.port),
    secure: normalizeBoolean(raw?.secure, DEFAULT_SMTP_SETTINGS.secure),
    username: normalizeText(raw?.username),
    password: normalizeText(raw?.password),
    fromName: normalizeText(raw?.fromName) || DEFAULT_SMTP_SETTINGS.fromName,
    fromEmail: normalizeEmail(raw?.fromEmail) || DEFAULT_SMTP_SETTINGS.fromEmail,
    replyToEmail: normalizeEmail(raw?.replyToEmail),
  };
}

function getEnvSmtpConfig() {
  return normalizeSmtpConfig({
    enabled: normalizeBoolean(process.env.SMTP_ENABLED, false),
    host: process.env.SMTP_HOST,
    port: process.env.SMTP_PORT,
    secure: normalizeBoolean(process.env.SMTP_SECURE, false),
    username: process.env.SMTP_USERNAME || process.env.SMTP_USER,
    password: process.env.SMTP_PASSWORD || process.env.SMTP_PASS,
    fromName: process.env.SMTP_FROM_NAME || process.env.MAIL_FROM_NAME,
    fromEmail:
      process.env.SMTP_FROM_EMAIL ||
      process.env.MAIL_FROM_EMAIL ||
      process.env.ORDER_ACCOUNT_FROM_EMAIL,
    replyToEmail: process.env.SMTP_REPLY_TO_EMAIL || process.env.MAIL_REPLY_TO_EMAIL,
  });
}

async function getStoredSmtpConfig() {
  try {
    await connectToDatabase();
    const settings = await Settings.findOne({})
      .sort({ updatedAt: -1 })
      .select(
        "smtpEnabled smtpHost smtpPort smtpSecure smtpUsername smtpPassword smtpFromName smtpFromEmail smtpReplyToEmail",
      )
      .lean();

    return toServerSmtpSettings(settings);
  } catch {
    return DEFAULT_SMTP_SETTINGS;
  }
}

function hasUsableSmtpConfig(config) {
  const hasCredentialsPair =
    (!config?.username && !config?.password) || (Boolean(config?.username) && Boolean(config?.password));

  return Boolean(
    config?.enabled &&
      config?.host &&
      config?.port &&
      config?.fromEmail &&
      hasCredentialsPair,
  );
}

function formatMailboxAddress(name, email) {
  const safeEmail = normalizeEmail(email) || DEFAULT_FROM_EMAIL;
  const safeName = normalizeText(name).replace(/"/g, '\\"');
  return safeName ? `"${safeName}" <${safeEmail}>` : safeEmail;
}

function buildTransportOptions(config) {
  return {
    host: config.host,
    port: config.port,
    secure: config.secure,
    ...(config.username && config.password
      ? {
          auth: {
            user: config.username,
            pass: config.password,
          },
        }
      : {}),
  };
}

function buildSmtpAttemptConfigs(config) {
  const attempts = [config];

  if (config.port === 587 && config.secure) {
    attempts.push({ ...config, secure: false });
  } else if (config.port === 465 && !config.secure) {
    attempts.push({ ...config, secure: true });
  }

  return attempts;
}

async function sendViaResend(
  { to, subject, text = "", html = "" },
  { fallbackFromEmail = "", fallbackFromName = "" } = {},
) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return { sent: false, reason: "No SMTP or Resend email transport configured." };
  }

  const recipients = normalizeRecipients(to);
  if (recipients.length === 0) {
    return { sent: false, reason: "Recipient email missing." };
  }

  const fromEmail = normalizeEmail(fallbackFromEmail) || DEFAULT_FROM_EMAIL;
  const from = formatMailboxAddress(fallbackFromName, fromEmail);

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: recipients,
      subject,
      text,
      html,
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    return {
      sent: false,
      reason: `Email send failed (${response.status}): ${body}`,
    };
  }

  return { sent: true, provider: "resend" };
}

export async function sendEmail(
  { to, subject, text = "", html = "", replyTo = "" },
  {
    fallbackFromEmail = "",
    fallbackFromName = "",
    transportConfig = null,
    allowResendFallback = true,
  } = {},
) {
  const recipients = normalizeRecipients(to);
  if (recipients.length === 0) {
    return { sent: false, reason: "Recipient email missing." };
  }

  const preferredConfig = transportConfig
    ? normalizeSmtpConfig(transportConfig)
    : await getStoredSmtpConfig();
  const envConfig = getEnvSmtpConfig();
  const smtpConfig = hasUsableSmtpConfig(preferredConfig)
    ? preferredConfig
    : hasUsableSmtpConfig(envConfig)
      ? envConfig
      : null;

  if (!smtpConfig) {
    if (!allowResendFallback) {
      return { sent: false, reason: "SMTP transport is not fully configured." };
    }
    return sendViaResend(
      { to: recipients, subject, text, html },
      { fallbackFromEmail, fallbackFromName },
    );
  }

  const smtpAttempts = buildSmtpAttemptConfigs(smtpConfig);
  let lastSmtpError = null;

  for (const attemptConfig of smtpAttempts) {
    try {
      const transporter = nodemailer.createTransport(buildTransportOptions(attemptConfig));

      await transporter.sendMail({
        from: formatMailboxAddress(
          attemptConfig.fromName || fallbackFromName,
          attemptConfig.fromEmail || fallbackFromEmail,
        ),
        to: recipients.join(", "),
        subject: normalizeText(subject),
        text,
        html,
        replyTo: normalizeEmail(replyTo) || attemptConfig.replyToEmail || undefined,
      });

      const usedAdjustedSecurity =
        attemptConfig.port === smtpConfig.port && attemptConfig.secure !== smtpConfig.secure;

      return usedAdjustedSecurity
        ? {
            sent: true,
            provider: "smtp",
            warning: `SMTP security auto-corrected for port ${attemptConfig.port}. Save the settings again with secure ${attemptConfig.secure ? "enabled" : "disabled"}.`,
          }
        : { sent: true, provider: "smtp" };
    } catch (error) {
      lastSmtpError = error;
    }
  }

  {
    const error = lastSmtpError;
    if (!allowResendFallback) {
      return {
        sent: false,
        reason: `SMTP send failed: ${normalizeText(error?.message) || "Unknown error"}`,
      };
    }

    const fallback = await sendViaResend(
      { to: recipients, subject, text, html },
      {
        fallbackFromEmail: smtpConfig.fromEmail || fallbackFromEmail,
        fallbackFromName: smtpConfig.fromName || fallbackFromName,
      },
    );

    if (fallback.sent) {
      return {
        ...fallback,
        warning: `SMTP failed, used Resend fallback: ${normalizeText(error?.message)}`,
      };
    }

    return {
      sent: false,
      reason: `SMTP send failed: ${normalizeText(error?.message) || "Unknown error"}`,
    };
  }
}
