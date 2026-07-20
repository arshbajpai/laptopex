import { getFormConfigurationByKey } from "@/utils/formConfigurationServer";
import {
  buildFieldRowsHtml,
  buildFieldRowsText,
  formatDateTime,
  normalizeEmail,
  normalizeText,
  sendConfiguredEmailTemplate,
} from "@/utils/configuredEmailTemplates";
import { getSiteBaseUrl } from "@/utils/siteBaseUrl";

function getSiteUrl() {
  return getSiteBaseUrl();
}

function buildSupportTicketContext(ticket, extra = {}) {
  const customer = ticket?.customer || {};
  const latestReply = normalizeText(extra.latestReplyMessage);
  const submittedEntries = [
    { label: "Ticket Number", value: normalizeText(ticket?.ticketNumber) },
    { label: "Subject", value: normalizeText(ticket?.subject) },
    { label: "Status", value: normalizeText(ticket?.status) },
    { label: "Priority", value: normalizeText(ticket?.priority) },
    { label: "Category", value: normalizeText(ticket?.issueCategory) },
    { label: "Order Number", value: normalizeText(ticket?.orderNumber) },
    { label: "Description", value: normalizeText(ticket?.description) },
  ].filter((item) => item.value);

  return {
    customer_name: normalizeText(customer.name),
    customer_email: normalizeEmail(customer.email),
    customer_phone: normalizeText(customer.mobile),
    ticket_number: normalizeText(ticket?.ticketNumber),
    ticket_subject: normalizeText(ticket?.subject),
    ticket_status: normalizeText(ticket?.status),
    ticket_priority: normalizeText(ticket?.priority),
    ticket_category: normalizeText(ticket?.issueCategory),
    ticket_description: normalizeText(ticket?.description),
    latest_reply_message: latestReply,
    page_url: normalizeText(ticket?.pageUrl),
    submitted_at: formatDateTime(ticket?.createdAt),
    ticket_url: `${getSiteUrl()}/support`,
    support_email: normalizeEmail(process.env.SUPPORT_EMAIL || "support@laptopex.com"),
    support_phone: normalizeText(process.env.SUPPORT_PHONE || "+91-7303134098"),
    assigned_user_name: normalizeText(ticket?.assignedUserName),
    assigned_user_email: normalizeEmail(ticket?.assignedUserEmail),
    assigned_user_phone: normalizeText(ticket?.assignedUserPhone),
    all_fields_html: buildFieldRowsHtml(submittedEntries),
    all_fields_text: buildFieldRowsText(submittedEntries),
  };
}

export async function sendSupportTicketCreatedEmails(ticket) {
  const formConfig = await getFormConfigurationByKey("support-ticket-form");
  const context = buildSupportTicketContext(ticket);

  return {
    client: await sendConfiguredEmailTemplate({
      formConfig,
      templateKey: "client",
      context,
      to: ticket?.customer?.email,
      replyTo: ticket?.assignedUserEmail,
    }),
    admin: await sendConfiguredEmailTemplate({
      formConfig,
      templateKey: "admin",
      context,
      replyTo: ticket?.customer?.email,
    }),
  };
}

export async function sendSupportCustomerReplyAdminEmail(ticket, latestReplyMessage) {
  const formConfig = await getFormConfigurationByKey("support-reply-form");
  const context = buildSupportTicketContext(ticket, { latestReplyMessage });

  return sendConfiguredEmailTemplate({
    formConfig,
    templateKey: "customer_reply_admin",
    context,
    replyTo: ticket?.customer?.email,
  });
}

export async function sendSupportAgentReplyClientEmail(ticket, latestReplyMessage) {
  const formConfig = await getFormConfigurationByKey("support-reply-form");
  const context = buildSupportTicketContext(ticket, { latestReplyMessage });

  return sendConfiguredEmailTemplate({
    formConfig,
    templateKey: "agent_reply_client",
    context,
    to: ticket?.customer?.email,
    replyTo: ticket?.assignedUserEmail,
  });
}

export async function sendSupportCustomerTicketClosedEmail(ticket) {
  const formConfig = await getFormConfigurationByKey("support-reply-form");
  const context = buildSupportTicketContext(ticket);

  return sendConfiguredEmailTemplate({
    formConfig,
    templateKey: "customer_ticket_closed",
    context,
    to: ticket?.customer?.email,
    replyTo: ticket?.assignedUserEmail,
  });
}
