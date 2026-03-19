import { sendEmail as sendTransactionalEmail } from "@/utils/emailSender";
import {
  buildFieldRowsHtml,
  buildFieldRowsText,
  sendConfiguredEmailTemplate,
} from "@/utils/configuredEmailTemplates";
import { getFormConfigurationByKey } from "@/utils/formConfigurationServer";
import { CUSTOMER_EMAIL_VERIFICATION_OTP_MINUTES } from "@/utils/customerEmailVerification";
import { getSiteBaseUrl } from "@/utils/siteBaseUrl";

const DEFAULT_FROM_EMAIL = "no-reply@laptopex.com";

function normalizeText(value) {
  return String(value || "").trim();
}

function getSiteUrl() {
  return getSiteBaseUrl();
}

function getLoginUrl() {
  return `${getSiteUrl()}/customer-dashboard`;
}

function buildAuthFieldContext({ name, email }) {
  const entries = [
    { label: "Name", value: safeValue(name, "Customer") },
    { label: "Email", value: safeValue(email, "") },
  ].filter((item) => item.value);

  return {
    all_fields_html: buildFieldRowsHtml(entries),
    all_fields_text: buildFieldRowsText(entries),
  };
}

function safeValue(value, fallback = "") {
  const text = normalizeText(value);
  return text || fallback;
}

export async function sendGoogleWelcomeEmail({ email, name }) {
  const safeName = String(name || "").trim() || "Customer";
  const safeEmail = String(email || "").trim().toLowerCase();
  if (!safeEmail) {
    return { sent: false, reason: "Email missing." };
  }

  const siteUrl = getSiteUrl();
  const text = [
    `Hi ${safeName},`,
    "",
    "Your LaptopEx account has been created using Google login.",
    `You can continue shopping at ${siteUrl}.`,
  ].join("\n");
  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#0f172a">
      <p>Hi ${safeName},</p>
      <p>Your LaptopEx account has been created using Google login.</p>
      <p>
        <a href="${siteUrl}" style="display:inline-block;background:#0b3c5d;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">
          Continue Shopping
        </a>
      </p>
    </div>
  `;

  return sendTransactionalEmail(
    {
      to: safeEmail,
      subject: "Your LaptopEx account is ready",
      text,
      html,
    },
    {
      fallbackFromEmail: process.env.ORDER_ACCOUNT_FROM_EMAIL || DEFAULT_FROM_EMAIL,
      fallbackFromName: "LaptopEx",
    },
  );
}

export async function sendRegistrationVerificationOtpEmail({ email, name, otp }) {
  const safeEmail = normalizeText(email).toLowerCase();
  const safeOtp = normalizeText(otp);
  if (!safeEmail || !safeOtp) {
    return { sent: false, reason: "Email or verification OTP missing." };
  }

  const formConfig = await getFormConfigurationByKey("register-form");
  const context = {
    name: safeValue(name, "Customer"),
    email: safeEmail,
    login_url: getLoginUrl(),
    site_url: getSiteUrl(),
    verification_otp: safeOtp,
    verification_otp_expiry_minutes: String(CUSTOMER_EMAIL_VERIFICATION_OTP_MINUTES),
    ...buildAuthFieldContext({ name, email }),
  };

  return sendConfiguredEmailTemplate({
    formConfig,
    templateKey: "verification_otp",
    context,
    to: safeEmail,
    fallbackFromName: "LaptopEx",
  });
}

export async function sendRegistrationWelcomeEmail({ email, name }) {
  const safeEmail = normalizeText(email).toLowerCase();
  if (!safeEmail) {
    return { sent: false, reason: "Email missing." };
  }

  const formConfig = await getFormConfigurationByKey("register-form");
  const context = {
    name: safeValue(name, "Customer"),
    email: safeEmail,
    login_url: getLoginUrl(),
    site_url: getSiteUrl(),
    ...buildAuthFieldContext({ name, email }),
  };

  return sendConfiguredEmailTemplate({
    formConfig,
    templateKey: "welcome",
    context,
    to: safeEmail,
    fallbackFromName: "LaptopEx",
  });
}

export async function sendPasswordResetEmail({ email, name, token }) {
  const safeName = safeValue(name, "Customer");
  const safeEmail = normalizeText(email).toLowerCase();
  const safeToken = normalizeText(token);
  if (!safeEmail || !safeToken) {
    return { sent: false, reason: "Email or token missing." };
  }

  const resetUrl = `${getSiteUrl()}/reset-password?token=${encodeURIComponent(safeToken)}`;
  const formConfig = await getFormConfigurationByKey("forgot-password-form");
  const context = {
    name: safeName,
    email: safeEmail,
    reset_link: resetUrl,
    login_url: getLoginUrl(),
    site_url: getSiteUrl(),
    ...buildAuthFieldContext({ name: safeName, email: safeEmail }),
  };

  return sendConfiguredEmailTemplate({
    formConfig,
    templateKey: "reset_request",
    context,
    to: safeEmail,
    fallbackFromName: "LaptopEx",
  });
}

export async function sendPasswordResetSuccessEmail({ email, name }) {
  const safeEmail = normalizeText(email).toLowerCase();
  if (!safeEmail) {
    return { sent: false, reason: "Email missing." };
  }

  const formConfig = await getFormConfigurationByKey("reset-password-form");
  const context = {
    name: safeValue(name, "Customer"),
    email: safeEmail,
    login_url: getLoginUrl(),
    site_url: getSiteUrl(),
    ...buildAuthFieldContext({ name, email }),
  };

  return sendConfiguredEmailTemplate({
    formConfig,
    templateKey: "reset_success",
    context,
    to: safeEmail,
    fallbackFromName: "LaptopEx",
  });
}
