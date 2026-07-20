import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import TeamDiscussionMessage from "@/models/TeamDiscussionMessage";
import TeamDiscussionThread from "@/models/TeamDiscussionThread";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  isThreadParticipant,
  normalizeDiscussionText,
  serializeDiscussionMessage,
  toObjectId,
  touchDiscussionPresence,
} from "@/utils/teamDiscussion";

function normalizeText(value) {
  return String(value || "").trim();
}

const EDIT_WINDOW_MS = 5 * 60 * 1000;

async function refreshThreadLastMessage(threadId) {
  const threadObjectId = toObjectId(threadId);
  if (!threadObjectId) {
    return;
  }

  const latestMessage = await TeamDiscussionMessage.findOne({
    threadId: threadObjectId,
    isDeleted: false,
  })
    .sort({ createdAt: -1, _id: -1 })
    .select("_id senderId messageType body attachments createdAt")
    .lean();

  if (!latestMessage) {
    await TeamDiscussionThread.updateOne(
      { _id: threadObjectId },
      {
        $set: {
          lastMessageAt: null,
          lastMessageText: "",
          lastMessageType: "text",
          lastMessageSenderId: null,
        },
      },
    );
    return;
  }

  const lastMessageText =
    normalizeText(latestMessage?.body) ||
    (normalizeText(latestMessage?.attachments?.[0]?.fileName)
      ? `File: ${normalizeText(latestMessage?.attachments?.[0]?.fileName)}`
      : "Attachment");

  await TeamDiscussionThread.updateOne(
    { _id: threadObjectId },
    {
      $set: {
        lastMessageAt: latestMessage?.createdAt || new Date(),
        lastMessageText,
        lastMessageType: normalizeText(latestMessage?.messageType) || "text",
        lastMessageSenderId: latestMessage?.senderId || null,
      },
    },
  );
}

async function resolveMessageWithThread(messageId) {
  const messageObjectId = toObjectId(messageId);
  if (!messageObjectId) {
    throw new Error("Invalid message id.");
  }

  const message = await TeamDiscussionMessage.findById(messageObjectId);
  if (!message || message.isDeleted) {
    throw new Error("Message not found.");
  }

  const thread = await TeamDiscussionThread.findById(message.threadId);
  if (!thread || thread.isActive === false || thread.isArchived === true) {
    throw new Error("Thread not found.");
  }

  return { message, thread };
}

