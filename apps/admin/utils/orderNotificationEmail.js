import { getFormConfigurationByKey } from "@/utils/formConfigurationServer";
import {
  buildFieldRowsHtml,
  buildFieldRowsText,
  formatDateTime,
  normalizeEmail,
  normalizeText,
  sendConfiguredEmailTemplate,
} from "@/utils/configuredEmailTemplates";

function formatCurrency(value) {
  const amount = Number(value) || 0;
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `INR ${amount.toFixed(2)}`;
  }
}

function buildOrderItemEntries(order) {
  return (Array.isArray(order?.products) ? order.products : []).map((item) => {
    const variationText = Object.entries(item?.variation || {})
      .filter(([key, value]) => key !== "options" && normalizeText(value))
      .map(([key, value]) => `${key}: ${value}`)
      .join(", ");
    const optionText = Array.isArray(item?.variation?.options)
      ? item.variation.options
          .map((option) =>
            normalizeText(option?.name) && normalizeText(option?.value)
              ? `${option.name}: ${option.value}`
              : "",
          )
          .filter(Boolean)
          .join(", ")
      : "";

    const details = [variationText, optionText].filter(Boolean).join(" | ");
    return {
      label: item?.title || "Product",
      value: `${Number(item?.quantity) || 1} x ${formatCurrency(item?.price)}${details ? ` (${details})` : ""}`,
    };
  });
}

function buildOrderEmailContext(order) {
  const customer = order?.customerDetails || {};
  const itemEntries = buildOrderItemEntries(order);

  return {
    customer_name: normalizeText(customer.name),
    customer_email: normalizeEmail(customer.email),
    customer_phone: normalizeText(customer.phone),
    order_number: normalizeText(order?.orderNumber),
    order_total: formatCurrency(order?.totalAmount),
    payment_method: normalizeText(order?.paymentMethod),
    payment_status: normalizeText(order?.paymentStatus),
    order_status: normalizeText(order?.orderStatus),
    tracking_id: normalizeText(order?.trackingId),
    courier_name: normalizeText(order?.courierName),
    order_created_at: formatDateTime(order?.createdAt),
    order_items_html: buildFieldRowsHtml(itemEntries),
    order_items_text: buildFieldRowsText(itemEntries),
  };
}

export async function sendOrderConfirmationEmails(order) {
  const formConfig = await getFormConfigurationByKey("order-confirmation-email");
  const context = buildOrderEmailContext(order);

  return {
    customer: await sendConfiguredEmailTemplate({
      formConfig,
      templateKey: "customer",
      context,
      to: order?.customerDetails?.email,
    }),
    admin: await sendConfiguredEmailTemplate({
      formConfig,
      templateKey: "admin",
      context,
    }),
  };
}

export async function sendOrderStatusUpdateEmail(order) {
  const formConfig = await getFormConfigurationByKey("order-status-email");
  const context = buildOrderEmailContext(order);

  return sendConfiguredEmailTemplate({
    formConfig,
    templateKey: "customer",
    context,
    to: order?.customerDetails?.email,
  });
}

export async function sendPaymentStatusUpdateEmail(order) {
  const formConfig = await getFormConfigurationByKey("payment-status-email");
  const context = buildOrderEmailContext(order);

  return sendConfiguredEmailTemplate({
    formConfig,
    templateKey: "customer",
    context,
    to: order?.customerDetails?.email,
  });
}
