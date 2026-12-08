import { useSyncExternalStore } from "react";
import { z } from "zod";

export type MsgStatus = "saved";
export type MsgBody =
  | { type: "text"; text: string }
  | { type: "voice"; durationSec: number; peaks: number[]; url?: string | undefined }
  | { type: "image"; dataUrl: string; caption?: string | undefined }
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
  mine: true;
  at: number;
  status: MsgStatus;
  body: MsgBody;
}

const KEY_PREFIX = "abaji.messages.v2:";
type State = Record<string, Message[]>;
const MessageSchema = z.object({
  id: z.string().uuid(),
  chatId: z.string(),
  mine: z.literal(true),
  at: z.number(),
  status: z.literal("saved"),
  body: z.discriminatedUnion("type", [
    z.object({ type: z.literal("text"), text: z.string() }),
    z.object({
      type: z.literal("voice"),
      durationSec: z.number(),
      peaks: z.array(z.number()),
      url: z.string().optional(),
    }),
    z.object({ type: z.literal("image"), dataUrl: z.string(), caption: z.string().optional() }),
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
const EMPTY: Message[] = [];
const EMPTY_STATE: State = {};

function keyFor(ownerId: string) {
  return `${KEY_PREFIX}${ownerId}`;
}

function readState(ownerId: string): State {
  if (!ownerId || typeof window === "undefined") return EMPTY_STATE;
  if (loaded.has(ownerId)) return states.get(ownerId) ?? EMPTY_STATE;
  const raw = window.localStorage.getItem(keyFor(ownerId));
  const state = raw ? StateSchema.parse(JSON.parse(raw)) : EMPTY_STATE;
  states.set(ownerId, state);
  loaded.add(ownerId);
  return state;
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
  listeners.get(ownerId)?.forEach((listener) => listener());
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
  const msg: Message = {
    id: crypto.randomUUID(),
    chatId,
    mine: true,
    at: Date.now(),
    status: "saved",
    body,
  };
  const state = readState(ownerId);
  commit(ownerId, { ...state, [chatId]: [...(state[chatId] ?? []), msg] });
  return msg;
}

export const useMessages = (ownerId: string, chatId: string) =>
  useSyncExternalStore(
    (listener) => subscribe(ownerId, listener),
    () => getMessages(ownerId, chatId),
    () => EMPTY,
  );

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
