import mongoose from "mongoose";
import { ROLE_IDS, isAdminRole, normalizeRoleId } from "@/config/user-access";
import TeamDiscussionMemberState from "@/models/TeamDiscussionMemberState";
import TeamDiscussionPresence from "@/models/TeamDiscussionPresence";
import TeamDiscussionThread from "@/models/TeamDiscussionThread";
import User from "@/models/User";

const ONLINE_WINDOW_MS = 2 * 60 * 1000;
const TYPING_WINDOW_MS = 8 * 1000;

const SALES_GROUP_KEY = "group:sales";
const SUPPORT_GROUP_KEY = "group:support";

function normalizeText(value) {
  return String(value || "").trim();
}

export function normalizeDiscussionText(value, maxLength = 1000) {
  return String(value || "")
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\r\n?/g, "\n")
    .replace(/\u0000/g, "")
    .split("\n")
    .map((line) => line.replace(/\t/g, " ").replace(/[ ]{3,}/g, "  ").trimEnd())
    .join("\n")
    .trim()
    .slice(0, maxLength);
}

export function toObjectId(value) {
  const text = normalizeText(value);
  if (!text || !mongoose.Types.ObjectId.isValid(text)) {
    return null;
  }
  return new mongoose.Types.ObjectId(text);
}

function isActiveAdminUser(user) {
  const role = normalizeRoleId(user?.roleId || user?.accessRoleId || user?.role);
  return Boolean(
    user?._id &&
      isAdminRole(role) &&
      user?.status !== "inactive" &&
      user?.isActive !== false,
  );
}

function toRoleSnapshot(user) {
  return normalizeRoleId(user?.roleId || user?.accessRoleId || user?.role);
}

export function buildDirectThreadKey(userAId, userBId) {
  const left = normalizeText(userAId);
  const right = normalizeText(userBId);
  const pair = [left, right].filter(Boolean).sort((a, b) => a.localeCompare(b));
  if (pair.length !== 2) {
    return "";
  }
  return `direct:${pair[0]}:${pair[1]}`;
}

async function upsertGroupThread({ threadKey, title, description, members }) {
  if (!threadKey || !title) {
    return null;
  }

  const participants = (Array.isArray(members) ? members : [])
    .filter((item) => item?.userId)
    .map((item) => ({
      userId: item.userId,
      roleSnapshot: normalizeText(item.roleSnapshot),
      addedAt: new Date(),
    }));

  if (participants.length === 0) {
    return null;
  }

  const updated = await TeamDiscussionThread.findOneAndUpdate(
    { threadType: "group", threadKey },
    {
      $set: {
        threadType: "group",
        title,
        description: normalizeText(description),
        participants,
        groupAdminIds: participants.map((item) => item.userId),
        isActive: true,
        isArchived: false,
      },
      $setOnInsert: {
        createdBy: null,
      },
    },
    {
      upsert: true,
      new: true,
      setDefaultsOnInsert: true,
    },
  );

  return updated;
}

export async function ensureDefaultTeamDiscussionGroups() {
  const users = await User.find({})
    .select("_id name role roleId accessRoleId status isActive")
    .lean();

  const admins = users.filter(isActiveAdminUser);
  if (admins.length === 0) {
    return [];
  }

  const salesRoleSet = new Set([
    ROLE_IDS.sales,
    ROLE_IDS.manager,
    ROLE_IDS.superAdmin,
    ROLE_IDS.legacyAdmin,
  ]);
  const supportRoleSet = new Set([
    ROLE_IDS.operation,
    ROLE_IDS.manager,
    ROLE_IDS.superAdmin,
    ROLE_IDS.legacyAdmin,
  ]);

  const salesMembers = admins
    .filter((user) => salesRoleSet.has(toRoleSnapshot(user)))
    .map((user) => ({ userId: user._id, roleSnapshot: toRoleSnapshot(user) }));
  const supportMembers = admins
    .filter((user) => supportRoleSet.has(toRoleSnapshot(user)))
    .map((user) => ({ userId: user._id, roleSnapshot: toRoleSnapshot(user) }));

  const groupThreads = await Promise.all([
    upsertGroupThread({
      threadKey: SALES_GROUP_KEY,
      title: "Sales Group",
      description: "Internal group for sales team discussion.",
      members: salesMembers,
    }),
    upsertGroupThread({
      threadKey: SUPPORT_GROUP_KEY,
      title: "Support Group",
      description: "Internal group for support and operations discussion.",
      members: supportMembers,
    }),
  ]);

  return groupThreads.filter(Boolean);
}

