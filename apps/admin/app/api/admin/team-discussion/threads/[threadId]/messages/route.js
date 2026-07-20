import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import TeamDiscussionMemberState from "@/models/TeamDiscussionMemberState";
import TeamDiscussionMessage from "@/models/TeamDiscussionMessage";
import TeamDiscussionThread from "@/models/TeamDiscussionThread";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { uploadBufferToS3 } from "@/utils/s3Storage";
import { sendTeamDiscussionPush } from "@/utils/teamDiscussionPush";
import {
  isThreadParticipant,
  normalizeDiscussionText,
  serializeDiscussionMessage,
  toObjectId,
  touchDiscussionPresence,
} from "@/utils/teamDiscussion";

const DEFAULT_LIMIT = 30;
const MAX_LIMIT = 100;
const MAX_FILES = 5;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MESSAGE_UPLOAD_FOLDER = "team-discussion/messages";

function normalizeText(value) {
  return String(value || "").trim();
}

function parsePositiveInt(value, fallback = DEFAULT_LIMIT) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }
  return parsed;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function uploadAttachments(files = []) {
  if (!Array.isArray(files) || files.length === 0) {
    return [];
  }
  if (files.length > MAX_FILES) {
    throw new Error(`You can upload up to ${MAX_FILES} files in one message.`);
  }

  const uploadedFiles = [];
  for (const file of files) {
    if (!file || typeof file.arrayBuffer !== "function") {
      continue;
    }
    if (Number(file.size) > MAX_FILE_BYTES) {
      throw new Error("Each file must be 10MB or smaller.");
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const uploaded = await uploadBufferToS3({
      buffer,
      contentType: normalizeText(file.type) || "application/octet-stream",
      fileName: normalizeText(file.name) || "discussion-file.bin",
      folder: MESSAGE_UPLOAD_FOLDER,
    });

    uploadedFiles.push({
      key: uploaded.key,
      url: uploaded.url,
      fileName: normalizeText(file.name),
      contentType: normalizeText(file.type) || "application/octet-stream",
      sizeBytes: Number(file.size) || 0,
    });
  }

  return uploadedFiles;
}

async function resolveThreadForRequest({ threadId, currentUserId }) {
  const threadObjectId = toObjectId(threadId);
  if (!threadObjectId) {
    throw new Error("Invalid thread id.");
  }

  const thread = await TeamDiscussionThread.findById(threadObjectId);
  if (!thread || thread.isActive === false || thread.isArchived === true) {
    throw new Error("Thread not found.");
  }
  if (!isThreadParticipant(thread, currentUserId)) {
    throw new Error("You do not have access to this thread.");
  }

  return thread;
}

export async function GET(request, { params }) {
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
    const thread = await resolveThreadForRequest({
      threadId: params?.threadId,
      currentUserId,
    });

    const searchParams = request.nextUrl.searchParams;
    const page = parsePositiveInt(searchParams.get("page"), 1);
    const limit = Math.min(parsePositiveInt(searchParams.get("limit"), DEFAULT_LIMIT), MAX_LIMIT);
    const skip = (page - 1) * limit;
    const queryText = normalizeText(searchParams.get("q")).slice(0, 160);

    const messageFilter = {
      threadId: thread._id,
      isDeleted: false,
      deletedForUserIds: { $ne: currentUserObjectId },
    };
    if (queryText) {
      const regex = new RegExp(escapeRegex(queryText), "i");
      messageFilter.$or = [{ body: regex }, { "attachments.fileName": regex }];
    }

    const [messages, totalCount] = await Promise.all([
      TeamDiscussionMessage.find(messageFilter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      TeamDiscussionMessage.countDocuments(messageFilter),
    ]);

    const sortedMessages = [...messages].reverse();
    const totalPages = totalCount > 0 ? Math.ceil(totalCount / limit) : 0;

    return NextResponse.json({
      success: true,
      thread: {
        id: thread?._id?.toString?.() || "",
        threadType: normalizeText(thread?.threadType) || "direct",
        title: normalizeText(thread?.title),
        participants: (Array.isArray(thread?.participants) ? thread.participants : []).map((item) => ({
          userId: item?.userId?.toString?.() || "",
        })),
      },
      messages: sortedMessages.map((item) =>
        serializeDiscussionMessage(item, currentUserId),
      ),
      pagination: {
        page,
        limit,
        totalCount,
        totalPages,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, message: normalizeText(error?.message) || "Failed to load messages." },
      { status: 400 },
    );
  }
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
        { success: false, message: "Invalid sender context." },
        { status: 400 },
      );
    }

    const thread = await resolveThreadForRequest({
      threadId: params?.threadId,
      currentUserId,
    });

    const contentType = normalizeText(request.headers.get("content-type")).toLowerCase();
    let messageBody = "";
    let attachments = [];
    let replyToMessageId = "";
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      messageBody = normalizeDiscussionText(formData.get("message"), 4000);
      replyToMessageId = normalizeText(formData.get("replyToMessageId"));
      attachments = await uploadAttachments(formData.getAll("attachments"));
    } else {
      const body = await request.json();
      messageBody = normalizeDiscussionText(body?.message, 4000);
      replyToMessageId = normalizeText(body?.replyToMessageId);
      attachments = Array.isArray(body?.attachments)
        ? body.attachments
            .map((item) => ({
              key: normalizeText(item?.key),
              url: normalizeText(item?.url),
              fileName: normalizeText(item?.fileName),
              contentType: normalizeText(item?.contentType),
              sizeBytes: Number(item?.sizeBytes) || 0,
            }))
            .filter((item) => item.url)
        : [];
    }

    if (!messageBody && attachments.length === 0) {
      return NextResponse.json(
        { success: false, message: "Message or attachment is required." },
        { status: 400 },
      );
    }

    let replyTo = null;
    if (replyToMessageId) {
      const replyToObjectId = toObjectId(replyToMessageId);
      if (!replyToObjectId) {
        return NextResponse.json(
          { success: false, message: "Invalid reply target." },
          { status: 400 },
        );
      }

      const original = await TeamDiscussionMessage.findOne({
        _id: replyToObjectId,
        threadId: thread._id,
        isDeleted: false,
      })
        .select("_id senderId senderName body attachments")
        .lean();

      if (!original) {
        return NextResponse.json(
          { success: false, message: "Reply target not found." },
          { status: 400 },
        );
      }

      replyTo = {
        messageId: original?._id || null,
        senderId: original?.senderId || null,
        senderName: normalizeText(original?.senderName),
        body: normalizeDiscussionText(original?.body, 280),
        attachmentName: normalizeText(original?.attachments?.[0]?.fileName),
        attachmentType: normalizeText(original?.attachments?.[0]?.contentType),
      };
    }

    const now = new Date();
    const participants = Array.isArray(thread?.participants) ? thread.participants : [];
    const participantIds = participants
      .map((item) => item?.userId?.toString?.())
      .filter(Boolean);

    const messageType =
      messageBody && attachments.length > 0
        ? "mixed"
        : attachments.length > 0
          ? "file"
          : "text";

    const created = await TeamDiscussionMessage.create({
      threadId: thread._id,
      senderId: currentUserObjectId,
      senderName: normalizeText(auth?.admin?.name),
      messageType,
      body: messageBody,
      attachments,
      replyTo,
      seenBy: [{ userId: currentUserObjectId, seenAt: now }],
      isImportant: false,
      isPinned: false,
      isDeleted: false,
    });

    thread.lastMessageAt = now;
    thread.lastMessageText = messageBody || (attachments[0]?.fileName ? `File: ${attachments[0].fileName}` : "Attachment");
    thread.lastMessageType = messageType;
    thread.lastMessageSenderId = currentUserObjectId;
    thread.typingStates = (Array.isArray(thread.typingStates) ? thread.typingStates : []).filter(
      (item) => item?.userId?.toString?.() !== currentUserId,
    );
    await thread.save();

    const recipientIds = participantIds.filter((id) => id !== currentUserId);

    const stateOps = [];
    stateOps.push({
      updateOne: {
        filter: {
          threadId: thread._id,
          userId: currentUserObjectId,
        },
        update: {
          $set: {
            lastReadAt: now,
            lastVisitedAt: now,
            unreadCount: 0,
          },
          $setOnInsert: {
            isMuted: false,
            isPinned: false,
          },
        },
        upsert: true,
      },
    });

    recipientIds.forEach((id) => {
      const objectId = toObjectId(id);
      if (!objectId) {
        return;
      }
      stateOps.push({
        updateOne: {
          filter: {
            threadId: thread._id,
            userId: objectId,
          },
          update: {
            $inc: { unreadCount: 1 },
            $set: { lastVisitedAt: now },
            $setOnInsert: {
              isMuted: false,
              isPinned: false,
            },
          },
          upsert: true,
        },
      });
    });

    if (stateOps.length > 0) {
      await TeamDiscussionMemberState.bulkWrite(stateOps, { ordered: false });
    }

    try {
      await sendTeamDiscussionPush({
        recipientUserIds: recipientIds,
        threadId: thread?._id?.toString?.() || "",
        senderName: normalizeText(auth?.admin?.name) || "Team member",
        messageBody:
          messageBody ||
          (attachments[0]?.fileName ? `Attachment: ${attachments[0].fileName}` : "Sent an attachment"),
      });
    } catch {
      // Push notification failure should not block message delivery.
    }

    return NextResponse.json({
      success: true,
      message: serializeDiscussionMessage(created.toObject(), currentUserId),
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, message: normalizeText(error?.message) || "Failed to send message." },
      { status: 400 },
    );
  }
}
