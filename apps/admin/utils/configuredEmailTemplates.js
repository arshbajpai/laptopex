import { sendEmail as sendTransactionalEmail } from "@/utils/emailSender";

export function normalizeText(value) {
  return String(value || "").trim();
}

export function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(value));
}

export function escapeHtml(value) {
  return normalizeText(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function stripHtml(value) {
  return String(value || "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<\/(p|div|li|tr|h1|h2|h3|h4|h5|h6)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function normalizeEmailList(value) {
  const items = Array.isArray(value)
    ? value
    : String(value || "")
        .split(/[\n,;]+/g)
        .map((item) => item.trim());

  return Array.from(
    new Set(items.map((item) => normalizeEmail(item)).filter((item) => item && isValidEmail(item))),
  );
}

export function humanizeFieldKey(key) {
  return normalizeText(key)
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export function renderTemplate(template, context) {
  return String(template || "").replace(/{{\s*([a-z0-9_]+)\s*}}/gi, (_, key) => {
    const lookupKey = normalizeText(key).toLowerCase();
    return Object.prototype.hasOwnProperty.call(context, lookupKey) ? context[lookupKey] : "";
  });
}

export function formatDateTime(value) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return normalizeText(value);
  }

  try {
    return new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kolkata",
    }).format(parsed);
  } catch {
    return parsed.toISOString();
  }
}

export function buildFieldRowsHtml(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return "<p>No details available.</p>";
  }

  const rows = items
    .map(
      (item) =>
        `<tr><td style="padding:8px 10px;border:1px solid #cbd5e1;font-weight:600;vertical-align:top">${escapeHtml(item.label)}</td><td style="padding:8px 10px;border:1px solid #cbd5e1">${escapeHtml(item.value)}</td></tr>`,
    )
    .join("");

  return `<table style="border-collapse:collapse;width:100%;font-family:Arial,sans-serif;font-size:14px;color:#0f172a">${rows}</table>`;
}

export function buildFieldRowsText(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return "No details available.";
  }

  return items.map((item) => `${normalizeText(item.label)}: ${normalizeText(item.value)}`).join("\n");
}

export async function sendConfiguredEmailTemplate({
  formConfig,
  templateKey,
  context = {},
  to = null,
  replyTo = "",
  fallbackFromName = "LaptopEx",
}) {
  const template = formConfig?.emailNotifications?.[templateKey] || {};
  if (!template?.enabled) {
    return { sent: false, skipped: true, reason: "Template disabled." };
  }

  const recipients = normalizeEmailList(to || template.recipientEmails);
  if (recipients.length === 0) {
    return { sent: false, skipped: true, reason: "Recipient email missing or invalid." };
  }

  const renderedSubject = renderTemplate(template.subject, context);
  const renderedHtml = renderTemplate(template.html, context);
  const emailResult = await sendTransactionalEmail(
    {
      to: recipients,
      subject: renderedSubject,
      html: renderedHtml,
      text: stripHtml(renderedHtml),
      replyTo: normalizeEmail(replyTo),
    },
    {
      fallbackFromName,
    },
  );

  return {
    sent: Boolean(emailResult?.sent),
    skipped: false,
    reason: emailResult?.sent ? "" : normalizeText(emailResult?.reason),
    warning: normalizeText(emailResult?.warning),
  };
}
