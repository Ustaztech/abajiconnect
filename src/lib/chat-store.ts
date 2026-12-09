import { useEffect, useSyncExternalStore } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";

export type MsgStatus = "saved" | "pending" | "failed" | "sent" | "delivered" | "read";
export type MsgBody =
  | { type: "text"; text: string }
  | { type: "voice"; durationSec: number; peaks: number[]; url?: string | undefined }
  | {
      type: "image";
      dataUrl?: string | undefined;
      url?: string | undefined;
      caption?: string | undefined;
    }
  | {
      type: "product";
      businessId: string;
      itemId: string;
      name: string;
      price: number;
      unit: string;
      qty: number;
    };
export interface Message {
  id: string;
  chatId: string;
  mine: boolean;
  at: number;
  status: MsgStatus;
  body: MsgBody;
  senderId?: string | undefined;
}

const KEY_PREFIX = "abaji.messages.v2:";
type State = Record<string, Message[]>;
const MessageSchema = z.object({
  id: z.string().uuid(),
  chatId: z.string(),
  mine: z.boolean(),
  at: z.number(),
  status: z.enum(["saved", "pending", "failed", "sent", "delivered", "read"]),
  body: z.discriminatedUnion("type", [
    z.object({ type: z.literal("text"), text: z.string() }),
    z.object({
      type: z.literal("voice"),
      durationSec: z.number(),
      peaks: z.array(z.number()),
      url: z.string().optional(),
    }),
    z.object({
      type: z.literal("image"),
      dataUrl: z.string().optional(),
      url: z.string().optional(),
      caption: z.string().optional(),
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
  ]),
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
  },
  ownerId: string,
): Message {
  const body = MessageSchema.shape.body.safeParse(row.body);
  if (!body.success) throw new Error(`Message ${row.client_id} has an invalid body.`);
  return {
    id: row.client_id,
    chatId: row.chat_id,
    mine: row.sender_id === ownerId,
    senderId: row.sender_id,
    at: new Date(row.created_at).getTime(),
    status: row.sender_id === ownerId ? "sent" : "saved",
    body: body.data,
  };
}

async function loadSharedMessages(ownerId: string, chatId: string) {
  const { data: rows, error } = await supabase
    .from("messages")
    .select("id,client_id,chat_id,sender_id,created_at,body")
    .eq("chat_id", chatId)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw error;

  const messages = [...rows].reverse().map((row) => mapRemoteMessage(row, ownerId));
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
    .select("id,client_id,chat_id,sender_id,created_at,body")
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
      const { error } = await supabase.from("messages").upsert(
        {
          chat_id: pendingChatId,
          sender_id: ownerId,
          client_id: message.id,
          kind: message.body.type,
          body: message.body,
        },
        { onConflict: "client_id", ignoreDuplicates: true },
      );
      if (error) {
        hasError = true;
        const permanent =
          error.code === "42501" || error.code === "23514" || error.code === "22001";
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
            ? `Message could not be sent: ${error.message}`
            : "Messages are waiting for a connection and will retry automatically.",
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
    case "product":
      return `Product enquiry: ${body.name}`;
  }
}

/** Compress shared photos for local storage and low-bandwidth devices. */
export async function compressImage(file: File, maxDim = 1280, quality = 0.7): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser could not prepare the selected photo.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", quality);
}
