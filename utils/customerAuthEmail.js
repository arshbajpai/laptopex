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

  return sendEmail({
    to: safeEmail,
    subject: "Your LaptopEx account is ready",
    text,
    html,
  });
}

export async function sendPasswordResetEmail({ email, name, token }) {
  const safeName = String(name || "").trim() || "Customer";
  const safeEmail = String(email || "").trim().toLowerCase();
  const safeToken = String(token || "").trim();
  if (!safeEmail || !safeToken) {
    return { sent: false, reason: "Email or token missing." };
  }

  const resetUrl = `${getSiteUrl()}/reset-password?token=${encodeURIComponent(safeToken)}`;
  const text = [
    `Hi ${safeName},`,
    "",
    "We received a request to reset your LaptopEx password.",
    `Reset link: ${resetUrl}`,
    "",
    "This link will expire in 30 minutes.",
  ].join("\n");
  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#0f172a">
      <p>Hi ${safeName},</p>
      <p>We received a request to reset your LaptopEx password.</p>
      <p>
        <a href="${resetUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#0b3c5d;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">
          Reset Password
        </a>
      </p>
      <p style="font-size:12px;color:#475569">This link will expire in 30 minutes.</p>
    </div>
  `;

  return sendEmail({
    to: safeEmail,
    subject: "Reset your LaptopEx password",
    text,
    html,
  });
}

