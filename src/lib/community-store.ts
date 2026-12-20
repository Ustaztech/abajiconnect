import { useEffect, useSyncExternalStore } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { signBusinessMediaPreview } from "@/lib/business-media-signing";
import { moveLocalMessages, queueLocalMessages, refreshMessageSummaries } from "@/lib/chat-store";
import {
  WARDS,
  naira,
  type Artisan,
  type Business,
  type CatalogItem,
  type ChatKind,
  type Contact,
  type EmergencyContact,
  type StatusUpdate,
  type Ward,
} from "@/lib/abaji-data";

const KEY_PREFIX = "abaji.workspace.v1:";
const SHARED_IDS_KEY_PREFIX = "abaji.workspace.shared-ids.v1:";
const SharedIdsSchema = z.object({
  chats: z.array(z.string()).default([]),
  businesses: z.array(z.string()).default([]),
  artisans: z.array(z.string()).default([]),
  updates: z.array(z.string()).default([]),
  emergencyContacts: z.array(z.string()).default([]),
});
type SharedIds = z.infer<typeof SharedIdsSchema>;
const EMPTY_SHARED_IDS: SharedIds = {
  chats: [],
  businesses: [],
  artisans: [],
  updates: [],
  emergencyContacts: [],
};
const WardSchema = z.enum(WARDS);
const ContactSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  initials: z.string(),
  ward: WardSchema,
  kind: z.enum(["person", "group", "channel", "business"]),
  avatarUserId: z.string().uuid().optional(),
  description: z.string().max(500).optional(),
  email: z.string().email().optional(),
  members: z.number().int().nonnegative().optional(),
  canPost: z.boolean().optional(),
  muted: z.boolean().optional(),
});

export function canPostToChat(
  kind: Contact["kind"],
  role: "owner" | "admin" | "member" | undefined,
) {
  return kind !== "channel" || role === "owner" || role === "admin";
}
const CatalogItemSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  price: z.number().nonnegative(),
  unit: z.string(),
  inStock: z.boolean(),
  imagePath: z.string().optional(),
  imageUrl: z.string().url().optional(),
});
const BusinessSchema = z.object({
  id: z.string().uuid(),
  ownerId: z.string().uuid().optional(),
  name: z.string(),
  category: z.string(),
  ward: WardSchema,
  verified: z.boolean(),
  logoPath: z.string().optional(),
  logoUrl: z.string().url().optional(),
  hours: z.string(),
  about: z.string(),
  contactPhone: z.string().default(""),
  contactId: z.string().uuid(),
  items: z.array(CatalogItemSchema),
});
const ArtisanSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid().optional(),
  name: z.string(),
  trade: z.string(),
  ward: WardSchema,
  email: z.string().email(),
  phone: z.string(),
  about: z.string(),
  verified: z.boolean().default(false),
});
const StatusUpdateSchema = z.object({
  id: z.string().uuid(),
  authorId: z.string().uuid().optional(),
  author: z.string(),
  initials: z.string(),
  text: z.string(),
  postedAt: z.number(),
  expiresAt: z.number().optional(),
  mediaPath: z.string().optional(),
  mediaType: z.enum(["image/jpeg", "video/mp4", "audio/webm", "audio/ogg", "audio/mp4"]).optional(),
});
function statusMediaExtension(mediaType: NonNullable<StatusUpdate["mediaType"]>) {
  switch (mediaType) {
    case "video/mp4":
      return "mp4";
    case "audio/webm":
      return "webm";
    case "audio/ogg":
      return "ogg";
    case "audio/mp4":
      return "m4a";
    case "image/jpeg":
      return "jpg";
  }
}

function statusMediaType(mediaPath: string): NonNullable<StatusUpdate["mediaType"]> {
  if (mediaPath.endsWith(".mp4")) return "video/mp4";
  if (mediaPath.endsWith(".webm")) return "audio/webm";
  if (mediaPath.endsWith(".ogg")) return "audio/ogg";
  if (mediaPath.endsWith(".m4a")) return "audio/mp4";
  return "image/jpeg";
}

const EmergencyContactSchema = z
  .object({
    id: z.string().optional(),
    name: z.string(),
    phone: z.string(),
    note: z.string(),
  })
  .transform((contact) => ({
    ...contact,
    id: contact.id ?? `local-emergency-${encodeURIComponent(contact.phone)}`,
  }));
const WorkspaceSchema = z.object({
  chats: z.array(ContactSchema),
  businesses: z.array(BusinessSchema),
  artisans: z.array(ArtisanSchema),
  updates: z.array(StatusUpdateSchema),
  emergencyContacts: z.array(EmergencyContactSchema).default([]),
});

export interface Workspace {
  chats: Contact[];
  businesses: Business[];
  artisans: Artisan[];
  updates: StatusUpdate[];
  emergencyContacts: EmergencyContact[];
  error?: string | undefined;
}

const EMPTY: Workspace = {
  chats: [],
  businesses: [],
  artisans: [],
  updates: [],
  emergencyContacts: [],
};
const PUBLIC_OWNER = "public";
const BUSINESS_MEDIA_BUCKET = "business-catalog-media";
const BUSINESS_MEDIA_MAX_BYTES = 2 * 1024 * 1024;
const cache = new Map<string, Workspace>();
const loaded = new Set<string>();
const listeners = new Map<string, Set<() => void>>();

function keyFor(ownerId: string) {
  return `${KEY_PREFIX}${ownerId}`;
}

function sharedIdsKeyFor(ownerId: string) {
  return `${SHARED_IDS_KEY_PREFIX}${ownerId}`;
}

function readSharedIds(ownerId: string): SharedIds {
  if (typeof window === "undefined") return EMPTY_SHARED_IDS;
  const raw = window.localStorage.getItem(sharedIdsKeyFor(ownerId));
  return raw ? SharedIdsSchema.parse(JSON.parse(raw)) : EMPTY_SHARED_IDS;
}

function writeSharedIds(ownerId: string, ids: SharedIds) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(sharedIdsKeyFor(ownerId), JSON.stringify(ids));
  } catch (error) {
    throw new Error("Could not save shared record metadata on this device.", { cause: error });
  }
}

