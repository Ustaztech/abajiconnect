import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";

export type MsgStatus = "saved" | "pending" | "failed" | "sent" | "delivered" | "read";
export type MessageReply = {
  [key: string]: string;
  messageId: string;
  senderId: string;
  senderLabel: string;
  preview: string;
};
export type MsgBody = (
  | { type: "text"; text: string }
  | {
      type: "voice";
      durationSec: number;
      peaks: number[];
      url?: string | undefined;
      path?: string | undefined;
    }
  | {
      type: "image";
      dataUrl?: string | undefined;
      url?: string | undefined;
      caption?: string | undefined;
      path?: string | undefined;
    }
  | {
      type: "video";
      name: string;
      size: number;
      path: string;
      url?: string | undefined;
    }
  | {
      type: "document";
      name: string;
      size: number;
      path: string;
      url?: string | undefined;
    }
  | {
      type: "product";
      businessId: string;
      itemId: string;
      name: string;
      price: number;
      unit: string;
      qty: number;
    }
) & { replyTo?: MessageReply | undefined };
const MESSAGE_REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏"] as const;
const MessageReactionEmojiSchema = z.enum(MESSAGE_REACTION_EMOJIS);
export const MESSAGE_REACTION_OPTIONS = [
  { emoji: MESSAGE_REACTION_EMOJIS[0], label: "Like" },
  { emoji: MESSAGE_REACTION_EMOJIS[1], label: "Love" },
  { emoji: MESSAGE_REACTION_EMOJIS[2], label: "Laugh" },
  { emoji: MESSAGE_REACTION_EMOJIS[3], label: "Wow" },
  { emoji: MESSAGE_REACTION_EMOJIS[4], label: "Sad" },
  { emoji: MESSAGE_REACTION_EMOJIS[5], label: "Thanks" },
] as const;
export type MessageReactionEmoji = (typeof MESSAGE_REACTION_EMOJIS)[number];
export interface MessageReaction {
  clientId: string;
  userId: string;
  emoji: MessageReactionEmoji;
}
export interface Message {
  id: string;
  chatId: string;
  mine: boolean;
  at: number;
  status: MsgStatus;
  body: MsgBody;
  senderId?: string | undefined;
  edited?: boolean | undefined;
}

export function mapUnreadCounts(
  rows: { chat_id: string; unread_count: number }[],
): Record<string, number> {
  return rows.reduce<Record<string, number>>((counts, row) => {
    counts[row.chat_id] = row.unread_count;
    return counts;
  }, {});
}

export async function loadUnreadCounts(ownerId: string): Promise<Record<string, number>> {
  if (!ownerId) return {};
  const { data, error } = await supabase.rpc("get_unread_message_counts");
  if (error) throw error;
  return mapUnreadCounts(data);
}

const KEY_PREFIX = "abaji.messages.v2:";
const MEDIA_BUCKET = "community-media";
type State = Record<string, Message[]>;
const MessageReplySchema = z.object({
  messageId: z.string().uuid(),
  senderId: z.string().uuid(),
  senderLabel: z.string().max(80),
  preview: z.string().max(200),
});
const MessageSchema = z.object({
  id: z.string().uuid(),
  chatId: z.string(),
  mine: z.boolean(),
  at: z.number(),
  status: z.enum(["saved", "pending", "failed", "sent", "delivered", "read"]),
  body: z
    .discriminatedUnion("type", [
      z.object({ type: z.literal("text"), text: z.string() }),
      z.object({
        type: z.literal("voice"),
        durationSec: z.number(),
        peaks: z.array(z.number()),
        url: z.string().optional(),
        path: z.string().optional(),
      }),
      z.object({
        type: z.literal("image"),
        dataUrl: z.string().optional(),
        url: z.string().optional(),
        caption: z.string().optional(),
        path: z.string().optional(),
      }),
      z.object({
        type: z.literal("video"),
        name: z.string().max(255),
        size: z
          .number()
          .positive()
          .max(10 * 1024 * 1024),
        path: z.string().max(512),
        url: z.string().optional(),
      }),
      z.object({
        type: z.literal("document"),
        name: z.string().max(255),
        size: z
          .number()
          .positive()
          .max(10 * 1024 * 1024),
        path: z.string().max(512),
        url: z.string().optional(),
      }),
      z.object({
        type: z.literal("product"),
        businessId: z.string().uuid(),
        itemId: z.string().uuid(),
        name: z.string(),
        price: z.number(),
        unit: z.string(),
        qty: z.number(),
      }),
    ])
    .and(z.object({ replyTo: MessageReplySchema.optional() })),
});
const StateSchema = z.record(z.string(), z.array(MessageSchema));
const states = new Map<string, State>();
const loaded = new Set<string>();
const listeners = new Map<string, Set<() => void>>();
const syncErrors = new Map<string, string>();
const flushing = new Set<string>();
const EMPTY: Message[] = [];
const EMPTY_STATE: State = {};
let onlineListenerRegistered = false;

