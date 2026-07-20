"use client";

import { useEffect, useMemo, useRef, useState } from "react";

const MAX_MESSAGE_ATTACHMENTS = 5;
const MAX_MESSAGE_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const EDIT_MESSAGE_WINDOW_MS = 5 * 60 * 1000;

function normalizeText(value) {
  return String(value || "").trim();
}

function toSafeDate(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) {
    return null;
  }
  return date;
}

function formatDateTime(value) {
  const date = toSafeDate(value);
  if (!date) {
    return "-";
  }
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatRelativeTime(value) {
  const date = toSafeDate(value);
  if (!date) {
    return "Last seen unknown";
  }
  const diffMs = Date.now() - date.getTime();
  if (diffMs < 30_000) {
    return "Last seen just now";
  }
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 60) {
    return `Last seen ${diffMin} min ago`;
  }
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) {
    return `Last seen ${diffHour} hour${diffHour > 1 ? "s" : ""} ago`;
  }
  const diffDay = Math.floor(diffHour / 24);
  return `Last seen ${diffDay} day${diffDay > 1 ? "s" : ""} ago`;
}

function formatFileSize(bytes) {
  const size = Number(bytes) || 0;
  if (size < 1024) {
    return `${size} B`;
  }
  const kb = size / 1024;
  if (kb < 1024) {
    return `${kb.toFixed(1)} KB`;
  }
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

function isImageAttachment(item) {
  return normalizeText(item?.contentType).toLowerCase().startsWith("image/");
}

function isPdfAttachment(item) {
  return normalizeText(item?.contentType).toLowerCase().includes("pdf");
}

function isAudioAttachment(item) {
  return normalizeText(item?.contentType).toLowerCase().startsWith("audio/");
}

function formatDuration(seconds) {
  const total = Math.max(0, Number(seconds) || 0);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function dedupeById(items = []) {
  const map = new Map();
  (Array.isArray(items) ? items : []).forEach((item) => {
    const id = normalizeText(item?.id);
    if (!id) {
      return;
    }
    map.set(id, item);
  });
  return [...map.values()];
}

function renderFormattedInline(text = "", lineKey = "line") {
  const safe = String(text || "");
  const tokenPattern = /(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/g;
  const parts = safe.split(tokenPattern).filter((item) => item !== "");
  return parts.map((part, index) => {
    const key = `${lineKey}-${index}`;
    if (part.startsWith("*") && part.endsWith("*")) {
      return <strong key={key}>{part.slice(1, -1)}</strong>;
    }
    if (part.startsWith("_") && part.endsWith("_")) {
      return <em key={key}>{part.slice(1, -1)}</em>;
    }
    if (part.startsWith("~") && part.endsWith("~")) {
      return <span key={key} className="line-through">{part.slice(1, -1)}</span>;
    }
    return <span key={key}>{part}</span>;
  });
}

function FormattedMessageText({ text = "", className = "" }) {
  const lines = String(text || "").split("\n");
  return (
    <span className={className}>
      {lines.map((line, lineIndex) => (
        <span key={`fmt-line-${lineIndex}`} className="block">
          {renderFormattedInline(line, `fmt-${lineIndex}`)}
        </span>
      ))}
    </span>
  );
}

function ChatThreadRow({
  item,
  active,
  onClick,
}) {
  const unread = Number(item?.unreadCount) || 0;
  const typingLabel =
    Array.isArray(item?.typingUsers) && item.typingUsers.length > 0
      ? `${item.typingUsers.map((entry) => entry.name).filter(Boolean).join(", ")} typing...`
      : "";
  const subtitle = typingLabel || item?.lastMessageText || (item?.threadType === "group" ? "No messages yet" : "Start conversation");
  const counterpart = item?.counterpart || null;
  const online = counterpart?.isOnline === true;

  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full rounded-xl border px-3 py-2 text-left transition ${
        unread > 0
          ? "border-blue-200 bg-blue-50 hover:bg-blue-100"
          : active
            ? "border-slate-300 bg-slate-50"
            : "border-slate-200 bg-white hover:bg-slate-50"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className={`text-sm ${unread > 0 ? "font-bold" : "font-semibold"}`}>
            {item?.title || "Team Discussion"}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {item?.threadType === "direct"
              ? online
                ? "Online"
                : formatRelativeTime(counterpart?.lastActiveAt)
              : `${Number(item?.participants?.length) || 0} members`}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] text-slate-500">
            {item?.lastMessageAt ? formatDateTime(item.lastMessageAt) : "-"}
          </p>
          {unread > 0 ? (
            <span className="mt-1 inline-flex min-w-[20px] items-center justify-center rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
              {unread}
            </span>
          ) : null}
        </div>
      </div>
      <p className={`mt-1 line-clamp-2 text-xs ${typingLabel ? "text-emerald-700" : "text-slate-600"}`}>
        {subtitle}
      </p>
    </button>
  );
}

function AttachmentPreview({ attachment }) {
  if (!attachment?.url) {
    return null;
  }

  if (isImageAttachment(attachment)) {
    return (
      <a href={attachment.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg border border-slate-200">
        <img src={attachment.url} alt={attachment.fileName || "Attachment"} className="max-h-52 w-full object-cover" />
      </a>
    );
  }

  if (isPdfAttachment(attachment)) {
    return (
      <div className="overflow-hidden rounded-lg border border-slate-200">
        <iframe title={attachment.fileName || "PDF Preview"} src={attachment.url} className="h-56 w-full bg-white" />
      </div>
    );
  }

  if (isAudioAttachment(attachment)) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
        <p className="mb-1 text-xs font-semibold text-slate-700">{attachment.fileName || "Voice note"}</p>
        <audio controls src={attachment.url} className="w-full" preload="metadata" />
        <p className="mt-1 text-[11px] text-slate-500">
          {attachment.contentType || "audio"} • {formatFileSize(attachment.sizeBytes)}
        </p>
      </div>
    );
  }

  return (
    <a
      href={attachment.url}
      target="_blank"
      rel="noreferrer"
      className="block rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 hover:bg-slate-100"
    >
      <p className="font-semibold">{attachment.fileName || "File"}</p>
      <p className="text-slate-500">{attachment.contentType || "File"} • {formatFileSize(attachment.sizeBytes)}</p>
      <p className="mt-1 text-blue-700 underline">Open preview</p>
    </a>
  );
}

function SentStatus({ message, participantCount = 1 }) {
  const seenBy = Array.isArray(message?.seenBy) ? message.seenBy : [];
  const senderId = normalizeText(message?.senderId);
  const othersSeenCount = seenBy.filter((entry) => normalizeText(entry?.userId) && normalizeText(entry?.userId) !== senderId).length;
  const requiredSeenCount = Math.max(1, participantCount - 1);
  const fullyRead = othersSeenCount >= requiredSeenCount;

  return (
    <span className={`text-[11px] ${fullyRead ? "text-blue-600" : "text-slate-500"}`}>
      {fullyRead ? "✓✓" : "✓"}
    </span>
  );
}

export default function AdminTeamDiscussionPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [threads, setThreads] = useState([]);
  const [teammates, setTeammates] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [selectedThreadId, setSelectedThreadId] = useState("");
  const [messages, setMessages] = useState([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messageText, setMessageText] = useState("");
  const [chatSearch, setChatSearch] = useState("");
  const [files, setFiles] = useState([]);
  const [sending, setSending] = useState(false);
  const [typing, setTyping] = useState(false);
  const [replyTarget, setReplyTarget] = useState(null);
  const [editingMessageId, setEditingMessageId] = useState("");
  const [deletingMessageId, setDeletingMessageId] = useState("");
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [pendingNewMessageCount, setPendingNewMessageCount] = useState(0);
  const [highlightedMessageId, setHighlightedMessageId] = useState("");
  const [isChatAtBottom, setIsChatAtBottom] = useState(true);
  const [selectedMessageId, setSelectedMessageId] = useState("");
  const [deletePrompt, setDeletePrompt] = useState({
    open: false,
    message: null,
    canDeleteForEveryone: false,
  });
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voicePreviewUrl, setVoicePreviewUrl] = useState("");
  const [notificationPermission, setNotificationPermission] = useState(
    typeof window === "undefined" || typeof Notification === "undefined"
      ? "unsupported"
      : Notification.permission,
  );
  const [groupActionMenuOpen, setGroupActionMenuOpen] = useState(false);
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [groupCreateStep, setGroupCreateStep] = useState("members");
  const [groupMemberSearch, setGroupMemberSearch] = useState("");
  const [groupImageUploading, setGroupImageUploading] = useState(false);
  const [groupForm, setGroupForm] = useState({
    title: "",
    groupImageUrl: "",
    memberUserIds: [],
  });
  const [groupSaving, setGroupSaving] = useState(false);
  const [groupManageOpen, setGroupManageOpen] = useState(false);
  const [groupManageSaving, setGroupManageSaving] = useState(false);
  const [groupManageForm, setGroupManageForm] = useState({
    title: "",
    groupImageUrl: "",
  });

  const firstLoadRef = useRef(true);
  const prevThreadSnapshotRef = useRef(new Map());
  const typingTimeoutRef = useRef(null);
  const messageListRef = useRef(null);
  const messageNodeRefs = useRef(new Map());
  const messagesRef = useRef([]);
  const forceScrollToBottomRef = useRef(false);
  const mediaRecorderRef = useRef(null);
  const recordingStreamRef = useRef(null);
  const recordingChunksRef = useRef([]);
  const recordingTimerRef = useRef(null);
  const discardRecordingRef = useRef(false);
  const activeThreadRef = useRef("");

  const activeThread = useMemo(
    () => threads.find((item) => item.id === selectedThreadId) || null,
    [threads, selectedThreadId],
  );

  const sortedThreads = useMemo(
    () =>
      [...threads].sort((left, right) => {
        if (left?.isPinned && !right?.isPinned) {
          return -1;
        }
        if (!left?.isPinned && right?.isPinned) {
          return 1;
        }
        const leftTime = toSafeDate(left?.lastMessageAt)?.getTime() || 0;
        const rightTime = toSafeDate(right?.lastMessageAt)?.getTime() || 0;
        return rightTime - leftTime;
      }),
    [threads],
  );

  const directThreadByUser = useMemo(() => {
    const map = new Map();
    sortedThreads.forEach((thread) => {
      if (thread?.threadType !== "direct") {
        return;
      }
      const counterpartId = normalizeText(thread?.counterpart?.userId);
      if (!counterpartId || map.has(counterpartId)) {
        return;
      }
      map.set(counterpartId, thread.id);
    });
    return map;
  }, [sortedThreads]);

  const leftRows = useMemo(() => {
    const threadRows = sortedThreads.map((thread) => ({
      rowId: `thread:${thread.id}`,
      rowType: "thread",
      sortTime: toSafeDate(thread?.lastMessageAt)?.getTime() || 0,
      title: normalizeText(thread?.title),
      thread,
    }));

    const memberRows = teammates
      .filter((member) => {
        const userId = normalizeText(member?.userId);
        return userId && !directThreadByUser.has(userId);
      })
      .map((member) => ({
        rowId: `member:${member.userId}`,
        rowType: "member",
        sortTime: 0,
        title: normalizeText(member?.name || member?.email),
        member,
      }));

    return [...threadRows, ...memberRows].sort((left, right) => {
      if (left.sortTime !== right.sortTime) {
        return right.sortTime - left.sortTime;
      }
      return left.title.localeCompare(right.title, "en", { sensitivity: "base" });
    });
  }, [directThreadByUser, sortedThreads, teammates]);

  const unreadTotal = useMemo(
    () => threads.reduce((sum, thread) => sum + (Number(thread?.unreadCount) || 0), 0),
    [threads],
  );
  const activeGroupAdminIds = useMemo(
    () =>
      new Set(
        (Array.isArray(activeThread?.groupAdminUserIds) ? activeThread.groupAdminUserIds : [])
          .map((item) => normalizeText(item))
          .filter(Boolean),
      ),
    [activeThread?.groupAdminUserIds],
  );
  const activeGroupParticipantIds = useMemo(
    () =>
      new Set(
        (Array.isArray(activeThread?.participants) ? activeThread.participants : [])
          .map((item) => normalizeText(item?.userId))
          .filter(Boolean),
      ),
    [activeThread?.participants],
  );
  const currentUserId = normalizeText(currentUser?.id);
  const isCurrentUserGroupAdmin =
    normalizeText(activeThread?.threadType) === "group" &&
    (activeThread?.canManageGroup === true || activeGroupAdminIds.has(currentUserId));
  const addableGroupMembers = useMemo(
    () =>
      teammates.filter((member) => {
        const memberId = normalizeText(member?.userId);
        return memberId && !activeGroupParticipantIds.has(memberId);
      }),
    [teammates, activeGroupParticipantIds],
  );
  const selectedGroupMembers = useMemo(() => {
    const selectedIds = new Set(
      (Array.isArray(groupForm?.memberUserIds) ? groupForm.memberUserIds : [])
        .map((item) => normalizeText(item))
        .filter(Boolean),
    );
    return teammates.filter((member) => selectedIds.has(normalizeText(member?.userId)));
  }, [groupForm?.memberUserIds, teammates]);
  const filteredGroupCreateMembers = useMemo(() => {
    const query = normalizeText(groupMemberSearch).toLowerCase();
    if (!query) {
      return teammates;
    }
    return teammates.filter((member) => {
      const name = normalizeText(member?.name).toLowerCase();
      const email = normalizeText(member?.email).toLowerCase();
      return name.includes(query) || email.includes(query);
    });
  }, [groupMemberSearch, teammates]);
  const teamUserDirectory = useMemo(() => {
    const map = new Map();
    teammates.forEach((member) => {
      const memberId = normalizeText(member?.userId);
      if (!memberId) {
        return;
      }
      map.set(memberId, member);
    });
    const selfId = normalizeText(currentUser?.id);
    if (selfId) {
      map.set(selfId, {
        userId: selfId,
        name: normalizeText(currentUser?.name),
        email: normalizeText(currentUser?.email).toLowerCase(),
      });
    }
    return map;
  }, [currentUser?.email, currentUser?.id, currentUser?.name, teammates]);
  const canDeleteActiveGroup =
    normalizeText(activeThread?.threadType) === "group" &&
    activeThread?.canDeleteGroup === true &&
    isCurrentUserGroupAdmin;

  function getTeamUserLabel(userId = "") {
    const member = teamUserDirectory.get(normalizeText(userId));
    return member?.name || member?.email || normalizeText(userId);
  }

  function resetGroupCreateState() {
    setGroupCreateStep("members");
    setGroupMemberSearch("");
    setGroupForm({ title: "", groupImageUrl: "", memberUserIds: [] });
    setGroupSaving(false);
    setGroupImageUploading(false);
  }

  function openGroupCreateFlow() {
    resetGroupCreateState();
    setGroupModalOpen(true);
    setGroupActionMenuOpen(false);
  }

  function maybeNotifyIncoming(nextThreads) {
    if (notificationPermission !== "granted" || !currentUser?.id) {
      return;
    }

    const selectedId = activeThreadRef.current;
    const nextSnapshot = new Map();
    nextThreads.forEach((item) => {
      const threadId = normalizeText(item?.id);
      if (!threadId) {
        return;
      }
      nextSnapshot.set(threadId, {
        unreadCount: Number(item?.unreadCount) || 0,
        lastMessageAt: item?.lastMessageAt || null,
        lastMessageSenderId: normalizeText(item?.lastMessageSenderId),
      });
    });

    if (firstLoadRef.current) {
      prevThreadSnapshotRef.current = nextSnapshot;
      firstLoadRef.current = false;
      return;
    }

    nextThreads.forEach((item) => {
      const threadId = normalizeText(item?.id);
      if (!threadId) {
        return;
      }
      const previous = prevThreadSnapshotRef.current.get(threadId);
      const nextUnread = Number(item?.unreadCount) || 0;
      const prevUnread = Number(previous?.unreadCount) || 0;
      const changed =
        nextUnread > prevUnread ||
        normalizeText(item?.lastMessageAt) !== normalizeText(previous?.lastMessageAt);
      if (!changed) {
        return;
      }
      if (normalizeText(item?.lastMessageSenderId) === normalizeText(currentUser?.id)) {
        return;
      }
      if (selectedId === threadId && !document.hidden) {
        return;
      }

      const body = normalizeText(item?.lastMessageText) || "New message received";
      try {
        const notification = new Notification(item?.title || "Team Discussion", {
          body,
          icon: "/favicon-laptopex.webp",
          badge: "/favicon-laptopex.webp",
        });
        setTimeout(() => notification.close(), 7000);
      } catch {
        // Ignore notification errors.
      }
    });

    prevThreadSnapshotRef.current = nextSnapshot;
  }

  function getReplyPreviewText(message) {
    if (!message) {
      return "";
    }
    const body = normalizeText(message?.body);
    if (body) {
      return body;
    }
    const attachmentName = normalizeText(message?.attachments?.[0]?.fileName);
    return attachmentName ? `Attachment: ${attachmentName}` : "Attachment";
  }

  function isDeleteForEveryoneAllowed(message) {
    const createdAt = toSafeDate(message?.createdAt);
    return (
      message?.isOwn === true &&
      createdAt &&
      Date.now() - createdAt.getTime() <= 60 * 1000
    );
  }

  function isEditAllowed(message) {
    const createdAt = toSafeDate(message?.createdAt);
    return (
      message?.isOwn === true &&
      createdAt &&
      Date.now() - createdAt.getTime() <= EDIT_MESSAGE_WINDOW_MS
    );
  }

  function selectMessageForReply(message) {
    const safeId = normalizeText(message?.id);
    if (!safeId) {
      return;
    }
    setSelectedMessageId(safeId);
    setReplyTarget({
      id: safeId,
      senderName: message?.isOwn ? "You" : message?.senderName || "Team Member",
      preview: getReplyPreviewText(message),
    });
  }

  function startEditMessage(message) {
    const safeId = normalizeText(message?.id);
    if (!safeId || !isEditAllowed(message)) {
      return;
    }
    setEditingMessageId(safeId);
    setMessageText(normalizeText(message?.body));
    setFiles([]);
    clearVoicePreview();
    setReplyTarget(null);
  }

  function askDeleteScope(message) {
    const safeId = normalizeText(message?.id);
    if (!safeId || deletingMessageId) {
      return;
    }
    setSelectedMessageId(safeId);
    setDeletePrompt({
      open: true,
      message,
      canDeleteForEveryone: isDeleteForEveryoneAllowed(message),
    });
  }

  async function loadThreads({ showLoader = false } = {}) {
    if (showLoader) {
      setLoading(true);
    }
    setError("");
    try {
      const response = await fetch("/api/admin/team-discussion/threads", {
        method: "GET",
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to load team discussion.");
        return;
      }

      const nextThreads = Array.isArray(payload?.threads) ? payload.threads : [];
      const nextTeammates = Array.isArray(payload?.teammates) ? payload.teammates : [];
      setThreads(nextThreads);
      setTeammates(nextTeammates);
      setCurrentUser(payload?.currentUser || null);
      maybeNotifyIncoming(nextThreads);

      if (selectedThreadId && !nextThreads.some((item) => item.id === selectedThreadId)) {
        setSelectedThreadId("");
        setMobileChatOpen(false);
        setMessages([]);
        setSelectedMessageId("");
        setEditingMessageId("");
        setDeletePrompt({ open: false, message: null, canDeleteForEveryone: false });
      }
    } catch {
      setError("Failed to load team discussion.");
    } finally {
      if (showLoader) {
        setLoading(false);
      }
    }
  }

  async function loadMessages(threadId, { query = chatSearch, showLoader = true } = {}) {
    const safeThreadId = normalizeText(threadId);
    if (!safeThreadId) {
      setMessages([]);
      return;
    }
    if (showLoader) {
      setMessagesLoading(true);
    }

    try {
      const params = new URLSearchParams();
      params.set("page", "1");
      params.set("limit", "120");
      if (normalizeText(query)) {
        params.set("q", normalizeText(query));
      }
      const response = await fetch(
        `/api/admin/team-discussion/threads/${encodeURIComponent(safeThreadId)}/messages?${params.toString()}`,
        { method: "GET", cache: "no-store" },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        if (showLoader) {
          setError(payload?.message || "Failed to load messages.");
        }
        return;
      }
      const nextMessages = dedupeById(payload?.messages);
      if (replyTarget?.id) {
        const exists = nextMessages.some((item) => normalizeText(item?.id) === normalizeText(replyTarget.id));
        if (!exists) {
          setReplyTarget(null);
        }
      }
      if (editingMessageId) {
        const exists = nextMessages.some((item) => normalizeText(item?.id) === normalizeText(editingMessageId));
        if (!exists) {
          setEditingMessageId("");
        }
      }
      const previousMessages = messagesRef.current;
      const previousIds = new Set(previousMessages.map((item) => normalizeText(item?.id)));
      const newlyAdded = nextMessages.filter((item) => !previousIds.has(normalizeText(item?.id)));
      const hasIncomingNew = newlyAdded.some((item) => item?.isOwn !== true);
      const listNode = messageListRef.current;
      const nearBottom =
        forceScrollToBottomRef.current ||
        !listNode ||
        listNode.scrollHeight - listNode.scrollTop - listNode.clientHeight < 120;
      const searching = normalizeText(query).length > 0;
      const shouldAutoScroll =
        showLoader || (!searching && (forceScrollToBottomRef.current || nearBottom));

      setMessages(nextMessages);
      if (shouldAutoScroll) {
        const behavior = forceScrollToBottomRef.current || showLoader ? "auto" : "smooth";
        const scrollToLatest = () => {
          const node = messageListRef.current;
          if (!node) {
            return;
          }
          node.scrollTo({
            top: node.scrollHeight,
            behavior,
          });
        };
        setTimeout(scrollToLatest, 30);
        if (showLoader) {
          setTimeout(scrollToLatest, 140);
          setTimeout(scrollToLatest, 320);
        }
        setPendingNewMessageCount(0);
      } else if (newlyAdded.length > 0 && hasIncomingNew) {
        setPendingNewMessageCount((prev) => prev + newlyAdded.length);
      }
      if (forceScrollToBottomRef.current) {
        forceScrollToBottomRef.current = false;
      }

      await fetch(
        `/api/admin/team-discussion/threads/${encodeURIComponent(safeThreadId)}/state`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "read" }),
        },
      );
    } catch {
      if (showLoader) {
        setError("Failed to load messages.");
      }
    } finally {
      if (showLoader) {
        setMessagesLoading(false);
      }
    }
  }

  async function openDirectChat(userId) {
    const safeUserId = normalizeText(userId);
    if (!safeUserId) {
      return;
    }
    setGroupActionMenuOpen(false);
    setError("");
    try {
      const response = await fetch("/api/admin/team-discussion/threads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "open_direct",
          targetUserId: safeUserId,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success || !payload?.threadId) {
        setError(payload?.message || "Failed to open direct chat.");
        return;
      }
      const threadId = normalizeText(payload.threadId);
      setSelectedThreadId(threadId);
      setMobileChatOpen(true);
      await loadThreads();
      await loadMessages(threadId, { showLoader: true });
    } catch {
      setError("Failed to open direct chat.");
    }
  }

  async function createGroupThread() {
    const title = normalizeText(groupForm.title);
    if (!title) {
      setError("Group name is required.");
      return;
    }
    if (!Array.isArray(groupForm.memberUserIds) || groupForm.memberUserIds.length === 0) {
      setError("Select at least one member.");
      return;
    }
    setGroupSaving(true);
    setError("");
    try {
      const response = await fetch("/api/admin/team-discussion/threads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_group",
          title,
          groupImageUrl: normalizeText(groupForm.groupImageUrl),
          memberUserIds: groupForm.memberUserIds,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success || !payload?.threadId) {
        setError(payload?.message || "Failed to create group.");
        return;
      }
      const threadId = normalizeText(payload.threadId);
      setGroupModalOpen(false);
      setGroupCreateStep("members");
      setGroupMemberSearch("");
      setGroupForm({ title: "", groupImageUrl: "", memberUserIds: [] });
      setSelectedThreadId(threadId);
      setMobileChatOpen(true);
      await loadThreads();
      await loadMessages(threadId, { showLoader: true });
    } catch {
      setError("Failed to create group.");
    } finally {
      setGroupSaving(false);
    }
  }

  async function uploadGroupImage(file, mode = "create") {
    if (!file) {
      return;
    }
    setGroupImageUploading(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "team-discussion/groups");
      const response = await fetch("/api/admin/uploads", {
        method: "POST",
        body: formData,
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success || !payload?.file?.url) {
        setError(payload?.message || "Failed to upload group icon.");
        return;
      }
      const nextUrl = normalizeText(payload?.file?.url);
      if (!nextUrl) {
        setError("Failed to upload group icon.");
        return;
      }
      if (mode === "manage") {
        setGroupManageForm((prev) => ({ ...prev, groupImageUrl: nextUrl }));
      } else {
        setGroupForm((prev) => ({ ...prev, groupImageUrl: nextUrl }));
      }
    } catch {
      setError("Failed to upload group icon.");
    } finally {
      setGroupImageUploading(false);
    }
  }

  async function updateActiveGroup(payload = {}) {
    const safeThreadId = normalizeText(activeThread?.id);
    if (!safeThreadId) {
      return false;
    }
    setGroupManageSaving(true);
    setError("");
    try {
      const response = await fetch("/api/admin/team-discussion/threads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_group",
          threadId: safeThreadId,
          ...payload,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to update group.");
        return false;
      }
      await loadThreads();
      return true;
    } catch {
      setError("Failed to update group.");
      return false;
    } finally {
      setGroupManageSaving(false);
    }
  }

  async function mutateGroupMembership(action, targetUserId, extra = {}) {
    const safeThreadId = normalizeText(activeThread?.id);
    const safeTarget = normalizeText(targetUserId);
    if (!safeThreadId || !safeTarget) {
      return false;
    }
    setGroupManageSaving(true);
    setError("");
    try {
      const response = await fetch("/api/admin/team-discussion/threads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          threadId: safeThreadId,
          targetUserId: safeTarget,
          ...extra,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to update group.");
        return false;
      }
      await Promise.all([loadThreads(), loadMessages(safeThreadId, { showLoader: false })]);
      return true;
    } catch {
      setError("Failed to update group.");
      return false;
    } finally {
      setGroupManageSaving(false);
    }
  }

  async function leaveActiveGroup() {
    const safeThreadId = normalizeText(activeThread?.id);
    if (!safeThreadId) {
      return;
    }
    setGroupManageSaving(true);
    setError("");
    try {
      const response = await fetch("/api/admin/team-discussion/threads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "leave_group",
          threadId: safeThreadId,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to leave group.");
        return;
      }
      setGroupManageOpen(false);
      setSelectedThreadId("");
      setMobileChatOpen(false);
      await loadThreads();
    } catch {
      setError("Failed to leave group.");
    } finally {
      setGroupManageSaving(false);
    }
  }

  async function deleteActiveGroup() {
    const safeThreadId = normalizeText(activeThread?.id);
    if (!safeThreadId || !canDeleteActiveGroup) {
      return;
    }
    const confirmed = typeof window === "undefined"
      ? false
      : window.confirm("Delete this group permanently for all members?");
    if (!confirmed) {
      return;
    }
    setGroupManageSaving(true);
    setError("");
    try {
      const response = await fetch("/api/admin/team-discussion/threads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "delete_group",
          threadId: safeThreadId,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to delete group.");
        return;
      }
      setGroupManageOpen(false);
      setSelectedThreadId("");
      setMobileChatOpen(false);
      setMessages([]);
      await loadThreads();
    } catch {
      setError("Failed to delete group.");
    } finally {
      setGroupManageSaving(false);
    }
  }

  async function setTypingState(nextTyping) {
    const safeThreadId = normalizeText(selectedThreadId);
    if (!safeThreadId) {
      return;
    }
    try {
      await fetch(
        `/api/admin/team-discussion/threads/${encodeURIComponent(safeThreadId)}/state`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "typing",
            typing: nextTyping === true,
          }),
        },
      );
    } catch {
      // Ignore typing update failure.
    }
  }

  function onMessageInputChange(value) {
    setMessageText(value);
    if (!typing) {
      setTyping(true);
      setTypingState(true);
    }
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = setTimeout(() => {
      setTyping(false);
      setTypingState(false);
    }, 1800);
  }

  function onComposerKeyDown(event) {
    if (event.key !== "Enter") {
      return;
    }
    if (event.nativeEvent?.isComposing) {
      return;
    }
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      sendMessage();
    }
  }

  async function sendMessage() {
    const safeThreadId = normalizeText(selectedThreadId);
    if (!safeThreadId || sending || isRecordingVoice) {
      return;
    }
    const trimmed = normalizeText(messageText);
    const isEditing = Boolean(normalizeText(editingMessageId));
    if (!trimmed && files.length === 0) {
      return;
    }
    if (isEditing && !trimmed) {
      setError("Edited message cannot be empty.");
      return;
    }

    setSending(true);
    setError("");
    try {
      if (isEditing) {
        const response = await fetch(
          `/api/admin/team-discussion/messages/${encodeURIComponent(editingMessageId)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "edit",
              message: trimmed,
            }),
          },
        );
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload?.success) {
          setError(payload?.message || "Failed to edit message.");
          return;
        }
        setMessages((previous) =>
          previous.map((item) => (normalizeText(item?.id) === normalizeText(editingMessageId) ? payload.message : item)),
        );
        setEditingMessageId("");
        setMessageText("");
        await Promise.all([loadThreads(), loadMessages(safeThreadId, { showLoader: false })]);
        return;
      }

      const formData = new FormData();
      formData.append("message", trimmed);
      if (replyTarget?.id) {
        formData.append("replyToMessageId", replyTarget.id);
      }
      files.forEach((file) => {
        formData.append("attachments", file);
      });

      const response = await fetch(
        `/api/admin/team-discussion/threads/${encodeURIComponent(safeThreadId)}/messages`,
        {
          method: "POST",
          body: formData,
        },
      );
      if (response.status === 413) {
        setError("Selected file is too large. Please keep each file below 10MB.");
        return;
      }
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to send message.");
        return;
      }

      setMessageText("");
      setFiles([]);
      setEditingMessageId("");
      setReplyTarget(null);
      clearVoicePreview();
      setTyping(false);
      forceScrollToBottomRef.current = true;
      await setTypingState(false);
      await Promise.all([loadThreads(), loadMessages(safeThreadId, { showLoader: false })]);
    } catch {
      setError("Failed to send message.");
    } finally {
      setSending(false);
    }
  }

  async function toggleMessageAction(messageId, actionName, currentKey, payloadKey) {
    const safeId = normalizeText(messageId);
    if (!safeId) {
      return;
    }
    try {
      const current = messages.find((item) => item.id === safeId);
      const response = await fetch(
        `/api/admin/team-discussion/messages/${encodeURIComponent(safeId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: actionName,
            [payloadKey]: current ? !current[currentKey] : true,
          }),
        },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success || !payload?.message) {
        return;
      }

      setMessages((previous) =>
        previous.map((item) => (item.id === safeId ? payload.message : item)),
      );
      loadThreads();
    } catch {
      // Ignore non-blocking toggle errors.
    }
  }

  async function handleDeleteMessage(message, scope = "self") {
    const safeId = normalizeText(message?.id);
    if (!safeId || deletingMessageId) {
      return;
    }

    setDeletingMessageId(safeId);
    setDeletePrompt({ open: false, message: null, canDeleteForEveryone: false });
    setError("");
    try {
      const response = await fetch(
        `/api/admin/team-discussion/messages/${encodeURIComponent(safeId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "delete",
            scope,
          }),
        },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(payload?.message || "Failed to delete message.");
        return;
      }

      setMessages((previous) => previous.filter((item) => normalizeText(item?.id) !== safeId));
      setSelectedMessageId((previous) => (previous === safeId ? "" : previous));
      if (normalizeText(replyTarget?.id) === safeId) {
        setReplyTarget(null);
      }
      await Promise.all([loadThreads(), loadMessages(selectedThreadId, { showLoader: false })]);
    } catch {
      setError("Failed to delete message.");
    } finally {
      setDeletingMessageId("");
    }
  }

  async function toggleThreadPin() {
    const safeThreadId = normalizeText(selectedThreadId);
    if (!safeThreadId || !activeThread) {
      return;
    }
    try {
      const response = await fetch(
        `/api/admin/team-discussion/threads/${encodeURIComponent(safeThreadId)}/state`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "pin_thread",
            pin: !activeThread?.isPinned,
          }),
        },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        return;
      }
      loadThreads();
    } catch {
      // Ignore pin failures.
    }
  }

  async function requestNotificationPermission() {
    if (typeof Notification === "undefined") {
      setNotificationPermission("unsupported");
      return;
    }
    const permission = await Notification.requestPermission();
    setNotificationPermission(permission);
  }

  function clearVoicePreview() {
    setVoicePreviewUrl((previous) => {
      if (previous) {
        URL.revokeObjectURL(previous);
      }
      return "";
    });
  }

  function stopRecordingTimer() {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
  }

  function stopRecordingTracks() {
    if (recordingStreamRef.current) {
      recordingStreamRef.current.getTracks().forEach((track) => track.stop());
      recordingStreamRef.current = null;
    }
  }

  function buildVoiceFile(blob) {
    const mime = normalizeText(blob?.type).toLowerCase() || "audio/webm";
    let ext = "webm";
    if (mime.includes("ogg")) {
      ext = "ogg";
    } else if (mime.includes("mp4") || mime.includes("m4a")) {
      ext = "m4a";
    } else if (mime.includes("mpeg") || mime.includes("mp3")) {
      ext = "mp3";
    } else if (mime.includes("wav")) {
      ext = "wav";
    }
    const now = new Date();
    const stamp = now.toISOString().replace(/[:.]/g, "-");
    return new File([blob], `voice-note-${stamp}.${ext}`, {
      type: mime || "audio/webm",
      lastModified: now.getTime(),
    });
  }

  function attachVoiceNoteFile(file, previewUrl) {
    if (!file) {
      return;
    }
    if (Number(file.size) > MAX_MESSAGE_ATTACHMENT_BYTES) {
      setError("Voice note is too large. Keep it below 10MB.");
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
      return;
    }
    setFiles((previous) => {
      if (previous.length >= MAX_MESSAGE_ATTACHMENTS) {
        setError(`You can attach up to ${MAX_MESSAGE_ATTACHMENTS} files in one message.`);
        if (previewUrl) {
          URL.revokeObjectURL(previewUrl);
        }
        return previous;
      }
      setError("");
      clearVoicePreview();
      setVoicePreviewUrl(previewUrl || "");
      return [...previous, file];
    });
  }

  async function startVoiceRecording() {
    if (isRecordingVoice) {
      return;
    }
    if (typeof window === "undefined" || typeof navigator === "undefined") {
      setError("Voice recording is not available on this device.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Voice recording is not supported in this browser.");
      return;
    }

    try {
      setError("");
      clearVoicePreview();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const supportedMimeTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/ogg;codecs=opus",
        "audio/mp4",
      ];
      const selectedMimeType = supportedMimeTypes.find(
        (item) => typeof MediaRecorder.isTypeSupported === "function" && MediaRecorder.isTypeSupported(item),
      );
      const recorder = selectedMimeType
        ? new MediaRecorder(stream, { mimeType: selectedMimeType })
        : new MediaRecorder(stream);

      recordingStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      recordingChunksRef.current = [];
      discardRecordingRef.current = false;
      setRecordingSeconds(0);
      setIsRecordingVoice(true);

      recorder.ondataavailable = (event) => {
        if (event?.data && event.data.size > 0) {
          recordingChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        stopRecordingTimer();
        mediaRecorderRef.current = null;
        const shouldDiscard = discardRecordingRef.current;
        discardRecordingRef.current = false;
        stopRecordingTracks();
        setIsRecordingVoice(false);
        setRecordingSeconds(0);

        if (shouldDiscard) {
          recordingChunksRef.current = [];
          return;
        }

        if (!Array.isArray(recordingChunksRef.current) || recordingChunksRef.current.length === 0) {
          setError("Voice note is empty. Please record again.");
          return;
        }

        const blob = new Blob(recordingChunksRef.current, {
          type: normalizeText(recorder.mimeType) || "audio/webm",
        });
        recordingChunksRef.current = [];
        const file = buildVoiceFile(blob);
        const previewUrl = URL.createObjectURL(blob);
        attachVoiceNoteFile(file, previewUrl);
      };

      recorder.start(700);
      stopRecordingTimer();
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((previous) => previous + 1);
      }, 1000);
    } catch {
      stopRecordingTimer();
      stopRecordingTracks();
      mediaRecorderRef.current = null;
      recordingChunksRef.current = [];
      setIsRecordingVoice(false);
      setRecordingSeconds(0);
      setError("Microphone access denied or unavailable.");
    }
  }

  function stopVoiceRecording({ discard = false } = {}) {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === "inactive") {
      discardRecordingRef.current = false;
      stopRecordingTimer();
      stopRecordingTracks();
      mediaRecorderRef.current = null;
      setIsRecordingVoice(false);
      setRecordingSeconds(0);
      return;
    }
    discardRecordingRef.current = discard === true;
    recorder.stop();
  }

  useEffect(() => {
    loadThreads({ showLoader: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    activeThreadRef.current = normalizeText(selectedThreadId);
  }, [selectedThreadId]);

  useEffect(() => {
    if (!groupManageOpen || normalizeText(activeThread?.threadType) !== "group") {
      return;
    }
    setGroupManageForm({
      title: normalizeText(activeThread?.title),
      groupImageUrl: normalizeText(activeThread?.groupImageUrl),
    });
  }, [
    groupManageOpen,
    activeThread?.id,
    activeThread?.threadType,
    activeThread?.title,
    activeThread?.groupImageUrl,
  ]);

  useEffect(() => {
    if (!selectedThreadId) {
      return;
    }
    stopVoiceRecording({ discard: true });
    setFiles([]);
    setReplyTarget(null);
    setEditingMessageId("");
    setSelectedMessageId("");
    setDeletePrompt({ open: false, message: null, canDeleteForEveryone: false });
    clearVoicePreview();
    setPendingNewMessageCount(0);
    setHighlightedMessageId("");
    messageNodeRefs.current.clear();
    forceScrollToBottomRef.current = true;
    loadMessages(selectedThreadId, { query: chatSearch, showLoader: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedThreadId]);

  useEffect(() => {
    if (!selectedThreadId) {
      return undefined;
    }
    const timer = setTimeout(() => {
      loadMessages(selectedThreadId, { query: chatSearch, showLoader: true });
    }, 280);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatSearch]);

  useEffect(() => {
    const threadsPoll = setInterval(() => {
      loadThreads();
    }, 5000);

    return () => clearInterval(threadsPoll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notificationPermission, currentUser?.id, selectedThreadId]);

  useEffect(() => {
    if (!selectedThreadId) {
      return undefined;
    }
    const messagesPoll = setInterval(() => {
      loadMessages(selectedThreadId, { showLoader: false });
    }, 4500);
    return () => clearInterval(messagesPoll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedThreadId, chatSearch]);

  useEffect(() => {
    const presencePing = setInterval(() => {
      fetch("/api/admin/team-discussion/threads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "presence_ping" }),
      }).catch(() => {});
    }, 30000);
    return () => clearInterval(presencePing);
  }, []);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      stopVoiceRecording({ discard: true });
      clearVoicePreview();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pinnedMessages = useMemo(
    () => messages.filter((item) => item?.isPinned === true),
    [messages],
  );
  
  function handleAttachmentSelection(fileList) {
    const nextFiles = Array.from(fileList || []);
    if (nextFiles.length === 0) {
      return;
    }
    const oversized = nextFiles.find((file) => Number(file?.size) > MAX_MESSAGE_ATTACHMENT_BYTES);
    if (oversized) {
      setError("Each file must be 10MB or smaller.");
      return;
    }
    if (nextFiles.length > MAX_MESSAGE_ATTACHMENTS) {
      setError(`You can attach up to ${MAX_MESSAGE_ATTACHMENTS} files in one message.`);
      return;
    }
    setError("");
    clearVoicePreview();
    setFiles(nextFiles);
  }

  function appendAttachments(fileList) {
    const nextFiles = Array.from(fileList || []).filter(Boolean);
    if (nextFiles.length === 0) {
      return false;
    }
    const oversized = nextFiles.find((file) => Number(file?.size) > MAX_MESSAGE_ATTACHMENT_BYTES);
    if (oversized) {
      setError("Each file must be 10MB or smaller.");
      return false;
    }
    let appended = false;
    setFiles((previous) => {
      if (previous.length + nextFiles.length > MAX_MESSAGE_ATTACHMENTS) {
        setError(`You can attach up to ${MAX_MESSAGE_ATTACHMENTS} files in one message.`);
        return previous;
      }
      appended = true;
      setError("");
      return [...previous, ...nextFiles];
    });
    return appended;
  }

  function handleComposerPaste(event) {
    const clipboard = event?.clipboardData;
    if (!clipboard?.items || clipboard.items.length === 0) {
      return;
    }
    const clipboardFiles = Array.from(clipboard.items)
      .filter((item) => item?.kind === "file")
      .map((item) => item.getAsFile?.())
      .filter(Boolean);
    if (clipboardFiles.length === 0) {
      return;
    }
    const imageFiles = clipboardFiles.filter((file) =>
      normalizeText(file?.type).toLowerCase().startsWith("image/"),
    );
    const filesToAttach = imageFiles.length > 0 ? imageFiles : clipboardFiles;
    event.preventDefault();
    appendAttachments(filesToAttach);
  }

  const chatParticipantCount = Math.max(1, Number(activeThread?.participants?.length) || 1);
  
  function handleMessageScroll() {
    const node = messageListRef.current;
    if (!node) {
      return;
    }
    const nearBottom = node.scrollHeight - node.scrollTop - node.clientHeight < 120;
    setIsChatAtBottom(nearBottom);
    if (nearBottom) {
      setPendingNewMessageCount(0);
    }
  }

  function scrollToLatest() {
    const node = messageListRef.current;
    if (!node) {
      return;
    }
    node.scrollTo({
      top: node.scrollHeight,
      behavior: "smooth",
    });
    setIsChatAtBottom(true);
    setPendingNewMessageCount(0);
  }

  function goToMessage(messageId) {
    const safeId = normalizeText(messageId);
    if (!safeId) {
      return;
    }
    const node = messageNodeRefs.current.get(safeId);
    if (!node) {
      return;
    }
    node.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedMessageId(safeId);
    setTimeout(() => {
      setHighlightedMessageId((current) => (current === safeId ? "" : current));
    }, 1500);
  }

  return (
    <section className="h-screen">
      {error ? (
        <p className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </p>
      ) : null}

      <div className="grid h-full min-h-0 items-stretch gap-3 lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)]">
        <aside className={`${mobileChatOpen ? "hidden lg:flex" : "flex"} h-full min-h-0 flex-col gap-3`}>
          <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white">
                Unread: {unreadTotal}
              </span>
              <div className="flex items-center gap-2">
                {notificationPermission !== "granted" ? (
                  <button
                    type="button"
                    onClick={requestNotificationPermission}
                    className="rounded-lg border border-blue-300 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                  >
                    Enable Notifications
                  </button>
                ) : (
                  <span className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                    Notifications Enabled
                  </span>
                )}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setGroupActionMenuOpen((prev) => !prev)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-base font-bold text-slate-700 hover:bg-slate-100"
                    aria-label="Open actions"
                    title="More actions"
                  >
                    ⋮
                  </button>
                  {groupActionMenuOpen ? (
                    <div className="absolute right-0 top-10 z-30 w-44 rounded-lg border border-slate-200 bg-white p-1 shadow-xl">
                      <button
                        type="button"
                        onClick={openGroupCreateFlow}
                        className="block w-full rounded-md px-2 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Create Group
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </div>

          <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-3 py-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Team Members
              </p>
            </div>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
              {loading && leftRows.length === 0 ? (
                <p className="text-sm text-slate-500">Loading discussions...</p>
              ) : leftRows.length === 0 ? (
                <p className="text-xs text-slate-500">No team member found.</p>
              ) : (
                leftRows.map((row) =>
                  row.rowType === "thread" ? (
                    <ChatThreadRow
                      key={row.rowId}
                      item={row.thread}
                      active={row.thread.id === selectedThreadId}
                      onClick={() => {
                        setGroupActionMenuOpen(false);
                        setSelectedThreadId(row.thread.id);
                        setMobileChatOpen(true);
                      }}
                    />
                  ) : (
                    <button
                      key={row.rowId}
                      type="button"
                      onClick={() => openDirectChat(row.member.userId)}
                      className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-left transition hover:bg-slate-50"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          {row.member.name || row.member.email}
                        </p>
                        <p className="text-xs text-slate-500">{row.member.email}</p>
                        <p className="text-[11px] text-slate-500">
                          {row.member.isOnline ? "Online" : formatRelativeTime(row.member.lastActiveAt)}
                        </p>
                        <p className="mt-0.5 text-[11px] font-medium text-slate-500">Start conversation</p>
                      </div>
                      {Number(row.member.unreadCount) > 0 ? (
                        <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                          {row.member.unreadCount}
                        </span>
                      ) : null}
                    </button>
                  ),
                )
              )}
            </div>
          </div>
        </aside>

        <section className={`h-full min-h-0 rounded-2xl border border-slate-200 bg-white shadow-sm ${mobileChatOpen ? "block" : "hidden lg:block"} lg:sticky lg:top-0`}>
          {!activeThread ? (
            <div className="flex h-full items-center justify-center p-6">
              <p className="text-sm text-slate-600">Select a team member or group to start discussion.</p>
            </div>
          ) : (
            <div className="relative flex h-full min-h-0 flex-col">
              <div className="sticky top-0 z-10 border-b border-slate-200 bg-white px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMobileChatOpen(false)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 lg:hidden"
                    >
                      ←
                    </button>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{activeThread.title}</p>
                      <p className="text-xs text-slate-500">
                        {activeThread.threadType === "direct"
                          ? activeThread.counterpart?.isOnline
                            ? "Online"
                            : formatRelativeTime(activeThread.counterpart?.lastActiveAt)
                          : `${Number(activeThread?.participants?.length) || 0} members`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={chatSearch}
                      onChange={(event) => setChatSearch(event.target.value)}
                      placeholder="Search in chat"
                      className="hidden w-[180px] rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 md:block md:w-56"
                    />
                    <button
                      type="button"
                      onClick={toggleThreadPin}
                      className={`hidden rounded-lg border px-2.5 py-1.5 text-xs font-semibold md:inline-flex ${
                        activeThread?.isPinned
                          ? "border-amber-300 bg-amber-50 text-amber-700"
                          : "border-slate-300 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {activeThread?.isPinned ? "Unpin Chat" : "Pin Chat"}
                    </button>
                    {activeThread?.threadType === "group" ? (
                      <button
                        type="button"
                        onClick={() => setGroupManageOpen(true)}
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        {isCurrentUserGroupAdmin ? "Manage Group" : "Group Info"}
                      </button>
                    ) : null}
                  </div>
                </div>
                {Array.isArray(activeThread?.typingUsers) && activeThread.typingUsers.length > 0 ? (
                  <p className="mt-1 text-xs font-medium text-emerald-700">
                    {activeThread.typingUsers.map((entry) => entry.name).filter(Boolean).join(", ")} is typing...
                  </p>
                ) : null}
              </div>

              {pinnedMessages.length > 0 ? (
                <div className="border-b border-amber-200 bg-amber-50 px-4 py-2">
                  <p className="text-xs font-semibold text-amber-800">Pinned Messages</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {pinnedMessages.slice(0, 4).map((item) => (
                      <button
                        key={`pinned-${item.id}`}
                        type="button"
                        onClick={() => goToMessage(item.id)}
                        className="max-w-full rounded border border-amber-300 bg-white px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                        title="Jump to pinned message"
                      >
                        {normalizeText(item.body) || item.attachments?.[0]?.fileName || "Message"}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              <div
                ref={messageListRef}
                onScroll={handleMessageScroll}
                className="min-h-0 flex-1 overflow-y-auto bg-slate-50 px-3 py-3"
              >
                {messagesLoading ? (
                  <p className="text-sm text-slate-500">Loading messages...</p>
                ) : messages.length === 0 ? (
                  <p className="text-sm text-slate-500">No messages yet.</p>
                ) : (
                  <div className="space-y-3">
                    {messages.map((message) => {
                      const own = message?.isOwn === true;
                      const messageSelected = normalizeText(selectedMessageId) === normalizeText(message?.id);
                      return (
                        <div key={message.id} className={`flex ${own ? "justify-end" : "justify-start"}`}>
                          <div
                            ref={(node) => {
                              const safeId = normalizeText(message?.id);
                              if (!safeId) {
                                return;
                              }
                              if (node) {
                                messageNodeRefs.current.set(safeId, node);
                              } else {
                                messageNodeRefs.current.delete(safeId);
                              }
                            }}
                            onClick={() => {
                              const safeId = normalizeText(message?.id);
                              if (!safeId) {
                                return;
                              }
                              setSelectedMessageId((current) => (current === safeId ? "" : safeId));
                            }}
                            className={`max-w-[92%] cursor-pointer rounded-xl border px-3 py-2 shadow-sm transition md:max-w-[82%] ${
                              own
                                ? "border-blue-200 bg-blue-50"
                                : "border-slate-200 bg-white"
                            } ${highlightedMessageId === message.id ? "ring-2 ring-amber-300" : ""} ${
                              messageSelected ? "ring-2 ring-slate-300" : ""
                            }`}
                          >
                            <div className="mb-1 flex items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-slate-700">
                                {own ? "You" : message.senderName || "Team Member"}
                              </p>
                              <div className="flex items-center gap-1">
                                {message?.isImportant ? (
                                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">Important</span>
                                ) : null}
                                {message?.isPinned ? (
                                  <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700">Pinned</span>
                                ) : null}
                                {message?.isEdited ? (
                                  <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">edited</span>
                                ) : null}
                              </div>
                            </div>

                            {message.body ? (
                              <FormattedMessageText text={message.body} className="text-sm text-slate-800" />
                            ) : null}

                            {message?.replyTo?.messageId ? (
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  goToMessage(message.replyTo.messageId);
                                }}
                                className="mb-2 block w-full rounded-lg border-l-4 border-slate-300 bg-slate-100 px-2 py-1 text-left hover:bg-slate-200"
                                title="Jump to replied message"
                              >
                                <p className="text-[11px] font-semibold text-slate-700">
                                  Reply to {message.replyTo.senderName || "message"}
                                </p>
                                <p className="line-clamp-2 text-[11px] text-slate-600">
                                  {normalizeText(message.replyTo.body) ||
                                    (normalizeText(message.replyTo.attachmentName)
                                      ? `Attachment: ${message.replyTo.attachmentName}`
                                      : "Attachment")}
                                </p>
                              </button>
                            ) : null}

                            {Array.isArray(message.attachments) && message.attachments.length > 0 ? (
                              <div className="mt-2 space-y-2">
                                {message.attachments.map((attachment, index) => (
                                  <AttachmentPreview key={`${message.id}-file-${index}`} attachment={attachment} />
                                ))}
                              </div>
                            ) : null}

                            <div className="mt-2 flex items-center justify-between gap-2">
                              <p className="text-[11px] text-slate-500">
                                {formatDateTime(message.createdAt)}
                              </p>
                              <div className="flex items-center gap-2">
                                {own ? (
                                  <SentStatus message={message} participantCount={chatParticipantCount} />
                                ) : null}
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    selectMessageForReply(message);
                                  }}
                                  className="rounded border border-slate-300 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                                >
                                  Reply
                                </button>
                                {own ? (
                                  <button
                                    type="button"
                                    disabled={!isEditAllowed(message)}
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      startEditMessage(message);
                                    }}
                                    className="rounded border border-blue-200 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-45"
                                    title={isEditAllowed(message) ? "Edit message" : "Edit allowed only within 5 minutes"}
                                  >
                                    Edit
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  disabled={deletingMessageId === message.id}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    askDeleteScope(message);
                                  }}
                                  className="rounded border border-rose-200 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                                >
                                  {deletingMessageId === message.id ? "..." : "Delete"}
                                </button>
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    toggleMessageAction(
                                      message.id,
                                      "toggle_important",
                                      "isImportant",
                                      "important",
                                    );
                                  }}
                                  className="rounded border border-slate-300 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                                >
                                  ★
                                </button>
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    toggleMessageAction(
                                      message.id,
                                      "toggle_pin",
                                      "isPinned",
                                      "pinned",
                                    );
                                  }}
                                  className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold hover:bg-slate-100 ${
                                    message?.isPinned
                                      ? "border-violet-300 bg-violet-50 text-violet-700"
                                      : "border-slate-300 text-slate-700"
                                  }`}
                                >
                                  {message?.isPinned ? "Unpin" : "Pin"}
                                </button>
                              </div>
                            </div>
                            {messageSelected ? (
                              <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-200 pt-2">
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    selectMessageForReply(message);
                                  }}
                                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                                >
                                  Reply
                                </button>
                                {own ? (
                                  <button
                                    type="button"
                                    disabled={!isEditAllowed(message)}
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      startEditMessage(message);
                                    }}
                                    className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-45"
                                  >
                                    Edit
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  disabled={deletingMessageId === message.id}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    askDeleteScope(message);
                                  }}
                                  className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                                >
                                  {deletingMessageId === message.id ? "Deleting..." : "Delete"}
                                </button>
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    setSelectedMessageId("");
                                  }}
                                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              
              {!isChatAtBottom && messages.length > 0 ? (
                <button
                  type="button"
                  onClick={scrollToLatest}
                  className="absolute bottom-28 right-4 z-20 inline-flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-xl font-bold text-slate-700 shadow-lg hover:bg-slate-100"
                  title="Jump to latest message"
                  aria-label="Jump to latest message"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-5 w-5"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    aria-hidden="true"
                  >
                    <path
                      d="M6 9L12 15L18 9"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  {pendingNewMessageCount > 0 ? (
                    <span className="absolute -right-1 -top-1 min-w-[18px] rounded-full bg-blue-600 px-1 py-0.5 text-[10px] font-semibold text-white">
                      {pendingNewMessageCount > 99 ? "99+" : pendingNewMessageCount}
                    </span>
                  ) : null}
                </button>
              ) : null}

              <div className="sticky bottom-0 z-10 border-t border-slate-200 bg-white/95 px-3 py-3 backdrop-blur">
                <div className="space-y-2">
                  {editingMessageId ? (
                    <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-blue-700">Editing message</p>
                          <p className="text-xs text-slate-700">You can edit only within 5 minutes of sending.</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMessageId("");
                            setMessageText("");
                          }}
                          className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : null}
                  {replyTarget?.id ? (
                    <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-blue-700">Replying to {replyTarget.senderName}</p>
                          <p className="line-clamp-2 text-xs text-slate-700">{replyTarget.preview}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setReplyTarget(null)}
                          className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : null}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="cursor-pointer rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                        Attach Files
                        <input
                          type="file"
                          multiple
                          accept="image/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip,.rar,.mp3,.m4a,.wav,.ogg,.webm"
                          className="hidden"
                          onChange={(event) => {
                            handleAttachmentSelection(event.target.files);
                          }}
                          disabled={Boolean(editingMessageId)}
                        />
                      </label>
                      {!isRecordingVoice ? (
                        <button
                          type="button"
                          onClick={startVoiceRecording}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          title="Record voice note"
                        >
                          <svg
                            viewBox="0 0 24 24"
                            className="h-4 w-4"
                            fill="none"
                            xmlns="http://www.w3.org/2000/svg"
                            aria-hidden="true"
                          >
                            <path
                              d="M12 4a2 2 0 0 1 2 2v6a2 2 0 1 1-4 0V6a2 2 0 0 1 2-2Z"
                              stroke="currentColor"
                              strokeWidth="1.8"
                            />
                            <path
                              d="M6 11a6 6 0 0 0 12 0M12 17v3M9 20h6"
                              stroke="currentColor"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                          Voice Note
                        </button>
                      ) : (
                        <div className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700">
                          <span className="h-2 w-2 animate-pulse rounded-full bg-rose-600" />
                          Recording {formatDuration(recordingSeconds)}
                          <button
                            type="button"
                            onClick={() => stopVoiceRecording({ discard: false })}
                            className="rounded border border-rose-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            Stop
                          </button>
                          <button
                            type="button"
                            onClick={() => stopVoiceRecording({ discard: true })}
                            className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                      <span className="text-xs text-slate-500">
                        {files.length > 0 ? `${files.length} file(s) selected` : "No files"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={sendMessage}
                      disabled={sending || isRecordingVoice}
                      className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                    >
                      {sending ? "Sending..." : editingMessageId ? "Save Edit" : "Send"}
                    </button>
                  </div>
                  {voicePreviewUrl ? (
                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-700">Voice note ready</p>
                        <button
                          type="button"
                          onClick={() => {
                            clearVoicePreview();
                            setFiles((previous) =>
                              previous.filter(
                                (file) => !normalizeText(file?.type).toLowerCase().startsWith("audio/"),
                              ),
                            );
                          }}
                          className="rounded border border-slate-300 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          Remove
                        </button>
                      </div>
                      <audio controls src={voicePreviewUrl} className="w-full" preload="metadata" />
                    </div>
                  ) : null}
                  <textarea
                    value={messageText}
                    onChange={(event) => onMessageInputChange(event.target.value)}
                    onKeyDown={onComposerKeyDown}
                    onPaste={handleComposerPaste}
                    placeholder="Type your message..."
                    className="h-24 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 md:h-20"
                  />
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {groupModalOpen ? (
        <div className="fixed inset-0 z-[65] flex items-end justify-center bg-slate-900/45 p-0 sm:p-4 sm:items-center">
          <div className="flex h-[100dvh] w-full max-w-2xl flex-col overflow-hidden bg-white p-4 shadow-2xl sm:h-auto sm:max-h-[92dvh] sm:rounded-2xl sm:border sm:border-slate-200">
            {groupCreateStep === "members" ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900">Add Group Members</p>
                  <button
                    type="button"
                    onClick={() => {
                      setGroupModalOpen(false);
                      resetGroupCreateState();
                    }}
                    className="rounded border border-slate-300 px-2 py-0.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Close
                  </button>
                </div>
                <div className="mt-3 flex min-h-0 flex-1 flex-col space-y-3 overflow-hidden">
                  <input
                    type="text"
                    value={groupMemberSearch}
                    onChange={(event) => setGroupMemberSearch(event.target.value)}
                    placeholder="Search team members..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                  {selectedGroupMembers.length > 0 ? (
                    <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2">
                      {selectedGroupMembers.map((member) => (
                        <button
                          key={`selected-group-member-${member.userId}`}
                          type="button"
                          onClick={() =>
                            setGroupForm((prev) => ({
                              ...prev,
                              memberUserIds: prev.memberUserIds.filter((id) => id !== member.userId),
                            }))
                          }
                          className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700"
                          title="Remove member"
                        >
                          {member.name || member.email} ✕
                        </button>
                      ))}
                    </div>
                  ) : null}
                  <div className="min-h-0 flex-1 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2">
                    {filteredGroupCreateMembers.length === 0 ? (
                      <p className="px-2 py-6 text-center text-xs text-slate-500">No team member found.</p>
                    ) : (
                      filteredGroupCreateMembers.map((member) => {
                        const memberId = normalizeText(member?.userId);
                        const checked = groupForm.memberUserIds.includes(memberId);
                        return (
                          <button
                            key={`create-group-member-${memberId}`}
                            type="button"
                            onClick={() =>
                              setGroupForm((prev) => ({
                                ...prev,
                                memberUserIds: checked
                                  ? prev.memberUserIds.filter((id) => id !== memberId)
                                  : [...prev.memberUserIds, memberId],
                              }))
                            }
                            className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left ${
                              checked ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-800 hover:bg-slate-100"
                            }`}
                          >
                            <div>
                              <p className="text-sm font-semibold">{member.name || member.email}</p>
                              <p className={`text-xs ${checked ? "text-slate-200" : "text-slate-500"}`}>{member.email}</p>
                            </div>
                            <span
                              className={`inline-flex h-6 w-6 items-center justify-center rounded-full border text-xs font-bold ${
                                checked ? "border-white bg-white text-slate-900" : "border-slate-300 text-slate-500"
                              }`}
                            >
                              {checked ? "✓" : "+"}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
                <div className="mt-4 flex shrink-0 justify-end">
                  <button
                    type="button"
                    disabled={groupForm.memberUserIds.length === 0}
                    onClick={() => setGroupCreateStep("details")}
                    className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    Next
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setGroupCreateStep("members")}
                    className="rounded border border-slate-300 px-2 py-0.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    ← Back
                  </button>
                  <p className="text-sm font-semibold text-slate-900">New Group</p>
                  <button
                    type="button"
                    onClick={() => {
                      setGroupModalOpen(false);
                      resetGroupCreateState();
                    }}
                    className="rounded border border-slate-300 px-2 py-0.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Close
                  </button>
                </div>
                <div className="mt-4 flex min-h-0 flex-1 flex-col space-y-4 overflow-y-auto">
                  <div className="flex items-center gap-3">
                    {groupForm.groupImageUrl ? (
                      <img
                        src={groupForm.groupImageUrl}
                        alt="Group icon"
                        className="h-16 w-16 rounded-full border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-16 w-16 items-center justify-center rounded-full border border-slate-300 bg-slate-100 text-xs font-semibold text-slate-500">
                        Icon
                      </div>
                    )}
                    <div className="space-y-2">
                      <label className="inline-flex cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                        {groupImageUploading ? "Uploading..." : "Upload Group Icon"}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            if (file) {
                              uploadGroupImage(file, "create");
                            }
                            event.target.value = "";
                          }}
                        />
                      </label>
                      {groupForm.groupImageUrl ? (
                        <button
                          type="button"
                          onClick={() => setGroupForm((prev) => ({ ...prev, groupImageUrl: "" }))}
                          className="block rounded border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          Remove Icon
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <label className="block text-xs font-semibold text-slate-600">
                    Group Name
                    <input
                      type="text"
                      value={groupForm.title}
                      onChange={(event) => setGroupForm((prev) => ({ ...prev, title: event.target.value }))}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      placeholder="Enter group name"
                    />
                  </label>
                  <p className="text-[11px] text-slate-500">
                    {groupForm.memberUserIds.length} member(s) selected. You will be group admin.
                  </p>
                </div>
                <div className="mt-4 flex shrink-0 justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setGroupCreateStep("members")}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={createGroupThread}
                    disabled={groupSaving || groupImageUploading}
                    className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {groupSaving ? "Creating..." : "Create Group"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}

      {groupManageOpen && activeThread?.threadType === "group" ? (
        <div className="fixed inset-0 z-[66] flex items-end justify-center bg-slate-900/45 p-0 sm:p-4 sm:items-center">
          <div className="flex h-[100dvh] w-full max-w-2xl flex-col overflow-hidden bg-white p-4 shadow-2xl sm:h-auto sm:max-h-[92dvh] sm:rounded-2xl sm:border sm:border-slate-200">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-900">Group Settings</p>
              <button
                type="button"
                onClick={() => setGroupManageOpen(false)}
                className="rounded border border-slate-300 px-2 py-0.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Close
              </button>
            </div>
            <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
              <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-600">
                  Group Name
                  <input
                    type="text"
                    value={groupManageForm.title}
                    onChange={(event) => setGroupManageForm((prev) => ({ ...prev, title: event.target.value }))}
                    disabled={!isCurrentUserGroupAdmin}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                  />
                </label>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
                  <p className="text-xs font-semibold text-slate-600">Group Icon</p>
                  <div className="mt-2 flex items-center gap-3">
                    {groupManageForm.groupImageUrl ? (
                      <img
                        src={groupManageForm.groupImageUrl}
                        alt="Group icon"
                        className="h-12 w-12 rounded-full border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-full border border-slate-300 bg-white text-[11px] font-semibold text-slate-500">
                        Icon
                      </div>
                    )}
                    {isCurrentUserGroupAdmin ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <label className="inline-flex cursor-pointer items-center rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100">
                          {groupImageUploading ? "Uploading..." : "Upload Icon"}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(event) => {
                              const file = event.target.files?.[0];
                              if (file) {
                                uploadGroupImage(file, "manage");
                              }
                              event.target.value = "";
                            }}
                          />
                        </label>
                        {groupManageForm.groupImageUrl ? (
                          <button
                            type="button"
                            onClick={() => setGroupManageForm((prev) => ({ ...prev, groupImageUrl: "" }))}
                            className="rounded border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            Remove
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
                {isCurrentUserGroupAdmin ? (
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveGroup({
                        title: groupManageForm.title,
                        groupImageUrl: groupManageForm.groupImageUrl,
                      })
                    }
                    disabled={groupManageSaving || groupImageUploading}
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                  >
                    Save Group Details
                  </button>
                ) : (
                  <p className="text-[11px] text-slate-500">Only group admin can change group settings.</p>
                )}
                <button
                  type="button"
                  onClick={leaveActiveGroup}
                  disabled={groupManageSaving}
                  className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                >
                  Leave Group
                </button>
                {canDeleteActiveGroup ? (
                  <button
                    type="button"
                    onClick={deleteActiveGroup}
                    disabled={groupManageSaving}
                    className="rounded-lg border border-rose-300 bg-rose-100 px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-200 disabled:opacity-60"
                  >
                    Delete Group
                  </button>
                ) : null}
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-600">Members</p>
                <div className="max-h-56 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2">
                  {Array.isArray(activeThread?.participants) && activeThread.participants.length > 0 ? (
                    activeThread.participants.map((participant) => {
                      const participantId = normalizeText(participant?.userId);
                      const displayName = getTeamUserLabel(participantId);
                      const isAdmin = activeGroupAdminIds.has(participantId);
                      return (
                        <div key={`group-participant-${participantId}`} className="rounded-md bg-white px-2 py-1.5 text-xs text-slate-700">
                          <div className="flex items-center justify-between gap-2">
                            <span>{displayName}</span>
                            <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${isAdmin ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-600"}`}>
                              {isAdmin ? "Admin" : "Member"}
                            </span>
                          </div>
                          {isCurrentUserGroupAdmin && participantId !== currentUserId ? (
                            <div className="mt-1 flex flex-wrap gap-1">
                              <button
                                type="button"
                                onClick={() => mutateGroupMembership("set_group_admin", participantId, { isAdmin: !isAdmin })}
                                disabled={groupManageSaving}
                                className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                              >
                                {isAdmin ? "Remove Admin" : "Make Admin"}
                              </button>
                              <button
                                type="button"
                                onClick={() => mutateGroupMembership("remove_group_member", participantId)}
                                disabled={groupManageSaving}
                                className="rounded border border-rose-300 bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                              >
                                Remove
                              </button>
                            </div>
                          ) : null}
                        </div>
                      );
                    })
                  ) : (
                    <p className="text-xs text-slate-500">No members.</p>
                  )}
                </div>
                {isCurrentUserGroupAdmin ? (
                  <div>
                    <p className="text-xs font-semibold text-slate-600">Add Members</p>
                    <div className="mt-1 max-h-36 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2">
                      {addableGroupMembers.length === 0 ? (
                        <p className="text-xs text-slate-500">No member available to add.</p>
                      ) : (
                        addableGroupMembers.map((member) => (
                          <div key={`add-member-${member.userId}`} className="flex items-center justify-between gap-2 rounded-md bg-white px-2 py-1.5 text-xs text-slate-700">
                            <span>{member.name || member.email}</span>
                            <button
                              type="button"
                              onClick={() => mutateGroupMembership("add_group_member", member.userId)}
                              disabled={groupManageSaving}
                              className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                            >
                              Add
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {deletePrompt.open ? (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-900/45 p-4 sm:items-center">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl">
            <p className="text-sm font-semibold text-slate-900">Delete message?</p>
            <p className="mt-1 text-xs text-slate-600">
              {deletePrompt.canDeleteForEveryone
                ? "Choose delete option (within 1 minute):"
                : "This message will be deleted only for you."}
            </p>
            <div className="mt-3 flex flex-col gap-2">
              {deletePrompt.canDeleteForEveryone ? (
                <button
                  type="button"
                  onClick={() => handleDeleteMessage(deletePrompt.message, "both")}
                  className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100"
                >
                  Delete for everyone
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => handleDeleteMessage(deletePrompt.message, "self")}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
              >
                Delete for me
              </button>
              <button
                type="button"
                onClick={() => setDeletePrompt({ open: false, message: null, canDeleteForEveryone: false })}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
