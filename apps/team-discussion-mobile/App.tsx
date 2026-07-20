import { StatusBar } from "expo-status-bar";
import * as Application from "expo-application";
import { Audio } from "expo-av";
import * as Device from "expo-device";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Alert,
  BackHandler,
  FlatList,
  Image,
  InteractionManager,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

const API_BASE_URL =
  String(process.env.EXPO_PUBLIC_API_BASE_URL || "").trim() || "https://admin.laptopex.com";
const STORAGE_AUTH_TOKEN_KEY = "laptopex_team_discussion_auth_token";
const STORAGE_USER_KEY = "laptopex_team_discussion_user";
const STORAGE_DEVICE_ID_KEY = "laptopex_team_discussion_device_id";
const STORAGE_PUSH_TOKEN_KEY = "laptopex_team_discussion_push_token";

const POLL_THREADS_MS = 5000;
const POLL_MESSAGES_MS = 4500;
const MAX_FILES = 5;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const DELETE_FOR_EVERYONE_WINDOW_MS = 60 * 1000;
const EDIT_MESSAGE_WINDOW_MS = 5 * 60 * 1000;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  roleId: string;
  roleName: string;
};

type Teammate = {
  userId: string;
  name: string;
  email: string;
  roleId: string;
  isOnline: boolean;
  lastActiveAt?: string | null;
  directThreadId?: string;
  unreadCount?: number;
};

type ThreadCounterpart = {
  userId: string;
  name: string;
  email: string;
  isOnline: boolean;
  lastActiveAt?: string | null;
};

type Thread = {
  id: string;
  threadType: "direct" | "group";
  title: string;
  description?: string;
  threadKey?: string;
  groupImageUrl?: string;
  groupAdminUserIds?: string[];
  canManageGroup?: boolean;
  canDeleteGroup?: boolean;
  lastMessageAt?: string | null;
  lastMessageText?: string;
  unreadCount?: number;
  counterpart?: ThreadCounterpart | null;
  participants?: Array<{ userId: string }>;
};

type MessageAttachment = {
  key?: string;
  url?: string;
  fileName?: string;
  contentType?: string;
  sizeBytes?: number;
};

type MessageItem = {
  id: string;
  senderId: string;
  senderName: string;
  body?: string;
  createdAt?: string | null;
  seenBy?: Array<{ userId: string; seenAt?: string | null }>;
  isOwn?: boolean;
  isPinned?: boolean;
  isImportant?: boolean;
  isEdited?: boolean;
  editedAt?: string | null;
  attachments?: MessageAttachment[];
  replyTo?: {
    messageId?: string;
    senderId?: string;
    senderName?: string;
    body?: string;
    attachmentName?: string;
    attachmentType?: string;
  } | null;
};

type UploadFile = {
  uri: string;
  name: string;
  mimeType: string;
  size: number;
};

type ThreadRow =
  | {
      id: string;
      rowType: "thread";
      sortTime: number;
      title: string;
      thread: Thread;
    }
  | {
      id: string;
      rowType: "member";
      sortTime: number;
      title: string;
      member: Teammate;
    };

function normalizeText(value: unknown) {
  return String(value || "").trim();
}

function toTimestamp(value?: string | null) {
  if (!value) {
    return 0;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return 0;
  }
  return date.getTime();
}

function formatDateTime(value?: string | null) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) {
    return "-";
  }
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatRelativeTime(value?: string | null) {
  const time = toTimestamp(value);
  if (!time) {
    return "Last seen unknown";
  }
  const diff = Date.now() - time;
  if (diff < 30_000) {
    return "Last seen just now";
  }
  const mins = Math.floor(diff / 60_000);
  if (mins < 60) {
    return `Last seen ${mins} min ago`;
  }
  const hours = Math.floor(mins / 60);
  if (hours < 24) {
    return `Last seen ${hours} hour${hours > 1 ? "s" : ""} ago`;
  }
  const days = Math.floor(hours / 24);
  return `Last seen ${days} day${days > 1 ? "s" : ""} ago`;
}

function isImageAttachment(attachment: MessageAttachment) {
  return normalizeText(attachment?.contentType).toLowerCase().startsWith("image/");
}

function isAudioAttachment(attachment: MessageAttachment) {
  return normalizeText(attachment?.contentType).toLowerCase().startsWith("audio/");
}

function getMessagePreview(message?: MessageItem | null) {
  if (!message) {
    return "";
  }
  const body = normalizeText(message.body);
  if (body) {
    return body;
  }
  const attachmentName = normalizeText(message.attachments?.[0]?.fileName);
  return attachmentName ? `Attachment: ${attachmentName}` : "Attachment";
}

function renderFormattedRuns(text: string) {
  const safe = String(text || "");
  const tokenPattern = /(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/g;
  return safe
    .split(tokenPattern)
    .filter((part) => part !== "")
    .map((part) => {
      if (part.startsWith("*") && part.endsWith("*")) {
        return { type: "bold" as const, text: part.slice(1, -1) };
      }
      if (part.startsWith("_") && part.endsWith("_")) {
        return { type: "italic" as const, text: part.slice(1, -1) };
      }
      if (part.startsWith("~") && part.endsWith("~")) {
        return { type: "strike" as const, text: part.slice(1, -1) };
      }
      return { type: "plain" as const, text: part };
    });
}

function FormattedMessage({ text = "", style }: { text: string; style?: any }) {
  const lines = String(text || "").split("\n");
  return (
    <Text style={style}>
      {lines.map((line, lineIndex) => (
        <Text key={`line-${lineIndex}`}>
          {renderFormattedRuns(line).map((run, runIndex) => (
            <Text
              key={`run-${lineIndex}-${runIndex}`}
              style={
                run.type === "bold"
                  ? styles.messageBold
                  : run.type === "italic"
                    ? styles.messageItalic
                    : run.type === "strike"
                      ? styles.messageStrike
                      : undefined
              }
            >
              {run.text}
            </Text>
          ))}
          {lineIndex < lines.length - 1 ? "\n" : ""}
        </Text>
      ))}
    </Text>
  );
}

async function apiRequest<T = any>({
  path,
  method = "GET",
  token = "",
  body,
  formData,
}: {
  path: string;
  method?: "GET" | "POST" | "DELETE";
  token?: string;
  body?: any;
  formData?: FormData;
}): Promise<T> {
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const init: RequestInit = { method, headers };
  if (formData) {
    init.body = formData;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, init);
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload?.success === false) {
    const message = normalizeText(payload?.message) || `Request failed (${response.status})`;
    throw new Error(message);
  }
  return payload as T;
}

