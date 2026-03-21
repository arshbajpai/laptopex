import { sendEmail as sendTransactionalEmail } from "@/utils/emailSender";

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(value));
}

function escapeHtml(value) {
  return normalizeText(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function stripHtml(value) {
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

function normalizeEmailList(value) {
  const items = Array.isArray(value)
    ? value
    : String(value || "")
        .split(/[\n,;]+/g)
        .map((item) => item.trim());

  return Array.from(
    new Set(items.map((item) => normalizeEmail(item)).filter((item) => item && isValidEmail(item))),
  );
}

function humanizeFieldKey(key) {
  return normalizeText(key)
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function formatSubmittedAt(value) {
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

function buildFieldRowsHtml(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return "<p>No details submitted.</p>";
  }

  const rows = items
    .map(
      (item) =>
        `<tr><td style="padding:8px 10px;border:1px solid #cbd5e1;font-weight:600;vertical-align:top">${escapeHtml(item.label)}</td><td style="padding:8px 10px;border:1px solid #cbd5e1">${escapeHtml(item.value)}</td></tr>`,
    )
    .join("");

  return `<table style="border-collapse:collapse;width:100%;font-family:Arial,sans-serif;font-size:14px;color:#0f172a">${rows}</table>`;
}

function buildFieldRowsText(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return "No details submitted.";
  }

  return items.map((item) => `${normalizeText(item.label)}: ${normalizeText(item.value)}`).join("\n");
}

function renderTemplate(template, context) {
  return String(template || "").replace(/{{\s*([a-z0-9_]+)\s*}}/gi, (_, key) => {
    const lookupKey = normalizeText(key).toLowerCase();
    return Object.prototype.hasOwnProperty.call(context, lookupKey) ? context[lookupKey] : "";
  });
}

function buildFieldEntries({ formConfig, name, phone, email, subject, message, customFields }) {
  const customMap = new Map(
    (Array.isArray(customFields) ? customFields : []).map((item) => [
      normalizeText(item?.key),
      {
        label: normalizeText(item?.label) || humanizeFieldKey(item?.key),
        value: normalizeText(item?.value),
      },
    ]),
  );

  const coreValueByPurpose = {
    name,
    phone,
    email,
    subject,
    message,
  };

  const entries = [];
  const seenKeys = new Set();

  (Array.isArray(formConfig?.fields) ? formConfig.fields : [])
    .filter((field) => field?.enabled !== false)
    .forEach((field) => {
      const key = normalizeText(field?.key);
      if (!key || seenKeys.has(key)) {
        return;
      }

      const fieldValue =
        coreValueByPurpose[normalizeText(field?.purpose)] ||
        coreValueByPurpose[key] ||
        customMap.get(key)?.value ||
        "";

      const safeValue = normalizeText(fieldValue);
      if (!safeValue) {
        return;
      }

      entries.push({
        key,
        label: normalizeText(field?.label) || humanizeFieldKey(key),
        value: safeValue,
      });
      seenKeys.add(key);
    });

  [
    { key: "name", label: "Name", value: name },
    { key: "phone", label: "Phone", value: phone },
    { key: "email", label: "Email", value: email },
    { key: "subject", label: "Subject", value: subject },
    { key: "message", label: "Message", value: message },
  ].forEach((item) => {
    if (!normalizeText(item.value) || seenKeys.has(item.key)) {
      return;
    }
    entries.push(item);
    seenKeys.add(item.key);
  });

  customMap.forEach((item, key) => {
    if (!item.value || seenKeys.has(key)) {
      return;
    }
    entries.push({
      key,
      label: item.label,
      value: item.value,
    });
  });

  return entries;
}

function buildTemplateContext({
  formConfig,
  name,
  phone,
  email,
  subject,
  message,
  lookingFor,
  customFields,
  rfid,
  pageUrl,
  submittedAt,
  assignment,
}) {
  const allFieldEntries = buildFieldEntries({
    formConfig,
    name,
    phone,
    email,
    subject,
    message,
    customFields,
  });
  if (normalizeText(lookingFor)) {
    allFieldEntries.push({
      key: "looking_for",
      label: "Looking For",
      value: normalizeText(lookingFor),
    });
  }
  const customFieldEntries = (Array.isArray(customFields) ? customFields : [])
    .map((item) => ({
      key: normalizeText(item?.key),
      label: normalizeText(item?.label) || humanizeFieldKey(item?.key),
      value: normalizeText(item?.value),
    }))
    .filter((item) => item.key && item.value);

  const context = {
    form_name: normalizeText(formConfig?.name),
    form_key: normalizeText(formConfig?.key),
    form_source: normalizeText(formConfig?.source),
    name: normalizeText(name),
    phone: normalizeText(phone),
    email: normalizeEmail(email),
    subject: normalizeText(subject),
    message: normalizeText(message),
    looking_for: normalizeText(lookingFor),
    rfid: normalizeText(rfid),
    page_url: normalizeText(pageUrl),
    submitted_at: formatSubmittedAt(submittedAt),
    assigned_user_name: normalizeText(assignment?.assignedUserName),
    assigned_user_email: normalizeEmail(assignment?.assignedUserEmail),
    assigned_user_phone: normalizeText(assignment?.assignedUserPhone),
    all_fields_html: buildFieldRowsHtml(allFieldEntries),
    all_fields_text: buildFieldRowsText(allFieldEntries),
    custom_fields_html: buildFieldRowsHtml(customFieldEntries),
    custom_fields_text: buildFieldRowsText(customFieldEntries),
  };

  allFieldEntries.forEach((item) => {
    context[item.key.toLowerCase()] = item.value;
  });

  return context;
}

export async function sendPopupLeadNotificationEmails({
  formConfig,
  name,
  phone,
  email,
  subject,
  message,
  lookingFor,
  customFields,
  rfid,
  pageUrl,
  submittedAt,
  assignment,
}) {
  const notifications = formConfig?.emailNotifications || {};
  const clientTemplate = notifications.client || {};
  const adminTemplate = notifications.admin || {};
  const context = buildTemplateContext({
    formConfig,
    name,
    phone,
    email,
    subject,
    message,
    lookingFor,
    customFields,
    rfid,
    pageUrl,
    submittedAt,
    assignment,
  });
  const result = {
    client: { sent: false, skipped: false, reason: "" },
    admin: { sent: false, skipped: false, reason: "" },
  };

  if (clientTemplate.enabled) {
    const clientEmail = normalizeEmail(email);
    if (!isValidEmail(clientEmail)) {
      result.client = { sent: false, skipped: true, reason: "Lead email missing or invalid." };
    } else {
      const html = renderTemplate(clientTemplate.html, context);
      const emailResult = await sendTransactionalEmail(
        {
          to: clientEmail,
          subject: renderTemplate(clientTemplate.subject, context),
          html,
          text: stripHtml(html),
          replyTo: normalizeEmail(assignment?.assignedUserEmail),
        },
        {
          fallbackFromName: "LaptopEx",
        },
      );
      result.client = {
        sent: Boolean(emailResult?.sent),
        skipped: false,
        reason: emailResult?.sent ? "" : normalizeText(emailResult?.reason),
      };
    }
  } else {
    result.client = { sent: false, skipped: true, reason: "Client email template disabled." };
  }

  if (adminTemplate.enabled) {
    const recipients = normalizeEmailList(adminTemplate.recipientEmails);
    if (recipients.length === 0) {
      result.admin = { sent: false, skipped: true, reason: "Admin recipient emails not configured." };
    } else {
      const html = renderTemplate(adminTemplate.html, context);
      const emailResult = await sendTransactionalEmail(
        {
          to: recipients,
          subject: renderTemplate(adminTemplate.subject, context),
          html,
          text: stripHtml(html),
          replyTo: isValidEmail(email) ? email : "",
        },
        {
          fallbackFromName: "LaptopEx",
        },
      );
      result.admin = {
        sent: Boolean(emailResult?.sent),
        skipped: false,
        reason: emailResult?.sent ? "" : normalizeText(emailResult?.reason),
      };
    }
  } else {
    result.admin = { sent: false, skipped: true, reason: "Admin email template disabled." };
  }

  return result;
}
