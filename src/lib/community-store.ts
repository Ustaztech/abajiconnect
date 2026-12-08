import { useSyncExternalStore } from "react";
import { z } from "zod";
import {
  WARDS,
  type Artisan,
  type Business,
  type CatalogItem,
  type ChatKind,
  type Contact,
  type StatusUpdate,
  type Ward,
} from "@/lib/abaji-data";

const KEY_PREFIX = "abaji.workspace.v1:";
const WardSchema = z.enum(WARDS);
const ContactSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  initials: z.string(),
  ward: WardSchema,
  kind: z.enum(["person", "group", "channel", "business"]),
  email: z.string().email().optional(),
  members: z.number().int().nonnegative().optional(),
});
const CatalogItemSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  price: z.number().nonnegative(),
  unit: z.string(),
  inStock: z.boolean(),
});
const BusinessSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  category: z.string(),
  ward: WardSchema,
  verified: z.boolean(),
  hours: z.string(),
  about: z.string(),
  contactId: z.string().uuid(),
  items: z.array(CatalogItemSchema),
});
const ArtisanSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  trade: z.string(),
  ward: WardSchema,
  email: z.string().email(),
  phone: z.string(),
  about: z.string(),
});
const StatusUpdateSchema = z.object({
  id: z.string().uuid(),
  author: z.string(),
  initials: z.string(),
  text: z.string(),
  postedAt: z.number(),
});
const WorkspaceSchema = z.object({
  chats: z.array(ContactSchema),
  businesses: z.array(BusinessSchema),
  artisans: z.array(ArtisanSchema),
  updates: z.array(StatusUpdateSchema),
});

export interface Workspace {
  chats: Contact[];
  businesses: Business[];
  artisans: Artisan[];
  updates: StatusUpdate[];
}

const EMPTY: Workspace = { chats: [], businesses: [], artisans: [], updates: [] };
const cache = new Map<string, Workspace>();
const loaded = new Set<string>();
const listeners = new Map<string, Set<() => void>>();

function keyFor(ownerId: string) {
  return `${KEY_PREFIX}${ownerId}`;
}

function readWorkspace(ownerId: string): Workspace {
  if (!ownerId || typeof window === "undefined") return EMPTY;
  if (loaded.has(ownerId)) return cache.get(ownerId) ?? EMPTY;

  const raw = window.localStorage.getItem(keyFor(ownerId));
  const workspace = raw ? WorkspaceSchema.parse(JSON.parse(raw)) : EMPTY;
  loaded.add(ownerId);
  cache.set(ownerId, workspace);
  return workspace;
}