async function getOrCreateDeviceId() {
  const existing = normalizeText(await AsyncStorage.getItem(STORAGE_DEVICE_ID_KEY));
  if (existing) {
    return existing;
  }
  const generated = `android-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  await AsyncStorage.setItem(STORAGE_DEVICE_ID_KEY, generated);
  return generated;
}

async function registerPushToken(token: string) {
  if (!token) {
    return;
  }
  if (!Device.isDevice) {
    return;
  }

  const permissions = await Notifications.getPermissionsAsync();
  let finalStatus = permissions.status;
  if (finalStatus !== "granted") {
    const requested = await Notifications.requestPermissionsAsync();
    finalStatus = requested.status;
  }
  if (finalStatus !== "granted") {
    return;
  }

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("team_discussion", {
      name: "Team Discussion",
      importance: Notifications.AndroidImportance.HIGH,
      sound: "default",
      vibrationPattern: [250, 250, 250],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  }

  const pushToken = await Notifications.getDevicePushTokenAsync();
  const rawPushToken = normalizeText(pushToken?.data);
  const provider = Platform.OS === "android" ? "fcm" : normalizeText(pushToken?.type).toLowerCase() || "fcm";
  if (!rawPushToken) {
    return;
  }

  const already = normalizeText(await AsyncStorage.getItem(STORAGE_PUSH_TOKEN_KEY));
  const deviceId = await getOrCreateDeviceId();

  if (already === rawPushToken) {
    await apiRequest({
      path: "/api/mobile/team-discussion/device-token",
      method: "POST",
      token,
      body: {
        token: rawPushToken,
        provider,
        platform: "android",
        deviceId,
        appVersion: normalizeText(Application.nativeApplicationVersion),
        buildNumber: normalizeText(Application.nativeBuildVersion),
        brand: normalizeText(Device.brand),
        model: normalizeText(Device.modelName),
        osVersion: normalizeText(Device.osVersion),
      },
    });
    return;
  }

  await apiRequest({
    path: "/api/mobile/team-discussion/device-token",
    method: "POST",
    token,
    body: {
      token: rawPushToken,
      provider,
      platform: "android",
      deviceId,
      appVersion: normalizeText(Application.nativeApplicationVersion),
      buildNumber: normalizeText(Application.nativeBuildVersion),
      brand: normalizeText(Device.brand),
      model: normalizeText(Device.modelName),
      osVersion: normalizeText(Device.osVersion),
    },
  });
  await AsyncStorage.setItem(STORAGE_PUSH_TOKEN_KEY, rawPushToken);
}

function LoginScreen({
  loading,
  onSubmit,
}: {
  loading: boolean;
  onSubmit: (email: string, password: string) => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function handleLogin() {
    const cleanEmail = normalizeText(email).toLowerCase();
    const cleanPassword = String(password || "");
    if (!cleanEmail || !cleanPassword) {
      setError("Email and password are required.");
      return;
    }
    try {
      setError("");
      await onSubmit(cleanEmail, cleanPassword);
    } catch (err: any) {
      setError(normalizeText(err?.message) || "Login failed.");
    }
  }

  return (
    <SafeAreaView style={styles.loginSafeArea}>
      <View style={styles.loginContainer}>
        <Text style={styles.loginTitle}>Laptopex Team Discussion</Text>
        <Text style={styles.loginSubtitle}>Login to continue</Text>
        {error ? <Text style={styles.loginError}>{error}</Text> : null}
        <TextInput
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="Email"
          style={styles.input}
          editable={!loading}
        />
        <TextInput
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="Password"
          style={styles.input}
          editable={!loading}
        />
        <Pressable style={[styles.primaryButton, loading && styles.buttonDisabled]} onPress={handleLogin} disabled={loading}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>Login</Text>}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function TeamDiscussionScreen({
  token,
  user,
  pendingThreadId,
  clearPendingThread,
  onLogout,
}: {
  token: string;
  user: AuthUser;
  pendingThreadId: string;
  clearPendingThread: () => void;
  onLogout: () => Promise<void>;
}) {
  const safeInsets = useSafeAreaInsets();
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [teammates, setTeammates] = useState<Teammate[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState("");
  const [messageText, setMessageText] = useState("");
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [replyTo, setReplyTo] = useState<{ id: string; senderName: string; preview: string } | null>(null);
  const [editingMessageId, setEditingMessageId] = useState("");
  const [showAttachChooser, setShowAttachChooser] = useState(false);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [deletingMessageId, setDeletingMessageId] = useState("");
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [pendingNewMessageCount, setPendingNewMessageCount] = useState(0);
  const [showListMenu, setShowListMenu] = useState(false);
  const [showCreateGroupModal, setShowCreateGroupModal] = useState(false);
  const [groupCreateStep, setGroupCreateStep] = useState<"members" | "details">("members");
  const [groupCreating, setGroupCreating] = useState(false);
  const [newGroupTitle, setNewGroupTitle] = useState("");
  const [newGroupSearch, setNewGroupSearch] = useState("");
  const [newGroupImageUploading, setNewGroupImageUploading] = useState(false);
  const [newGroupImageUrl, setNewGroupImageUrl] = useState("");
  const [newGroupMembers, setNewGroupMembers] = useState<string[]>([]);
  const [showGroupManageModal, setShowGroupManageModal] = useState(false);
  const [groupManageSaving, setGroupManageSaving] = useState(false);
  const [groupTitle, setGroupTitle] = useState("");
  const [groupImageUrl, setGroupImageUrl] = useState("");

  const messagesListRef = useRef<FlatList<MessageItem>>(null);
  const unreadMapRef = useRef<Record<string, number>>({});
  const unreadMapInitializedRef = useRef(false);
  const appStateRef = useRef(AppState.currentState);
  const messageAtBottomRef = useRef(true);
  const lastMessageIdRef = useRef("");
  const shouldAutoScrollOnContentSizeRef = useRef(false);
  const pendingThreadOpenScrollRef = useRef(false);
  const pendingThreadOpenScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recordingRef = useRef<Audio.Recording | null>(null);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const suppressNextThreadPressRef = useRef(false);

  function clearPendingThreadOpenScrollTimer() {
    if (pendingThreadOpenScrollTimerRef.current) {
      clearTimeout(pendingThreadOpenScrollTimerRef.current);
      pendingThreadOpenScrollTimerRef.current = null;
    }
  }

  function forceLatestMessageVisible() {
    shouldAutoScrollOnContentSizeRef.current = true;
    const snapToEnd = () => {
      messagesListRef.current?.scrollToEnd({ animated: false });
    };
    InteractionManager.runAfterInteractions(snapToEnd);
    setTimeout(snapToEnd, 60);
    setTimeout(snapToEnd, 180);
    setTimeout(snapToEnd, 420);
    clearPendingThreadOpenScrollTimer();
    pendingThreadOpenScrollTimerRef.current = setTimeout(() => {
      pendingThreadOpenScrollRef.current = false;
      pendingThreadOpenScrollTimerRef.current = null;
    }, 800);
  }

  function resetCreateGroupState() {
    setGroupCreateStep("members");
    setNewGroupSearch("");
    setNewGroupTitle("");
    setNewGroupImageUrl("");
    setNewGroupMembers([]);
    setNewGroupImageUploading(false);
    setGroupCreating(false);
  }

  const selectedThread = useMemo(
    () => threads.find((thread) => thread.id === selectedThreadId) || null,
    [threads, selectedThreadId],
  );
  const currentUserId = normalizeText(user?.id);
  const teammateDirectory = useMemo(() => {
    const map = new Map<string, { name?: string; email?: string }>();
    teammates.forEach((member) => {
      const memberId = normalizeText(member?.userId);
      if (!memberId) {
        return;
      }
      map.set(memberId, member);
    });
    if (currentUserId) {
      map.set(currentUserId, {
        name: normalizeText(user?.name),
        email: normalizeText(user?.email).toLowerCase(),
      });
    }
    return map;
  }, [currentUserId, teammates, user?.email, user?.name]);
  const groupAdminIds = useMemo(
    () =>
      new Set(
        (Array.isArray(selectedThread?.groupAdminUserIds) ? selectedThread.groupAdminUserIds : [])
          .map((item) => normalizeText(item))
          .filter(Boolean),
      ),
    [selectedThread?.groupAdminUserIds],
  );
  const isCurrentUserGroupAdmin =
    selectedThread?.threadType === "group" &&
    (selectedThread?.canManageGroup === true || groupAdminIds.has(currentUserId));
  const canDeleteSelectedGroup =
    selectedThread?.threadType === "group" &&
    selectedThread?.canDeleteGroup === true &&
    isCurrentUserGroupAdmin;
  const modalTopInset = Math.max(
    safeInsets.top,
    Platform.OS === "android" ? Number(RNStatusBar.currentHeight) || 0 : 0,
  );
  const floatingBottomInset = Math.max(safeInsets.bottom, 16);
  const filteredCreateGroupMembers = useMemo(() => {
    const query = normalizeText(newGroupSearch).toLowerCase();
    if (!query) {
      return teammates;
    }
    return teammates.filter((member) => {
      const name = normalizeText(member?.name).toLowerCase();
      const email = normalizeText(member?.email).toLowerCase();
      return name.includes(query) || email.includes(query);
    });
  }, [newGroupSearch, teammates]);
  const selectedCreateMembers = useMemo(() => {
    const selected = new Set(newGroupMembers.map((item) => normalizeText(item)).filter(Boolean));
    return teammates.filter((member) => selected.has(normalizeText(member?.userId)));
  }, [newGroupMembers, teammates]);

  const threadRows = useMemo<ThreadRow[]>(() => {
    const directThreadByUser = new Map<string, Thread>();
    threads
      .filter((thread) => thread.threadType === "direct" && thread.counterpart?.userId)
      .forEach((thread) => {
        const counterpartId = normalizeText(thread.counterpart?.userId);
        if (!counterpartId) {
          return;
        }
        const existing = directThreadByUser.get(counterpartId);
        if (!existing || toTimestamp(thread.lastMessageAt) > toTimestamp(existing.lastMessageAt)) {
          directThreadByUser.set(counterpartId, thread);
        }
      });

    const rows: ThreadRow[] = [
      ...threads.map((thread) => ({
        id: `thread:${thread.id}`,
        rowType: "thread" as const,
        sortTime: toTimestamp(thread.lastMessageAt),
        title: normalizeText(thread.title),
        thread,
      })),
      ...teammates
        .filter((member) => !directThreadByUser.has(normalizeText(member.userId)))
        .map((member) => ({
          id: `member:${member.userId}`,
          rowType: "member" as const,
          sortTime: 0,
          title: normalizeText(member.name || member.email),
          member,
        })),
    ];

    return rows.sort((left, right) => {
      if (left.sortTime !== right.sortTime) {
        return right.sortTime - left.sortTime;
      }
      return left.title.localeCompare(right.title, "en", { sensitivity: "base" });
    });
  }, [threads, teammates]);

  function getMemberLabel(userId: string) {
    const member = teammateDirectory.get(normalizeText(userId));
    return normalizeText(member?.name) || normalizeText(member?.email) || normalizeText(userId);
  }

  async function syncUnreadNotifications(nextThreads: Thread[]) {
    const nextUnreadMap: Record<string, number> = {};
    (Array.isArray(nextThreads) ? nextThreads : []).forEach((thread) => {
      const safeId = normalizeText(thread?.id);
      if (!safeId) {
        return;
      }
      nextUnreadMap[safeId] = Math.max(0, Number(thread?.unreadCount) || 0);
    });

    if (!unreadMapInitializedRef.current) {
      unreadMapInitializedRef.current = true;
      unreadMapRef.current = nextUnreadMap;
      return;
    }

    if (appStateRef.current !== "active") {
      unreadMapRef.current = nextUnreadMap;
      return;
    }

    const selected = normalizeText(selectedThreadId);
    for (const thread of nextThreads) {
      const safeId = normalizeText(thread?.id);
      if (!safeId || safeId === selected) {
        continue;
      }
      const previousUnread = Math.max(0, Number(unreadMapRef.current[safeId]) || 0);
      const currentUnread = Math.max(0, Number(thread?.unreadCount) || 0);
      if (currentUnread <= previousUnread) {
        continue;
      }
      await Notifications.scheduleNotificationAsync({
        content: {
          title: normalizeText(thread?.title) || "New team message",
          body: normalizeText(thread?.lastMessageText) || "You have a new message",
          data: { threadId: safeId, type: "team_discussion_message" },
          sound: "default",
        },
        trigger: null,
      }).catch(() => {});
    }

    unreadMapRef.current = nextUnreadMap;
  }

  async function loadThreads({ showLoader = false }: { showLoader?: boolean } = {}) {
    try {
      if (showLoader) {
        setLoadingThreads(true);
      }
      const payload = await apiRequest<{ threads: Thread[]; teammates: Teammate[] }>({
        path: "/api/admin/team-discussion/threads",
        method: "GET",
        token,
      });
      const nextThreads = Array.isArray(payload?.threads) ? payload.threads : [];
      setThreads(nextThreads);
      setTeammates(Array.isArray(payload?.teammates) ? payload.teammates : []);
      await syncUnreadNotifications(nextThreads);
      if (selectedThreadId && !payload.threads?.some((item) => item.id === selectedThreadId)) {
        setSelectedThreadId("");
        setMessages([]);
      }
    } catch (err: any) {
      setError(normalizeText(err?.message) || "Failed to load discussions.");
    } finally {
      if (showLoader) {
        setLoadingThreads(false);
      }
    }
  }

  async function loadMessages(threadId: string, { showLoader = false }: { showLoader?: boolean } = {}) {
    const safeThreadId = normalizeText(threadId);
    if (!safeThreadId) {
      setMessages([]);
      return;
    }
    try {
      if (showLoader) {
        setMessagesLoading(true);
      }
      const payload = await apiRequest<{ messages: MessageItem[] }>({
        path: `/api/admin/team-discussion/threads/${encodeURIComponent(safeThreadId)}/messages?page=1&limit=120`,
        method: "GET",
        token,
      });
      const nextMessages = Array.isArray(payload?.messages) ? payload.messages : [];
      if (replyTo?.id) {
        const replyStillExists = nextMessages.some((item) => normalizeText(item?.id) === normalizeText(replyTo.id));
        if (!replyStillExists) {
          setReplyTo(null);
        }
      }
      const previousLastMessageId = normalizeText(lastMessageIdRef.current);
      const nextLastMessageId = normalizeText(nextMessages[nextMessages.length - 1]?.id);
      const hasNewMessages = Boolean(nextLastMessageId && previousLastMessageId !== nextLastMessageId);
      setMessages(nextMessages);
      if (showLoader) {
        pendingThreadOpenScrollRef.current = true;
        forceLatestMessageVisible();
        setPendingNewMessageCount(0);
        setShowScrollToBottom(false);
      } else if (hasNewMessages) {
        if (messageAtBottomRef.current) {
          shouldAutoScrollOnContentSizeRef.current = true;
          setTimeout(() => {
            messagesListRef.current?.scrollToEnd({ animated: true });
          }, 60);
          setPendingNewMessageCount(0);
          setShowScrollToBottom(false);
        } else {
          setShowScrollToBottom(true);
          const incomingCount = nextMessages.filter((item) => !item?.isOwn).length;
          const prevIncomingCount = messages.filter((item) => !item?.isOwn).length;
          setPendingNewMessageCount((previous) => previous + Math.max(1, incomingCount - prevIncomingCount));
        }
      }
      lastMessageIdRef.current = nextLastMessageId;
      await apiRequest({
        path: `/api/admin/team-discussion/threads/${encodeURIComponent(safeThreadId)}/state`,
        method: "POST",
        token,
        body: { action: "read" },
      });
      setError("");
    } catch (err: any) {
      setError(normalizeText(err?.message) || "Failed to load messages.");
    } finally {
      if (showLoader) {
        setMessagesLoading(false);
      }
    }
  }

  async function openDirectThread(memberId: string) {
    const safeUserId = normalizeText(memberId);
    if (!safeUserId) {
      return;
    }
    try {
      const payload = await apiRequest<{ threadId: string }>({
        path: "/api/admin/team-discussion/threads",
        method: "POST",
        token,
        body: { action: "open_direct", targetUserId: safeUserId },
      });
      const nextThreadId = normalizeText(payload?.threadId);
      if (!nextThreadId) {
        return;
      }
      setSelectedThreadId(nextThreadId);
      await loadThreads();
      await loadMessages(nextThreadId, { showLoader: true });
    } catch (err: any) {
      Alert.alert("Error", normalizeText(err?.message) || "Failed to open chat.");
    }
  }

  async function createGroup() {
    const title = normalizeText(newGroupTitle);
    if (!title) {
      Alert.alert("Required", "Group name is required.");
      return;
    }
    if (newGroupMembers.length === 0) {
      Alert.alert("Required", "Select at least one member.");
      return;
    }
    try {
      setGroupCreating(true);
      const payload = await apiRequest<{ threadId: string }>({
        path: "/api/admin/team-discussion/threads",
        method: "POST",
        token,
        body: {
          action: "create_group",
          title,
          groupImageUrl: normalizeText(newGroupImageUrl),
          memberUserIds: newGroupMembers,
        },
      });
      const nextThreadId = normalizeText(payload?.threadId);
      if (!nextThreadId) {
        throw new Error("Group creation failed.");
      }
      setShowCreateGroupModal(false);
      resetCreateGroupState();
      setSelectedThreadId(nextThreadId);
      await loadThreads();
      await loadMessages(nextThreadId, { showLoader: true });
    } catch (err: any) {
      Alert.alert("Failed", normalizeText(err?.message) || "Failed to create group.");
    } finally {
      setGroupCreating(false);
    }
  }

  async function pickGroupIcon(mode: "create" | "manage") {
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: "images",
        allowsEditing: true,
        quality: 0.9,
      });
      if (picked.canceled || !Array.isArray(picked.assets) || picked.assets.length === 0) {
        return;
      }
      const asset = picked.assets[0];
      const uri = normalizeText(asset?.uri);
      if (!uri) {
        return;
      }
      const fileName = normalizeText(asset?.fileName) || `group-icon-${Date.now()}.jpg`;
      const mimeType = normalizeText(asset?.mimeType) || "image/jpeg";

      setNewGroupImageUploading(true);
      const formData = new FormData();
      formData.append("folder", "team-discussion/groups");
      formData.append(
        "file",
        {
          uri,
          name: fileName,
          type: mimeType,
        } as any,
      );
      const payload = await apiRequest<{ file?: { url?: string } }>({
        path: "/api/admin/uploads",
        method: "POST",
        token,
        formData,
      });
      const imageUrl = normalizeText(payload?.file?.url);
      if (!imageUrl) {
        throw new Error("Failed to upload group icon.");
      }
      if (mode === "manage") {
        setGroupImageUrl(imageUrl);
      } else {
        setNewGroupImageUrl(imageUrl);
      }
    } catch (err: any) {
      Alert.alert("Upload failed", normalizeText(err?.message) || "Failed to upload group icon.");
    } finally {
      setNewGroupImageUploading(false);
    }
  }

  async function mutateGroup(action: string, extraBody: Record<string, any> = {}) {
    const explicitThreadId = normalizeText(extraBody?.threadId);
    const threadId = explicitThreadId || normalizeText(selectedThread?.id);
    if (!threadId) {
      return false;
    }
    try {
      setGroupManageSaving(true);
      const requestBody = { ...extraBody };
      delete requestBody.threadId;
      await apiRequest({
        path: "/api/admin/team-discussion/threads",
        method: "POST",
        token,
        body: {
          action,
          threadId,
          ...requestBody,
        },
      });
      if (action === "leave_group" || action === "delete_group") {
        setShowGroupManageModal(false);
        if (normalizeText(selectedThreadId) === threadId) {
          setSelectedThreadId("");
        }
        await loadThreads();
      } else {
        await Promise.all([loadThreads(), loadMessages(threadId, { showLoader: false })]);
      }
      return true;
    } catch (err: any) {
      Alert.alert("Failed", normalizeText(err?.message) || "Failed to update group.");
      return false;
    } finally {
      setGroupManageSaving(false);
    }
  }

  function openGroupManageForThread(thread: Thread) {
    const threadId = normalizeText(thread?.id);
    if (!threadId || normalizeText(thread?.threadType) !== "group") {
      return;
    }
    setSelectedThreadId(threadId);
    setTimeout(() => {
      setShowGroupManageModal(true);
    }, 0);
    if (threadId !== normalizeText(selectedThreadId)) {
      loadMessages(threadId, { showLoader: true });
    }
  }

  function askDeleteGroup(thread: Thread) {
    if (thread?.canDeleteGroup !== true) {
      return;
    }
    Alert.alert(
      "Delete group",
      "Delete this group for all members?",
      [
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            mutateGroup("delete_group", { threadId: thread.id });
          },
        },
        {
          text: "Cancel",
          style: "cancel",
        },
      ],
    );
  }

  function openGroupActionSheet(thread: Thread) {
    if (normalizeText(thread?.threadType) !== "group") {
      return;
    }
    suppressNextThreadPressRef.current = true;
    setTimeout(() => {
      suppressNextThreadPressRef.current = false;
    }, 600);
    const actions: Array<{ text: string; style?: "default" | "cancel" | "destructive"; onPress?: () => void }> = [
      {
        text: "Open Group",
        onPress: () => {
          setSelectedThreadId(thread.id);
        },
      },
      {
        text: thread?.canManageGroup ? "Manage Group" : "Group Info",
        onPress: () => openGroupManageForThread(thread),
      },
    ];
    if (thread?.canDeleteGroup) {
      actions.push({
        text: "Delete Group",
        style: "destructive",
        onPress: () => askDeleteGroup(thread),
      });
    }
    actions.push({ text: "Cancel", style: "cancel" });
    Alert.alert(thread.title || "Group", "Choose an action", actions);
  }

  function stopRecordingTimer() {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
  }

  function appendFiles(selected: UploadFile[]) {
    if (!selected.length) {
      return;
    }
    const oversized = selected.find((item) => Number(item?.size) > MAX_FILE_BYTES);
    if (oversized) {
      Alert.alert("File too large", "Each file must be 10MB or smaller.");
      return;
    }
    setFiles((previous) => {
      if (previous.length + selected.length > MAX_FILES) {
        Alert.alert("Limit reached", `You can attach up to ${MAX_FILES} files.`);
        return previous;
      }
      return [...previous, ...selected];
    });
  }

  async function pickDocuments() {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        multiple: true,
        type: ["image/*", "audio/*", "application/pdf", "application/vnd.ms-excel", "application/msword", "*/*"],
      });
      if (result.canceled) {
        return;
      }
      const selected = (result.assets || []).map((asset) => ({
        uri: asset.uri,
        name: normalizeText(asset.name) || `file-${Date.now()}`,
        mimeType: normalizeText(asset.mimeType) || "application/octet-stream",
        size: Number(asset.size) || 0,
      }));
      appendFiles(selected);
    } catch {
      Alert.alert("Error", "Failed to pick document.");
    }
  }

  async function pickFromGallery() {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert("Permission required", "Please allow media/gallery access.");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.9,
        allowsMultipleSelection: true,
      });
      if (result.canceled) {
        return;
      }
      const selected = (result.assets || []).map((asset) => {
        const extension = normalizeText(asset.fileName).split(".").pop() || "jpg";
        return {
          uri: asset.uri,
          name: normalizeText(asset.fileName) || `image-${Date.now()}.${extension}`,
          mimeType: normalizeText(asset.mimeType) || "image/jpeg",
          size: Number(asset.fileSize) || 0,
        };
      });
      appendFiles(selected);
    } catch {
      Alert.alert("Error", "Failed to open gallery.");
    }
  }

  async function pickFromCamera() {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert("Permission required", "Please allow camera permission.");
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        quality: 0.9,
      });
      if (result.canceled) {
        return;
      }
      const selected = (result.assets || []).map((asset) => {
        const extension = normalizeText(asset.fileName).split(".").pop() || "jpg";
        return {
          uri: asset.uri,
          name: normalizeText(asset.fileName) || `camera-${Date.now()}.${extension}`,
          mimeType: normalizeText(asset.mimeType) || "image/jpeg",
          size: Number(asset.fileSize) || 0,
        };
      });
      appendFiles(selected);
    } catch {
      Alert.alert("Error", "Failed to open camera.");
    }
  }

  async function startVoiceRecording() {
    if (isRecordingVoice) {
      return;
    }
    try {
      const permission = await Audio.requestPermissionsAsync();
      if (!permission.granted) {
        Alert.alert("Permission required", "Please allow microphone access.");
        return;
      }
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });
      const recording = new Audio.Recording();
      await recording.prepareToRecordAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      await recording.startAsync();
      recordingRef.current = recording;
      setIsRecordingVoice(true);
      setRecordingSeconds(0);
      stopRecordingTimer();
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((previous) => previous + 1);
      }, 1000);
    } catch {
      stopRecordingTimer();
      setIsRecordingVoice(false);
      setRecordingSeconds(0);
      Alert.alert("Error", "Failed to start voice recording.");
    }
  }

  async function stopVoiceRecording({ discard = false }: { discard?: boolean } = {}) {
    const recording = recordingRef.current;
    recordingRef.current = null;
    stopRecordingTimer();
    setIsRecordingVoice(false);

    if (!recording) {
      return;
    }
    try {
      await recording.stopAndUnloadAsync();
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
      });
      if (discard) {
        return;
      }
      const uri = normalizeText(recording.getURI());
      if (!uri) {
        Alert.alert("Error", "Voice note could not be saved.");
        return;
      }
      const now = new Date();
      appendFiles([
        {
          uri,
          name: `voice-note-${now.toISOString().replace(/[:.]/g, "-")}.m4a`,
          mimeType: "audio/m4a",
          size: 0,
        },
      ]);
    } catch {
      if (!discard) {
        Alert.alert("Error", "Failed to save voice note.");
      }
    } finally {
      setRecordingSeconds(0);
    }
  }

  async function openAttachChooser() {
    setShowAttachChooser(true);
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
      Alert.alert("Invalid", "Edited message cannot be empty.");
      return;
    }
    try {
      setSending(true);
      if (isEditing) {
        await apiRequest({
          path: `/api/admin/team-discussion/messages/${encodeURIComponent(editingMessageId)}`,
          method: "POST",
          token,
          body: {
            action: "edit",
            message: trimmed,
          },
        });
        setEditingMessageId("");
        setMessageText("");
        await Promise.all([loadThreads(), loadMessages(safeThreadId)]);
        return;
      }
      const formData = new FormData();
      formData.append("message", trimmed);
      if (replyTo?.id) {
        formData.append("replyToMessageId", replyTo.id);
      }
      files.forEach((file) => {
        // React Native file payload
        formData.append(
          "attachments",
          {
            uri: file.uri,
            name: file.name,
            type: file.mimeType || "application/octet-stream",
          } as any,
        );
      });
      await apiRequest({
        path: `/api/admin/team-discussion/threads/${encodeURIComponent(safeThreadId)}/messages`,
        method: "POST",
        token,
        formData,
      });
      setMessageText("");
      setFiles([]);
      setEditingMessageId("");
      setReplyTo(null);
      setPendingNewMessageCount(0);
      setShowScrollToBottom(false);
      await Promise.all([loadThreads(), loadMessages(safeThreadId)]);
    } catch (err: any) {
      Alert.alert("Failed", normalizeText(err?.message) || "Failed to send message.");
    } finally {
      setSending(false);
    }
  }

  function canDeleteForEveryone(message: MessageItem) {
    const createdAt = message?.createdAt ? new Date(message.createdAt) : null;
    if (!message?.isOwn || !createdAt || Number.isNaN(createdAt.getTime())) {
      return false;
    }
    return Date.now() - createdAt.getTime() <= DELETE_FOR_EVERYONE_WINDOW_MS;
  }

  function canEditMessage(message: MessageItem) {
    const createdAt = message?.createdAt ? new Date(message.createdAt) : null;
    if (!message?.isOwn || !createdAt || Number.isNaN(createdAt.getTime())) {
      return false;
    }
    return Date.now() - createdAt.getTime() <= EDIT_MESSAGE_WINDOW_MS;
  }

  function getSeenTicks(message: MessageItem) {
    const senderId = normalizeText(message?.senderId);
    const seenBy = Array.isArray(message?.seenBy) ? message.seenBy : [];
    const seenByOthers = seenBy.filter((item) => normalizeText(item?.userId) && normalizeText(item?.userId) !== senderId).length;
    const participantCount = Math.max(1, Number(selectedThread?.participants?.length) || 1);
    const requiredSeenCount = Math.max(1, participantCount - 1);
    return seenByOthers >= requiredSeenCount ? "✓✓" : "✓";
  }

  async function performDelete(message: MessageItem, scope: "self" | "both") {
    const safeMessageId = normalizeText(message?.id);
    if (!safeMessageId || deletingMessageId) {
      return;
    }
    try {
      setDeletingMessageId(safeMessageId);
      await apiRequest({
        path: `/api/admin/team-discussion/messages/${encodeURIComponent(safeMessageId)}`,
        method: "POST",
        token,
        body: {
          action: "delete",
          scope,
        },
      });
      setMessages((previous) => previous.filter((item) => normalizeText(item?.id) !== safeMessageId));
      if (normalizeText(replyTo?.id) === safeMessageId) {
        setReplyTo(null);
      }
      await Promise.all([loadThreads(), loadMessages(selectedThreadId)]);
    } catch (err: any) {
      Alert.alert("Failed", normalizeText(err?.message) || "Failed to delete message.");
    } finally {
      setDeletingMessageId("");
    }
  }

  function askDeleteScope(message: MessageItem) {
    if (canDeleteForEveryone(message)) {
      Alert.alert("Delete message", "Choose delete option", [
        {
          text: "Delete for everyone",
          style: "destructive",
          onPress: () => {
            performDelete(message, "both");
          },
        },
        {
          text: "Delete for me",
          onPress: () => {
            performDelete(message, "self");
          },
        },
        {
          text: "Cancel",
          style: "cancel",
        },
      ]);
      return;
    }

    Alert.alert("Delete message", "Delete this message only for you?", [
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          performDelete(message, "self");
        },
      },
      {
        text: "Cancel",
        style: "cancel",
      },
    ]);
  }

  function onReply(message: MessageItem) {
    setEditingMessageId("");
    setReplyTo({
      id: normalizeText(message?.id),
      senderName: message?.isOwn ? "You" : normalizeText(message?.senderName) || "Team Member",
      preview: getMessagePreview(message),
    });
  }

  function startEdit(message: MessageItem) {
    const safeId = normalizeText(message?.id);
    if (!safeId || !canEditMessage(message)) {
      return;
    }
    setEditingMessageId(safeId);
    setMessageText(normalizeText(message?.body));
    setFiles([]);
    setReplyTo(null);
  }

  function openAttachment(attachment: MessageAttachment) {
    const url = normalizeText(attachment?.url);
    if (!url) {
      return;
    }
    Linking.openURL(url).catch(() => {
      Alert.alert("Unable to open", "Attachment open failed.");
    });
  }

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      appStateRef.current = nextState;
    });
    return () => {
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    const backSubscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (showListMenu) {
        setShowListMenu(false);
        return true;
      }
      if (showAttachChooser) {
        setShowAttachChooser(false);
        return true;
      }
      if (showCreateGroupModal) {
        setShowCreateGroupModal(false);
        return true;
      }
      if (showGroupManageModal) {
        setShowGroupManageModal(false);
        return true;
      }
      if (selectedThreadId) {
        setSelectedThreadId("");
        return true;
      }
      return false;
    });
    return () => backSubscription.remove();
  }, [selectedThreadId, showAttachChooser, showCreateGroupModal, showGroupManageModal, showListMenu]);

  useEffect(() => {
    loadThreads({ showLoader: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      loadThreads();
    }, POLL_THREADS_MS);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, selectedThreadId]);

  useEffect(() => {
    if (!selectedThreadId) {
      pendingThreadOpenScrollRef.current = false;
      clearPendingThreadOpenScrollTimer();
      setEditingMessageId("");
      return;
    }
    setReplyTo(null);
    setEditingMessageId("");
    setFiles([]);
    setShowAttachChooser(false);
    setMessages([]);
    setPendingNewMessageCount(0);
    setShowScrollToBottom(false);
    messageAtBottomRef.current = true;
    lastMessageIdRef.current = "";
    pendingThreadOpenScrollRef.current = true;
    clearPendingThreadOpenScrollTimer();
    stopVoiceRecording({ discard: true }).catch(() => {});
    loadMessages(selectedThreadId, { showLoader: true });
    const timer = setInterval(() => {
      loadMessages(selectedThreadId);
    }, POLL_MESSAGES_MS);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedThreadId, token]);

  useEffect(() => {
    if (!pendingThreadId) {
      return;
    }
    pendingThreadOpenScrollRef.current = true;
    clearPendingThreadOpenScrollTimer();
    setSelectedThreadId(pendingThreadId);
    loadMessages(pendingThreadId, { showLoader: true });
    clearPendingThread();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingThreadId]);

  useEffect(() => {
    if (!showGroupManageModal || selectedThread?.threadType !== "group") {
      return;
    }
    setGroupTitle(normalizeText(selectedThread?.title));
    setGroupImageUrl(normalizeText(selectedThread?.groupImageUrl));
  }, [
    showGroupManageModal,
    selectedThread?.id,
    selectedThread?.threadType,
    selectedThread?.title,
    selectedThread?.groupImageUrl,
  ]);

  useEffect(() => {
    return () => {
      clearPendingThreadOpenScrollTimer();
      stopRecordingTimer();
      if (recordingRef.current) {
        recordingRef.current.stopAndUnloadAsync().catch(() => {});
      }
    };
  }, []);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={0}
      >
        <View style={styles.topBar}>
          {selectedThread ? (
            <Pressable style={styles.backButton} onPress={() => setSelectedThreadId("")}>
              <Text style={styles.backButtonText}>←</Text>
            </Pressable>
          ) : null}
          <View style={styles.topBarCenter}>
            <Text style={styles.topBarTitle}>
              {selectedThread ? selectedThread.title : "Team Discussion"}
            </Text>
            <Text style={styles.topBarSubTitle}>
              {selectedThread
                ? selectedThread.threadType === "direct"
                  ? selectedThread.counterpart?.isOnline
                    ? "Online"
                    : formatRelativeTime(selectedThread.counterpart?.lastActiveAt)
                  : `${Number(selectedThread.participants?.length) || 0} members`
                : user.name}
            </Text>
          </View>
          <View style={styles.topBarActions}>
            {!selectedThread ? (
              <Pressable onPress={() => setShowListMenu(true)} style={styles.moreButton}>
                <Text style={styles.moreButtonText}>⋮</Text>
              </Pressable>
            ) : null}
            {selectedThread?.threadType === "group" ? (
              <Pressable onPress={() => setShowGroupManageModal(true)} style={styles.groupButton}>
                <Text style={styles.groupButtonText}>Group</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={onLogout} style={styles.logoutButton}>
              <Text style={styles.logoutButtonText}>Logout</Text>
            </Pressable>
          </View>
        </View>

        {error ? <Text style={styles.errorBanner}>{error}</Text> : null}

        <Modal
          transparent
          visible={showListMenu}
          animationType="fade"
          onRequestClose={() => setShowListMenu(false)}
        >
          <Pressable style={styles.menuOverlay} onPress={() => setShowListMenu(false)}>
            <Pressable style={styles.listMenuCard} onPress={() => {}}>
              <Pressable
                style={styles.listMenuItem}
                onPress={() => {
                  setShowListMenu(false);
                  resetCreateGroupState();
                  setShowCreateGroupModal(true);
                }}
              >
                <Text style={styles.listMenuItemText}>Create Group</Text>
              </Pressable>
            </Pressable>
          </Pressable>
        </Modal>

        {!selectedThread ? (
          <View style={styles.listWrap}>
            {loadingThreads ? (
              <View style={styles.centered}>
                <ActivityIndicator />
              </View>
            ) : (
              <FlatList
                data={threadRows}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.listContent}
                renderItem={({ item }) => {
                  if (item.rowType === "thread") {
                    const thread = item.thread;
                    const unread = Number(thread.unreadCount) || 0;
                    return (
                      <Pressable
                        style={[styles.rowCard, unread > 0 && styles.rowCardUnread]}
                        onPress={() => {
                          if (suppressNextThreadPressRef.current) {
                            suppressNextThreadPressRef.current = false;
                            return;
                          }
                          setSelectedThreadId(thread.id);
                        }}
                        onLongPress={() => openGroupActionSheet(thread)}
                        delayLongPress={240}
                      >
                        <View style={styles.rowHeader}>
                          <Text style={[styles.rowTitle, unread > 0 && styles.rowTitleUnread]}>
                            {thread.title || "Team Discussion"}
                          </Text>
                          <Text style={styles.rowTime}>{formatDateTime(thread.lastMessageAt)}</Text>
                        </View>
                        <Text style={styles.rowMeta}>
                          {thread.threadType === "direct"
                            ? thread.counterpart?.isOnline
                              ? "Online"
                              : formatRelativeTime(thread.counterpart?.lastActiveAt)
                            : `${Number(thread.participants?.length) || 0} members`}
                        </Text>
                        <View style={styles.rowFooter}>
                          <Text numberOfLines={1} style={styles.rowSubtitle}>
                            {normalizeText(thread.lastMessageText) || "Start conversation"}
                          </Text>
                          {unread > 0 ? (
                            <View style={styles.unreadBadge}>
                              <Text style={styles.unreadBadgeText}>{unread}</Text>
                            </View>
                          ) : null}
                        </View>
                      </Pressable>
                    );
                  }

                  const member = item.member;
                  return (
                    <Pressable style={styles.rowCard} onPress={() => openDirectThread(member.userId)}>
                      <View style={styles.rowHeader}>
                        <Text style={styles.rowTitle}>{member.name || member.email}</Text>
                        <Text style={styles.rowTime}>-</Text>
                      </View>
                      <Text style={styles.rowMeta}>
                        {member.isOnline ? "Online" : formatRelativeTime(member.lastActiveAt)}
                      </Text>
                      <Text numberOfLines={1} style={styles.rowSubtitle}>
                        Start conversation
                      </Text>
                    </Pressable>
                  );
                }}
              />
            )}
          </View>
        ) : (
          <View style={styles.chatWrap}>
            {messagesLoading ? (
              <View style={styles.centered}>
                <ActivityIndicator />
              </View>
            ) : (
              <FlatList
                ref={messagesListRef}
                data={messages}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.messagesList}
                onContentSizeChange={() => {
                  if (pendingThreadOpenScrollRef.current) {
                    forceLatestMessageVisible();
                    return;
                  }
                  if (!shouldAutoScrollOnContentSizeRef.current) {
                    return;
                  }
                  shouldAutoScrollOnContentSizeRef.current = false;
                  messagesListRef.current?.scrollToEnd({ animated: false });
                }}
                onScroll={({ nativeEvent }) => {
                  if (pendingThreadOpenScrollRef.current) {
                    return;
                  }
                  const distanceFromBottom =
                    nativeEvent.contentSize.height -
                    (nativeEvent.contentOffset.y + nativeEvent.layoutMeasurement.height);
                  const nearBottom = distanceFromBottom < 90;
                  messageAtBottomRef.current = nearBottom;
                  if (nearBottom) {
                    setPendingNewMessageCount(0);
                    setShowScrollToBottom(false);
                  } else if (messages.length > 0) {
                    setShowScrollToBottom(true);
                  }
                }}
                scrollEventThrottle={16}
                renderItem={({ item }) => (
                  <View style={[styles.messageRow, item.isOwn ? styles.messageRowOwn : styles.messageRowOther]}>
                    <View style={[styles.messageBubble, item.isOwn ? styles.messageOwn : styles.messageOther]}>
                      <Text style={styles.messageSender}>{item.isOwn ? "You" : item.senderName || "Team Member"}</Text>
                      {item?.replyTo?.messageId ? (
                        <View style={styles.replyQuote}>
                          <Text style={styles.replyQuoteSender}>{normalizeText(item.replyTo.senderName) || "Reply"}</Text>
                          <Text numberOfLines={2} style={styles.replyQuoteText}>
                            {normalizeText(item.replyTo.body) ||
                              (normalizeText(item.replyTo.attachmentName)
                                ? `Attachment: ${normalizeText(item.replyTo.attachmentName)}`
                                : "Attachment")}
                          </Text>
                        </View>
                      ) : null}
                      {item.body ? <FormattedMessage text={item.body} style={styles.messageBody} /> : null}
                      {(item.attachments || []).map((attachment, index) => {
                        if (isImageAttachment(attachment)) {
                          return (
                            <Pressable key={`${item.id}-${index}`} onPress={() => openAttachment(attachment)}>
                              <Image source={{ uri: attachment.url }} style={styles.messageImage} />
                            </Pressable>
                          );
                        }
                        if (isAudioAttachment(attachment)) {
                          return (
                            <Pressable
                              key={`${item.id}-${index}`}
                              style={styles.attachmentPill}
                              onPress={() => openAttachment(attachment)}
                            >
                              <Text style={styles.attachmentPillText}>
                                🔊 {attachment.fileName || "Voice note"}
                              </Text>
                            </Pressable>
                          );
                        }
                        return (
                          <Pressable
                            key={`${item.id}-${index}`}
                            style={styles.attachmentPill}
                            onPress={() => openAttachment(attachment)}
                          >
                            <Text style={styles.attachmentPillText}>
                              📎 {attachment.fileName || "Attachment"}
                            </Text>
                          </Pressable>
                        );
                      })}
                      <View style={styles.messageFooter}>
                        <View style={styles.messageTimeWrap}>
                          <Text style={styles.messageTime}>{formatDateTime(item.createdAt)}</Text>
                          {item?.isEdited ? <Text style={styles.messageEdited}>edited</Text> : null}
                          {item?.isOwn ? (
                            <Text style={styles.messageTick}>{getSeenTicks(item)}</Text>
                          ) : null}
                        </View>
                        <View style={styles.messageActions}>
                          <Pressable onPress={() => onReply(item)}>
                            <Text style={styles.messageActionText}>Reply</Text>
                          </Pressable>
                          {item?.isOwn ? (
                            <Pressable
                              disabled={!canEditMessage(item)}
                              onPress={() => startEdit(item)}
                            >
                              <Text style={[styles.messageActionText, styles.messageActionEdit, !canEditMessage(item) && styles.messageActionDisabled]}>
                                Edit
                              </Text>
                            </Pressable>
                          ) : null}
                          <Pressable
                            disabled={deletingMessageId === item.id}
                            onPress={() => askDeleteScope(item)}
                          >
                            <Text style={[styles.messageActionText, styles.messageActionDelete]}>
                              {deletingMessageId === item.id ? "..." : "Delete"}
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  </View>
                )}
              />
            )}

            {showScrollToBottom && messages.length > 0 ? (
              <Pressable
                style={styles.scrollToBottomButton}
                onPress={() => {
                  messagesListRef.current?.scrollToEnd({ animated: true });
                  setShowScrollToBottom(false);
                  setPendingNewMessageCount(0);
                }}
              >
                <Text style={styles.scrollToBottomText}>⌄</Text>
                {pendingNewMessageCount > 0 ? (
                  <View style={styles.scrollBadge}>
                    <Text style={styles.scrollBadgeText}>
                      {pendingNewMessageCount > 99 ? "99+" : pendingNewMessageCount}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            ) : null}

            <View
              style={[
                styles.composer,
                {
                  paddingBottom: 8,
                },
              ]}
            >
              {editingMessageId ? (
                <View style={styles.editingBanner}>
                  <View style={styles.replyPreviewContent}>
                    <Text style={styles.replyPreviewTitle}>Editing message</Text>
                    <Text style={styles.replyPreviewText}>Edit is allowed only within 5 minutes.</Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      setEditingMessageId("");
                      setMessageText("");
                    }}
                  >
                    <Text style={styles.replyPreviewCancel}>✕</Text>
                  </Pressable>
                </View>
              ) : null}
              {replyTo?.id ? (
                <View style={styles.replyPreview}>
                  <View style={styles.replyPreviewContent}>
                    <Text style={styles.replyPreviewTitle}>Replying to {replyTo.senderName}</Text>
                    <Text numberOfLines={2} style={styles.replyPreviewText}>{replyTo.preview}</Text>
                  </View>
                  <Pressable onPress={() => setReplyTo(null)}>
                    <Text style={styles.replyPreviewCancel}>✕</Text>
                  </Pressable>
                </View>
              ) : null}
              {files.length > 0 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filePreviewRow}>
                  {files.map((file, index) => (
                    <View key={`${file.name}-${index}`} style={styles.fileChip}>
                      <Text numberOfLines={1} style={styles.fileChipText}>
                        {file.name}
                      </Text>
                      <Pressable
                        onPress={() =>
                          setFiles((previous) => previous.filter((_, fileIndex) => fileIndex !== index))
                        }
                      >
                        <Text style={styles.fileChipRemove}>✕</Text>
                      </Pressable>
                    </View>
                  ))}
                </ScrollView>
              ) : null}

              <View style={styles.composerRow}>
                <Pressable style={styles.attachButton} onPress={openAttachChooser}>
                  <Text style={styles.attachButtonText}>Attach</Text>
                </Pressable>
                {!isRecordingVoice ? (
                  <Pressable style={styles.voiceButton} onPress={startVoiceRecording}>
                    <Text style={styles.voiceButtonText}>Voice</Text>
                  </Pressable>
                ) : (
                  <View style={styles.recordingPill}>
                    <Text style={styles.recordingText}>Rec {recordingSeconds}s</Text>
                    <Pressable onPress={() => stopVoiceRecording({ discard: false })}>
                      <Text style={styles.recordingAction}>Stop</Text>
                    </Pressable>
                    <Pressable onPress={() => stopVoiceRecording({ discard: true })}>
                      <Text style={styles.recordingAction}>X</Text>
                    </Pressable>
                  </View>
                )}
                <TextInput
                  value={messageText}
                  onChangeText={setMessageText}
                  placeholder="Type your message..."
                  style={styles.composerInput}
                  multiline
                />
                <Pressable
                  style={[styles.sendButton, sending && styles.buttonDisabled]}
                  onPress={sendMessage}
                  disabled={sending || isRecordingVoice}
                >
                  {sending ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <Text style={styles.sendButtonText}>{editingMessageId ? "Save" : "Send"}</Text>
                  )}
                </Pressable>
              </View>
            </View>

            <Modal
              transparent
              visible={showAttachChooser}
              animationType="fade"
              onRequestClose={() => setShowAttachChooser(false)}
            >
              <Pressable style={styles.attachModalOverlay} onPress={() => setShowAttachChooser(false)}>
                <Pressable style={styles.attachModalCard} onPress={() => {}}>
                  <Text style={styles.attachModalTitle}>Attach</Text>
                  <Pressable
                    style={styles.attachModalItem}
                    onPress={() => {
                      setShowAttachChooser(false);
                      pickFromGallery();
                    }}
                  >
                    <Text style={styles.attachModalItemText}>Gallery</Text>
                  </Pressable>
                  <Pressable
                    style={styles.attachModalItem}
                    onPress={() => {
                      setShowAttachChooser(false);
                      pickFromCamera();
                    }}
                  >
                    <Text style={styles.attachModalItemText}>Photo</Text>
                  </Pressable>
                  <Pressable
                    style={styles.attachModalItem}
                    onPress={() => {
                      setShowAttachChooser(false);
                      pickDocuments();
                    }}
                  >
                    <Text style={styles.attachModalItemText}>Document</Text>
                  </Pressable>
                  <Pressable
                    style={styles.attachModalCancel}
                    onPress={() => setShowAttachChooser(false)}
                  >
                    <Text style={styles.attachModalCancelText}>Cancel</Text>
                  </Pressable>
                </Pressable>
              </Pressable>
            </Modal>
          </View>
        )}

        <Modal
          transparent
          visible={showCreateGroupModal}
          animationType="slide"
          onRequestClose={() => {
            setShowCreateGroupModal(false);
            resetCreateGroupState();
          }}
          statusBarTranslucent
        >
          <SafeAreaView
            style={[
              styles.groupFlowScreen,
              {
                paddingTop: modalTopInset + 6,
              },
            ]}
            edges={["bottom"]}
          >
            {groupCreateStep === "members" ? (
              <>
                <View style={styles.groupFlowHeader}>
                  <Pressable
                    style={styles.backButton}
                    onPress={() => {
                      setShowCreateGroupModal(false);
                      resetCreateGroupState();
                    }}
                  >
                    <Text style={styles.backButtonText}>←</Text>
                  </Pressable>
                  <TextInput
                    value={newGroupSearch}
                    onChangeText={setNewGroupSearch}
                    placeholder="Search name or email..."
                    style={styles.groupSearchInput}
                  />
                </View>
                {selectedCreateMembers.length > 0 ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.groupSelectedWrap}
                  >
                    {selectedCreateMembers.map((member) => (
                      <Pressable
                        key={`selected-create-${member.userId}`}
                        style={styles.groupSelectedChip}
                        onPress={() =>
                          setNewGroupMembers((previous) =>
                            previous.filter((id) => normalizeText(id) !== normalizeText(member.userId)),
                          )
                        }
                      >
                        <Text style={styles.groupSelectedChipText}>{member.name || member.email}</Text>
                        <Text style={styles.groupSelectedChipRemove}>✕</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                ) : null}
                <FlatList
                  data={filteredCreateGroupMembers}
                  keyExtractor={(item) => item.userId}
                  style={styles.groupSelectListWrap}
                  contentContainerStyle={styles.groupSelectList}
                  keyboardShouldPersistTaps="handled"
                  renderItem={({ item }) => {
                    const memberId = normalizeText(item?.userId);
                    const selected = newGroupMembers.includes(memberId);
                    return (
                      <Pressable
                        style={styles.groupSelectRow}
                        onPress={() =>
                          setNewGroupMembers((previous) =>
                            selected ? previous.filter((id) => id !== memberId) : [...previous, memberId],
                          )
                        }
                      >
                        <View style={styles.groupSelectAvatar}>
                          <Text style={styles.groupSelectAvatarText}>
                            {(normalizeText(item?.name || item?.email).slice(0, 1) || "?").toUpperCase()}
                          </Text>
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.groupSelectName}>{item.name || item.email}</Text>
                          <Text style={styles.groupSelectMeta}>
                            {item.isOnline ? "Online" : formatRelativeTime(item.lastActiveAt)}
                          </Text>
                        </View>
                        <View style={[styles.groupSelectCheck, selected && styles.groupSelectCheckActive]}>
                          {selected ? <Text style={styles.groupSelectCheckText}>✓</Text> : null}
                        </View>
                      </Pressable>
                    );
                  }}
                />
                <Pressable
                  style={[
                    styles.groupNextFab,
                    { bottom: floatingBottomInset + 8 },
                    newGroupMembers.length === 0 && styles.buttonDisabled,
                  ]}
                  disabled={newGroupMembers.length === 0}
                  onPress={() => setGroupCreateStep("details")}
                >
                  <Text style={styles.groupNextFabText}>→</Text>
                </Pressable>
              </>
            ) : (
              <>
                <View style={styles.groupFlowHeader}>
                  <Pressable style={styles.backButton} onPress={() => setGroupCreateStep("members")}>
                    <Text style={styles.backButtonText}>←</Text>
                  </Pressable>
                  <Text style={styles.groupFlowTitle}>New Group</Text>
                </View>
                <View style={styles.groupDetailsCard}>
                  <View style={styles.groupIconRow}>
                    {newGroupImageUrl ? (
                      <Image source={{ uri: newGroupImageUrl }} style={styles.groupIconPreview} />
                    ) : (
                      <View style={[styles.groupIconPreview, styles.groupIconPlaceholder]}>
                        <Text style={styles.groupIconPlaceholderText}>📷</Text>
                      </View>
                    )}
                    <View style={{ flex: 1, gap: 8 }}>
                      <TextInput
                        value={newGroupTitle}
                        onChangeText={setNewGroupTitle}
                        placeholder="Group name"
                        style={styles.groupNameInput}
                      />
                      <View style={styles.groupIconActions}>
                        <Pressable
                          style={styles.groupSmallAction}
                          onPress={() => pickGroupIcon("create")}
                          disabled={newGroupImageUploading}
                        >
                          <Text style={styles.groupSmallActionText}>
                            {newGroupImageUploading ? "Uploading..." : "Upload Icon"}
                          </Text>
                        </Pressable>
                        {newGroupImageUrl ? (
                          <Pressable
                            style={styles.groupSmallDanger}
                            onPress={() => setNewGroupImageUrl("")}
                          >
                            <Text style={styles.groupSmallDangerText}>Remove</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  </View>
                  <Text style={styles.groupMemberCountText}>
                    Members: {newGroupMembers.length + 1} (including you)
                  </Text>
                </View>
                <Pressable
                  style={[
                    styles.groupCreatePrimary,
                    { marginBottom: floatingBottomInset + 2 },
                    (groupCreating || newGroupImageUploading) && styles.buttonDisabled,
                  ]}
                  onPress={createGroup}
                  disabled={groupCreating || newGroupImageUploading}
                >
                  {groupCreating ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.groupCreatePrimaryText}>Create Group</Text>
                  )}
                </Pressable>
              </>
            )}
          </SafeAreaView>
        </Modal>

        <Modal
          transparent
          visible={showGroupManageModal}
          animationType="slide"
          onRequestClose={() => setShowGroupManageModal(false)}
          statusBarTranslucent
        >
          <Pressable style={styles.attachModalOverlay} onPress={() => setShowGroupManageModal(false)}>
            <Pressable style={[styles.attachModalCard, styles.groupModalCard]} onPress={() => {}}>
              <Text style={styles.attachModalTitle}>Group Settings</Text>
              <ScrollView
                style={styles.groupManageScroll}
                contentContainerStyle={styles.groupManageScrollContent}
                nestedScrollEnabled
                keyboardShouldPersistTaps="handled"
              >
                <TextInput
                  value={groupTitle}
                  onChangeText={setGroupTitle}
                  placeholder="Group name"
                  style={styles.input}
                  editable={isCurrentUserGroupAdmin}
                />
                <View style={styles.groupManageIconBox}>
                  {groupImageUrl ? (
                    <Image source={{ uri: groupImageUrl }} style={styles.groupManageIconPreview} />
                  ) : (
                    <View style={[styles.groupManageIconPreview, styles.groupIconPlaceholder]}>
                      <Text style={styles.groupIconPlaceholderText}>📷</Text>
                    </View>
                  )}
                  {isCurrentUserGroupAdmin ? (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <Pressable
                        style={styles.groupSmallAction}
                        onPress={() => pickGroupIcon("manage")}
                        disabled={newGroupImageUploading}
                      >
                        <Text style={styles.groupSmallActionText}>
                          {newGroupImageUploading ? "Uploading..." : "Upload Icon"}
                        </Text>
                      </Pressable>
                      {groupImageUrl ? (
                        <Pressable style={styles.groupSmallDanger} onPress={() => setGroupImageUrl("")}>
                          <Text style={styles.groupSmallDangerText}>Remove</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
                </View>
                {isCurrentUserGroupAdmin ? (
                  <Pressable
                    style={styles.groupSaveButton}
                    disabled={groupManageSaving || newGroupImageUploading}
                    onPress={() =>
                      mutateGroup("update_group", {
                        title: groupTitle,
                        groupImageUrl,
                      })
                    }
                  >
                    <Text style={styles.groupSaveButtonText}>Save Group</Text>
                  </Pressable>
                ) : null}
                <Text style={styles.groupSectionTitle}>Members</Text>
                <View style={styles.groupMembersList}>
                  {(selectedThread?.participants || []).map((participant) => {
                    const participantId = normalizeText(participant?.userId);
                    const label = getMemberLabel(participantId);
                    const isAdmin = groupAdminIds.has(participantId);
                    return (
                      <View key={`group-manage-${participantId}`} style={styles.groupMemberRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.groupMemberName}>{label}</Text>
                          <Text style={styles.groupMemberRole}>{isAdmin ? "Admin" : "Member"}</Text>
                        </View>
                        {isCurrentUserGroupAdmin && participantId !== currentUserId ? (
                          <View style={styles.groupMemberActions}>
                            <Pressable
                              style={styles.groupTinyButton}
                              onPress={() =>
                                mutateGroup("set_group_admin", {
                                  targetUserId: participantId,
                                  isAdmin: !isAdmin,
                                })
                              }
                            >
                              <Text style={styles.groupTinyButtonText}>{isAdmin ? "Unadmin" : "Admin"}</Text>
                            </Pressable>
                            <Pressable
                              style={styles.groupTinyDeleteButton}
                              onPress={() =>
                                mutateGroup("remove_group_member", {
                                  targetUserId: participantId,
                                })
                              }
                            >
                              <Text style={styles.groupTinyDeleteText}>Remove</Text>
                            </Pressable>
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
                {isCurrentUserGroupAdmin ? (
                  <>
                    <Text style={styles.groupSectionTitle}>Add Members</Text>
                    <View style={styles.groupMembersList}>
                      {teammates
                        .filter((member) => !(selectedThread?.participants || []).some((item) => normalizeText(item?.userId) === normalizeText(member?.userId)))
                        .map((member) => (
                          <View key={`group-add-${member.userId}`} style={styles.groupMemberRow}>
                            <Text style={styles.groupMemberName}>{member.name || member.email}</Text>
                            <Pressable
                              style={styles.groupTinyButton}
                              onPress={() =>
                                mutateGroup("add_group_member", {
                                  targetUserId: member.userId,
                                })
                              }
                            >
                              <Text style={styles.groupTinyButtonText}>Add</Text>
                            </Pressable>
                          </View>
                        ))}
                      {teammates.filter((member) => !(selectedThread?.participants || []).some((item) => normalizeText(item?.userId) === normalizeText(member?.userId))).length === 0 ? (
                        <Text style={styles.groupEmptyText}>No member available to add.</Text>
                      ) : null}
                    </View>
                  </>
                ) : null}
              </ScrollView>
              <View style={styles.groupModalActions}>
                <Pressable
                  style={styles.groupLeaveButton}
                  disabled={groupManageSaving}
                  onPress={() => mutateGroup("leave_group")}
                >
                  <Text style={styles.groupLeaveButtonText}>Leave Group</Text>
                </Pressable>
                {canDeleteSelectedGroup ? (
                  <Pressable
                    style={styles.groupDeleteButton}
                    disabled={groupManageSaving}
                    onPress={() => {
                      if (selectedThread) {
                        askDeleteGroup(selectedThread);
                      }
                    }}
                  >
                    <Text style={styles.groupDeleteButtonText}>Delete Group</Text>
                  </Pressable>
                ) : null}
                <Pressable style={styles.attachModalCancel} onPress={() => setShowGroupManageModal(false)}>
                  <Text style={styles.attachModalCancelText}>Close</Text>
                </Pressable>
              </View>
            </Pressable>
          </Pressable>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppContainer />
    </SafeAreaProvider>
  );
}

function AppContainer() {
  const [booting, setBooting] = useState(true);
  const [authLoading, setAuthLoading] = useState(false);
  const [token, setToken] = useState("");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [pendingThreadId, setPendingThreadId] = useState("");

  async function bootstrap() {
    try {
      const storedToken = normalizeText(await AsyncStorage.getItem(STORAGE_AUTH_TOKEN_KEY));
      const storedUserRaw = normalizeText(await AsyncStorage.getItem(STORAGE_USER_KEY));
      const storedUser = storedUserRaw ? JSON.parse(storedUserRaw) : null;
      if (!storedToken || !storedUser?.id) {
        setBooting(false);
        return;
      }

      const mePayload = await apiRequest<{ user: AuthUser }>({
        path: "/api/mobile/auth/me",
        method: "GET",
        token: storedToken,
      });

      setToken(storedToken);
      setUser(mePayload.user);
      setBooting(false);
      registerPushToken(storedToken).catch(() => {});
    } catch {
      await Promise.all([
        AsyncStorage.removeItem(STORAGE_AUTH_TOKEN_KEY),
        AsyncStorage.removeItem(STORAGE_USER_KEY),
      ]);
      setToken("");
      setUser(null);
      setBooting(false);
    }
  }

  useEffect(() => {
    bootstrap();

    const responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const threadId = normalizeText(response?.notification?.request?.content?.data?.threadId);
      if (threadId) {
        setPendingThreadId(threadId);
      }
    });

    const receiveSubscription = Notifications.addNotificationReceivedListener((notification) => {
      const threadId = normalizeText(notification?.request?.content?.data?.threadId);
      if (threadId) {
        setPendingThreadId(threadId);
      }
    });

    return () => {
      responseSubscription.remove();
      receiveSubscription.remove();
    };
  }, []);

  async function handleLogin(email: string, password: string) {
    setAuthLoading(true);
    try {
      const payload = await apiRequest<{ token: string; user: AuthUser }>({
        path: "/api/mobile/auth/login",
        method: "POST",
        body: { email, password },
      });
      const authToken = normalizeText(payload?.token);
      if (!authToken || !payload?.user?.id) {
        throw new Error("Invalid login response.");
      }

      await AsyncStorage.setItem(STORAGE_AUTH_TOKEN_KEY, authToken);
      await AsyncStorage.setItem(STORAGE_USER_KEY, JSON.stringify(payload.user));
      setToken(authToken);
      setUser(payload.user);
      registerPushToken(authToken).catch(() => {});
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleLogout() {
    try {
      const pushToken = normalizeText(await AsyncStorage.getItem(STORAGE_PUSH_TOKEN_KEY));
      const deviceId = await getOrCreateDeviceId();
      if (token) {
        await apiRequest({
          path: "/api/mobile/auth/logout",
          method: "POST",
          token,
          body: {
            token: pushToken,
            deviceId,
          },
        });
      }
    } catch {
      // Ignore logout API failures.
    } finally {
      await Promise.all([
        AsyncStorage.removeItem(STORAGE_AUTH_TOKEN_KEY),
        AsyncStorage.removeItem(STORAGE_USER_KEY),
        AsyncStorage.removeItem(STORAGE_PUSH_TOKEN_KEY),
      ]);
      setToken("");
      setUser(null);
      setPendingThreadId("");
    }
  }

  if (booting) {
    return (
      <SafeAreaView style={styles.bootArea}>
        <ActivityIndicator size="large" />
        <Text style={styles.bootText}>Loading Team Discussion...</Text>
      </SafeAreaView>
    );
  }

  if (!token || !user) {
    return <LoginScreen loading={authLoading} onSubmit={handleLogin} />;
  }

  return (
    <TeamDiscussionScreen
      token={token}
      user={user}
      pendingThreadId={pendingThreadId}
      clearPendingThread={() => setPendingThreadId("")}
      onLogout={handleLogout}
    />
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#f3f6fb" },
  container: { flex: 1 },
  bootArea: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, backgroundColor: "#fff" },
  bootText: { color: "#1f2937", fontSize: 14 },
  loginSafeArea: { flex: 1, backgroundColor: "#f8fafc" },
  loginContainer: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
    gap: 12,
  },
  loginTitle: { fontSize: 28, fontWeight: "700", color: "#0f172a" },
  loginSubtitle: { fontSize: 14, color: "#64748b", marginBottom: 8 },
  loginError: {
    color: "#b91c1c",
    backgroundColor: "#fee2e2",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
  },
  input: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#fff",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 15,
  },
  primaryButton: {
    marginTop: 6,
    backgroundColor: "#0f172a",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 46,
  },
  primaryButtonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  buttonDisabled: { opacity: 0.65 },
  topBar: {
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#dbe2ea",
    minHeight: 62,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    gap: 8,
  },
  backButton: {
    height: 34,
    width: 34,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#eef2f7",
  },
  backButtonText: { fontSize: 20, color: "#334155", lineHeight: 22 },
  topBarCenter: { flex: 1, minWidth: 0 },
  topBarTitle: { fontSize: 17, fontWeight: "700", color: "#0f172a" },
  topBarSubTitle: { fontSize: 12, color: "#64748b", marginTop: 2 },
  topBarActions: { flexDirection: "row", alignItems: "center", gap: 6 },
  moreButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#d4dbe6",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
  },
  moreButtonText: { color: "#334155", fontSize: 18, marginTop: -4, fontWeight: "700" },
  groupButton: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "#eef2ff",
    borderWidth: 1,
    borderColor: "#c7d2fe",
  },
  groupButtonText: { color: "#4338ca", fontSize: 12, fontWeight: "700" },
  logoutButton: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "#fff1f2",
    borderWidth: 1,
    borderColor: "#fecdd3",
  },
  logoutButtonText: { color: "#be123c", fontSize: 12, fontWeight: "700" },
  errorBanner: {
    margin: 10,
    marginBottom: 0,
    backgroundColor: "#fee2e2",
    borderWidth: 1,
    borderColor: "#fecaca",
    color: "#b91c1c",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    fontSize: 12,
  },
  menuOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.25)",
    alignItems: "flex-end",
    justifyContent: "flex-start",
    paddingTop: 62,
    paddingRight: 10,
  },
  listMenuCard: {
    width: 170,
    borderRadius: 10,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 5,
    paddingVertical: 4,
  },
  listMenuItem: {
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  listMenuItemText: { fontSize: 14, fontWeight: "600", color: "#0f172a" },
  listWrap: { flex: 1 },
  listContent: { padding: 10, paddingBottom: 20, gap: 8 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center" },
  rowCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#dbe2ea",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4,
  },
  rowCardUnread: {
    borderColor: "#bfdbfe",
    backgroundColor: "#eff6ff",
  },
  rowHeader: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  rowTitle: { fontSize: 16, fontWeight: "700", color: "#0f172a", flex: 1 },
  rowTitleUnread: { color: "#1e3a8a" },
  rowTime: { fontSize: 11, color: "#64748b" },
  rowMeta: { fontSize: 12, color: "#64748b" },
  rowFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  rowSubtitle: { flex: 1, fontSize: 13, color: "#334155" },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#2563eb",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  unreadBadgeText: { color: "#fff", fontSize: 11, fontWeight: "700" },
  chatWrap: { flex: 1 },
  messagesList: { padding: 10, gap: 8, paddingBottom: 16 },
  messageRow: { flexDirection: "row" },
  messageRowOwn: { justifyContent: "flex-end" },
  messageRowOther: { justifyContent: "flex-start" },
  messageBubble: {
    maxWidth: "85%",
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
  },
  messageOwn: { backgroundColor: "#e0ecff", borderColor: "#bfdbfe" },
  messageOther: { backgroundColor: "#fff", borderColor: "#dbe2ea" },
  messageSender: { fontSize: 12, fontWeight: "700", color: "#334155" },
  replyQuote: {
    borderLeftWidth: 3,
    borderLeftColor: "#94a3b8",
    backgroundColor: "#f1f5f9",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 2,
  },
  replyQuoteSender: { fontSize: 11, fontWeight: "700", color: "#334155" },
  replyQuoteText: { fontSize: 11, color: "#475569" },
  messageBody: { fontSize: 15, color: "#111827" },
  messageBold: { fontWeight: "700" },
  messageItalic: { fontStyle: "italic" },
  messageStrike: { textDecorationLine: "line-through" },
  messageFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  messageTimeWrap: { flexDirection: "row", alignItems: "center", gap: 6 },
  messageTime: { fontSize: 11, color: "#64748b", alignSelf: "flex-end" },
  messageEdited: { fontSize: 10, color: "#475569", fontWeight: "600" },
  messageTick: { fontSize: 11, color: "#2563eb", fontWeight: "700" },
  messageActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  messageActionText: { fontSize: 11, fontWeight: "700", color: "#1e293b" },
  messageActionEdit: { color: "#1d4ed8" },
  messageActionDisabled: { opacity: 0.45 },
  messageActionDelete: { color: "#be123c" },
  messageImage: { width: 220, height: 160, borderRadius: 10, backgroundColor: "#e2e8f0" },
  attachmentPill: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    backgroundColor: "#f8fafc",
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  attachmentPillText: { fontSize: 12, color: "#1e293b", fontWeight: "600" },
  composer: {
    borderTopWidth: 1,
    borderTopColor: "#dbe2ea",
    backgroundColor: "#fff",
    paddingHorizontal: 10,
    paddingTop: 8,
    gap: 8,
  },
  editingBanner: {
    borderWidth: 1,
    borderColor: "#bfdbfe",
    backgroundColor: "#eff6ff",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  replyPreview: {
    borderWidth: 1,
    borderColor: "#bfdbfe",
    backgroundColor: "#eff6ff",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  replyPreviewContent: { flex: 1, gap: 2 },
  replyPreviewTitle: { fontSize: 11, fontWeight: "700", color: "#1d4ed8" },
  replyPreviewText: { fontSize: 12, color: "#334155" },
  replyPreviewCancel: { fontSize: 14, fontWeight: "700", color: "#334155" },
  filePreviewRow: { maxHeight: 34 },
  fileChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 8,
    backgroundColor: "#f8fafc",
    maxWidth: 210,
  },
  fileChipText: { fontSize: 12, color: "#334155", flexShrink: 1 },
  fileChipRemove: { fontSize: 12, color: "#b91c1c", fontWeight: "700" },
  composerRow: { flexDirection: "row", alignItems: "flex-end", gap: 6 },
  attachButton: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
    backgroundColor: "#f8fafc",
  },
  attachButtonText: { fontSize: 12, color: "#1f2937", fontWeight: "700" },
  voiceButton: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
    backgroundColor: "#f8fafc",
  },
  voiceButtonText: { fontSize: 12, color: "#0f172a", fontWeight: "700" },
  recordingPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "#fecdd3",
    borderRadius: 10,
    backgroundColor: "#fff1f2",
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  recordingText: { fontSize: 11, fontWeight: "700", color: "#be123c" },
  recordingAction: { fontSize: 11, fontWeight: "700", color: "#1f2937" },
  composerInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 15,
    backgroundColor: "#fff",
    maxHeight: 120,
  },
  sendButton: {
    backgroundColor: "#0f172a",
    borderRadius: 10,
    minWidth: 68,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  sendButtonText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  scrollToBottomButton: {
    position: "absolute",
    right: 14,
    bottom: 98,
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#dbe2ea",
    alignItems: "center",
    justifyContent: "center",
    elevation: 5,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
  },
  scrollToBottomText: { fontSize: 25, lineHeight: 25, color: "#475569", marginTop: -6 },
  scrollBadge: {
    position: "absolute",
    top: -3,
    right: -2,
    minWidth: 18,
    borderRadius: 9,
    backgroundColor: "#2563eb",
    paddingHorizontal: 4,
    paddingVertical: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollBadgeText: { fontSize: 10, color: "#fff", fontWeight: "700" },
  attachModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.45)",
    justifyContent: "flex-end",
    padding: 16,
  },
  attachModalCard: {
    borderRadius: 14,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 12,
    gap: 8,
  },
  groupModalCard: { maxHeight: "92%", width: "100%" },
  groupFlowScreen: {
    flex: 1,
    backgroundColor: "#fff",
    paddingTop: 6,
  },
  groupFlowHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  groupFlowTitle: { fontSize: 18, fontWeight: "700", color: "#0f172a" },
  groupSearchInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#dbe2ea",
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    backgroundColor: "#f8fafc",
  },
  groupSelectedWrap: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  groupSelectedChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 999,
    backgroundColor: "#f8fafc",
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  groupSelectedChipText: { fontSize: 12, color: "#0f172a", fontWeight: "600" },
  groupSelectedChipRemove: { fontSize: 12, color: "#64748b", fontWeight: "700" },
  groupSelectList: {
    paddingHorizontal: 12,
    paddingTop: 4,
    paddingBottom: 124,
    gap: 6,
  },
  groupSelectListWrap: { flex: 1 },
  groupSelectRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#eef2f7",
  },
  groupSelectAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#e2e8f0",
    alignItems: "center",
    justifyContent: "center",
  },
  groupSelectAvatarText: { fontSize: 16, color: "#334155", fontWeight: "700" },
  groupSelectName: { fontSize: 18, fontWeight: "600", color: "#0f172a" },
  groupSelectMeta: { fontSize: 13, color: "#64748b", marginTop: 1 },
  groupSelectCheck: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.6,
    borderColor: "#94a3b8",
    alignItems: "center",
    justifyContent: "center",
  },
  groupSelectCheckActive: {
    borderColor: "#0f172a",
    backgroundColor: "#0f172a",
  },
  groupSelectCheckText: { color: "#fff", fontWeight: "700", fontSize: 14 },
  groupNextFab: {
    position: "absolute",
    right: 16,
    bottom: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#0f172a",
    alignItems: "center",
    justifyContent: "center",
    elevation: 7,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
  groupNextFabText: { color: "#fff", fontSize: 24, marginTop: -2, fontWeight: "700" },
  groupDetailsCard: {
    margin: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 14,
    backgroundColor: "#fff",
    padding: 12,
    gap: 12,
  },
  groupIconRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  groupIconPreview: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1,
    borderColor: "#dbe2ea",
  },
  groupIconPlaceholder: {
    backgroundColor: "#f1f5f9",
    alignItems: "center",
    justifyContent: "center",
  },
  groupIconPlaceholderText: { fontSize: 20 },
  groupNameInput: {
    borderWidth: 1,
    borderColor: "#dbe2ea",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 16,
    backgroundColor: "#fff",
  },
  groupIconActions: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  groupSmallAction: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: "#f8fafc",
  },
  groupSmallActionText: { fontSize: 12, color: "#1f2937", fontWeight: "700" },
  groupSmallDanger: {
    borderWidth: 1,
    borderColor: "#fecaca",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: "#fff1f2",
  },
  groupSmallDangerText: { fontSize: 12, color: "#be123c", fontWeight: "700" },
  groupMemberCountText: { fontSize: 13, color: "#64748b", fontWeight: "600" },
  groupCreatePrimary: {
    marginHorizontal: 12,
    marginTop: "auto",
    marginBottom: 18,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: "#0f172a",
    alignItems: "center",
    justifyContent: "center",
  },
  groupCreatePrimaryText: { fontSize: 15, color: "#fff", fontWeight: "700" },
  groupManageScroll: { flex: 1 },
  groupManageScrollContent: { paddingBottom: 4, gap: 10 },
  groupMembersList: { borderWidth: 1, borderColor: "#e2e8f0", borderRadius: 10, padding: 8, backgroundColor: "#f8fafc" },
  groupMemberRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginBottom: 6,
  },
  groupMemberName: { fontSize: 13, color: "#0f172a", fontWeight: "600", flex: 1 },
  groupMemberRole: { fontSize: 11, color: "#64748b", marginTop: 2 },
  groupMemberSelect: { fontSize: 16, fontWeight: "700", color: "#1d4ed8" },
  groupMemberActions: { flexDirection: "row", alignItems: "center", gap: 6 },
  groupTinyButton: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    backgroundColor: "#f8fafc",
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  groupTinyButtonText: { fontSize: 11, color: "#1f2937", fontWeight: "700" },
  groupTinyDeleteButton: {
    borderWidth: 1,
    borderColor: "#fecaca",
    borderRadius: 8,
    backgroundColor: "#fff1f2",
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  groupTinyDeleteText: { fontSize: 11, color: "#be123c", fontWeight: "700" },
  groupSectionTitle: { fontSize: 12, fontWeight: "700", color: "#334155", marginTop: 2 },
  groupEmptyText: { fontSize: 12, color: "#64748b", paddingHorizontal: 4, paddingVertical: 6 },
  groupSaveButton: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 10,
    backgroundColor: "#f8fafc",
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  groupSaveButtonText: { fontSize: 13, fontWeight: "700", color: "#1f2937" },
  groupManageIconBox: {
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 12,
    backgroundColor: "#f8fafc",
    padding: 10,
    gap: 10,
  },
  groupManageIconPreview: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: "#dbe2ea",
  },
  groupModalActions: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" },
  groupLeaveButton: {
    borderWidth: 1,
    borderColor: "#fecaca",
    borderRadius: 10,
    backgroundColor: "#fff1f2",
    minHeight: 40,
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  groupLeaveButtonText: { fontSize: 13, fontWeight: "700", color: "#be123c" },
  groupDeleteButton: {
    borderWidth: 1,
    borderColor: "#fda4af",
    borderRadius: 10,
    backgroundColor: "#ffe4e6",
    minHeight: 40,
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  groupDeleteButtonText: { fontSize: 13, fontWeight: "700", color: "#9f1239" },
  attachModalTitle: { fontSize: 14, fontWeight: "700", color: "#0f172a", marginBottom: 2 },
  attachModalItem: {
    borderWidth: 1,
    borderColor: "#d1d9e3",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: "#f8fafc",
  },
  attachModalItemText: { fontSize: 14, color: "#1f2937", fontWeight: "600" },
  attachModalCancel: {
    marginTop: 2,
    borderWidth: 1,
    borderColor: "#fecdd3",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: "#fff1f2",
  },
  attachModalCancelText: { fontSize: 14, color: "#be123c", fontWeight: "700", textAlign: "center" },
});