function keyFor(ownerId: string) {
  return `${KEY_PREFIX}${ownerId}`;
}

function registerOnlineListener() {
  if (typeof window === "undefined" || onlineListenerRegistered) return;
  window.addEventListener("online", () => {
    for (const ownerId of states.keys()) void flushOutbox(ownerId);
  });
  onlineListenerRegistered = true;
}

function readState(ownerId: string): State {
  if (!ownerId || typeof window === "undefined") return EMPTY_STATE;
  registerOnlineListener();
  if (loaded.has(ownerId)) return states.get(ownerId) ?? EMPTY_STATE;
  const raw = window.localStorage.getItem(keyFor(ownerId));
  const state = raw ? StateSchema.parse(JSON.parse(raw)) : EMPTY_STATE;
  states.set(ownerId, state);
  loaded.add(ownerId);
  return state;
}

function notify(ownerId: string) {
  listeners.get(ownerId)?.forEach((listener) => listener());
}

function setSyncError(ownerId: string, message: string | null) {
  if (message) syncErrors.set(ownerId, message);
  else syncErrors.delete(ownerId);
  notify(ownerId);
}

function commit(ownerId: string, next: State) {
  if (!ownerId) throw new Error("Please sign in to save messages.");
  if (typeof window === "undefined") throw new Error("Messages can only be saved in the browser.");
  try {
    window.localStorage.setItem(keyFor(ownerId), JSON.stringify(next));
  } catch (error) {
    throw new Error(
      "Could not save this message on your device. Check your available browser storage.",
      {
        cause: error,
      },
    );
  }
  states.set(ownerId, next);
  loaded.add(ownerId);
  notify(ownerId);
}

function replaceChatMessages(ownerId: string, chatId: string, remote: Message[]) {
  const state = readState(ownerId);
  const existing = state[chatId] ?? EMPTY;
  const merged = new Map(remote.map((message) => [message.id, message]));
  for (const message of existing) {
    if (!merged.has(message.id) && (message.status === "pending" || message.status === "failed")) {
      merged.set(message.id, message);
    }
  }
  commit(ownerId, { ...state, [chatId]: [...merged.values()].sort((a, b) => a.at - b.at) });
}

function mapRemoteMessage(
  row: {
    client_id: string;
    chat_id: string;
    sender_id: string;
    created_at: string;
    body: unknown;
    media_path?: string | null;
    edited_at?: string | null;
  },
  ownerId: string,
): Message {
  const body = MessageSchema.shape.body.safeParse(row.body);
  if (!body.success) throw new Error(`Message ${row.client_id} has an invalid body.`);
  let parsedBody = body.data;
  if (row.media_path) {
    if (
      parsedBody.type === "image" ||
      parsedBody.type === "voice" ||
      parsedBody.type === "video" ||
      parsedBody.type === "document"
    ) {
      if (!parsedBody.path) parsedBody = { ...parsedBody, path: row.media_path };
    }
  }
  return {
    id: row.client_id,
    chatId: row.chat_id,
    mine: row.sender_id === ownerId,
    senderId: row.sender_id,
    at: new Date(row.created_at).getTime(),
    status: row.sender_id === ownerId ? "sent" : "saved",
    body: parsedBody,
    ...(row.edited_at ? { edited: true } : {}),
  };
}