export async function POST(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    await connectToDatabase();
    await touchDiscussionPresence({
      userId: auth?.admin?.id,
      userName: auth?.admin?.name,
    });

    const currentUserId = normalizeText(auth?.admin?.id);
    const currentUserObjectId = toObjectId(currentUserId);
    if (!currentUserObjectId) {
      return NextResponse.json(
        { success: false, message: "Invalid admin context." },
        { status: 400 },
      );
    }

    const { message, thread } = await resolveMessageWithThread(params?.messageId);
    if (!isThreadParticipant(thread, currentUserId)) {
      return NextResponse.json({ success: false, message: "Forbidden." }, { status: 403 });
    }

    const body = await request.json();
    const action = normalizeText(body?.action).toLowerCase();

    if (action === "toggle_important") {
      const setImportant = body?.important === undefined ? !message.isImportant : body?.important === true;
      const importantBy = new Set(
        (Array.isArray(message.importantBy) ? message.importantBy : []).map((item) =>
          item?.toString?.(),
        ),
      );
      if (setImportant) {
        importantBy.add(currentUserId);
      } else {
        importantBy.delete(currentUserId);
      }
      message.importantBy = [...importantBy]
        .map((id) => toObjectId(id))
        .filter(Boolean);
      message.isImportant = message.importantBy.length > 0;
      await message.save();

      return NextResponse.json({
        success: true,
        message: serializeDiscussionMessage(message.toObject(), currentUserId),
      });
    }

    if (action === "toggle_pin") {
      const setPin = body?.pinned === undefined ? !message.isPinned : body?.pinned === true;
      message.isPinned = setPin;
      message.pinnedBy = setPin ? currentUserObjectId : null;
      message.pinnedAt = setPin ? new Date() : null;
      await message.save();

      return NextResponse.json({
        success: true,
        message: serializeDiscussionMessage(message.toObject(), currentUserId),
      });
    }

    if (action === "edit") {
      const isOwnMessage = message?.senderId?.toString?.() === currentUserId;
      if (!isOwnMessage) {
        return NextResponse.json(
          { success: false, message: "Only sender can edit this message." },
          { status: 403 },
        );
      }
      const createdAt = message?.createdAt ? new Date(message.createdAt) : null;
      if (!createdAt || Number.isNaN(createdAt.getTime())) {
        return NextResponse.json(
          { success: false, message: "Invalid message timestamp." },
          { status: 400 },
        );
      }
      if (Date.now() - createdAt.getTime() > EDIT_WINDOW_MS) {
        return NextResponse.json(
          { success: false, message: "Message can be edited only within 5 minutes." },
          { status: 400 },
        );
      }
      const nextText = normalizeDiscussionText(body?.message, 4000);
      if (!nextText) {
        return NextResponse.json(
          { success: false, message: "Edited message cannot be empty." },
          { status: 400 },
        );
      }
      message.body = nextText;
      message.isEdited = true;
      message.editedAt = new Date();
      await message.save();
      await refreshThreadLastMessage(message?.threadId);
      return NextResponse.json({
        success: true,
        message: serializeDiscussionMessage(message.toObject(), currentUserId),
      });
    }

    if (action === "delete") {
      const scope = normalizeText(body?.scope).toLowerCase() || "self";
      if (scope !== "self" && scope !== "both") {
        return NextResponse.json(
          { success: false, message: "Invalid delete scope." },
          { status: 400 },
        );
      }

      if (scope === "both") {
        const isOwnMessage = message?.senderId?.toString?.() === currentUserId;
        if (!isOwnMessage) {
          return NextResponse.json(
            { success: false, message: "Only sender can delete for everyone." },
            { status: 403 },
          );
        }
        const createdAt = message?.createdAt ? new Date(message.createdAt) : null;
        const canDeleteForEveryone =
          createdAt && !Number.isNaN(createdAt.getTime()) && Date.now() - createdAt.getTime() <= 60_000;
        if (!canDeleteForEveryone) {
          return NextResponse.json(
            { success: false, message: "Delete for everyone is allowed only within 1 minute." },
            { status: 400 },
          );
        }

        message.isDeleted = true;
        message.deletedForUserIds = [];
        message.isPinned = false;
        message.pinnedBy = null;
        message.pinnedAt = null;
        message.body = "";
        message.attachments = [];
        message.replyTo = null;
        message.metadata = {
          ...(message?.metadata || {}),
          deletedForEveryoneBy: currentUserId,
          deletedForEveryoneAt: new Date(),
        };
        await message.save();
        await refreshThreadLastMessage(message?.threadId);

        return NextResponse.json({
          success: true,
          action: "delete",
          scope: "both",
          messageId: message?._id?.toString?.() || "",
        });
      }

      const deletedFor = new Set(
        (Array.isArray(message?.deletedForUserIds) ? message.deletedForUserIds : []).map((item) =>
          item?.toString?.(),
        ),
      );
      deletedFor.add(currentUserId);
      message.deletedForUserIds = [...deletedFor]
        .map((id) => toObjectId(id))
        .filter(Boolean);
      message.metadata = {
        ...(message?.metadata || {}),
        deletedForSelfAt: {
          ...(message?.metadata?.deletedForSelfAt || {}),
          [currentUserId]: new Date(),
        },
      };
      await message.save();

      return NextResponse.json({
        success: true,
        action: "delete",
        scope: "self",
        messageId: message?._id?.toString?.() || "",
      });
    }

    return NextResponse.json(
      { success: false, message: "Invalid action." },
      { status: 400 },
    );
  } catch (error) {
    return NextResponse.json(
      { success: false, message: normalizeText(error?.message) || "Failed to update message." },
      { status: 400 },
    );
  }
}