function rememberSharedId(ownerId: string, collection: keyof SharedIds, id: string) {
  const ids = readSharedIds(ownerId);
  if (ids[collection].includes(id)) return;
  writeSharedIds(ownerId, { ...ids, [collection]: [...ids[collection], id] });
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

function setWorkspaceError(ownerId: string, error: unknown) {
  const message = error instanceof Error ? error.message : "Could not load shared community data.";
  const next = { ...readWorkspace(ownerId), error: message };
  cache.set(ownerId, next);
  listeners.get(ownerId)?.forEach((listener) => listener());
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

function toWard(value: string): Ward {
  return WARDS.find((ward) => ward === value) ?? WARDS[0];
}

function mergeById<T extends { id: string }>(localItems: T[], sharedItems: T[]) {
  const merged = new Map(sharedItems.map((item) => [item.id, item]));
  for (const item of localItems) {
    if (!merged.has(item.id)) merged.set(item.id, item);
  }
  return [...merged.values()];
}

export function buildBusinessOrderEnquiry(
  businessName: string,
  items: Array<{ name: string; unit: string; price: number; quantity: number }>,
) {
  const name = businessName.trim();
  if (!name || items.length === 0) throw new Error("Add an available product to your cart first.");
  if (
    items.some(
      (item) =>
        !item.name.trim() ||
        !item.unit.trim() ||
        !Number.isFinite(item.price) ||
        item.price < 0 ||
        !Number.isInteger(item.quantity) ||
        item.quantity < 1 ||
        item.quantity > 99,
    )
  ) {
    throw new Error(
      "Your cart has an invalid product or quantity. Please review it and try again.",
    );
  }
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const lines = items.map(
    (item) =>
      `• ${item.quantity} × ${item.name} (${item.unit}) — ${naira(item.price * item.quantity)}`,
  );
  return `Order enquiry for ${name}\n${lines.join("\n")}\nTotal: ${naira(total)}\n\nPlease confirm availability. No payment has been made.`;
}

const BUSINESS_MEDIA_URL_TTL_MS = 50 * 60 * 1000;
const BUSINESS_MEDIA_SIGN_BATCH_SIZE = 100;
const businessMediaUrlCache = new Map<string, { url: string; expiresAt: number }>();

async function signBusinessMedia(ownerId: string | null, paths: Array<string | null | undefined>) {
  const distinctPaths = [...new Set(paths.filter((path): path is string => Boolean(path)))];
  const now = Date.now();
  for (const [key, entry] of businessMediaUrlCache) {
    if (entry.expiresAt <= now) businessMediaUrlCache.delete(key);
  }
  const scopedKey = (path: string) => `${ownerId ?? "public"}:${path}`;
  const signedUrls = new Map<string, string>();
  const pathsToSign: string[] = [];
  for (const path of distinctPaths) {
    const cached = businessMediaUrlCache.get(scopedKey(path));
    if (cached) signedUrls.set(path, cached.url);
    else pathsToSign.push(path);
  }

  for (let index = 0; index < pathsToSign.length; index += BUSINESS_MEDIA_SIGN_BATCH_SIZE) {
    const batch = pathsToSign.slice(index, index + BUSINESS_MEDIA_SIGN_BATCH_SIZE);
    const { data, error } = await supabase.storage
      .from(BUSINESS_MEDIA_BUCKET)
      .createSignedUrls(batch, 3600);
    if (error) throw error;
    const failed = data.find((entry) => entry.error);
    if (failed?.error) throw failed.error;
    for (const entry of data) {
      if (!entry.path || !entry.signedUrl) continue;
      signedUrls.set(entry.path, entry.signedUrl);
      businessMediaUrlCache.set(scopedKey(entry.path), {
        url: entry.signedUrl,
        expiresAt: now + BUSINESS_MEDIA_URL_TTL_MS,
      });
    }
  }
  return signedUrls;
}

async function refreshSharedWorkspace(ownerId: string | null) {
  const workspaceId = ownerId ?? PUBLIC_OWNER;
  const [businessResult, artisanResult, updateResult, emergencyResult] = await Promise.all([
    supabase.from("businesses").select("*").order("created_at", { ascending: false }),
    supabase.from("artisans").select("*").order("created_at", { ascending: false }),
    supabase
      .from("status_updates")
      .select("*")
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false }),
    supabase.from("emergency_contacts").select("*").order("name"),
  ]);
  if (businessResult.error) throw businessResult.error;
  if (artisanResult.error) throw artisanResult.error;
  if (updateResult.error) throw updateResult.error;
  if (emergencyResult.error) throw emergencyResult.error;

  const businessRows = businessResult.data;
  const catalogResult = businessRows.length
    ? await supabase
        .from("catalog_items")
        .select("*")
        .in(
          "business_id",
          businessRows.map((business) => business.id),
        )
    : { data: [], error: null };
  if (catalogResult.error) throw catalogResult.error;

  const businessMediaUrls = await signBusinessMedia(ownerId, [
    ...businessRows.map((business) => business.logo_path),
    ...catalogResult.data.map((item) => item.image_path),
  ]);
  let sharedChats: Contact[] = [];
  if (ownerId) {
    const membershipResult = await supabase
      .from("chat_members")
      .select("chat_id")
      .eq("user_id", ownerId);
    if (membershipResult.error) throw membershipResult.error;
    const chatIds = membershipResult.data.map((membership) => membership.chat_id);
    if (chatIds.length) {
      await refreshMessageSummaries(ownerId, chatIds);
      const [chatResult, memberResult] = await Promise.all([
        supabase.from("chats").select("*").in("id", chatIds),
        supabase.from("chat_members").select("chat_id,user_id,role,muted").in("chat_id", chatIds),
      ]);
      if (chatResult.error) throw chatResult.error;
      if (memberResult.error) throw memberResult.error;

      const membersByChat = new Map<string, typeof memberResult.data>();
      const ownRoleByChat = new Map<string, "owner" | "admin" | "member">();
      const ownMutedByChat = new Map<string, boolean>();
      for (const member of memberResult.data) {
        const members = membersByChat.get(member.chat_id) ?? [];
        members.push(member);
        membersByChat.set(member.chat_id, members);
        if (member.user_id === ownerId) ownRoleByChat.set(member.chat_id, member.role);
        if (member.user_id === ownerId) ownMutedByChat.set(member.chat_id, member.muted);
      }
      const peerIds = [
        ...new Set(
          memberResult.data.map((member) => member.user_id).filter((userId) => userId !== ownerId),
        ),
      ];
      const profileResult = peerIds.length
        ? await supabase.from("profiles").select("id,name,ward").in("id", peerIds)
        : { data: [], error: null };
      if (profileResult.error) throw profileResult.error;
      const profiles = new Map(profileResult.data.map((profile) => [profile.id, profile]));
      const localChats = readWorkspace(workspaceId).chats;

      sharedChats = chatResult.data.map((chat) => {
        const members = membersByChat.get(chat.id) ?? [];
        const peerId = members.find((member) => member.user_id !== ownerId)?.user_id;
        const peer = peerId ? profiles.get(peerId) : undefined;
        const local = localChats.find((item) => item.id === chat.id);
        const name =
          chat.kind === "direct" ? peer?.name || local?.name || "Direct chat" : chat.title;
        return {
          id: chat.id,
          name,
          initials: initialsFor(name),
          ward: toWard(peer?.ward || chat.ward),
          kind: chat.kind === "direct" ? "person" : chat.kind,
          ...(chat.kind === "direct" && peerId ? { avatarUserId: peerId } : {}),
          ...(chat.description ? { description: chat.description } : {}),
          ...(local?.email ? { email: local.email } : {}),
          ...(chat.kind === "channel"
            ? {
                canPost: canPostToChat("channel", ownRoleByChat.get(chat.id)),
              }
            : {}),
          ...(ownMutedByChat.get(chat.id) ? { muted: true } : {}),
          members: members.length,
        };
      });
    }
  }

  const catalogByBusiness = new Map<string, CatalogItem[]>();
  for (const item of catalogResult.data) {
    const items = catalogByBusiness.get(item.business_id) ?? [];
    items.push({
      id: item.id,
      name: item.name,
      price: Number(item.price),
      unit: item.unit,
      inStock: item.in_stock,
      ...(item.image_path
        ? {
            imagePath: item.image_path,
            ...(businessMediaUrls.get(item.image_path)
              ? { imageUrl: businessMediaUrls.get(item.image_path) }
              : {}),
          }
        : {}),
    });
    catalogByBusiness.set(item.business_id, items);
  }

  const sharedBusinesses: Business[] = businessRows.map((business) => ({
    id: business.id,
    ownerId: business.owner_id,
    name: business.name,
    category: business.category,
    ward: toWard(business.ward),
    verified: business.review_status === "approved",
    ...(business.logo_path
      ? {
          logoPath: business.logo_path,
          ...(businessMediaUrls.get(business.logo_path)
            ? { logoUrl: businessMediaUrls.get(business.logo_path) }
            : {}),
        }
      : {}),
    hours: business.hours,
    about: business.about,
    contactPhone: business.contact_phone,
    contactId: business.id,
    items: catalogByBusiness.get(business.id) ?? [],
  }));
  const sharedArtisans: Artisan[] = artisanResult.data.map((artisan) => ({
    id: artisan.id,
    userId: artisan.user_id,
    name: artisan.name,
    trade: artisan.trade,
    ward: toWard(artisan.ward),
    email: artisan.email,
    phone: artisan.phone,
    about: artisan.about,
    verified: artisan.review_status === "approved",
  }));
  const sharedUpdates: StatusUpdate[] = updateResult.data.map((update) => ({
    id: update.id,
    authorId: update.author_id,
    author: update.author_name,
    initials: initialsFor(update.author_name),
    text: update.text,
    postedAt: new Date(update.created_at).getTime(),
    expiresAt: new Date(update.expires_at).getTime(),
    ...(update.media_path
      ? { mediaPath: update.media_path, mediaType: statusMediaType(update.media_path) }
      : {}),
  }));

  const local = readWorkspace(workspaceId);
  const previousSharedIds = readSharedIds(workspaceId);
  const nextSharedIds: SharedIds = {
    chats: sharedChats.map((chat) => chat.id),
    businesses: sharedBusinesses.map((business) => business.id),
    artisans: sharedArtisans.map((artisan) => artisan.id),
    updates: sharedUpdates.map((update) => update.id),
    emergencyContacts: emergencyResult.data.map((contact) => contact.id),
  };
  const next: Workspace = {
    chats: mergeById(
      local.chats.filter((chat) => !previousSharedIds.chats.includes(chat.id)),
      sharedChats,
    ),
    businesses: mergeById(
      local.businesses.filter((business) => !previousSharedIds.businesses.includes(business.id)),
      sharedBusinesses,
    ),
    artisans: mergeById(
      local.artisans.filter((artisan) => !previousSharedIds.artisans.includes(artisan.id)),
      sharedArtisans,
    ),
    updates: mergeById(
      local.updates.filter((update) => !previousSharedIds.updates.includes(update.id)),
      sharedUpdates,
    ),
    emergencyContacts: mergeById(
      local.emergencyContacts.filter(
        (contact) => !previousSharedIds.emergencyContacts.includes(contact.id),
      ),
      emergencyResult.data.map((contact) => ({
        id: contact.id,
        name: contact.name,
        phone: contact.phone,
        note: contact.note,
      })),
    ),
  };
  writeSharedIds(workspaceId, nextSharedIds);
  if (ownerId) {
    commit(ownerId, next);
  } else {
    loaded.add(workspaceId);
    cache.set(workspaceId, next);
    listeners.get(workspaceId)?.forEach((listener) => listener());
  }
}

