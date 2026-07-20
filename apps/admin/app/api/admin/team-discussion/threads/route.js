import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import TeamDiscussionMemberState from "@/models/TeamDiscussionMemberState";
import TeamDiscussionThread from "@/models/TeamDiscussionThread";
import User from "@/models/User";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  buildPresenceLookup,
  ensureDefaultTeamDiscussionGroups,
  ensureDirectDiscussionThread,
  getThreadGroupAdminIds,
  isGroupAdmin,
  isThreadParticipant,
  normalizeDiscussionText,
  toObjectId,
  touchDiscussionPresence,
  trimStaleTypingStates,
} from "@/utils/teamDiscussion";
import { ROLE_IDS, isAdminRole, normalizeRoleId } from "@/config/user-access";

const MAX_THREADS = 300;

function normalizeText(value) {
  return String(value || "").trim();
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function uniqueIds(values = []) {
  return [...new Set((Array.isArray(values) ? values : []).map((item) => normalizeText(item)).filter(Boolean))];
}

function buildCustomGroupThreadKey(title = "") {
  const slug = normalizeText(title)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "group";
  return `group:custom:${slug}:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 8)}`;
}

function canBypassGroupAdminRestriction(currentUserRole = "") {
  const role = normalizeRoleId(currentUserRole);
  return role === ROLE_IDS.superAdmin || role === ROLE_IDS.legacyAdmin;
}

function isActiveAdmin(user) {
  const role = normalizeRoleId(user?.roleId || user?.accessRoleId || user?.role);
  return Boolean(
    user?._id &&
      isAdminRole(role) &&
      user?.status !== "inactive" &&
      user?.isActive !== false,
  );
}

function getUserPrimaryRole(user) {
  return normalizeRoleId(user?.roleId || user?.accessRoleId || user?.role);
}

function isBuiltInGroupThread(thread) {
  const key = normalizeText(thread?.threadKey);
  return key === "group:sales" || key === "group:support";
}

function serializeThread({
  thread,
  currentUserId,
  currentUserRole,
  userMap,
  stateMap,
  presenceMap,
}) {
  const threadId = thread?._id?.toString?.() || "";
  const participants = Array.isArray(thread?.participants)
    ? thread.participants
        .map((item) => {
          const participantId = item?.userId?.toString?.() || "";
          if (!participantId) {
            return null;
          }
          const user = userMap.get(participantId) || {};
          const presence = presenceMap.get(participantId) || {};
          return {
            userId: participantId,
            name: normalizeText(user?.name),
            email: normalizeText(user?.email).toLowerCase(),
            roleId: getUserPrimaryRole(user),
            isOnline: presence?.isOnline === true,
            lastActiveAt: presence?.lastActiveAt || null,
          };
        })
        .filter(Boolean)
    : [];

  const counterpart = participants.find((item) => item.userId !== currentUserId) || null;
  const currentState = stateMap.get(threadId) || {};
  const typingStates = trimStaleTypingStates(thread?.typingStates || []);
  const typingUsers = typingStates
    .map((item) => {
      const userId = item?.userId?.toString?.() || "";
      if (!userId || userId === currentUserId) {
        return null;
      }
      const user = userMap.get(userId);
      return {
        userId,
        name: normalizeText(item?.name) || normalizeText(user?.name),
        updatedAt: item?.updatedAt || null,
      };
    })
    .filter(Boolean);
  const groupAdminIds = getThreadGroupAdminIds(thread);
  const canManageGroup =
    normalizeText(thread?.threadType) === "group" &&
    (isGroupAdmin(thread, currentUserId) || canBypassGroupAdminRestriction(currentUserRole));
  const canDeleteGroup =
    normalizeText(thread?.threadType) === "group" &&
    canManageGroup &&
    !isBuiltInGroupThread(thread);

  return {
    id: threadId,
    threadType: normalizeText(thread?.threadType) || "direct",
    threadKey: normalizeText(thread?.threadKey),
    title:
      normalizeText(thread?.title) ||
      (counterpart?.name ? counterpart.name : "Team Discussion"),
    description: normalizeText(thread?.description),
    participants,
    counterpart,
    groupImageUrl: normalizeText(thread?.groupImageUrl),
    groupAdminUserIds: groupAdminIds,
    canManageGroup,
    canDeleteGroup,
    lastMessageAt: thread?.lastMessageAt || null,
    lastMessageText: normalizeDiscussionText(thread?.lastMessageText, 240),
    lastMessageType: normalizeText(thread?.lastMessageType) || "text",
    lastMessageSenderId: thread?.lastMessageSenderId?.toString?.() || "",
    unreadCount: Number(currentState?.unreadCount) || 0,
    isPinned: Boolean(currentState?.isPinned),
    typingUsers,
    updatedAt: thread?.updatedAt || null,
  };
}

export async function GET(request) {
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
    await ensureDefaultTeamDiscussionGroups();

    const currentUserId = normalizeText(auth?.admin?.id);
    const currentUserRole = normalizeRoleId(auth?.admin?.roleId || auth?.admin?.role);
    const currentUserObjectId = toObjectId(currentUserId);
    if (!currentUserObjectId) {
      return NextResponse.json(
        { success: false, message: "Invalid admin context." },
        { status: 400 },
      );
    }

    const search = normalizeText(request.nextUrl.searchParams.get("q")).slice(0, 120);
    const searchRegex = search ? new RegExp(escapeRegex(search), "i") : null;

    const [allAdmins, threads] = await Promise.all([
      User.find({})
        .select("_id name email role roleId accessRoleId status isActive")
        .lean(),
      TeamDiscussionThread.find({
        isActive: true,
        isArchived: false,
        "participants.userId": currentUserObjectId,
      })
        .sort({ lastMessageAt: -1, updatedAt: -1 })
        .limit(MAX_THREADS)
        .lean(),
    ]);

    const activeAdmins = allAdmins.filter(isActiveAdmin);
    const userMap = new Map(
      activeAdmins.map((item) => [item?._id?.toString?.() || "", item]),
    );

    const visibleThreads = threads.filter((thread) =>
      isThreadParticipant(thread, currentUserId),
    );

    const participantIds = new Set();
    visibleThreads.forEach((thread) => {
      (Array.isArray(thread?.participants) ? thread.participants : []).forEach((item) => {
        const id = item?.userId?.toString?.() || "";
        if (id) {
          participantIds.add(id);
        }
      });
    });
    activeAdmins.forEach((user) => {
      const id = user?._id?.toString?.() || "";
      if (id) {
        participantIds.add(id);
      }
    });

    const threadIds = visibleThreads
      .map((item) => item?._id?.toString?.())
      .filter(Boolean);

    const [memberStates, presenceMap] = await Promise.all([
      TeamDiscussionMemberState.find({
        userId: currentUserObjectId,
        threadId: { $in: threadIds.map((id) => toObjectId(id)).filter(Boolean) },
      })
        .select("threadId unreadCount isPinned")
        .lean(),
      buildPresenceLookup([...participantIds]),
    ]);

    const stateMap = new Map(
      memberStates.map((item) => [item?.threadId?.toString?.() || "", item]),
    );

    const threadList = visibleThreads
      .map((thread) =>
        serializeThread({
          thread,
          currentUserId,
          currentUserRole,
          userMap,
          stateMap,
          presenceMap,
        }),
      )
      .filter((thread) => {
        if (!searchRegex) {
          return true;
        }
        if (searchRegex.test(thread.title || "")) {
          return true;
        }
        if (searchRegex.test(thread.lastMessageText || "")) {
          return true;
        }
        return false;
      })
      .sort((left, right) => {
        if (left.isPinned && !right.isPinned) {
          return -1;
        }
        if (!left.isPinned && right.isPinned) {
          return 1;
        }
        const leftTime = left.lastMessageAt ? new Date(left.lastMessageAt).getTime() : 0;
        const rightTime = right.lastMessageAt ? new Date(right.lastMessageAt).getTime() : 0;
        return rightTime - leftTime;
      });

    const directThreadByCounterpart = new Map();
    threadList
      .filter((thread) => thread.threadType === "direct" && thread.counterpart?.userId)
      .forEach((thread) => {
        const counterpartId = thread.counterpart.userId;
        const existing = directThreadByCounterpart.get(counterpartId);
        if (!existing) {
          directThreadByCounterpart.set(counterpartId, thread);
          return;
        }
        const currentTime = thread.lastMessageAt ? new Date(thread.lastMessageAt).getTime() : 0;
        const existingTime = existing.lastMessageAt
          ? new Date(existing.lastMessageAt).getTime()
          : 0;
        if (currentTime > existingTime) {
          directThreadByCounterpart.set(counterpartId, thread);
        }
      });

    const teammates = activeAdmins
      .filter((user) => {
        const id = user?._id?.toString?.() || "";
        if (!id || id === currentUserId) {
          return false;
        }
        if (!searchRegex) {
          return true;
        }
        return (
          searchRegex.test(normalizeText(user?.name)) ||
          searchRegex.test(normalizeText(user?.email))
        );
      })
      .map((user) => {
        const userId = user?._id?.toString?.() || "";
        const presence = presenceMap.get(userId) || {};
        const directThread = directThreadByCounterpart.get(userId);
        return {
          userId,
          name: normalizeText(user?.name),
          email: normalizeText(user?.email).toLowerCase(),
          roleId: getUserPrimaryRole(user),
          isOnline: presence?.isOnline === true,
          lastActiveAt: presence?.lastActiveAt || null,
          directThreadId: directThread?.id || "",
          unreadCount: Number(directThread?.unreadCount) || 0,
        };
      })
      .sort((left, right) => left.name.localeCompare(right.name, "en"));

    return NextResponse.json({
      success: true,
      currentUser: {
        id: currentUserId,
        name: normalizeText(auth?.admin?.name),
        email: normalizeText(auth?.admin?.email).toLowerCase(),
        roleId: normalizeRoleId(auth?.admin?.roleId || auth?.admin?.role),
      },
      teammates,
      threads: threadList,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to load team discussion." },
      { status: 500 },
    );
  }
}

export async function POST(request) {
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

    const body = await request.json();
    const action = normalizeText(body?.action).toLowerCase();

    if (action === "presence_ping") {
      return NextResponse.json({ success: true });
    }

    const currentUserId = normalizeText(auth?.admin?.id);
    const currentUserRole = normalizeRoleId(auth?.admin?.roleId || auth?.admin?.role);
    const currentUserObjectId = toObjectId(currentUserId);
    if (!currentUserObjectId) {
      return NextResponse.json(
        { success: false, message: "Invalid admin context." },
        { status: 400 },
      );
    }

    if (action === "create_group") {
      const title = normalizeDiscussionText(body?.title, 120);
      const description = normalizeDiscussionText(body?.description, 600);
      const groupImageUrl = normalizeText(body?.groupImageUrl).slice(0, 2000);
      if (!title) {
        return NextResponse.json(
          { success: false, message: "Group name is required." },
          { status: 400 },
        );
      }

      const requestedUserIds = uniqueIds(body?.memberUserIds);
      const memberIds = uniqueIds([currentUserId, ...requestedUserIds]);
      if (memberIds.length < 2) {
        return NextResponse.json(
          { success: false, message: "Select at least 2 members for a group." },
          { status: 400 },
        );
      }

      const objectIds = memberIds.map((id) => toObjectId(id)).filter(Boolean);
      const users = await User.find({ _id: { $in: objectIds } })
        .select("_id name email role roleId accessRoleId status isActive")
        .lean();
      const activeUsers = users.filter(isActiveAdmin);
      const activeMap = new Map(activeUsers.map((item) => [item?._id?.toString?.() || "", item]));
      const allValid = memberIds.every((id) => activeMap.has(id));
      if (!allValid) {
        return NextResponse.json(
          { success: false, message: "All selected members must be active team users." },
          { status: 400 },
        );
      }

      const participants = memberIds
        .map((id) => {
          const user = activeMap.get(id);
          return user
            ? {
                userId: user._id,
                roleSnapshot: normalizeRoleId(user?.roleId || user?.accessRoleId || user?.role),
                addedAt: new Date(),
              }
            : null;
        })
        .filter(Boolean);

      const now = new Date();
      const createdThread = await TeamDiscussionThread.create({
        threadType: "group",
        threadKey: buildCustomGroupThreadKey(title),
        title,
        description,
        groupImageUrl,
        participants,
        groupAdminIds: [currentUserObjectId],
        createdBy: currentUserObjectId,
        isActive: true,
        isArchived: false,
        lastMessageAt: now,
        lastMessageText: "Group created",
        lastMessageType: "system",
        lastMessageSenderId: currentUserObjectId,
      });

      await TeamDiscussionMemberState.bulkWrite(
        participants.map((participant) => ({
          updateOne: {
            filter: { threadId: createdThread._id, userId: participant.userId },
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

      return NextResponse.json({
        success: true,
        threadId: createdThread?._id?.toString?.() || "",
      });
    }

    const groupMutationActions = new Set([
      "update_group",
      "add_group_member",
      "remove_group_member",
      "set_group_admin",
      "leave_group",
      "delete_group",
    ]);

    if (groupMutationActions.has(action)) {
      const threadObjectId = toObjectId(body?.threadId);
      if (!threadObjectId) {
        return NextResponse.json(
          { success: false, message: "Invalid group thread." },
          { status: 400 },
        );
      }
      const thread = await TeamDiscussionThread.findById(threadObjectId);
      if (!thread || normalizeText(thread?.threadType) !== "group" || thread.isArchived || thread.isActive === false) {
        return NextResponse.json(
          { success: false, message: "Group not found." },
          { status: 404 },
        );
      }
      if (!isThreadParticipant(thread, currentUserId)) {
        return NextResponse.json({ success: false, message: "Forbidden." }, { status: 403 });
      }
      const canManage =
        isGroupAdmin(thread, currentUserId) || canBypassGroupAdminRestriction(currentUserRole);

      if (action === "leave_group") {
        const adminIds = getThreadGroupAdminIds(thread);
        const isCurrentAdmin = adminIds.includes(currentUserId);
        if (isCurrentAdmin && adminIds.length <= 1) {
          return NextResponse.json(
            { success: false, message: "You are the last group admin. Assign another admin before leaving." },
            { status: 400 },
          );
        }
        const nextParticipants = (Array.isArray(thread.participants) ? thread.participants : []).filter(
          (item) => item?.userId?.toString?.() !== currentUserId,
        );
        if (nextParticipants.length === 0) {
          return NextResponse.json(
            { success: false, message: "Group needs at least one member." },
            { status: 400 },
          );
        }
        thread.participants = nextParticipants;
        thread.groupAdminIds = adminIds
          .filter((id) => id !== currentUserId)
          .map((id) => toObjectId(id))
          .filter(Boolean);
        await thread.save();
        await TeamDiscussionMemberState.deleteOne({ threadId: thread._id, userId: currentUserObjectId });
        return NextResponse.json({ success: true });
      }

      if (!canManage) {
        return NextResponse.json(
          { success: false, message: "Only group admin can manage this group." },
          { status: 403 },
        );
      }

      if (action === "delete_group") {
        if (isBuiltInGroupThread(thread)) {
          return NextResponse.json(
            { success: false, message: "Default team groups cannot be deleted." },
            { status: 400 },
          );
        }
        thread.isActive = false;
        thread.isArchived = true;
        thread.typingStates = [];
        await thread.save();
        await TeamDiscussionMemberState.deleteMany({ threadId: thread._id });
        return NextResponse.json({ success: true });
      }

      if (action === "update_group") {
        const nextTitle = normalizeDiscussionText(body?.title, 120);
        const nextDescription = normalizeDiscussionText(body?.description, 600);
        const nextImageUrl = normalizeText(body?.groupImageUrl).slice(0, 2000);
        if (!nextTitle) {
          return NextResponse.json(
            { success: false, message: "Group name is required." },
            { status: 400 },
          );
        }
        thread.title = nextTitle;
        thread.description = nextDescription;
        thread.groupImageUrl = nextImageUrl;
        await thread.save();
        return NextResponse.json({ success: true });
      }

      const targetUserId = normalizeText(body?.targetUserId);
      const targetUserObjectId = toObjectId(targetUserId);
      if (!targetUserObjectId) {
        return NextResponse.json(
          { success: false, message: "Invalid member." },
          { status: 400 },
        );
      }

      const participantIds = (Array.isArray(thread.participants) ? thread.participants : [])
        .map((item) => item?.userId?.toString?.())
        .filter(Boolean);
      const adminIds = getThreadGroupAdminIds(thread);
      const userDoc = await User.findById(targetUserObjectId)
        .select("_id role roleId accessRoleId status isActive")
        .lean();

      if (action === "add_group_member") {
        if (!isActiveAdmin(userDoc)) {
          return NextResponse.json(
            { success: false, message: "Target member is not active." },
            { status: 400 },
          );
        }
        if (!participantIds.includes(targetUserId)) {
          thread.participants.push({
            userId: targetUserObjectId,
            roleSnapshot: normalizeRoleId(userDoc?.roleId || userDoc?.accessRoleId || userDoc?.role),
            addedAt: new Date(),
          });
          await thread.save();
          await TeamDiscussionMemberState.updateOne(
            { threadId: thread._id, userId: targetUserObjectId },
            {
              $setOnInsert: {
                unreadCount: 0,
                isPinned: false,
                isMuted: false,
              },
            },
            { upsert: true },
          );
        }
        return NextResponse.json({ success: true });
      }

      if (action === "remove_group_member") {
        if (!participantIds.includes(targetUserId)) {
          return NextResponse.json(
            { success: false, message: "Member is not in this group." },
            { status: 400 },
          );
        }
        const nextParticipants = (Array.isArray(thread.participants) ? thread.participants : []).filter(
          (item) => item?.userId?.toString?.() !== targetUserId,
        );
        if (nextParticipants.length === 0) {
          return NextResponse.json(
            { success: false, message: "Group needs at least one member." },
            { status: 400 },
          );
        }
        if (adminIds.includes(targetUserId) && adminIds.length <= 1) {
          return NextResponse.json(
            { success: false, message: "Cannot remove the last group admin." },
            { status: 400 },
          );
        }
        thread.participants = nextParticipants;
        thread.groupAdminIds = adminIds
          .filter((id) => id !== targetUserId)
          .map((id) => toObjectId(id))
          .filter(Boolean);
        await thread.save();
        await TeamDiscussionMemberState.deleteOne({ threadId: thread._id, userId: targetUserObjectId });
        return NextResponse.json({ success: true });
      }

      if (action === "set_group_admin") {
        if (!participantIds.includes(targetUserId)) {
          return NextResponse.json(
            { success: false, message: "Member is not in this group." },
            { status: 400 },
          );
        }
        const enableAdmin = body?.isAdmin === true;
        const nextAdminSet = new Set(adminIds);
        if (enableAdmin) {
          nextAdminSet.add(targetUserId);
        } else {
          if (adminIds.includes(targetUserId) && adminIds.length <= 1) {
            return NextResponse.json(
              { success: false, message: "Group must have at least one admin." },
              { status: 400 },
            );
          }
          nextAdminSet.delete(targetUserId);
        }
        thread.groupAdminIds = [...nextAdminSet]
          .map((id) => toObjectId(id))
          .filter(Boolean);
        await thread.save();
        return NextResponse.json({ success: true });
      }
    }

    if (action !== "open_direct") {
      return NextResponse.json(
        { success: false, message: "Invalid action." },
        { status: 400 },
      );
    }

    const targetUserId = normalizeText(body?.targetUserId);
    const targetUserObjectId = toObjectId(targetUserId);
    if (!targetUserObjectId) {
      return NextResponse.json(
        { success: false, message: "Invalid target user." },
        { status: 400 },
      );
    }

    const targetUser = await User.findById(targetUserObjectId)
      .select("_id name email role roleId accessRoleId status isActive")
      .lean();
    if (!isActiveAdmin(targetUser)) {
      return NextResponse.json(
        { success: false, message: "Target team member is not active." },
        { status: 400 },
      );
    }

    const thread = await ensureDirectDiscussionThread({
      currentUserId,
      targetUserId,
      currentUserRole: auth?.admin?.roleId || auth?.admin?.role,
      targetUserRole: targetUser?.roleId || targetUser?.accessRoleId || targetUser?.role,
    });

    return NextResponse.json({
      success: true,
      threadId: thread?._id?.toString?.() || "",
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, message: normalizeText(error?.message) || "Failed to open direct chat." },
      { status: 400 },
    );
  }
}
