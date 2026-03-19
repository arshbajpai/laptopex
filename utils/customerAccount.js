import bcrypt from "bcryptjs";
import User from "@/models/User";
import { generateRandomPassword } from "@/utils/passwords";
import { sendEmail as sendTransactionalEmail } from "@/utils/emailSender";
import { getSiteBaseUrl } from "@/utils/siteBaseUrl";

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function normalizeText(value) {
  return String(value || "").trim();
}

async function sendCustomerAccountEmail({ email, name, password }) {
  const fromEmail = process.env.ORDER_ACCOUNT_FROM_EMAIL || "no-reply@laptopex.com";
  const siteUrl = getSiteBaseUrl();
  const text = [
    `Hi ${name},`,
    "",
    "Your LaptopEx account has been created from checkout.",
    `Email: ${email}`,
    `Password: ${password}`,
    "",
    `Login URL: ${siteUrl}/customer-dashboard`,
    "",
    "Please change your password after login.",
  ].join("\n");

  return sendTransactionalEmail(
    {
      to: email,
      subject: "Your LaptopEx account credentials",
      text,
    },
    {
      fallbackFromEmail: fromEmail,
      fallbackFromName: "LaptopEx",
    },
  );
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
    mobileNumber: normalizedPhone,
    role: "buyer",
    status: "active",
    isActive: true,
    emailVerifiedAt: new Date(),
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
