import Order from "@/models/Order";
import { toServerCheckoutSettings } from "@/utils/checkoutSettingsPayload";
import {
  sendOrderStatusUpdateEmail,
  sendPaymentStatusUpdateEmail,
} from "@/utils/orderNotificationEmail";
import { checkPhonePeStatus } from "@/utils/phonepe";
import { syncOrderCrmQualification } from "@/utils/crmLead";

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function mapOrderStatusFromPaymentStatus(paymentStatus) {
  if (paymentStatus === "paid") {
    return "confirmed";
  }
  if (paymentStatus === "failed") {
    return "cancelled";
  }
  return "pending";
}

export async function syncPhonePeOrderStatus({ merchantTransactionId, settingsDoc }) {
  const normalizedMerchantTransactionId = normalizeText(merchantTransactionId);
  if (!normalizedMerchantTransactionId) {
    return {
      success: false,
      status: 400,
      message: "merchantTransactionId is required.",
    };
  }

  const order = await Order.findOne({
    phonePeMerchantTransactionId: normalizedMerchantTransactionId,
  });
  if (!order) {
    return {
      success: false,
      status: 404,
      message: "Order not found for this PhonePe transaction.",
    };
  }

  const checkoutSettings = toServerCheckoutSettings(settingsDoc);
  const phonePe = checkoutSettings.phonePe;

  if (!phonePe.merchantId || !phonePe.saltKey || !phonePe.saltIndex) {
    return {
      success: false,
      status: 400,
      message: "PhonePe credentials are not configured.",
    };
  }

  const statusResponse = await checkPhonePeStatus({
    merchantId: phonePe.merchantId,
    saltKey: phonePe.saltKey,
    saltIndex: phonePe.saltIndex,
    environment: phonePe.environment,
    merchantTransactionId: normalizedMerchantTransactionId,
  });

  if (!statusResponse.success) {
    return {
      success: false,
      status: 502,
      message: statusResponse.message || "Unable to verify payment with PhonePe.",
    };
  }

  const providerData = statusResponse.providerResponse || {};
  const previousPaymentStatus = order.paymentStatus;
  const previousOrderStatus = order.orderStatus;
  const nextPaymentStatus = statusResponse.paymentStatus || "pending";
  const nextOrderStatus = mapOrderStatusFromPaymentStatus(nextPaymentStatus);
  const providerTransactionId = normalizeText(providerData?.data?.transactionId);

  order.paymentStatus = nextPaymentStatus;
  order.orderStatus = nextOrderStatus;
  if (providerTransactionId) {
    order.phonePeTransactionId = providerTransactionId;
  }
  await order.save();
  try {
    await syncOrderCrmQualification({
      orderId: order?._id?.toString?.() || "",
      orderNumber: order?.orderNumber || "",
      orderValue: Number(order?.totalAmount) || 0,
      orderStatus: nextOrderStatus,
      mobile: order?.customerDetails?.phone || "",
    });
  } catch {
    // Do not block payment sync on CRM sync failures.
  }

  try {
    if (nextPaymentStatus !== previousPaymentStatus) {
      await sendPaymentStatusUpdateEmail(order.toObject());
    }
    if (nextOrderStatus !== previousOrderStatus) {
      await sendOrderStatusUpdateEmail(order.toObject());
    }
  } catch {
    // Do not block payment sync on email failures.
  }

  return {
    success: true,
    order,
    paymentStatus: nextPaymentStatus,
    orderStatus: nextOrderStatus,
    providerResponse: providerData,
  };
}
