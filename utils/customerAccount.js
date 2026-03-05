import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import User from "@/models/User";

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function normalizeText(value) {
  return String(value || "").trim();
}

function generateRandomPassword(length = 10) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#%";
  const bytes = crypto.randomBytes(length);
  let password = "";
  for (let index = 0; index < length; index += 1) {
    password += chars[bytes[index] % chars.length];
  }
  return password;
}

async function sendCustomerAccountEmail({ email, name, password }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return { sent: false, reason: "RESEND_API_KEY not configured." };
  }

  const fromEmail = process.env.ORDER_ACCOUNT_FROM_EMAIL || "no-reply@laptopex.com";
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const text = [
    `Hi ${name},`,
    "",
    "Your LaptopEx account has been created from checkout.",
    `Email: ${email}`,
    `Password: ${password}`,
    "",
    `Login URL: ${siteUrl}/my-account`,
    "",
    "Please change your password after login.",
  ].join("\n");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [email],
      subject: "Your LaptopEx account credentials",
      text,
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

export async function createCustomerAccountIfNeeded({ name, email, phone }) {
  const normalizedEmail = normalizeEmail(email);
  const normalizedName = normalizeText(name);
  const normalizedPhone = normalizeText(phone);

  if (!normalizedEmail) {
    return { created: false, alreadyExists: false, emailSent: false, reason: "Email missing." };
  }

  const existingUser = await User.findOne({ email: normalizedEmail })
    .select("_id email role")
    .lean();
  if (existingUser) {
    return {
      created: false,
      alreadyExists: true,
      emailSent: false,
      userId: existingUser._id?.toString() || "",
    };
  }

  const plainPassword = generateRandomPassword(10);
  const hashedPassword = await bcrypt.hash(plainPassword, 10);

  const createdUser = await User.create({
    name: normalizedName || normalizedEmail,
    email: normalizedEmail,
    password: hashedPassword,
    phone: normalizedPhone,
    role: "customer",
    isActive: true,
  });

  const emailResult = await sendCustomerAccountEmail({
    email: normalizedEmail,
    name: normalizedName || "Customer",
    password: plainPassword,
  });

  return {
    created: true,
    alreadyExists: false,
    emailSent: Boolean(emailResult?.sent),
    emailError: emailResult?.sent ? "" : emailResult?.reason || "Email send failed.",
    userId: createdUser?._id?.toString() || "",
  };
}