export async function touchDiscussionPresence({ userId, userName = "" }) {
  const objectId = toObjectId(userId);
  if (!objectId) {
    return;
  }

  await TeamDiscussionPresence.updateOne(
    { userId: objectId },
    {
      $set: {
        userName: normalizeText(userName),
        lastActiveAt: new Date(),
        isOnline: true,
      },
    },
    { upsert: true },
  );
}

export function isPresenceOnline(lastActiveAt) {
  const date = lastActiveAt ? new Date(lastActiveAt) : null;
  if (!date || Number.isNaN(date.getTime())) {
    return false;
  }
  return Date.now() - date.getTime() <= ONLINE_WINDOW_MS;
}

export async function buildPresenceLookup(userIds = []) {
  const objectIds = (Array.isArray(userIds) ? userIds : [])
    .map((item) => toObjectId(item))
    .filter(Boolean);
  if (objectIds.length === 0) {
    return new Map();
  }

  const rows = await TeamDiscussionPresence.find({ userId: { $in: objectIds } })
    .select("userId userName lastActiveAt isOnline")
    .lean();

  const map = new Map();
  rows.forEach((row) => {
    const key = row?.userId?.toString?.() || "";
    if (!key) {
      return;
    }
    const online = Boolean(row?.isOnline) && isPresenceOnline(row?.lastActiveAt);
    map.set(key, {
      userId: key,
      userName: normalizeText(row?.userName),
      lastActiveAt: row?.lastActiveAt || null,
      isOnline: online,
    });
  });
  return map;
}

export async function ensureDirectDiscussionThread({
  currentUserId,
  targetUserId,
  currentUserRole = "",
  targetUserRole = "",
}) {
  const currentObjectId = toObjectId(currentUserId);
  const targetObjectId = toObjectId(targetUserId);
  if (!currentObjectId || !targetObjectId) {
    throw new Error("Invalid user id.");
  }
  if (String(currentObjectId) === String(targetObjectId)) {
    throw new Error("Cannot open chat with yourself.");
  }

  const threadKey = buildDirectThreadKey(currentObjectId.toString(), targetObjectId.toString());
  if (!threadKey) {
    throw new Error("Invalid direct thread key.");
  }

  let thread = await TeamDiscussionThread.findOne({
    threadType: "direct",
    threadKey,
  });

  if (!thread) {
    thread = await TeamDiscussionThread.create({
      threadType: "direct",
      threadKey,
      participants: [
        { userId: currentObjectId, roleSnapshot: normalizeRoleId(currentUserRole) },
        { userId: targetObjectId, roleSnapshot: normalizeRoleId(targetUserRole) },
      ],
      createdBy: currentObjectId,
      isActive: true,
    });
  } else {
    const existingIds = new Set(
      (Array.isArray(thread.participants) ? thread.participants : []).map((item) =>
        item?.userId?.toString?.(),
      ),
    );
    if (!existingIds.has(currentObjectId.toString())) {
      thread.participants.push({
        userId: currentObjectId,
        roleSnapshot: normalizeRoleId(currentUserRole),
        addedAt: new Date(),
      });
    }
    if (!existingIds.has(targetObjectId.toString())) {
      thread.participants.push({
        userId: targetObjectId,
        roleSnapshot: normalizeRoleId(targetUserRole),
        addedAt: new Date(),
      });
    }
    await thread.save();
  }

  await TeamDiscussionMemberState.bulkWrite(
    [currentObjectId, targetObjectId].map((userId) => ({
      updateOne: {
        filter: {
          threadId: thread._id,
          userId,
        },
        update: {
          $setOnInsert: {
            unreadCount: 0,
            isPinned: false,
            isMuted: false,
          },
        },
        upsert: true,
      },
    })),
    { ordered: false },
  );

  return thread;
}

