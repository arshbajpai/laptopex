import TeamDiscussionDeviceToken from "@/models/TeamDiscussionDeviceToken";
import { getFirebaseAdminError, getFirebaseMessaging } from "@/utils/firebaseAdmin";

function normalizeText(value) {
  return String(value || "").trim();
}

function shouldDisableToken(code = "") {
  const key = normalizeText(code).toLowerCase();
  return (
    key.includes("registration-token-not-registered") ||
    key.includes("invalid-registration-token") ||
    key.includes("invalid-argument")
  );
}

export async function sendTeamDiscussionPush({
  recipientUserIds = [],
  threadId = "",
  senderName = "",
  messageBody = "",
} = {}) {
  const uniqueRecipients = [...new Set((Array.isArray(recipientUserIds) ? recipientUserIds : []).map(normalizeText).filter(Boolean))];
  if (uniqueRecipients.length === 0) {
    return { sent: 0, failed: 0, skipped: true };
  }

  const rows = await TeamDiscussionDeviceToken.find({
    userId: { $in: uniqueRecipients },
    isActive: true,
    provider: { $in: ["fcm", "android"] },
  })
    .select("_id token userId")
    .lean();

  const tokens = [...new Set(rows.map((item) => normalizeText(item?.token)).filter(Boolean))];
  if (tokens.length === 0) {
    return { sent: 0, failed: 0, skipped: true };
  }

  const messaging = getFirebaseMessaging();
  if (!messaging) {
    return {
      sent: 0,
      failed: tokens.length,
      skipped: true,
      reason: getFirebaseAdminError() || "Firebase admin not initialized.",
    };
  }

  const body = normalizeText(messageBody) || "Sent an attachment";
  const title = normalizeText(senderName) || "New team message";

  const response = await messaging.sendEachForMulticast({
    tokens,
    notification: { title, body },
    data: {
      type: "team_discussion_message",
      threadId: normalizeText(threadId),
      senderName: title,
      body,
    },
    android: {
      priority: "high",
      notification: {
        channelId: "team_discussion",
        sound: "default",
        icon: "notification_icon",
        color: "#0f172a",
      },
    },
  });

  const inactiveIds = [];
  response.responses.forEach((item, index) => {
    if (item.success) {
      return;
    }
    const code = normalizeText(item?.error?.code);
    if (!shouldDisableToken(code)) {
      return;
    }
    const token = tokens[index];
    const found = rows.find((row) => normalizeText(row?.token) === token);
    if (found?._id) {
      inactiveIds.push(found._id);
    }
  });

  if (inactiveIds.length > 0) {
    await TeamDiscussionDeviceToken.updateMany(
      { _id: { $in: inactiveIds } },
      { $set: { isActive: false, lastError: "Token rejected by FCM." } },
    );
  }

  return {
    sent: Number(response.successCount) || 0,
    failed: Number(response.failureCount) || 0,
    skipped: false,
  };
}