async function attachSignedMediaUrls(messages: Message[]) {
  const paths = [
    ...new Set(
      messages.flatMap((message) =>
        message.body.type === "image" ||
        message.body.type === "voice" ||
        message.body.type === "video" ||
        message.body.type === "document"
          ? [message.body.path].filter((path): path is string => Boolean(path))
          : [],
      ),
    ),
  ];
  if (!paths.length) return messages;
  const signedUrls = new Map<string, string>();
  for (let index = 0; index < paths.length; index += 100) {
    const { data, error } = await supabase.storage
      .from(MEDIA_BUCKET)
      .createSignedUrls(paths.slice(index, index + 100), 3600);
    if (error) throw error;
    for (const media of data) {
      if (media.path && media.signedUrl) signedUrls.set(media.path, media.signedUrl);
    }
  }

  return messages.map((message) => {
    if (
      message.body.type !== "image" &&
      message.body.type !== "voice" &&
      message.body.type !== "video" &&
      message.body.type !== "document"
    )
      return message;
    const path = message.body.path;
    if (!path) return message;
    const url = signedUrls.get(path);
    if (!url) throw new Error("A shared attachment could not be opened.");
    return { ...message, body: { ...message.body, url } };
  });
}

async function prepareRemoteMessage(ownerId: string, chatId: string, message: Message) {
  const body = message.body;
  if (body.type === "image" && body.dataUrl && !body.path) {
    const blob = await fetch(body.dataUrl).then((response) => response.blob());
    const path = `${ownerId}/${chatId}/${message.id}.jpg`;
    const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, blob, {
      contentType: blob.type || "image/jpeg",
      upsert: true,
    });
    if (error) throw error;
    return {
      body: {
        type: "image" as const,
        path,
        ...(body.caption ? { caption: body.caption } : {}),
      },
      mediaPath: path,
    };
  }
  if (body.type === "voice" && body.url?.startsWith("data:") && !body.path) {
    const blob = await fetch(body.url).then((response) => response.blob());
    const extension = blob.type.includes("mp4")
      ? "m4a"
      : blob.type.includes("ogg")
        ? "ogg"
        : "webm";
    const path = `${ownerId}/${chatId}/${message.id}.${extension}`;
    const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, blob, {
      contentType: blob.type.split(";")[0] || "audio/webm",
      upsert: true,
    });
    if (error) throw error;
    return {
      body: {
        type: "voice" as const,
        durationSec: body.durationSec,
        peaks: body.peaks,
        path,
      },
      mediaPath: path,
    };
  }
  if ((body.type === "video" || body.type === "document") && !body.path) {
    throw new Error("This attachment is missing its uploaded file. Choose it again to retry.");
  }
  return {
    body,
    mediaPath:
      body.type === "image" ||
      body.type === "voice" ||
      body.type === "video" ||
      body.type === "document"
        ? (body.path ?? null)
        : null,
  };
}

