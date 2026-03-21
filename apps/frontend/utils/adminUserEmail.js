import { sendEmail as sendTransactionalEmail } from "@/utils/emailSender";
import { getSiteBaseUrl } from "@/utils/siteBaseUrl";

const DEFAULT_FROM_EMAIL = "no-reply@laptopex.com";

function getSiteUrl() {
  return getSiteBaseUrl();
}

export async function sendAdminPasswordResetEmail({ email, name, password }) {
  const safeEmail = String(email || "")
    .trim()
    .toLowerCase();
  if (!safeEmail) {
    return { sent: false, reason: "Email missing." };
  }

  const safeName = String(name || "").trim() || "User";
  const safePassword = String(password || "").trim();
  const siteUrl = getSiteUrl();
  const text = [
    `Hi ${safeName},`,
    "",
    "Your LaptopEx Admin password has been reset.",
    `Email: ${safeEmail}`,
    `New Password: ${safePassword}`,
    "",
    `Login URL: ${siteUrl}/admin/login`,
    "",
    "Please change your password after login.",
  ].join("\n");

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#0f172a">
      <p>Hi ${safeName},</p>
      <p>Your LaptopEx Admin password has been reset.</p>
      <p><strong>Email:</strong> ${safeEmail}</p>
      <p><strong>New Password:</strong> ${safePassword}</p>
      <p>
        <a href="${siteUrl}/admin/login" style="display:inline-block;background:#111827;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">
          Login to Admin
        </a>
      </p>
      <p style="font-size:12px;color:#64748b">Please change your password after login.</p>
    </div>
  `;

  return sendTransactionalEmail(
    {
      to: safeEmail,
      subject: "LaptopEx Admin password reset",
      text,
      html,
    },
    {
      fallbackFromEmail: process.env.ORDER_ACCOUNT_FROM_EMAIL || DEFAULT_FROM_EMAIL,
      fallbackFromName: "LaptopEx",
    },
  );
}