export function useWorkspace(ownerId: string | null | undefined) {
  const accountId = ownerId ?? PUBLIC_OWNER;
  useEffect(() => {
    let active = true;
    void refreshSharedWorkspace(ownerId ?? null).catch((error: unknown) => {
      if (active) setWorkspaceError(accountId, error);
    });

    const channel = supabase
      .channel(`workspace:${accountId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "businesses" }, () => {
        void refreshSharedWorkspace(ownerId ?? null).catch((error: unknown) => {
          if (active) setWorkspaceError(accountId, error);
        });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "catalog_items" }, () => {
        void refreshSharedWorkspace(ownerId ?? null).catch((error: unknown) => {
          if (active) setWorkspaceError(accountId, error);
        });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "artisans" }, () => {
        void refreshSharedWorkspace(ownerId ?? null).catch((error: unknown) => {
          if (active) setWorkspaceError(accountId, error);
        });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "status_updates" }, () => {
        void refreshSharedWorkspace(ownerId ?? null).catch((error: unknown) => {
          if (active) setWorkspaceError(accountId, error);
        });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "emergency_contacts" }, () => {
        void refreshSharedWorkspace(ownerId ?? null).catch((error: unknown) => {
          if (active) setWorkspaceError(accountId, error);
        });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "chats" }, () => {
        if (ownerId) {
          void refreshSharedWorkspace(ownerId).catch((error: unknown) => {
            if (active) setWorkspaceError(accountId, error);
          });
        }
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_members" }, () => {
        if (ownerId) {
          void refreshSharedWorkspace(ownerId).catch((error: unknown) => {
            if (active) setWorkspaceError(accountId, error);
          });
        }
      })
      .subscribe((status, error) => {
        if (status === "CHANNEL_ERROR" && active) {
          setWorkspaceError(accountId, error ?? new Error("Realtime connection failed."));
        }
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [accountId, ownerId]);

  return useSyncExternalStore(
    (listener) => subscribe(accountId, listener),
    () => readWorkspace(accountId),
    () => EMPTY,
  );
}

export function getWorkspace(ownerId: string) {
  return readWorkspace(ownerId);
}

export async function getVisibleProfileAvatarUrls(userIds: string[]) {
  const distinctUserIds = [...new Set(userIds)];
  if (!distinctUserIds.length) return new Map<string, string>();

  const { data: avatars, error: avatarError } = await supabase.rpc("visible_profile_avatars", {
    _user_ids: distinctUserIds,
  });
  if (avatarError) throw avatarError;
  if (!avatars.length) return new Map<string, string>();

  const { data: signedAvatars, error: signingError } = await supabase.storage
    .from("profile-avatars")
    .createSignedUrls(
      avatars.map((avatar) => avatar.object_name),
      300,
    );
  if (signingError) throw signingError;
  const failedAvatar = signedAvatars.find((avatar) => avatar.error);
  if (failedAvatar?.error) throw failedAvatar.error;
  return new Map(
    signedAvatars.flatMap((avatar) =>
      avatar.signedUrl && avatar.path ? [[avatar.path.split("/")[0] ?? "", avatar.signedUrl]] : [],
    ),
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

export async function getSharedChat(ownerId: string, chatId: string) {
  const cached = getChat(ownerId, chatId);

  const { data: chat, error: chatError } = await supabase
    .from("chats")
    .select("*")
    .eq("id", chatId)
    .maybeSingle();
  if (chatError) throw chatError;
  if (!chat) {
    if (!cached) return undefined;
    if (cached.kind === "person") {
      if (!cached.email) {
        throw new Error("This saved contact has no email address and cannot be shared.");
      }
      const { data: matches, error: lookupError } = await supabase.rpc("lookup_user_by_email", {
        _email: cached.email,
      });
      if (lookupError) throw lookupError;
      const recipient = matches[0];
      if (!recipient) throw new Error("This saved contact does not have an Abaji Connect account.");
      const newChatId = await openSharedDirectChat(ownerId, recipient.id);
      moveLocalMessages(ownerId, chatId, newChatId);
      const workspace = readWorkspace(ownerId);
      const sharedContact = workspace.chats.find((entry) => entry.id === newChatId);
      if (!sharedContact) throw new Error("The shared conversation could not be loaded.");
      commit(ownerId, {
        ...workspace,
        chats: [
          ...(sharedContact ? [sharedContact] : []),
          ...workspace.chats.filter((entry) => entry.id !== chatId && entry.id !== newChatId),
        ],
      });
      return sharedContact;
    }

    const sharedKind = cached.kind === "channel" ? "channel" : "group";
    const { data: importedChat, error: importError } = await supabase
      .from("chats")
      .insert({
        id: cached.id,
        kind: sharedKind,
        title: cached.name,
        ward: cached.ward,
        description: cached.description ?? "",
        created_by: ownerId,
      })
      .select("*")
      .single();
    if (importError) throw importError;
    const { error: memberError } = await supabase.from("chat_members").insert({
      chat_id: importedChat.id,
      user_id: ownerId,
      role: "owner",
    });
    if (memberError) {
      const { error: cleanupError } = await supabase
        .from("chats")
        .delete()
        .eq("id", importedChat.id);
      if (cleanupError) {
        throw new Error(
          `Could not import this chat (${memberError.message}); cleanup also failed (${cleanupError.message}).`,
        );
      }
      throw memberError;
    }
    const importedContact: Contact = {
      ...cached,
      kind: sharedKind,
      members: 1,
      ...(sharedKind === "channel" ? { canPost: true } : {}),
    };
    rememberSharedId(ownerId, "chats", chatId);
    const workspace = readWorkspace(ownerId);
    queueLocalMessages(ownerId, chatId);
    commit(ownerId, {
      ...workspace,
      chats: workspace.chats.map((entry) => (entry.id === chatId ? importedContact : entry)),
    });
    return importedContact;
  }

  rememberSharedId(ownerId, "chats", chatId);
  queueLocalMessages(ownerId, chatId);

  const { data: members, error: membersError } = await supabase
    .from("chat_members")
    .select("user_id,role,muted")
    .eq("chat_id", chatId);
  if (membersError) throw membersError;
  const peerId = members.find((member) => member.user_id !== ownerId)?.user_id;
  const { data: peer, error: peerError } = peerId
    ? await supabase.from("profiles").select("name,ward").eq("id", peerId).maybeSingle()
    : { data: null, error: null };
  if (peerError) throw peerError;

  const name = chat.kind === "direct" ? peer?.name || "Direct chat" : chat.title;
  const contact: Contact = {
    id: chat.id,
    name,
    initials: initialsFor(name),
    ward: toWard(peer?.ward || chat.ward),
    kind: chat.kind === "direct" ? "person" : chat.kind,
    ...(chat.kind === "direct" && peerId ? { avatarUserId: peerId } : {}),
    ...(chat.description ? { description: chat.description } : {}),
    ...(chat.kind === "channel"
      ? {
          canPost: canPostToChat(
            "channel",
            members.find((member) => member.user_id === ownerId)?.role,
          ),
        }
      : {}),
    ...(members.find((member) => member.user_id === ownerId)?.muted ? { muted: true } : {}),
    members: members.length,
  };
  const workspace = readWorkspace(ownerId);
  commit(ownerId, { ...workspace, chats: mergeById(workspace.chats, [contact]) });
  return contact;
}

export async function openSharedDirectChat(ownerId: string, recipientId: string) {
  const { data: chatId, error } = await supabase.rpc("open_direct_chat", {
    _recipient_id: recipientId,
  });
  if (error) throw error;
  const contact = await getSharedChat(ownerId, chatId);
  if (!contact) throw new Error("The shared conversation could not be loaded.");
  return chatId;
}

export async function createSharedChat(
  ownerId: string,
  input: {
    name: string;
    email?: string;
    memberEmails?: string;
    description?: string;
    ward: Ward;
    kind: Exclude<ChatKind, "business">;
  },
) {
  const name = input.name.trim();
  const email = input.email?.trim().toLowerCase();
  const description = input.description?.trim() ?? "";
  if (!name) throw new Error("Enter a chat name.");
  if (name.length > 80) throw new Error("Chat names must be 80 characters or fewer.");
  if (description.length > 500) throw new Error("Descriptions must be 500 characters or fewer.");
  if (input.kind === "person" && !email) throw new Error("Enter the person's email address.");
  if (email && !z.string().email().safeParse(email).success)
    throw new Error("Enter a valid email address.");

  let contact: Contact;
  if (input.kind === "person") {
    const { data: matches, error: lookupError } = await supabase.rpc("lookup_user_by_email", {
      _email: email!,
    });
    if (lookupError) throw lookupError;
    const recipient = matches[0];
    if (!recipient) throw new Error("No Abaji Connect account uses that email address.");

    const chatId = await openSharedDirectChat(ownerId, recipient.id);
    contact = {
      id: chatId,
      name: recipient.name,
      initials: initialsFor(recipient.name),
      ward: toWard(recipient.ward),
      kind: "person",
      avatarUserId: recipient.id,
      email,
      members: 2,
    };
  } else {
    const memberEmails = [
      ...new Set(
        (input.memberEmails ?? "")
          .split(",")
          .map((value) => value.trim().toLowerCase())
          .filter(Boolean),
      ),
    ];
    if (memberEmails.length > 50) {
      throw new Error("You can invite up to 50 members when creating a chat.");
    }
    for (const memberEmail of memberEmails) {
      if (!z.string().email().safeParse(memberEmail).success) {
        throw new Error(`Invalid member email: ${memberEmail}`);
      }
    }
    const inviteeResults = await Promise.all(
      memberEmails.map(async (memberEmail) => {
        const { data: matches, error: lookupError } = await supabase.rpc("lookup_user_by_email", {
          _email: memberEmail,
        });
        if (lookupError) throw lookupError;
        const invitee = matches[0];
        if (!invitee) throw new Error(`No Abaji Connect account uses ${memberEmail}.`);
        return invitee.id === ownerId ? null : { user_id: invitee.id, email: memberEmail };
      }),
    );
    const invitees = inviteeResults.filter(
      (invitee): invitee is NonNullable<typeof invitee> => invitee !== null,
    );

    const { data: chat, error: chatError } = await supabase
      .from("chats")
      .insert({
        kind: input.kind,
        title: name,
        description,
        ward: input.ward,
        created_by: ownerId,
      })
      .select("*")
      .single();
    if (chatError) throw chatError;

    const { error: memberError } = await supabase.from("chat_members").insert({
      chat_id: chat.id,
      user_id: ownerId,
      role: "owner",
    });
    if (memberError) {
      const { error: cleanupError } = await supabase.from("chats").delete().eq("id", chat.id);
      if (cleanupError) {
        throw new Error(
          `Could not add you to the new chat (${memberError.message}); cleanup also failed (${cleanupError.message}).`,
        );
      }
      throw memberError;
    }
    if (invitees.length) {
      const { error: inviteError } = await supabase.from("chat_members").insert(
        invitees.map((invitee) => ({
          chat_id: chat.id,
          user_id: invitee.user_id,
          role: "member" as const,
        })),
      );
      if (inviteError) {
        const { error: cleanupError } = await supabase.from("chats").delete().eq("id", chat.id);
        if (cleanupError) {
          throw new Error(
            `Could not invite all members (${inviteError.message}); cleanup also failed (${cleanupError.message}).`,
          );
        }
        throw inviteError;
      }
    }

    contact = {
      id: chat.id,
      name: chat.title,
      initials: initialsFor(chat.title),
      ward: toWard(chat.ward),
      kind: input.kind,
      members: 1 + invitees.length,
      canPost: input.kind === "channel",
      ...(description ? { description } : {}),
    };
  }

  const workspace = readWorkspace(ownerId);
  rememberSharedId(ownerId, "chats", contact.id);
  commit(ownerId, { ...workspace, chats: mergeById(workspace.chats, [contact]) });
  return contact;
}

export type SharedChatMemberRole = "owner" | "admin" | "member";
export type SharedChatMemberAction = "leave" | "remove" | "set_role" | "transfer_ownership";
export type SharedChatMemberRoleUpdate = "admin" | "member";

export interface SharedChatMember {
  userId: string;
  name: string;
  ward: string;
  role: SharedChatMemberRole;
}

export async function getSharedChatMembers(ownerId: string, chatId: string) {
  if (!ownerId) throw new Error("Please sign in to view group members.");
  const { data: memberRows, error: memberError } = await supabase
    .from("chat_members")
    .select("user_id,role")
    .eq("chat_id", chatId);
  if (memberError) throw memberError;

  const userIds = memberRows.map((member) => member.user_id);
  const { data: profiles, error: profilesError } = userIds.length
    ? await supabase.from("profiles").select("id,name,ward").in("id", userIds)
    : { data: [], error: null };
  if (profilesError) throw profilesError;
  const profileById = new Map(profiles.map((profile) => [profile.id, profile]));

  return memberRows.map((member) => {
    const profile = profileById.get(member.user_id);
    return {
      userId: member.user_id,
      name: profile?.name || "Community member",
      ward: profile?.ward || "",
      role: member.role,
    };
  });
}

export async function manageSharedChatMember(
  chatId: string,
  targetUserId: string,
  action: SharedChatMemberAction,
  role?: SharedChatMemberRoleUpdate,
) {
  const { error } = await supabase.rpc("manage_chat_member", {
    _chat_id: chatId,
    _target_user_id: targetUserId,
    _action: action,
    _role: role ?? null,
  });
  if (error) throw error;
}

export async function setSharedChatMuted(ownerId: string, chatId: string, muted: boolean) {
  const { error } = await supabase.rpc("set_chat_muted", {
    _chat_id: chatId,
    _muted: muted,
  });
  if (error) throw error;

  const workspace = readWorkspace(ownerId);
  commit(ownerId, {
    ...workspace,
    chats: workspace.chats.map((chat) => (chat.id === chatId ? { ...chat, muted } : chat)),
  });
}

export async function getSharedUserBlocked(ownerId: string, userId: string) {
  if (!ownerId || ownerId === userId) return false;
  const { data, error } = await supabase.rpc("is_user_blocked", { _user_id: userId });
  if (error) throw error;
  return data;
}

export async function setSharedUserBlocked(userId: string, blocked: boolean) {
  const { error } = await supabase.rpc("set_user_blocked", {
    _user_id: userId,
    _blocked: blocked,
  });
  if (error) throw error;
}

export async function updateSharedChatProfile(
  ownerId: string,
  chatId: string,
  input: { title: string; ward: Ward; description: string },
) {
  const title = input.title.trim();
  const description = input.description.trim();
  if (!title || title.length > 80) {
    throw new Error("Enter a group name between 1 and 80 characters.");
  }
  if (description.length > 500) {
    throw new Error("Group description must be 500 characters or fewer.");
  }
  if (!WardSchema.safeParse(input.ward).success) {
    throw new Error("Choose a valid ward.");
  }

  const { error } = await supabase.rpc("update_chat_profile", {
    _chat_id: chatId,
    _title: title,
    _ward: input.ward,
    _description: description,
  });
  if (error) throw error;
  const updatedChat = await getSharedChat(ownerId, chatId);
  if (!updatedChat) throw new Error("The updated group profile could not be loaded.");
  return updatedChat;
}

export async function inviteSharedChatMember(chatId: string, email: string) {
  const normalizedEmail = email.trim().toLowerCase();
  if (!z.string().email().safeParse(normalizedEmail).success) {
    throw new Error("Enter a valid email address.");
  }

  const { data: matches, error: lookupError } = await supabase.rpc("lookup_user_by_email", {
    _email: normalizedEmail,
  });
  if (lookupError) throw lookupError;
  const invitee = matches[0];
  if (!invitee) throw new Error("No Abaji Connect account uses that email address.");

  const { error: inviteError } = await supabase.from("chat_members").insert({
    chat_id: chatId,
    user_id: invitee.id,
    role: "member",
  });
  if (inviteError?.code === "23505") {
    throw new Error("That person is already a member of this group or channel.");
  }
  if (inviteError) throw inviteError;
  return invitee;
}

export function createBusiness(
  ownerId: string,
  input: {
    name: string;
    category: string;
    ward: Ward;
    hours: string;
    about: string;
    contactPhone?: string;
  },
) {
  const name = input.name.trim();
  const category = input.category.trim();
  if (!name || !category) throw new Error("Enter a business name and category.");

  const contactId = crypto.randomUUID();
  const business: Business = {
    id: crypto.randomUUID(),
    ownerId,
    name,
    category,
    ward: input.ward,
    verified: false,
    hours: input.hours.trim(),
    about: input.about.trim(),
    contactPhone: input.contactPhone?.trim() ?? "",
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

export async function createSharedBusiness(
  ownerId: string,
  input: {
    name: string;
    category: string;
    ward: Ward;
    hours: string;
    about: string;
    contactPhone?: string;
  },
) {
  const name = input.name.trim();
  const category = input.category.trim();
  if (!name || !category) throw new Error("Enter a business name and category.");
  const { data, error } = await supabase
    .from("businesses")
    .insert({
      owner_id: ownerId,
      name,
      category,
      ward: input.ward,
      hours: input.hours.trim(),
      about: input.about.trim(),
      contact_phone: input.contactPhone?.trim() ?? "",
    })
    .select("*")
    .single();
  if (error) throw error;

  const business: Business = {
    id: data.id,
    ownerId: data.owner_id,
    name: data.name,
    category: data.category,
    ward: toWard(data.ward),
    verified: data.review_status === "approved",
    hours: data.hours,
    about: data.about,
    contactPhone: data.contact_phone,
    contactId: data.id,
    items: [],
  };
  const workspace = readWorkspace(ownerId);
  rememberSharedId(ownerId, "businesses", business.id);
  commit(ownerId, { ...workspace, businesses: mergeById(workspace.businesses, [business]) });
  return business;
}

export async function uploadBusinessCatalogImage(
  ownerId: string,
  businessId: string,
  image: Blob,
  folder: "logo" | "products",
) {
  if (!ownerId || !businessId) throw new Error("Sign in and choose a business first.");
  if (image.type !== "image/jpeg") throw new Error("Prepare the picture as a JPEG before upload.");
  if (image.size < 1 || image.size > BUSINESS_MEDIA_MAX_BYTES) {
    throw new Error("Choose a picture smaller than 2 MB after compression.");
  }

  const { data: ownsBusiness, error: ownershipError } = await supabase.rpc(
    "owns_business_catalog_media",
    { _business_id: businessId },
  );
  if (ownershipError) {
    throw new Error(
      `Could not verify business image access. Apply the latest Supabase migration, then try again: ${ownershipError.message}`,
    );
  }
  if (!ownsBusiness) {
    throw new Error("Only the signed-in owner of this business can upload its pictures.");
  }

  const path = `${ownerId}/${businessId}/${folder}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(BUSINESS_MEDIA_BUCKET).upload(path, image, {
    contentType: "image/jpeg",
    upsert: false,
  });
  if (error) {
    const isPolicyError = /row.level security|permission denied/i.test(error.message);
    throw new Error(
      isPolicyError
        ? `Supabase blocked this picture upload. Apply supabase/migrations/20261220100000_media_and_channel_completion.sql and confirm you are signed in as the business owner. Details: ${error.message}`
        : `Could not upload this picture: ${error.message}`,
    );
  }

  try {
    const { signedUrl } = await signBusinessMediaPreview({ data: { businessId, path } });
    return { path, url: signedUrl };
  } catch (reason) {
    const { error: cleanupError } = await supabase.storage
      .from(BUSINESS_MEDIA_BUCKET)
      .remove([path]);
    const signingMessage =
      reason instanceof Error ? reason.message : "The uploaded picture could not be signed.";
    if (cleanupError) {
      throw new Error(
        `Could not prepare the uploaded picture (${signingMessage}); cleanup also failed (${cleanupError.message}).`,
      );
    }
    if (/object not found|row.level security|permission denied/i.test(signingMessage)) {
      throw new Error(
        `The picture uploaded, but Supabase couldn't authorize its preview. Details: ${signingMessage}`,
      );
    }
    throw new Error(`Could not prepare the uploaded picture: ${signingMessage}`);
  }
}

export async function removeBusinessCatalogImage(path: string) {
  const { error } = await supabase.storage.from(BUSINESS_MEDIA_BUCKET).remove([path]);
  if (error) throw new Error(`Could not remove the unused picture: ${error.message}`);
}

export async function saveSharedBusinessLogo(
  ownerId: string,
  businessId: string,
  image: { path: string; url: string },
) {
  const workspace = readWorkspace(ownerId);
  const previous = workspace.businesses.find((business) => business.id === businessId)?.logoPath;
  const { data, error } = await supabase.rpc("update_business_logo", {
    _business_id: businessId,
    _logo_path: image.path,
  });
  if (error || data !== image.path) {
    const verification = await supabase
      .from("businesses")
      .select("logo_path")
      .eq("id", businessId)
      .maybeSingle();
    if (verification.error) {
      throw new Error(
        `${error?.message ?? "The new store logo could not be saved."} The save result could not be confirmed, so the uploaded picture was kept: ${verification.error.message}`,
      );
    }
    if (verification.data?.logo_path !== image.path) {
      try {
        await removeBusinessCatalogImage(image.path);
      } catch (cleanupError) {
        throw new Error(
          `${error?.message ?? "The new store logo could not be saved."} The unused picture could not be removed: ${cleanupError instanceof Error ? cleanupError.message : "unknown error"}`,
        );
      }
      throw new Error(error?.message ?? "The new store logo could not be saved.");
    }
  }

  try {
    commit(ownerId, {
      ...workspace,
      businesses: workspace.businesses.map((business) =>
        business.id === businessId
          ? { ...business, logoPath: image.path, logoUrl: image.url }
          : business,
      ),
    });
  } catch (reason) {
    throw new Error(
      `The logo was saved, but this device could not update its local copy: ${reason instanceof Error ? reason.message : "unknown error"}`,
    );
  }

  if (previous && previous !== image.path) {
    try {
      await removeBusinessCatalogImage(previous);
    } catch (reason) {
      return {
        warning:
          reason instanceof Error
            ? `The new logo is saved, but the previous picture could not be removed: ${reason.message}`
            : "The new logo is saved, but the previous picture could not be removed.",
      };
    }
  }
  return {};
}

export async function saveBusinessContactPhone(
  ownerId: string,
  businessId: string,
  contactPhone: string,
) {
  const normalizedPhone = contactPhone.trim();
  if (normalizedPhone.length > 32) throw new Error("Phone numbers must be 32 characters or fewer.");
  const { data, error } = await supabase.rpc("set_business_contact_phone", {
    _business_id: businessId,
    _phone: normalizedPhone,
  });
  if (error) throw error;

  const workspace = readWorkspace(ownerId);
  commit(ownerId, {
    ...workspace,
    businesses: workspace.businesses.map((business) =>
      business.id === businessId ? { ...business, contactPhone: data } : business,
    ),
  });
  return data;
}

export async function saveSharedBusinessProfile(
  ownerId: string,
  businessId: string,
  input: { name: string; category: string; ward: Ward; hours: string; about: string },
) {
  const name = input.name.trim();
  const category = input.category.trim();
  const hours = input.hours.trim();
  const about = input.about.trim();
  if (!name || name.length > 80) throw new Error("Business name must be 1 to 80 characters.");
  if (!category || category.length > 60) {
    throw new Error("Business category must be 1 to 60 characters.");
  }
  if (hours.length > 100) throw new Error("Opening hours must be 100 characters or fewer.");
  if (about.length > 500) throw new Error("Business description must be 500 characters or fewer.");

  const { data: reviewStatus, error } = await supabase.rpc("update_business_profile", {
    _business_id: businessId,
    _name: name,
    _category: category,
    _ward: input.ward,
    _hours: hours,
    _about: about,
  });
  if (error) throw error;
  if (reviewStatus !== "pending") {
    throw new Error("The updated listing could not be confirmed for review.");
  }

  const workspace = readWorkspace(ownerId);
  const business = workspace.businesses.find((entry) => entry.id === businessId);
  if (!business || business.ownerId !== ownerId) {
    throw new Error("The updated listing was saved, but it could not be refreshed on this device.");
  }

  commit(ownerId, {
    ...workspace,
    businesses: workspace.businesses.map((entry) =>
      entry.id === businessId
        ? { ...entry, name, category, ward: input.ward, hours, about, verified: false }
        : entry,
    ),
  });
  return { reviewStatus };
}

export function getBusiness(ownerId: string, businessId: string) {
  return readWorkspace(ownerId).businesses.find((business) => business.id === businessId);
}

export interface BusinessEnquiry {
  id: string;
  chatId: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: string;
}

export async function listBusinessEnquiries(ownerId: string, businessId: string) {
  if (!ownerId) throw new Error("Sign in to view business enquiries.");
  const business = readWorkspace(ownerId).businesses.find((entry) => entry.id === businessId);
  if (!business || business.ownerId !== ownerId) {
    throw new Error("Only the business owner can view these enquiries.");
  }

  const { data: memberships, error: membershipError } = await supabase
    .from("chat_members")
    .select("chat_id")
    .eq("user_id", ownerId);
  if (membershipError) throw membershipError;
  const membershipChatIds = memberships.map((membership) => membership.chat_id);
  if (!membershipChatIds.length) return [];

  const { data: chats, error: chatsError } = await supabase
    .from("chats")
    .select("id")
    .in("id", membershipChatIds)
    .eq("kind", "direct");
  if (chatsError) throw chatsError;
  const chatIds = chats.map((chat) => chat.id);
  if (!chatIds.length) return [];

  const prefix = `Order enquiry for ${business.name}\n`;
  const escapedPrefix = prefix.replace(/[\\%_]/g, "\\$&");
  const { data: messages, error: messagesError } = await supabase
    .from("messages")
    .select("client_id,chat_id,sender_id,created_at,body")
    .in("chat_id", chatIds)
    .eq("kind", "text")
    .like("body->>text", `${escapedPrefix}%`)
    .order("created_at", { ascending: false })
    .limit(100);
  if (messagesError) throw messagesError;

  const enquiries = messages.flatMap((message) => {
    const body = message.body;
    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body) ||
      typeof body["text"] !== "string" ||
      message.sender_id === ownerId
    ) {
      return [];
    }
    return [
      {
        id: message.client_id,
        chatId: message.chat_id,
        senderId: message.sender_id,
        text: body["text"],
        createdAt: message.created_at,
      },
    ];
  });
  if (!enquiries.length) return [];

  const senderIds = [...new Set(enquiries.map((enquiry) => enquiry.senderId))];
  const { data: profiles, error: profilesError } = await supabase
    .from("profiles")
    .select("id,name")
    .in("id", senderIds);
  if (profilesError) throw profilesError;
  const senderNames = new Map(profiles.map((profile) => [profile.id, profile.name]));
  return enquiries.map((enquiry) => ({
    ...enquiry,
    senderName: senderNames.get(enquiry.senderId) || "Community member",
  }));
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

export async function addSharedCatalogItem(
  ownerId: string,
  businessId: string,
  input: { name: string; price: number; unit: string; image?: { path: string; url: string } },
) {
  const name = input.name.trim();
  const unit = input.unit.trim();
  if (!name || !unit || !Number.isFinite(input.price) || input.price < 0) {
    if (input.image) {
      try {
        await removeBusinessCatalogImage(input.image.path);
      } catch (cleanupError) {
        throw new Error(
          `Enter a valid item name, price and unit. The unused picture could not be removed: ${cleanupError instanceof Error ? cleanupError.message : "unknown error"}`,
        );
      }
    }
    throw new Error("Enter a valid item name, price and unit.");
  }
  const { data, error } = await supabase
    .from("catalog_items")
    .insert({
      business_id: businessId,
      name,
      price: input.price,
      unit,
      ...(input.image ? { image_path: input.image.path } : {}),
    })
    .select("*")
    .single();
  let savedData: typeof data | null = data;
  if (error) {
    const verification = input.image
      ? await supabase
          .from("catalog_items")
          .select("*")
          .eq("image_path", input.image.path)
          .maybeSingle()
      : null;
    if (verification?.error) {
      throw new Error(
        `${error.message} The save result could not be confirmed, so the uploaded picture was kept: ${verification.error.message}`,
      );
    }
    if (verification?.data) {
      savedData = verification.data;
    } else {
      if (input.image) {
        try {
          await removeBusinessCatalogImage(input.image.path);
        } catch (cleanupError) {
          throw new Error(
            `${error.message} The unused picture could not be removed: ${cleanupError instanceof Error ? cleanupError.message : "unknown error"}`,
          );
        }
      }
      throw error;
    }
  }
  if (!savedData) {
    if (input.image) {
      try {
        await removeBusinessCatalogImage(input.image.path);
      } catch (cleanupError) {
        throw new Error(
          `The product could not be confirmed after saving. The unused picture could not be removed: ${cleanupError instanceof Error ? cleanupError.message : "unknown error"}`,
        );
      }
    }
    throw new Error("The product could not be confirmed after saving.");
  }
  const item: CatalogItem = {
    id: savedData.id,
    name: savedData.name,
    price: Number(savedData.price),
    unit: savedData.unit,
    inStock: savedData.in_stock,
    ...(savedData.image_path
      ? {
          imagePath: savedData.image_path,
          ...(input.image?.url ? { imageUrl: input.image.url } : {}),
        }
      : {}),
  };
  const workspace = readWorkspace(ownerId);
  const business = workspace.businesses.find((entry) => entry.id === businessId);
  if (business) {
    try {
      commit(ownerId, {
        ...workspace,
        businesses: workspace.businesses.map((entry) =>
          entry.id === businessId ? { ...entry, items: mergeById(entry.items, [item]) } : entry,
        ),
      });
    } catch (reason) {
      throw new Error(
        `The product was saved, but this device could not update its local copy: ${reason instanceof Error ? reason.message : "unknown error"}`,
      );
    }
  }
  return item;
}

export async function updateSharedCatalogItem(
  ownerId: string,
  businessId: string,
  itemId: string,
  input: {
    name: string;
    price: number;
    unit: string;
    inStock: boolean;
    image?: { path: string; url: string };
  },
) {
  const name = input.name.trim();
  const unit = input.unit.trim();
  if (!name || !unit || !Number.isFinite(input.price) || input.price < 0) {
    throw new Error("Enter a valid item name, price and unit.");
  }
  const workspace = readWorkspace(ownerId);
  const business = workspace.businesses.find((entry) => entry.id === businessId);
  const previous = business?.items.find((item) => item.id === itemId);
  if (!business || business.ownerId !== ownerId || !previous) {
    throw new Error("This product isn't available to edit.");
  }

  const { data, error } = await supabase
    .from("catalog_items")
    .update({
      name,
      price: input.price,
      unit,
      in_stock: input.inStock,
      ...(input.image ? { image_path: input.image.path } : {}),
    })
    .eq("id", itemId)
    .eq("business_id", businessId)
    .select("*")
    .maybeSingle();

  let savedData = data;
  if (error || !data) {
    const verification = await supabase
      .from("catalog_items")
      .select("*")
      .eq("id", itemId)
      .eq("business_id", businessId)
      .maybeSingle();
    if (verification.error) {
      throw new Error(
        `${error?.message ?? "The product update could not be confirmed."} The save result could not be checked: ${verification.error.message}`,
      );
    }
    if (!verification.data) {
      if (input.image) {
        try {
          await removeBusinessCatalogImage(input.image.path);
        } catch (cleanupError) {
          throw new Error(
            `${error?.message ?? "The product could not be updated."} The unused picture could not be removed: ${cleanupError instanceof Error ? cleanupError.message : "unknown error"}`,
          );
        }
      }
      throw error ?? new Error("The product could not be updated.");
    }
    const confirmedData = verification.data;
    if (
      confirmedData.name !== name ||
      Number(confirmedData.price) !== input.price ||
      confirmedData.unit !== unit ||
      confirmedData.in_stock !== input.inStock ||
      (input.image && confirmedData.image_path !== input.image.path)
    ) {
      if (input.image) {
        try {
          await removeBusinessCatalogImage(input.image.path);
        } catch (cleanupError) {
          throw new Error(
            `${error?.message ?? "The product could not be updated."} The unused picture could not be removed: ${cleanupError instanceof Error ? cleanupError.message : "unknown error"}`,
          );
        }
      }
      throw error ?? new Error("The product could not be updated.");
    }
    savedData = confirmedData;
  }

  if (!savedData) throw new Error("The product update could not be confirmed.");
  const updatedItem: CatalogItem = {
    id: savedData.id,
    name: savedData.name,
    price: Number(savedData.price),
    unit: savedData.unit,
    inStock: savedData.in_stock,
    ...(savedData.image_path
      ? {
          imagePath: savedData.image_path,
          ...((input.image?.url ??
          (previous.imagePath === savedData.image_path ? previous.imageUrl : undefined))
            ? {
                imageUrl:
                  input.image?.url ??
                  (previous.imagePath === savedData.image_path ? previous.imageUrl : undefined),
              }
            : {}),
        }
      : {}),
  };
  try {
    commit(ownerId, {
      ...workspace,
      businesses: workspace.businesses.map((entry) =>
        entry.id === businessId
          ? {
              ...entry,
              items: entry.items.map((item) => (item.id === itemId ? updatedItem : item)),
            }
          : entry,
      ),
    });
  } catch (reason) {
    throw new Error(
      `The product was updated, but this device could not update its local copy: ${reason instanceof Error ? reason.message : "unknown error"}`,
    );
  }

  if (input.image && previous.imagePath && previous.imagePath !== input.image.path) {
    try {
      await removeBusinessCatalogImage(previous.imagePath);
    } catch (reason) {
      return {
        item: updatedItem,
        warning: `The product was updated, but its previous picture could not be removed: ${reason instanceof Error ? reason.message : "unknown error"}`,
      };
    }
  }
  return { item: updatedItem };
}

export async function removeSharedCatalogItem(ownerId: string, businessId: string, itemId: string) {
  const workspace = readWorkspace(ownerId);
  const business = workspace.businesses.find((entry) => entry.id === businessId);
  const item = business?.items.find((entry) => entry.id === itemId);
  if (!business || business.ownerId !== ownerId || !item) {
    throw new Error("This product isn't available to remove.");
  }

  const { data, error } = await supabase
    .from("catalog_items")
    .delete()
    .eq("id", itemId)
    .eq("business_id", businessId)
    .select("id")
    .maybeSingle();
  if (error || !data) {
    const verification = await supabase
      .from("catalog_items")
      .select("id")
      .eq("id", itemId)
      .eq("business_id", businessId)
      .maybeSingle();
    if (verification.error) {
      throw new Error(
        `${error?.message ?? "The product could not be removed."} The result could not be checked: ${verification.error.message}`,
      );
    }
    if (verification.data) throw error ?? new Error("The product could not be removed.");
  }

  try {
    commit(ownerId, {
      ...workspace,
      businesses: workspace.businesses.map((entry) =>
        entry.id === businessId
          ? { ...entry, items: entry.items.filter((catalogItem) => catalogItem.id !== itemId) }
          : entry,
      ),
    });
  } catch (reason) {
    throw new Error(
      `The product was removed, but this device could not update its local copy: ${reason instanceof Error ? reason.message : "unknown error"}`,
    );
  }

  if (item.imagePath) {
    try {
      await removeBusinessCatalogImage(item.imagePath);
    } catch (reason) {
      return {
        warning: `The product was removed, but its picture could not be removed: ${reason instanceof Error ? reason.message : "unknown error"}`,
      };
    }
  }
  return {};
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

export async function createSharedArtisan(
  ownerId: string,
  input: { name: string; trade: string; ward: Ward; email: string; phone: string; about: string },
) {
  const name = input.name.trim();
  const trade = input.trade.trim();
  const email = input.email.trim().toLowerCase();
  if (!name || !trade || !z.string().email().safeParse(email).success) {
    throw new Error("Enter your name, trade and a valid email address.");
  }
  const { data, error } = await supabase
    .from("artisans")
    .insert({
      user_id: ownerId,
      name,
      trade,
      ward: input.ward,
      email,
      phone: input.phone.trim(),
      about: input.about.trim(),
    })
    .select("*")
    .single();
  if (error) throw error;
  const artisan: Artisan = {
    id: data.id,
    userId: data.user_id,
    name: data.name,
    trade: data.trade,
    ward: toWard(data.ward),
    email: data.email,
    phone: data.phone,
    about: data.about,
    verified: data.review_status === "approved",
  };
  const workspace = readWorkspace(ownerId);
  rememberSharedId(ownerId, "artisans", artisan.id);
  commit(ownerId, { ...workspace, artisans: mergeById(workspace.artisans, [artisan]) });
  return artisan;
}

export function createUpdate(ownerId: string, input: { author: string; text: string }) {
  const author = input.author.trim();
  const text = input.text.trim();
  if (!author || !text) throw new Error("Write an update before posting.");
  const postedAt = Date.now();
  const update: StatusUpdate = {
    id: crypto.randomUUID(),
    authorId: ownerId,
    author,
    initials: initialsFor(author),
    text: text.slice(0, 700),
    postedAt,
    expiresAt: postedAt + 24 * 3600e3,
  };
  const workspace = readWorkspace(ownerId);
  const activeUpdates = workspace.updates.filter(
    (entry) => Date.now() - entry.postedAt < 24 * 3600e3,
  );
  commit(ownerId, { ...workspace, updates: [update, ...activeUpdates] });
  return update;
}

export async function createSharedUpdate(
  ownerId: string,
  input: {
    author: string;
    text: string;
    mediaBlob?: Blob;
    mediaType?: "image/jpeg" | "video/mp4" | "audio/webm" | "audio/ogg" | "audio/mp4";
  },
) {
  const author = input.author.trim();
  const text = input.text.trim().slice(0, 700);
  if (!author || (!text && !input.mediaBlob))
    throw new Error("Write an update or add media before posting.");
  if (input.mediaBlob && !input.mediaType) {
    throw new Error("Choose a supported photo, audio recording, or MP4 video.");
  }
  if (input.mediaBlob && input.mediaBlob.size > 10 * 1024 * 1024) {
    const mediaName =
      input.mediaType === "video/mp4"
        ? "a status video"
        : input.mediaType?.startsWith("audio/")
          ? "a voice status"
          : "a status photo";
    throw new Error(`Choose ${mediaName} smaller than 10 MB.`);
  }
  const id = crypto.randomUUID();
  let mediaPath: string | null = null;
  if (input.mediaBlob && input.mediaType) {
    const extension = statusMediaExtension(input.mediaType);
    mediaPath = `status/${ownerId}/${id}.${extension}`;
    const { error: uploadError } = await supabase.storage
      .from("community-media")
      .upload(mediaPath, input.mediaBlob, { contentType: input.mediaType });
    if (uploadError) throw uploadError;
  }
  const { data, error } = await supabase
    .from("status_updates")
    .insert({ id, author_id: ownerId, author_name: author, text, media_path: mediaPath })
    .select("*")
    .single();
  if (error) {
    if (mediaPath) {
      const { error: cleanupError } = await supabase.storage
        .from("community-media")
        .remove([mediaPath]);
      if (cleanupError) {
        throw new Error(
          `Could not post this update (${error.message}); its uploaded media could not be removed (${cleanupError.message}).`,
          { cause: error },
        );
      }
    }
    throw error;
  }
  const update: StatusUpdate = {
    id: data.id,
    authorId: data.author_id,
    author: data.author_name,
    initials: initialsFor(data.author_name),
    text: data.text,
    postedAt: new Date(data.created_at).getTime(),
    expiresAt: new Date(data.expires_at).getTime(),
    ...(data.media_path
      ? {
          mediaPath: data.media_path,
          mediaType: input.mediaType,
        }
      : {}),
  };
  const workspace = readWorkspace(ownerId);
  rememberSharedId(ownerId, "updates", update.id);
  commit(ownerId, { ...workspace, updates: mergeById(workspace.updates, [update]) });
  return update;
}

export function deleteUpdate(ownerId: string, updateId: string) {
  const workspace = readWorkspace(ownerId);
  commit(ownerId, {
    ...workspace,
    updates: workspace.updates.filter((update) => update.id !== updateId),
  });
}

export async function deleteSharedUpdate(ownerId: string, updateId: string) {
  const { data: existing, error: lookupError } = await supabase
    .from("status_updates")
    .select("id,media_path")
    .eq("id", updateId)
    .single();
  if (lookupError) throw lookupError;
  if (!existing) throw new Error("This update could not be found.");
  if (existing.media_path) {
    const { error: removeError } = await supabase.storage
      .from("community-media")
      .remove([existing.media_path]);
    if (removeError) throw removeError;
  }
  const { data, error } = await supabase
    .from("status_updates")
    .delete()
    .eq("id", updateId)
    .select("id")
    .single();
  if (error) throw error;
  if (!data) throw new Error("This update could not be deleted.");
  const workspace = readWorkspace(ownerId);
  commit(ownerId, {
    ...workspace,
    updates: workspace.updates.filter((update) => update.id !== updateId),
  });
}

export async function getStatusMediaUrl(mediaPath: string, expiresAt: number) {
  const expiresIn = Math.min(3600, Math.floor((expiresAt - Date.now()) / 1000));
  if (expiresIn < 1) throw new Error("This update has expired.");
  const { data, error } = await supabase.storage
    .from("community-media")
    .createSignedUrl(mediaPath, expiresIn);
  if (error) throw error;
  return data.signedUrl;
}