async function loadSharedMessages(ownerId: string, chatId: string) {
  const { data: rows, error } = await supabase
    .from("messages")
    .select("id,client_id,chat_id,sender_id,created_at,body,media_path,edited_at")
    .eq("chat_id", chatId)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw error;

  const messages = await attachSignedMediaUrls(
    [...rows].reverse().map((row) => mapRemoteMessage(row, ownerId)),
  );
  const { data: receipts, error: receiptsError } = rows.length
    ? await supabase
        .from("message_receipts")
        .select("message_id,user_id,delivered_at,read_at")
        .in(
          "message_id",
          rows.map((row) => row.id),
        )
    : { data: [], error: null };
  if (receiptsError) throw receiptsError;

  const existingReceipts = new Map(
    receipts.map((receipt) => [`${receipt.message_id}:${receipt.user_id}`, receipt]),
  );
  const unreadMessages = rows.filter(
    (row) => row.sender_id !== ownerId && !existingReceipts.get(`${row.id}:${ownerId}`)?.read_at,
  );
  if (unreadMessages.length) {
    const { error: receiptError } = await supabase.from("message_receipts").upsert(
      unreadMessages.map((row) => ({
        message_id: row.id,
        user_id: ownerId,
        delivered_at:
          existingReceipts.get(`${row.id}:${ownerId}`)?.delivered_at ?? new Date().toISOString(),
        read_at: new Date().toISOString(),
      })),
      { onConflict: "message_id,user_id" },
    );
    if (receiptError) throw receiptError;
  }

  const updatedMessages = messages.map((message) => {
    if (!message.mine) return message;
    const row = rows.find((entry) => entry.client_id === message.id);
    if (!row) return message;
    const messageReceipts = receipts.filter((receipt) => receipt.message_id === row.id);
    const status: MsgStatus = messageReceipts.some((receipt) => receipt.read_at)
      ? "read"
      : messageReceipts.some((receipt) => receipt.delivered_at)
        ? "delivered"
        : "sent";
    return { ...message, status };
  });
  replaceChatMessages(ownerId, chatId, updatedMessages);
}

export async function refreshMessageSummaries(ownerId: string, chatIds: string[]) {
  if (!chatIds.length) return;
  const { data: rows, error } = await supabase
    .from("messages")
    .select("id,client_id,chat_id,sender_id,created_at,body,media_path,edited_at")
    .in("chat_id", chatIds)
    .order("created_at", { ascending: false })
    .limit(2000);
  if (error) throw error;

  const grouped = new Map<string, Message[]>();
  for (const row of rows) {
    const messages = grouped.get(row.chat_id) ?? [];
    messages.push(mapRemoteMessage(row, ownerId));
    grouped.set(row.chat_id, messages);
  }
  for (const chatId of chatIds) {
    replaceChatMessages(ownerId, chatId, grouped.get(chatId) ?? []);
  }
}

async function flushOutbox(ownerId: string, chatId?: string) {
  if (
    !ownerId ||
    typeof window === "undefined" ||
    !window.navigator.onLine ||
    flushing.has(ownerId)
  )
    return;
  flushing.add(ownerId);
  try {
    const pending = Object.entries(readState(ownerId)).flatMap(([id, messages]) =>
      messages
        .filter((message) => message.status === "pending" && (!chatId || message.chatId === chatId))
        .map((message) => ({ chatId: id, message })),
    );
    let hasError = false;
    for (const { chatId: pendingChatId, message } of pending) {
      let writeError: { code?: string; message: string } | null = null;
      try {
        const payload = await prepareRemoteMessage(ownerId, pendingChatId, message);
        const { error } = await supabase.from("messages").upsert(
          {
            chat_id: pendingChatId,
            sender_id: ownerId,
            client_id: message.id,
            kind: message.body.type === "video" ? "document" : message.body.type,
            body: payload.body,
            media_path: payload.mediaPath,
          },
          { onConflict: "client_id", ignoreDuplicates: true },
        );
        if (error) writeError = error;
      } catch (error) {
        writeError = {
          message: error instanceof Error ? error.message : "Could not upload this attachment.",
        };
      }
      if (writeError) {
        hasError = true;
        const permanent =
          writeError.code === "42501" || writeError.code === "23514" || writeError.code === "22001";
        const state = readState(ownerId);
        commit(ownerId, {
          ...state,
          [pendingChatId]: (state[pendingChatId] ?? EMPTY).map((current) =>
            current.id === message.id
              ? { ...current, status: permanent ? "failed" : "pending" }
              : current,
          ),
        });
        setSyncError(
          ownerId,
          permanent
            ? `Message could not be sent: ${writeError.message}`
            : `Message sync is waiting: ${writeError.message}`,
        );
        if (permanent) continue;
        return;
      }

      const state = readState(ownerId);
      commit(ownerId, {
        ...state,
        [pendingChatId]: (state[pendingChatId] ?? EMPTY).map((current) =>
          current.id === message.id ? { ...current, status: "sent" } : current,
        ),
      });
    }
    if (pending.length && !hasError) setSyncError(ownerId, null);
  } catch (error) {
    setSyncError(
      ownerId,
      error instanceof Error ? error.message : "Could not sync queued messages.",
    );
  } finally {
    flushing.delete(ownerId);
  }
}

