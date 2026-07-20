import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import TeamDiscussionMemberState from "@/models/TeamDiscussionMemberState";
import TeamDiscussionMessage from "@/models/TeamDiscussionMessage";
import TeamDiscussionThread from "@/models/TeamDiscussionThread";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  isThreadParticipant,
  normalizeDiscussionText,
  toObjectId,
  touchDiscussionPresence,
  trimStaleTypingStates,
} from "@/utils/teamDiscussion";

function normalizeText(value) {
  return String(value || "").trim();
}

async function resolveThread({ threadId, userId }) {
  const objectId = toObjectId(threadId);
  if (!objectId) {
    throw new Error("Invalid thread id.");
  }

  const thread = await TeamDiscussionThread.findById(objectId);
  if (!thread || thread.isActive === false || thread.isArchived === true) {
    throw new Error("Thread not found.");
  }
  if (!isThreadParticipant(thread, userId)) {
    throw new Error("You do not have access to this thread.");
  }
  return thread;
}

export async function POST(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    await connectToDatabase();

    const currentUserId = normalizeText(auth?.admin?.id);
    const currentUserObjectId = toObjectId(currentUserId);
    if (!currentUserObjectId) {
      return NextResponse.json(
        { success: false, message: "Invalid admin context." },
        { status: 400 },
      );
    }

    await touchDiscussionPresence({
      userId: currentUserId,
      userName: auth?.admin?.name,
    });

    const body = await request.json();
    const action = normalizeText(body?.action).toLowerCase();
    const thread = await resolveThread({
      threadId: params?.threadId,
      userId: currentUserId,
    });

    if (action === "read") {
      const now = new Date();
      await TeamDiscussionMessage.updateMany(
        {
          threadId: thread._id,
          senderId: { $ne: currentUserObjectId },
          isDeleted: false,
          "seenBy.userId": { $ne: currentUserObjectId },
        },
        {
          $push: { seenBy: { userId: currentUserObjectId, seenAt: now } },
        },
      );

      await TeamDiscussionMemberState.updateOne(
        {
          threadId: thread._id,
          userId: currentUserObjectId,
        },
        {
          $set: {
            unreadCount: 0,
            lastReadAt: now,
            lastVisitedAt: now,
          },
          $setOnInsert: {
            isMuted: false,
            isPinned: false,
          },
        },
        { upsert: true },
      );

      return NextResponse.json({ success: true });
    }

    if (action === "typing") {
      const typing = body?.typing === true;
      const now = new Date();
      let states = trimStaleTypingStates(thread.typingStates || []);
      states = states.filter((item) => item?.userId?.toString?.() !== currentUserId);
      if (typing) {
        states.push({
          userId: currentUserObjectId,
          name: normalizeDiscussionText(auth?.admin?.name, 120),
          updatedAt: now,
        });
      }
      thread.typingStates = states;
      await thread.save();

      return NextResponse.json({ success: true });
    }

    if (action === "pin_thread") {
      const pin = body?.pin === true;
      await TeamDiscussionMemberState.updateOne(
        {
          threadId: thread._id,
          userId: currentUserObjectId,
        },
        {
          $set: {
            isPinned: pin,
            lastVisitedAt: new Date(),
          },
          $setOnInsert: {
            unreadCount: 0,
            isMuted: false,
          },
        },
        { upsert: true },
      );
      return NextResponse.json({ success: true, isPinned: pin });
    }

    return NextResponse.json(
      { success: false, message: "Invalid action." },
      { status: 400 },
    );
  } catch (error) {
    return NextResponse.json(
      { success: false, message: normalizeText(error?.message) || "Failed to update state." },
      { status: 400 },
    );
  }
}
