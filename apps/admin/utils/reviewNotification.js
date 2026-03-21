import User from "@/models/User";
import { ADMIN_ROLE_IDS } from "@/config/user-access";
import { sendEmail as sendTransactionalEmail } from "@/utils/emailSender";
import { getSiteBaseUrl } from "@/utils/siteBaseUrl";

function normalizeEmailList(input) {
  return String(input || "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

async function getAdminRecipients() {
  const configured = normalizeEmailList(process.env.REVIEW_ADMIN_EMAILS || "");
  if (configured.length > 0) {
    return configured;
  }

  const users = await User.find({
    role: { $in: ADMIN_ROLE_IDS },
    status: "active",
    isActive: true,
  })
    .select("email")
    .lean();
  const emails = users
    .map((user) => String(user?.email || "").trim().toLowerCase())
    .filter(Boolean);

  return Array.from(new Set(emails));
}

export async function notifyAdminsForNewReview({ product, review }) {
  const fromEmail = process.env.REVIEW_FROM_EMAIL || "no-reply@laptopex.com";
  const recipients = await getAdminRecipients();
  if (!recipients.length) {
    return { sent: false, reason: "No admin recipients configured." };
  }

  const productTitle = String(product?.title || "Product").trim();
  const productSlug = String(product?.slug || "").trim();
  const adminUrl = `${getSiteBaseUrl()}/admin/reviews`;

  const lines = [
    `New review submitted for: ${productTitle}`,
    `Product URL slug: ${productSlug}`,
    `Reviewer: ${review?.name || ""} (${review?.email || ""})`,
    `Overall Rating: ${review?.averageRating || ""}`,
    "Review Status: pending",
    `Open Admin Panel: ${adminUrl}`,
  ];

  if (review?.comment) {
    lines.push("", "Comment:", String(review.comment));
  }

  const result = await sendTransactionalEmail(
    {
      to: recipients,
      subject: `New pending review: ${productTitle}`,
      text: lines.join("\n"),
    },
    {
      fallbackFromEmail: fromEmail,
      fallbackFromName: "LaptopEx",
    },
  );

  if (!result?.sent) {
    throw new Error(result?.reason || "Review notification email failed.");
  }

  return result;
}