function subscribe(ownerId: string, listener: () => void) {
  if (!ownerId) return () => undefined;
  const subscribers = listeners.get(ownerId) ?? new Set<() => void>();
  subscribers.add(listener);
  listeners.set(ownerId, subscribers);
  return () => {
    subscribers.delete(listener);
    if (subscribers.size === 0) listeners.delete(ownerId);
  };
}

export function getMessages(ownerId: string, chatId: string) {
  return readState(ownerId)[chatId] ?? EMPTY;
}

export function getAllMessages(ownerId: string) {
  return readState(ownerId);
}

export function sendMessage(ownerId: string, chatId: string, body: MsgBody) {
  if (!ownerId) throw new Error("Please sign in to send messages.");
  const msg: Message = {
    id: crypto.randomUUID(),
    chatId,
    mine: true,
    at: Date.now(),
    status: "pending",
    body,
  };
  const state = readState(ownerId);
  commit(ownerId, { ...state, [chatId]: [...(state[chatId] ?? []), msg] });
  void flushOutbox(ownerId, chatId);
  return msg;
}

export async function editOwnTextMessage(
  ownerId: string,
  chatId: string,
  messageId: string,
  text: string,
) {
  const updatedText = text.trim();
  if (!updatedText) throw new Error("A message cannot be empty.");
  if (updatedText.length > 4000) throw new Error("Messages can contain at most 4,000 characters.");
  if (typeof navigator === "undefined" || !navigator.onLine) {
    throw new Error("Connect to the internet to edit a sent message.");
  }

  const { data, error } = await supabase.rpc("edit_own_text_message", {
    _client_id: messageId,
    _text: updatedText,
  });
  if (error) throw error;
  if (data !== true) throw new Error("The message was not edited.");

  const state = readState(ownerId);
  const messages = state[chatId] ?? EMPTY;
  const existing = messages.find((message) => message.id === messageId);
  if (!existing || existing.body.type !== "text") {
    throw new Error("The edited message could not be refreshed on this device.");
  }
  commit(ownerId, {
    ...state,
    [chatId]: messages.map((message) =>
      message.id === messageId
        ? { ...message, body: { ...message.body, text: updatedText }, edited: true }
        : message,
    ),
  });
}

export async function deleteOwnTextMessage(ownerId: string, chatId: string, messageId: string) {
  if (typeof navigator === "undefined" || !navigator.onLine) {
    throw new Error("Connect to the internet to delete a sent message.");
  }

  const { data, error } = await supabase.rpc("delete_own_text_message", {
    _client_id: messageId,
  });
  if (error) throw error;
  if (data !== true) throw new Error("The message was not deleted.");

  const state = readState(ownerId);
  const messages = state[chatId] ?? EMPTY;
  commit(ownerId, { ...state, [chatId]: messages.filter((message) => message.id !== messageId) });
}

export function createMessageReply(
  message: Message,
  currentUserId: string,
  contactName: string,
): MessageReply {
  return {
    messageId: message.id,
    senderId: message.senderId ?? currentUserId,
    senderLabel: message.mine ? "You" : contactName,
    preview: previewOf(message.body).slice(0, 200),
  };
}

export async function toggleMessageReaction(
  ownerId: string,
  chatId: string,
  clientId: string,
  emoji: MessageReactionEmoji,
  currentEmoji: MessageReactionEmoji | null,
) {
  if (!ownerId) throw new Error("Please sign in to react to messages.");
  if (currentEmoji === emoji) {
    const { error } = await supabase
      .from("message_reactions")
      .delete()
      .eq("chat_id", chatId)
      .eq("client_id", clientId)
      .eq("user_id", ownerId);
    if (error) throw error;
    return;
  }
  const { error } = await supabase
    .from("message_reactions")
    .upsert(
      { chat_id: chatId, client_id: clientId, user_id: ownerId, emoji },
      { onConflict: "client_id,user_id" },
    );
  if (error) throw error;
}

