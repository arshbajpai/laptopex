const DEFAULT_FROM_EMAIL = "no-reply@laptopex.com";

function getSiteUrl() {
  return process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
}

async function sendEmail({ to, subject, text, html }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return { sent: false, reason: "RESEND_API_KEY not configured." };
  }

  const fromEmail = process.env.ORDER_ACCOUNT_FROM_EMAIL || DEFAULT_FROM_EMAIL;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [to],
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

  return { sent: true };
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

  return sendEmail({
    to: safeEmail,
    subject: "LaptopEx Admin password reset",
    text,
    html,
  });
}