export function isThreadParticipant(threadDoc, userId) {
  const id = normalizeText(userId);
  if (!id) {
    return false;
  }
  return Boolean(
    (Array.isArray(threadDoc?.participants) ? threadDoc.participants : []).some(
      (item) => item?.userId?.toString?.() === id,
    ),
  );
}

export function getThreadGroupAdminIds(threadDoc = {}) {
  const explicitAdmins = Array.isArray(threadDoc?.groupAdminIds)
    ? threadDoc.groupAdminIds.map((item) => item?.toString?.()).filter(Boolean)
    : [];
  if (explicitAdmins.length > 0) {
    return [...new Set(explicitAdmins)];
  }
  const creatorId = threadDoc?.createdBy?.toString?.() || "";
  if (creatorId) {
    return [creatorId];
  }
  return [];
}

export function isGroupAdmin(threadDoc = {}, userId = "") {
  const safeUserId = normalizeText(userId);
  if (!safeUserId || normalizeText(threadDoc?.threadType) !== "group") {
    return false;
  }
  return getThreadGroupAdminIds(threadDoc).includes(safeUserId);
}

export function trimStaleTypingStates(states = []) {
  const now = Date.now();
  return (Array.isArray(states) ? states : []).filter((item) => {
    const at = item?.updatedAt ? new Date(item.updatedAt) : null;
    if (!at || Number.isNaN(at.getTime())) {
      return false;
    }
    return now - at.getTime() <= TYPING_WINDOW_MS;
  });
}

export function serializeDiscussionMessage(messageDoc = {}, currentUserId = "") {
  const messageId = messageDoc?._id?.toString?.() || "";
  const senderId = messageDoc?.senderId?.toString?.() || "";
  const seenBy = Array.isArray(messageDoc?.seenBy)
    ? messageDoc.seenBy
        .map((item) => ({
          userId: item?.userId?.toString?.() || "",
          seenAt: item?.seenAt || null,
        }))
        .filter((item) => item.userId)
    : [];

  return {
    id: messageId,
    threadId: messageDoc?.threadId?.toString?.() || "",
    senderId,
    senderName: normalizeText(messageDoc?.senderName),
    messageType: normalizeText(messageDoc?.messageType) || "text",
    body: normalizeText(messageDoc?.body),
    attachments: Array.isArray(messageDoc?.attachments)
      ? messageDoc.attachments.map((item) => ({
          key: normalizeText(item?.key),
          url: normalizeText(item?.url),
          fileName: normalizeText(item?.fileName),
          contentType: normalizeText(item?.contentType),
          sizeBytes: Number(item?.sizeBytes) || 0,
        }))
      : [],
    createdAt: messageDoc?.createdAt || null,
    updatedAt: messageDoc?.updatedAt || null,
    seenBy,
    isOwn: Boolean(currentUserId && senderId === currentUserId),
    isImportant: messageDoc?.isImportant === true,
    isPinned: messageDoc?.isPinned === true,
    pinnedAt: messageDoc?.pinnedAt || null,
    isEdited: messageDoc?.isEdited === true,
    editedAt: messageDoc?.editedAt || null,
    replyTo: messageDoc?.replyTo?.messageId
      ? {
          messageId: messageDoc?.replyTo?.messageId?.toString?.() || "",
          senderId: messageDoc?.replyTo?.senderId?.toString?.() || "",
          senderName: normalizeText(messageDoc?.replyTo?.senderName),
          body: normalizeText(messageDoc?.replyTo?.body),
          attachmentName: normalizeText(messageDoc?.replyTo?.attachmentName),
          attachmentType: normalizeText(messageDoc?.replyTo?.attachmentType),
        }
      : null,
  };
}