export function useMessageReactions(ownerId: string, chatId: string) {
  const [reactions, setReactions] = useState<MessageReaction[]>([]);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    if (!ownerId || !chatId) {
      setReactions([]);
      setError("");
      return () => {
        active = false;
      };
    }

    void (async () => {
      try {
        const { data, error: loadError } = await supabase
          .from("message_reactions")
          .select("client_id,user_id,emoji")
          .eq("chat_id", chatId);
        if (!active) return;
        if (loadError) throw loadError;
        const parsedReactions = data.map((reaction) => {
          const emoji = MessageReactionEmojiSchema.safeParse(reaction.emoji);
          if (!emoji.success) throw new Error("A reaction has an unsupported emoji.");
          return {
            clientId: reaction.client_id,
            userId: reaction.user_id,
            emoji: emoji.data,
          };
        });
        setReactions(parsedReactions);
        setError("");
      } catch (reason) {
        if (active) {
          setError(reason instanceof Error ? reason.message : "Could not load message reactions.");
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [ownerId, chatId, revision]);

  useEffect(() => {
    if (!ownerId || !chatId) return;
    let active = true;
    const channel = supabase
      .channel(`message-reactions:${chatId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "message_reactions",
          filter: `chat_id=eq.${chatId}`,
        },
        refresh,
      )
      .subscribe((status, subscribeError) => {
        if (active && (status === "CHANNEL_ERROR" || status === "TIMED_OUT")) {
          setError(subscribeError?.message ?? "Message reactions could not connect.");
        }
      });
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [ownerId, chatId, refresh]);

  return { reactions, error, refresh };
}

export const useMessages = (ownerId: string, chatId: string) => {
  useEffect(() => {
    if (!ownerId || !chatId) return;
    let active = true;
    void loadSharedMessages(ownerId, chatId).catch((error: unknown) => {
      if (active) {
        setSyncError(
          ownerId,
          error instanceof Error ? error.message : "Could not load shared messages.",
        );
      }
    });
    void flushOutbox(ownerId, chatId);
    const channel = supabase
      .channel(`chat:${chatId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages", filter: `chat_id=eq.${chatId}` },
        () => {
          void loadSharedMessages(ownerId, chatId).catch((error: unknown) => {
            if (active) {
              setSyncError(
                ownerId,
                error instanceof Error ? error.message : "Could not refresh shared messages.",
              );
            }
          });
        },
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "message_receipts" }, () => {
        void loadSharedMessages(ownerId, chatId).catch((error: unknown) => {
          if (active) {
            setSyncError(
              ownerId,
              error instanceof Error ? error.message : "Could not refresh message receipts.",
            );
          }
        });
      })
      .subscribe((status, error) => {
        if (status === "CHANNEL_ERROR" && active) {
          setSyncError(ownerId, error?.message ?? "Realtime connection failed.");
        }
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [ownerId, chatId]);

  return useSyncExternalStore(
    (listener) => subscribe(ownerId, listener),
    () => getMessages(ownerId, chatId),
    () => EMPTY,
  );
};

export function useChatTyping(ownerId: string, chatId: string) {
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(false);
  const [activity, setActivity] = useState(0);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRef = useRef(false);
  const subscribedRef = useRef(false);

  const stopTyping = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    activeRef.current = false;
    setActive(false);
    const channel = channelRef.current;
    if (channel && subscribedRef.current) {
      void channel
        .track({ user_id: ownerId, online: true, typing: false })
        .then((result) => {
          if (result !== "ok") setError("Typing indicators could not be stopped.");
        })
        .catch(() => setError("Typing indicators could not be stopped."));
    }
  }, [ownerId]);

  const notifyTyping = useCallback(() => {
    activeRef.current = true;
    setActive(true);
    setActivity((current) => current + 1);
  }, []);

  useEffect(() => {
    if (!ownerId || !chatId) return;
    let mounted = true;
    setError(null);
    const channel = supabase.channel(`chat-typing:${chatId}`, {
      config: { private: true, presence: { key: ownerId } },
    });
    channelRef.current = channel;
    channel.on("presence", { event: "sync" }, () => {
      const presences = Object.values(
        channel.presenceState<{ user_id: string; online?: boolean; typing?: boolean }>(),
      )
        .flat()
        .filter((presence) => presence.user_id !== ownerId);
      if (mounted) {
        setOnlineUsers([
          ...new Set(
            presences.filter((presence) => presence.online).map((presence) => presence.user_id),
          ),
        ]);
        setTypingUsers([
          ...new Set(
            presences.filter((presence) => presence.typing).map((presence) => presence.user_id),
          ),
        ]);
      }
    });
    channel.subscribe((status, subscribeError) => {
      if (!mounted) return;
      if (status === "SUBSCRIBED") {
        subscribedRef.current = true;
        setError(null);
        void channel
          .track({ user_id: ownerId, online: true, typing: activeRef.current })
          .then((result) => {
            if (result !== "ok") setError("Presence could not be published.");
          })
          .catch(() => setError("Presence could not be published."));
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        subscribedRef.current = false;
        setOnlineUsers([]);
        setTypingUsers([]);
        setError(subscribeError?.message ?? "Typing indicators could not connect.");
      }
    });

    return () => {
      mounted = false;
      subscribedRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = null;
      channelRef.current = null;
      setTypingUsers([]);
      setOnlineUsers([]);
      void supabase.removeChannel(channel);
    };
  }, [ownerId, chatId]);

  useEffect(() => {
    activeRef.current = active;
    const channel = channelRef.current;
    if (active && channel && subscribedRef.current) {
      void channel
        .track({ user_id: ownerId, online: true, typing: true })
        .then((result) => {
          if (result !== "ok") setError("Typing indicators could not be sent.");
          else setError(null);
        })
        .catch(() => {
          setError("Typing indicators could not be sent.");
        });
    }
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = active
      ? setTimeout(() => {
          timerRef.current = null;
          stopTyping();
        }, 1200)
      : null;
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = null;
    };
  }, [active, activity, ownerId, stopTyping]);

  return {
    isTyping: typingUsers.length > 0,
    onlineUsers,
    error,
    notifyTyping,
    stopTyping,
  };
}

export function useMessageSyncError(ownerId: string) {
  return useSyncExternalStore(
    (listener) => subscribe(ownerId, listener),
    () => syncErrors.get(ownerId) ?? null,
    () => null,
  );
}

export function retryPendingMessages(ownerId: string, chatId: string) {
  const state = readState(ownerId);
  commit(ownerId, {
    ...state,
    [chatId]: (state[chatId] ?? EMPTY).map((message) =>
      message.status === "failed" ? { ...message, status: "pending" } : message,
    ),
  });
  void loadSharedMessages(ownerId, chatId)
    .then(() => setSyncError(ownerId, null))
    .catch((error: unknown) =>
      setSyncError(
        ownerId,
        error instanceof Error ? error.message : "Could not refresh shared messages.",
      ),
    );
  void flushOutbox(ownerId, chatId);
}

export function moveLocalMessages(ownerId: string, fromChatId: string, toChatId: string) {
  if (fromChatId === toChatId) return;
  const state = readState(ownerId);
  const from = state[fromChatId] ?? EMPTY;
  if (!from.length) return;
  const existing = state[toChatId] ?? EMPTY;
  const merged = new Map(existing.map((message) => [message.id, message]));
  for (const message of from) {
    merged.set(message.id, {
      ...message,
      chatId: toChatId,
      status: "pending",
      mine: true,
    });
  }
  const next = { ...state };
  delete next[fromChatId];
  next[toChatId] = [...merged.values()].sort((a, b) => a.at - b.at);
  commit(ownerId, next);
  void flushOutbox(ownerId, toChatId);
}

export function queueLocalMessages(ownerId: string, chatId: string) {
  const state = readState(ownerId);
  const messages = state[chatId] ?? EMPTY;
  if (!messages.some((message) => message.status === "saved")) return;
  commit(ownerId, {
    ...state,
    [chatId]: messages.map((message) =>
      message.status === "saved" ? { ...message, status: "pending" } : message,
    ),
  });
  void flushOutbox(ownerId, chatId);
}

export const useAllMessages = (ownerId: string) =>
  useSyncExternalStore(
    (listener) => subscribe(ownerId, listener),
    () => getAllMessages(ownerId),
    () => EMPTY_STATE,
  );

export function previewOf(body: MsgBody): string {
  switch (body.type) {
    case "text":
      return body.text;
    case "voice":
      return `Voice note (${body.durationSec}s)`;
    case "image":
      return "Photo";
    case "video":
      return `Video: ${body.name}`;
    case "document":
      return `Document: ${body.name}`;
    case "product":
      return `Product enquiry: ${body.name}`;
  }
}

const CHAT_MEDIA_MAX_BYTES = 10 * 1024 * 1024;

export async function uploadChatAttachment(ownerId: string, chatId: string, file: File) {
  if (!ownerId) throw new Error("Please sign in to share an attachment.");
  if (!chatId) throw new Error("Choose a conversation first.");
  if (typeof navigator === "undefined" || !navigator.onLine) {
    throw new Error(
      "Connect to the internet to upload a video or PDF. Text messages can send offline.",
    );
  }
  if (file.size < 1 || file.size > CHAT_MEDIA_MAX_BYTES) {
    throw new Error("Choose an MP4 video or PDF no larger than 10 MB.");
  }

  const suffix = file.name.toLowerCase().split(".").pop();
  const mediaType = suffix === "pdf" ? "application/pdf" : suffix === "mp4" ? "video/mp4" : null;
  if (
    !mediaType ||
    !file.name ||
    file.name.length > 255 ||
    (file.type && file.type !== mediaType && file.type !== "application/octet-stream")
  ) {
    throw new Error("Only MP4 videos and PDF documents are supported.");
  }

  const header = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener(
      "load",
      () => {
        if (reader.result instanceof ArrayBuffer) resolve(reader.result);
        else reject(new Error("Could not inspect this attachment."));
      },
      { once: true },
    );
    reader.addEventListener(
      "error",
      () => reject(reader.error ?? new Error("Could not inspect this attachment.")),
      { once: true },
    );
    reader.readAsArrayBuffer(file.slice(0, mediaType === "application/pdf" ? 5 : 8));
  });
  const signature = new Uint8Array(header);
  const validSignature =
    mediaType === "application/pdf"
      ? new TextDecoder().decode(signature) === "%PDF-"
      : new TextDecoder().decode(signature.slice(4, 8)) === "ftyp";
  if (!validSignature) {
    throw new Error(
      `This file is not a valid ${mediaType === "application/pdf" ? "PDF" : "MP4"} file.`,
    );
  }

  const extension = mediaType === "application/pdf" ? "pdf" : "mp4";
  const path = `${ownerId}/${chatId}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, file, {
    contentType: mediaType,
    upsert: false,
  });
  if (error) throw new Error(`Could not upload this attachment: ${error.message}`);
  return path;
}

export async function removeChatAttachment(path: string) {
  const { error } = await supabase.storage.from(MEDIA_BUCKET).remove([path]);
  if (error) throw new Error(`Could not remove the unused attachment: ${error.message}`);
}

/** Compress shared photos for local storage and low-bandwidth devices. */
export async function compressImage(file: File, maxDim = 1280, quality = 0.7): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    if (!bitmap.width || !bitmap.height) {
      throw new Error("This picture has invalid dimensions.");
    }
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser could not prepare the selected photo.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", quality);
  } finally {
    bitmap.close();
  }
}
