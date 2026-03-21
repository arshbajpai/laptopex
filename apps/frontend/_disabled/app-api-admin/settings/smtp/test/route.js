import { NextResponse } from "next/server";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { DEFAULT_SMTP_SETTINGS } from "@/config/smtp-settings-defaults";
import { sendEmail } from "@/utils/emailSender";
import { buildSmtpSettingsPayload, toServerSmtpSettings } from "@/utils/smtpSettingsPayload";

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(value));
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json();
    const recipientEmail = normalizeEmail(body?.email);
    if (!recipientEmail || !isValidEmail(recipientEmail)) {
      return NextResponse.json(
        { success: false, message: "Valid test email is required." },
        { status: 400 },
      );
    }

    const payloadResult = buildSmtpSettingsPayload({
      ...DEFAULT_SMTP_SETTINGS,
      ...(body?.settings || {}),
      enabled: true,
    });

    if (payloadResult.error) {
      return NextResponse.json(
        { success: false, message: payloadResult.error },
        { status: 400 },
      );
    }

    const smtpConfig = toServerSmtpSettings(payloadResult.value);
    const result = await sendEmail(
      {
        to: recipientEmail,
        subject: "LaptopEx SMTP Test Email",
        text: [
          "This is a test email from LaptopEx admin SMTP settings.",
          "",
          `SMTP Host: ${smtpConfig.host}`,
          `SMTP Port: ${smtpConfig.port}`,
          `Secure: ${smtpConfig.secure ? "Yes" : "No"}`,
          "",
          "If you received this message, the configured SMTP transport is working.",
        ].join("\n"),
        html: `
          <div style="font-family:Arial,sans-serif;line-height:1.6;color:#0f172a">
            <p>This is a test email from LaptopEx admin SMTP settings.</p>
            <p><strong>SMTP Host:</strong> ${smtpConfig.host}</p>
            <p><strong>SMTP Port:</strong> ${smtpConfig.port}</p>
            <p><strong>Secure:</strong> ${smtpConfig.secure ? "Yes" : "No"}</p>
            <p>If you received this message, the configured SMTP transport is working.</p>
          </div>
        `,
      },
      {
        transportConfig: smtpConfig,
        fallbackFromEmail: smtpConfig.fromEmail,
        fallbackFromName: smtpConfig.fromName,
        allowResendFallback: false,
      },
    );

    if (!result?.sent) {
      return NextResponse.json(
        { success: false, message: result?.reason || "SMTP test email failed." },
        { status: 400 },
      );
    }

    return NextResponse.json({
      success: true,
      message: `Test email sent successfully to ${recipientEmail}.`,
      provider: result.provider || "smtp",
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: normalizeText(error?.message) || "SMTP test email failed." },
      { status: 500 },
    );
  }
}