function commit(ownerId: string, workspace: Workspace) {
  if (!ownerId) throw new Error("Please sign in to save community data.");
  if (typeof window === "undefined")
    throw new Error("Community data can only be saved in the browser.");
  try {
    window.localStorage.setItem(keyFor(ownerId), JSON.stringify(workspace));
  } catch (error) {
    throw new Error("Could not save this on your device. Check your available browser storage.", {
      cause: error,
    });
  }
  loaded.add(ownerId);
  cache.set(ownerId, workspace);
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

export function useWorkspace(ownerId: string | null | undefined) {
  const accountId = ownerId ?? "";
  return useSyncExternalStore(
    (listener) => subscribe(accountId, listener),
    () => readWorkspace(accountId),
    () => EMPTY,
  );
}

export function getWorkspace(ownerId: string) {
  return readWorkspace(ownerId);
}

function initialsFor(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .map((word) => word[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "AC"
  );
}

export function createChat(
  ownerId: string,
  input: { name: string; email?: string; ward: Ward; kind: Exclude<ChatKind, "business"> },
) {
  const name = input.name.trim();
  const email = input.email?.trim().toLowerCase();
  if (!name) throw new Error("Enter a chat name.");
  if (input.kind === "person" && !email) throw new Error("Enter the person's email address.");
  if (email && !z.string().email().safeParse(email).success)
    throw new Error("Enter a valid email address.");

  const chat: Contact = {
    id: crypto.randomUUID(),
    name,
    initials: initialsFor(name),
    ward: input.ward,
    kind: input.kind,
    ...(email ? { email } : {}),
    ...(input.kind !== "person" ? { members: 1 } : {}),
  };
  const workspace = readWorkspace(ownerId);
  commit(ownerId, { ...workspace, chats: [chat, ...workspace.chats] });
  return chat;
}

export function getChat(ownerId: string, chatId: string) {
  return readWorkspace(ownerId).chats.find((chat) => chat.id === chatId);
}

export function createBusiness(
  ownerId: string,
  input: { name: string; category: string; ward: Ward; hours: string; about: string },
) {
  const name = input.name.trim();
  const category = input.category.trim();
  if (!name || !category) throw new Error("Enter a business name and category.");

  const contactId = crypto.randomUUID();
  const business: Business = {
    id: crypto.randomUUID(),
    name,
    category,
    ward: input.ward,
    verified: false,
    hours: input.hours.trim(),
    about: input.about.trim(),
    contactId,
    items: [],
  };
  const contact: Contact = {
    id: contactId,
    name,
    initials: initialsFor(name),
    ward: input.ward,
    kind: "business",
  };
  const workspace = readWorkspace(ownerId);
  commit(ownerId, {
    ...workspace,
    chats: [contact, ...workspace.chats],
    businesses: [business, ...workspace.businesses],
  });
  return business;
}

export function getBusiness(ownerId: string, businessId: string) {
  return readWorkspace(ownerId).businesses.find((business) => business.id === businessId);
}

export function addCatalogItem(
  ownerId: string,
  businessId: string,
  input: { name: string; price: number; unit: string },
) {
  const name = input.name.trim();
  const unit = input.unit.trim();
  if (!name || !unit || !Number.isFinite(input.price) || input.price < 0) {
    throw new Error("Enter a valid item name, price and unit.");
  }
  const workspace = readWorkspace(ownerId);
  const business = workspace.businesses.find((entry) => entry.id === businessId);
  if (!business) throw new Error("This business is no longer available.");
  const item: CatalogItem = {
    id: crypto.randomUUID(),
    name,
    price: input.price,
    unit,
    inStock: true,
  };
  commit(ownerId, {
    ...workspace,
    businesses: workspace.businesses.map((entry) =>
      entry.id === businessId ? { ...entry, items: [...entry.items, item] } : entry,
    ),
  });
  return item;
}

export function createArtisan(
  ownerId: string,
  input: { name: string; trade: string; ward: Ward; email: string; phone: string; about: string },
) {
  const name = input.name.trim();
  const trade = input.trade.trim();
  const email = input.email.trim().toLowerCase();
  if (!name || !trade || !z.string().email().safeParse(email).success) {
    throw new Error("Enter your name, trade and a valid email address.");
  }
  const artisan: Artisan = {
    id: crypto.randomUUID(),
    name,
    trade,
    ward: input.ward,
    email,
    phone: input.phone.trim(),
    about: input.about.trim(),
  };
  const workspace = readWorkspace(ownerId);
  commit(ownerId, { ...workspace, artisans: [artisan, ...workspace.artisans] });
  return artisan;
}

export function createUpdate(ownerId: string, input: { author: string; text: string }) {
  const author = input.author.trim();
  const text = input.text.trim();
  if (!author || !text) throw new Error("Write an update before posting.");
  const update: StatusUpdate = {
    id: crypto.randomUUID(),
    author,
    initials: initialsFor(author),
    text: text.slice(0, 700),
    postedAt: Date.now(),
  };
  const workspace = readWorkspace(ownerId);
  const activeUpdates = workspace.updates.filter(
    (entry) => Date.now() - entry.postedAt < 24 * 3600e3,
  );
  commit(ownerId, { ...workspace, updates: [update, ...activeUpdates] });
  return update;
}

export function deleteUpdate(ownerId: string, updateId: string) {
  const workspace = readWorkspace(ownerId);
  commit(ownerId, {
    ...workspace,
    updates: workspace.updates.filter((update) => update.id !== updateId),
  });
}
