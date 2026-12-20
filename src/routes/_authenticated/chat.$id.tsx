import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  Ban,
  Bell,
  BellOff,
  FileText,
  ImagePlus,
  Info,
  LogOut,
  Palette,
  Search,
  SendHorizontal,
  Settings2,
  Shield,
  Store,
  UserMinus,
  UsersRound,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Avatar,
  DesktopSidebar,
  MobileNavigationButton,
  OfflineBanner,
} from "@/components/abaji/AppShell";
import { Button } from "@/components/ui/button";
import { MessageBubble } from "@/components/abaji/MessageBubble";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { VoiceRecorder } from "@/components/abaji/VoiceRecorder";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  getSharedChat,
  getSharedChatMembers,
  getSharedUserBlocked,
  getVisibleProfileAvatarUrls,
  inviteSharedChatMember,
  manageSharedChatMember,
  setSharedChatMuted,
  setSharedUserBlocked,
  updateSharedChatProfile,
  useWorkspace,
  type SharedChatMember,
  type SharedChatMemberAction,
} from "@/lib/community-store";
import { WARDS, type Ward } from "@/lib/abaji-data";
import {
  CHAT_THEMES,
  getChatBackground,
  getChatTheme,
  saveChatBackground,
  saveChatTheme,
  type ChatBackgroundSettings,
  type ChatTheme,
} from "@/lib/chat-theme";
import {
  compressImage,
  createMessageReply,
  deleteOwnTextMessage,
  editOwnTextMessage,
  toggleMessageReaction,
  removeChatAttachment,
  retryPendingMessages,
  sendMessage,
  uploadChatAttachment,
  useChatTyping,
  useMessageSyncError,
  useMessageReactions,
  useMessages,
  type Message,
  type MessageReactionEmoji,
  type MessageReply,
  previewOf,
  useAllMessages,
} from "@/lib/chat-store";

export const Route = createFileRoute("/_authenticated/chat/$id")({
  loader: async ({ params }) => {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error) throw error;
    if (!user) throw notFound();
    const contact = await getSharedChat(user.id, params.id);
    if (!contact) throw notFound();
    return { contact, ownerId: user.id };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData ? `${loaderData.contact.name} — Abaji Connect` : "Chat — Abaji Connect" },
      { name: "description", content: "A conversation with your Abaji Connect community." },
      { property: "og:title", content: "Abaji Connect chat" },
      { property: "og:description", content: "A conversation saved on this device." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: () => (
    <p className="p-6">This chat couldn’t open. Go back to your chats and try again.</p>
  ),
  notFoundComponent: () => (
    <p className="p-6">
      Chat not found.{" "}
      <Link to="/chats" className="text-primary underline">
        Back to chats
      </Link>
    </p>
  ),
  component: ChatPage,
});

function ChatPage() {
  const { contact, ownerId } = Route.useLoaderData();
  const navigate = useNavigate();
  const msgs = useMessages(ownerId, contact.id);
  const reactionState = useMessageReactions(ownerId, contact.id);
  const typing = useChatTyping(ownerId, contact.id);
  const syncError = useMessageSyncError(ownerId);
  const workspace = useWorkspace(ownerId);
  const allMessages = useAllMessages(ownerId);
  const [text, setText] = useState("");
  const [chatListQuery, setChatListQuery] = useState("");
  const [error, setError] = useState("");
  const [attachmentBusy, setAttachmentBusy] = useState(false);
  const [replyTo, setReplyTo] = useState<MessageReply | null>(null);
  const [messageNotice, setMessageNotice] = useState("");
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Message | null>(null);
  const [messageActionBusy, setMessageActionBusy] = useState(false);
  const [reactingMessageId, setReactingMessageId] = useState<string | null>(null);
  const [theme, setTheme] = useState<ChatTheme>(() => getChatTheme(ownerId, contact.id));
  const [chatBackground, setChatBackground] = useState<ChatBackgroundSettings>(() =>
    getChatBackground(ownerId, contact.id),
  );
  const [backgroundError, setBackgroundError] = useState("");
  const [backgroundBusy, setBackgroundBusy] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [members, setMembers] = useState<SharedChatMember[]>([]);
  const [memberAvatarUrls, setMemberAvatarUrls] = useState<Map<string, string>>(new Map());
  const [memberAvatarError, setMemberAvatarError] = useState("");
  const [directAvatarUrl, setDirectAvatarUrl] = useState("");
  const [directAvatarError, setDirectAvatarError] = useState("");
  const [membersLoading, setMembersLoading] = useState(false);
  const [membersError, setMembersError] = useState("");
  const [membersNotice, setMembersNotice] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [membersRevision, setMembersRevision] = useState(0);
  const [memberActionBusy, setMemberActionBusy] = useState(false);
  const [pendingMemberAction, setPendingMemberAction] = useState<{
    action: SharedChatMemberAction;
    userId: string;
    name: string;
  } | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileTitle, setProfileTitle] = useState(contact.name);
  const [profileDescription, setProfileDescription] = useState(contact.description ?? "");
  const [profileWard, setProfileWard] = useState<Ward>(contact.ward);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [userProfileOpen, setUserProfileOpen] = useState(false);
  const [userProfileTarget, setUserProfileTarget] = useState<{
    userId: string;
    name: string;
  } | null>(null);
  const [userProfile, setUserProfile] = useState<{
    name: string;
    about: string;
    ward: string;
    business: string;
    avatarUrl: string;
  } | null>(null);
  const [userProfileLoading, setUserProfileLoading] = useState(false);
  const [userProfileError, setUserProfileError] = useState("");
  const [blockedByMe, setBlockedByMe] = useState(false);
  const [blockConfirmOpen, setBlockConfirmOpen] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);
  const [muteBusy, setMuteBusy] = useState(false);
  const [conversationError, setConversationError] = useState("");
  const [conversationNotice, setConversationNotice] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const attachmentFile = useRef<HTMLInputElement>(null);
  const backgroundFile = useRef<HTMLInputElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const business = workspace.businesses.find((entry) => entry.contactId === contact.id);
  const displayContact = workspace.chats.find((chat) => chat.id === contact.id) ?? contact;
  const currentMember = members.find((member) => member.userId === ownerId);
  const memberIdsKey = members
    .map((member) => member.userId)
    .sort()
    .join(",");
  const isGroupChat = contact.kind === "group" || contact.kind === "channel";
  const hasCurrentChat = workspace.chats.some((chat) => chat.id === contact.id);
  const reactions = reactionState.reactions;
  const reactionsByMessage = useMemo(() => {
    const grouped = new Map<string, typeof reactions>();
    for (const reaction of reactions) {
      const current = grouped.get(reaction.clientId) ?? [];
      grouped.set(reaction.clientId, [...current, reaction]);
    }
    return grouped;
  }, [reactions]);
  const toggleMute = async () => {
    setMuteBusy(true);
    setConversationError("");
    setConversationNotice("");
    try {
      await setSharedChatMuted(ownerId, contact.id, !displayContact.muted);
      setConversationNotice(
        displayContact.muted ? "Conversation unmuted." : "Conversation muted on this account.",
      );
    } catch (reason) {
      setConversationError(
        reason instanceof Error ? reason.message : "Could not update mute settings.",
      );
    } finally {
      setMuteBusy(false);
    }
  };
  const updateBlock = async (blocked: boolean) => {
    const peerId = displayContact.avatarUserId;
    if (!peerId) return;
    setBlockBusy(true);
    setConversationError("");
    setConversationNotice("");
    try {
      await setSharedUserBlocked(peerId, blocked);
      setBlockedByMe(blocked);
      setBlockConfirmOpen(false);
      setConversationNotice(blocked ? "Contact blocked." : "Contact unblocked.");
    } catch (reason) {
      setConversationError(
        reason instanceof Error ? reason.message : "Could not update block list.",
      );
    } finally {
      setBlockBusy(false);
    }
  };
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [msgs.length]);

  useEffect(() => {
    let active = true;
    const peerId = displayContact.avatarUserId;
    setBlockedByMe(false);
    setConversationError("");
    if (contact.kind !== "person" || !peerId) {
      return () => {
        active = false;
      };
    }

    void getSharedUserBlocked(ownerId, peerId)
      .then((blocked) => {
        if (active) setBlockedByMe(blocked);
      })
      .catch((reason: unknown) => {
        if (active) {
          setConversationError(
            reason instanceof Error ? reason.message : "Could not load conversation controls.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [contact.kind, displayContact.avatarUserId, ownerId]);

  useEffect(() => {
    setTheme(getChatTheme(ownerId, contact.id));
    setChatBackground(getChatBackground(ownerId, contact.id));
  }, [ownerId, contact.id]);

  useEffect(() => {
    if (isGroupChat && !hasCurrentChat) void navigate({ to: "/chats" });
  }, [hasCurrentChat, isGroupChat, navigate]);

  useEffect(() => {
    if ((!membersOpen && !profileOpen) || !isGroupChat) return;
    let active = true;
    setMembersLoading(true);
    setMembersError("");
    void getSharedChatMembers(ownerId, contact.id)
      .then((result) => {
        if (active) setMembers(result);
      })
      .catch((reason: unknown) => {
        if (active) {
          setMembersError(
            reason instanceof Error ? reason.message : "Could not load group members.",
          );
        }
      })
      .finally(() => {
        if (active) setMembersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [membersOpen, profileOpen, membersRevision, ownerId, contact.id, isGroupChat]);

  useEffect(() => {
    let active = true;
    setMemberAvatarError("");
    if (!membersOpen || !memberIdsKey) {
      setMemberAvatarUrls(new Map());
      return () => {
        active = false;
      };
    }

    void getVisibleProfileAvatarUrls(memberIdsKey.split(","))
      .then((urls) => {
        if (active) setMemberAvatarUrls(urls);
      })
      .catch((reason: unknown) => {
        if (active) {
          setMemberAvatarError(
            reason instanceof Error ? reason.message : "Could not load profile photos.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [memberIdsKey, membersOpen, ownerId]);

  useEffect(() => {
    let active = true;
    const peerId = displayContact.avatarUserId;
    setDirectAvatarUrl("");
    setDirectAvatarError("");
    if (!peerId || isGroupChat) {
      return () => {
        active = false;
      };
    }

    void getVisibleProfileAvatarUrls([peerId])
      .then((urls) => {
        if (active) setDirectAvatarUrl(urls.get(peerId) ?? "");
      })
      .catch((reason: unknown) => {
        if (active) {
          setDirectAvatarError(
            reason instanceof Error ? reason.message : "Could not load the profile photo.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [displayContact.avatarUserId, isGroupChat]);

  useEffect(() => {
    let active = true;
    const target = userProfileTarget;
    if (!userProfileOpen || !target) {
      return () => {
        active = false;
      };
    }

    setUserProfileLoading(true);
    setUserProfileError("");
    void Promise.all([
      supabase
        .from("profiles")
        .select("name,about,ward,business")
        .eq("id", target.userId)
        .maybeSingle(),
      getVisibleProfileAvatarUrls([target.userId]),
    ])
      .then(([profileResult, avatarUrls]) => {
        if (profileResult.error) throw profileResult.error;
        if (!profileResult.data) throw new Error("This user profile could not be found.");
        if (!active) return;
        setUserProfile({
          name: profileResult.data.name || target.name,
          about: profileResult.data.about,
          ward: profileResult.data.ward,
          business: profileResult.data.business,
          avatarUrl: avatarUrls.get(target.userId) ?? "",
        });
      })
      .catch((reason: unknown) => {
        if (active) {
          setUserProfileError(
            reason instanceof Error ? reason.message : "Could not load this user profile.",
          );
        }
      })
      .finally(() => {
        if (active) setUserProfileLoading(false);
      });

    return () => {
      active = false;
    };
  }, [userProfileOpen, userProfileTarget]);

  const performMemberAction = async (
    action: SharedChatMemberAction,
    userId: string,
    role?: "admin" | "member",
  ) => {
    setMemberActionBusy(true);
    setMembersError("");
    setMembersNotice("");
    try {
      await manageSharedChatMember(contact.id, userId, action, role);
      setPendingMemberAction(null);
      if (action === "leave") {
        setMembersOpen(false);
        void navigate({ to: "/chats" });
        return;
      }
      setMembersRevision((value) => value + 1);
    } catch (reason) {
      setMembersError(
        reason instanceof Error ? reason.message : "Could not update group membership.",
      );
    } finally {
      setMemberActionBusy(false);
    }
  };

  const saveGroupProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setProfileBusy(true);
    setProfileError("");
    try {
      await updateSharedChatProfile(ownerId, contact.id, {
        title: profileTitle,
        ward: profileWard,
        description: profileDescription,
      });
      setProfileOpen(false);
    } catch (reason) {
      setProfileError(reason instanceof Error ? reason.message : "Could not update group details.");
    } finally {
      setProfileBusy(false);
    }
  };

  const inviteMember = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMemberActionBusy(true);
    setMembersError("");
    setMembersNotice("");
    try {
      const invitee = await inviteSharedChatMember(contact.id, inviteEmail);
      setInviteEmail("");
      setMembersNotice(`${invitee.name} was added to this ${contact.kind}.`);
      setMembersRevision((value) => value + 1);
    } catch (reason) {
      setMembersError(reason instanceof Error ? reason.message : "Could not invite this member.");
    } finally {
      setMemberActionBusy(false);
    }
  };

  const chooseTheme = (nextTheme: ChatTheme) => {
    try {
      saveChatTheme(ownerId, contact.id, nextTheme);
      setTheme(nextTheme);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save this chat theme.");
    }
  };

  const updateChatBackground = (nextBackground: ChatBackgroundSettings) => {
    try {
      saveChatBackground(ownerId, contact.id, nextBackground);
      setChatBackground(nextBackground);
      setBackgroundError("");
    } catch (reason) {
      setBackgroundError(
        reason instanceof Error ? reason.message : "Could not save this chat background.",
      );
    }
  };

  const onBackgroundFile = async (selected?: File) => {
    if (!selected) return;
    setBackgroundError("");
    if (!selected.type.startsWith("image/")) {
      setBackgroundError("Choose an image file.");
      return;
    }
    if (selected.size > 10 * 1024 * 1024) {
      setBackgroundError("Choose an image smaller than 10 MB.");
      return;
    }
    setBackgroundBusy(true);
    try {
      const imageDataUrl = await compressImage(selected, 1280, 0.7);
      updateChatBackground({ ...chatBackground, imageDataUrl });
    } catch (reason) {
      setBackgroundError(
        reason instanceof Error ? reason.message : "Could not prepare this background image.",
      );
    } finally {
      setBackgroundBusy(false);
    }
  };

  const saveMessage = (body: Parameters<typeof sendMessage>[2]) => {
    setError("");
    if (contact.kind === "person" && blockedByMe) {
      setError("Unblock this contact before sending messages.");
      return false;
    }
    try {
      sendMessage(ownerId, contact.id, {
        ...body,
        ...(replyTo ? { replyTo } : {}),
      });
      setReplyTo(null);
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save your message.");
      return false;
    }
  };
  const replyToMessage = (message: Message) => {
    setEditingMessage(null);
    setText("");
    typing.stopTyping();
    setReplyTo(createMessageReply(message, ownerId, contact.name));
  };
  const beginEditMessage = (message: Message) => {
    if (message.body.type !== "text") return;
    setError("");
    typing.stopTyping();
    setReplyTo(null);
    setEditingMessage(message);
    setText(message.body.text);
    composer.current?.focus();
  };
  const saveEditedMessage = async (message: Message, updatedText: string) => {
    setError("");
    setMessageNotice("");
    setMessageActionBusy(true);
    try {
      await editOwnTextMessage(ownerId, contact.id, message.id, updatedText);
      setText("");
      typing.stopTyping();
      setEditingMessage(null);
      setMessageNotice("Message edited.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not edit this message.");
    } finally {
      setMessageActionBusy(false);
    }
  };
  const confirmDeleteMessage = async (message: Message) => {
    setError("");
    setMessageNotice("");
    setMessageActionBusy(true);
    try {
      await deleteOwnTextMessage(ownerId, contact.id, message.id);
      if (editingMessage?.id === message.id) {
        setEditingMessage(null);
        setText("");
        typing.stopTyping();
      }
      setMessageNotice("Message deleted.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not delete this message.");
    } finally {
      setMessageActionBusy(false);
    }
  };
  const reactToMessage = async (message: Message, emoji: MessageReactionEmoji) => {
    if (reactingMessageId) return;
    const currentEmoji =
      reactionState.reactions.find(
        (reaction) => reaction.clientId === message.id && reaction.userId === ownerId,
      )?.emoji ?? null;
    setReactingMessageId(message.id);
    setError("");
    try {
      await toggleMessageReaction(ownerId, contact.id, message.id, emoji, currentEmoji);
      reactionState.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update this reaction.");
    } finally {
      setReactingMessageId(null);
    }
  };
  const copyMessage = async (message: Message) => {
    if (message.body.type !== "text") return;
    setError("");
    setMessageNotice("");
    try {
      if (!navigator.clipboard) throw new Error("This browser can't copy messages.");
      await navigator.clipboard.writeText(message.body.text);
      setMessageNotice("Message copied.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not copy this message.");
    }
  };
  const send = () => {
    if (messageActionBusy) return;
    if (contact.kind === "person" && blockedByMe) {
      setError("Unblock this contact before sending messages.");
      return;
    }
    const value = text.trim();
    if (editingMessage) {
      if (!value) {
        setError("A message cannot be empty.");
        return;
      }
      void saveEditedMessage(editingMessage, value.slice(0, 4000));
      return;
    }
    if (!value) return;
    if (saveMessage({ type: "text", text: value.slice(0, 4000) })) {
      setText("");
      typing.stopTyping();
    }
  };
  const onFile = async (selected?: File) => {
    if (!selected) return;
    setError("");
    if (!selected.type.startsWith("image/")) {
      setError("Choose an image file.");
      return;
    }
    if (selected.size > 10 * 1024 * 1024) {
      setError("Choose an image smaller than 10 MB.");
      return;
    }
    try {
      const dataUrl = await compressImage(selected);
      saveMessage({ type: "image", dataUrl });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not prepare this photo.");
    }
  };
  const onAttachmentFile = async (selected?: File) => {
    if (!selected) return;
    setError("");
    setAttachmentBusy(true);
    try {
      const path = await uploadChatAttachment(ownerId, contact.id, selected);
      const isVideo = selected.name.toLowerCase().endsWith(".mp4");
      const saved = saveMessage(
        isVideo
          ? {
              type: "video",
              name: selected.name,
              size: selected.size,
              path,
            }
          : {
              type: "document",
              name: selected.name,
              size: selected.size,
              path,
            },
      );
      if (!saved) {
        try {
          await removeChatAttachment(path);
        } catch (reason) {
          const cleanupError =
            reason instanceof Error ? reason.message : "The uploaded file could not be removed.";
          setError((current) => `${current} ${cleanupError}`);
        }
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not upload this attachment.");
    } finally {
      setAttachmentBusy(false);
    }
  };
  const openUserProfile = (userId: string, name: string) => {
    setUserProfileTarget({ userId, name });
    setUserProfile(null);
    setUserProfileError("");
    setUserProfileOpen(true);
  };
  const peerUserId = displayContact.avatarUserId;
  const peerOnline = Boolean(peerUserId && typing.onlineUsers.includes(peerUserId));
  const desktopChats = [
    ...workspace.chats.filter((chat) => chat.id !== displayContact.id),
    ...(workspace.chats.some((chat) => chat.id === displayContact.id) ? [] : [displayContact]),
  ]
    .map((chat) => ({ chat, last: (allMessages[chat.id] ?? []).at(-1) }))
    .filter(({ chat, last }) => {
      const query = chatListQuery.trim().toLocaleLowerCase();
      return (
        !query ||
        [chat.name, chat.ward, chat.kind, last ? previewOf(last.body) : ""].some((value) =>
          value.toLocaleLowerCase().includes(query),
        )
      );
    })
    .sort((a, b) => (b.last?.at ?? 0) - (a.last?.at ?? 0));

  return (
    <div className="mx-auto flex min-h-dvh max-w-screen-xl bg-background md:border-x">
      <DesktopSidebar />
      <aside className="hidden w-72 shrink-0 flex-col border-r bg-card lg:flex">
        <div className="border-b px-4 py-5">
          <h2 className="font-display text-xl font-bold">Chats</h2>
          <label className="mt-4 flex min-h-11 items-center gap-2 rounded-xl bg-muted px-3 focus-within:ring-2 focus-within:ring-ring">
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <input
              type="search"
              value={chatListQuery}
              onChange={(event) => setChatListQuery(event.target.value)}
              placeholder="Search conversations"
              aria-label="Search conversations"
              className="min-w-0 flex-1 bg-transparent text-sm outline-hidden"
            />
          </label>
        </div>
        <nav aria-label="Conversations" className="min-h-0 flex-1 overflow-y-auto">
          {desktopChats.map(({ chat, last }) => (
            <Link
              key={chat.id}
              to="/chat/$id"
              params={{ id: chat.id }}
              aria-current={chat.id === contact.id ? "page" : undefined}
              className={`flex items-center gap-3 border-b px-4 py-3 transition-colors ${
                chat.id === contact.id ? "bg-primary/10" : "hover:bg-muted/70"
              }`}
            >
              <Avatar initials={chat.initials} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{chat.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {last ? previewOf(last.body) : `${chat.kind} · ${chat.ward}`}
                </span>
              </span>
              {last && (
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {new Date(last.at).toLocaleTimeString("en-NG", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              )}
            </Link>
          ))}
          {desktopChats.length === 0 && (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
              No conversations match your search.
            </p>
          )}
        </nav>
      </aside>
      <div
        data-chat-theme={theme}
        className="flex h-dvh min-w-0 w-full flex-col bg-chat md:flex-1"
        style={{
          backgroundColor: chatBackground.color || undefined,
          backgroundImage: chatBackground.imageDataUrl
            ? `url("${chatBackground.imageDataUrl}")`
            : undefined,
          backgroundPosition: "center",
          backgroundSize: "cover",
        }}
      >
        <header className="bg-header pt-[env(safe-area-inset-top)] text-header-foreground">
          <div className="flex h-16 items-center gap-3 px-2">
            <div className="md:hidden">
              <MobileNavigationButton />
            </div>
            <Link
              to="/chats"
              aria-label="Back to chats"
              className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/10"
            >
              <ArrowLeft className="size-5" />
            </Link>
            {peerUserId ? (
              <button
                type="button"
                aria-label={`View ${displayContact.name}'s profile`}
                onClick={() => openUserProfile(peerUserId, displayContact.name)}
                className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Avatar
                  initials={displayContact.initials}
                  online={peerOnline}
                  {...(directAvatarUrl ? { src: directAvatarUrl } : {})}
                />
              </button>
            ) : (
              <Avatar initials={displayContact.initials} />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{displayContact.name}</p>
              <p className={`text-xs ${peerOnline ? "text-emerald-300" : "opacity-80"}`}>
                {peerOnline ? "Online" : `${contact.kind} · ${displayContact.ward}`}
              </p>
            </div>
            {isGroupChat && (
              <>
                <button
                  type="button"
                  aria-label="Group information"
                  onClick={() => {
                    setProfileTitle(displayContact.name);
                    setProfileDescription(displayContact.description ?? "");
                    setProfileWard(displayContact.ward);
                    setProfileError("");
                    setProfileOpen(true);
                  }}
                  className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/10"
                >
                  <Info className="size-5" />
                </button>
                <button
                  type="button"
                  aria-label="Manage group members"
                  onClick={() => setMembersOpen(true)}
                  className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/10"
                >
                  <UsersRound className="size-5" />
                </button>
              </>
            )}
            {business && (
              <Link
                to="/market/$id"
                params={{ id: business.id }}
                aria-label="View products"
                className="rounded-full p-2"
              >
                <Store className="size-5" />
              </Link>
            )}
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="Conversation settings"
                  className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/10"
                >
                  <Settings2 className="size-5" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-[min(22rem,calc(100vw-1rem))] p-3">
                <p className="px-1 py-1 text-sm font-semibold">Conversation settings</p>
                <button
                  type="button"
                  onClick={() => void toggleMute()}
                  disabled={muteBusy}
                  className="flex min-h-11 w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm hover:bg-muted disabled:opacity-50"
                >
                  {displayContact.muted ? (
                    <Bell className="size-4" aria-hidden />
                  ) : (
                    <BellOff className="size-4" aria-hidden />
                  )}
                  {muteBusy
                    ? "Saving…"
                    : displayContact.muted
                      ? "Unmute conversation"
                      : "Mute conversation"}
                </button>
                {contact.kind === "person" && displayContact.avatarUserId && (
                  <button
                    type="button"
                    onClick={() =>
                      blockedByMe ? void updateBlock(false) : setBlockConfirmOpen(true)
                    }
                    disabled={blockBusy}
                    className="flex min-h-11 w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm text-destructive hover:bg-destructive/10 disabled:opacity-50"
                  >
                    {blockedByMe ? (
                      <Shield className="size-4" aria-hidden />
                    ) : (
                      <Ban className="size-4" aria-hidden />
                    )}
                    {blockBusy ? "Saving…" : blockedByMe ? "Unblock contact" : "Block contact"}
                  </button>
                )}
                {conversationError && (
                  <p
                    role="alert"
                    className="mt-2 rounded-lg bg-destructive/10 p-2 text-xs text-destructive"
                  >
                    {conversationError}
                  </p>
                )}
                {conversationNotice && (
                  <p role="status" className="mt-2 rounded-lg bg-primary/10 p-2 text-xs">
                    {conversationNotice}
                  </p>
                )}
                <p className="px-2 pt-2 text-xs text-muted-foreground">
                  Mute is saved for your account. Blocking also hides each other’s statuses and
                  prevents new messages.
                </p>
              </PopoverContent>
            </Popover>
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="Change chat appearance"
                  className="rounded-full p-2 hover:bg-white/10"
                >
                  <Palette className="size-5" />
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                className="max-h-[min(75dvh,38rem)] w-[min(22rem,calc(100vw-1rem))] overflow-y-auto p-3"
              >
                <p className="px-1 py-1 text-sm font-semibold">Chat appearance</p>
                <div role="group" aria-label="Chat colors" className="space-y-1">
                  {CHAT_THEMES.map(({ id, label, swatch }) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={theme === id}
                      onClick={() => chooseTheme(id)}
                      className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-muted"
                    >
                      <span className={`size-5 rounded-full border ${swatch}`} aria-hidden />
                      <span className="flex-1 text-left">{label}</span>
                      {theme === id && <span className="text-primary">Selected</span>}
                    </button>
                  ))}
                </div>
                <div className="mt-3 space-y-3 border-t pt-3">
                  <label className="flex min-h-11 items-center justify-between gap-3 text-sm font-medium">
                    Background color
                    <input
                      type="color"
                      aria-label="Choose chat background color"
                      value={chatBackground.color || "#e8f5ee"}
                      disabled={backgroundBusy}
                      onChange={(event) =>
                        updateChatBackground({
                          ...chatBackground,
                          color: event.target.value,
                        })
                      }
                      className="size-11 cursor-pointer rounded-lg border bg-background p-1"
                    />
                  </label>
                  <input
                    ref={backgroundFile}
                    type="file"
                    accept="image/*"
                    aria-label="Choose a chat background picture"
                    disabled={backgroundBusy}
                    className="sr-only"
                    onChange={(event) => {
                      void onBackgroundFile(event.target.files?.[0]);
                      event.target.value = "";
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={backgroundBusy}
                    className="min-h-11 w-full justify-start"
                    onClick={() => backgroundFile.current?.click()}
                  >
                    <ImagePlus className="size-4" aria-hidden />
                    {backgroundBusy
                      ? "Preparing picture…"
                      : chatBackground.imageDataUrl
                        ? "Change background picture"
                        : "Choose background picture"}
                  </Button>
                  {backgroundError && (
                    <p role="alert" className="text-sm text-destructive">
                      {backgroundError}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Only you can see this background on this device.
                  </p>
                  {(chatBackground.color || chatBackground.imageDataUrl) && (
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={backgroundBusy}
                      className="min-h-11 w-full"
                      onClick={() => updateChatBackground({ color: "", imageDataUrl: "" })}
                    >
                      Reset background
                    </Button>
                  )}
                </div>
              </PopoverContent>
            </Popover>
          </div>
          <p className="bg-header/80 px-4 pb-2 text-xs opacity-90">
            If your connection drops, messages will send once it’s back.
          </p>
          <OfflineBanner />
          {typing.isTyping && (
            <p aria-live="polite" className="px-4 pb-2 text-xs text-muted-foreground">
              Someone is typing…
            </p>
          )}
          {syncError && (
            <div
              role="status"
              className="flex items-center justify-between gap-3 bg-destructive/10 px-4 py-2 text-xs"
            >
              <span>{syncError}</span>
              <button
                type="button"
                className="shrink-0 font-semibold underline"
                onClick={() => retryPendingMessages(ownerId, contact.id)}
              >
                Retry
              </button>
            </div>
          )}
        </header>
        {directAvatarError && (
          <p role="status" className="bg-warning/30 px-4 py-2 text-xs">
            Couldn't show this profile photo: {directAvatarError}
          </p>
        )}
        <div
          className="flex-1 space-y-2 overflow-y-auto p-3"
          role="log"
          aria-live="polite"
          aria-label="Messages"
        >
          {msgs.length === 0 && (
            <p className="mx-auto mt-10 max-w-xs rounded-xl bg-card/80 p-4 text-center text-sm text-muted-foreground">
              Nothing here yet. Send a message to start the conversation.
            </p>
          )}
          {msgs.map((message) => {
            const isOwnText = message.mine && message.body.type === "text";
            const canEdit =
              isOwnText &&
              message.status !== "pending" &&
              message.status !== "failed" &&
              Date.now() >= message.at &&
              Date.now() - message.at <= 15 * 60 * 1000;
            const canDelete =
              isOwnText && message.status !== "pending" && message.status !== "failed";
            return (
              <MessageBubble
                key={message.id}
                m={message}
                onReply={replyToMessage}
                onCopy={(item) => void copyMessage(item)}
                reactions={reactionsByMessage.get(message.id) ?? []}
                currentUserId={ownerId}
                reacting={reactingMessageId === message.id}
                {...(message.status !== "pending" && message.status !== "failed"
                  ? { onReact: reactToMessage }
                  : {})}
                {...(canEdit ? { onEdit: beginEditMessage } : {})}
                {...(canDelete ? { onDelete: setDeleteTarget } : {})}
              />
            );
          })}
          <div ref={end} />
        </div>
        {contact.kind === "channel" && !(displayContact.canPost ?? contact.canPost) ? (
          <p className="border-t bg-card px-4 py-4 text-center text-sm text-muted-foreground">
            This is an announcement channel. Only its owner and admins can post.
          </p>
        ) : contact.kind === "person" && blockedByMe ? (
          <p className="border-t bg-card px-4 py-4 text-center text-sm text-muted-foreground">
            You blocked this contact. Unblock them in conversation settings to send messages.
          </p>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              send();
            }}
            className="space-y-2 px-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2"
          >
            {editingMessage && (
              <div className="flex items-center gap-3 rounded-xl border-l-4 border-accent bg-card px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-accent-foreground">Editing message</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {editingMessage.body.type === "text" ? editingMessage.body.text : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingMessage(null);
                    setText("");
                    typing.stopTyping();
                    setError("");
                  }}
                  aria-label="Cancel edit"
                  className="rounded-full p-1 hover:bg-muted"
                >
                  <X className="size-4" />
                </button>
              </div>
            )}
            {replyTo && !editingMessage && (
              <div className="flex items-center gap-3 rounded-xl border-l-4 border-primary bg-card px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-primary">
                    Replying to {replyTo.senderLabel}
                  </p>
                  <p className="truncate text-sm text-muted-foreground">{replyTo.preview}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyTo(null)}
                  aria-label="Cancel reply"
                  className="rounded-full p-1 hover:bg-muted"
                >
                  <X className="size-4" />
                </button>
              </div>
            )}
            <div className="flex items-end gap-2">
              <div className="flex min-w-0 flex-1 items-end gap-1 rounded-3xl bg-card px-2 py-1">
                <button
                  type="button"
                  onClick={() => file.current?.click()}
                  aria-label="Share photo"
                  disabled={Boolean(editingMessage) || attachmentBusy}
                  className="grid size-11 shrink-0 place-items-center text-muted-foreground disabled:opacity-40"
                >
                  <ImagePlus className="size-5" />
                </button>
                <input
                  ref={file}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(event) => {
                    void onFile(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
                <button
                  type="button"
                  onClick={() => attachmentFile.current?.click()}
                  aria-label="Share video or PDF"
                  disabled={Boolean(editingMessage) || attachmentBusy}
                  className="grid size-11 shrink-0 place-items-center text-muted-foreground disabled:opacity-40"
                >
                  {attachmentBusy ? (
                    <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
                  ) : (
                    <FileText className="size-5" aria-hidden />
                  )}
                </button>
                <input
                  ref={attachmentFile}
                  type="file"
                  accept="video/mp4,application/pdf,.mp4,.pdf"
                  hidden
                  disabled={attachmentBusy}
                  onChange={(event) => {
                    void onAttachmentFile(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
                <textarea
                  ref={composer}
                  value={text}
                  onChange={(event) => {
                    const nextText = event.target.value;
                    setText(nextText);
                    if (nextText.trim()) typing.notifyTyping();
                    else typing.stopTyping();
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      send();
                    }
                  }}
                  rows={1}
                  maxLength={4000}
                  placeholder={editingMessage ? "Edit message" : "Message"}
                  aria-label="Message"
                  className="max-h-32 flex-1 resize-none bg-transparent py-2.5 outline-hidden"
                />
              </div>
              {text.trim() || editingMessage ? (
                <button
                  type="submit"
                  aria-label={editingMessage ? "Save edited message" : "Send message"}
                  disabled={messageActionBusy || !text.trim()}
                  className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"
                >
                  <SendHorizontal className="size-5" />
                </button>
              ) : (
                <VoiceRecorder
                  onDone={(recording) => saveMessage({ type: "voice", ...recording })}
                />
              )}
            </div>
          </form>
        )}
        {attachmentBusy && (
          <p role="status" aria-live="polite" className="px-4 pb-2 text-sm text-muted-foreground">
            Uploading attachment… keep this chat open.
          </p>
        )}
        {error && (
          <p role="alert" className="px-4 pb-3 text-sm text-destructive">
            {error}
          </p>
        )}
        {messageNotice && (
          <p role="status" className="px-4 pb-3 text-sm text-muted-foreground">
            {messageNotice}
          </p>
        )}
        {reactionState.error && (
          <p role="alert" className="px-4 pb-3 text-sm text-destructive">
            {reactionState.error}
          </p>
        )}
        {typing.error && (
          <p role="alert" className="px-4 pb-3 text-sm text-destructive">
            {typing.error}
          </p>
        )}
        <AlertDialog
          open={Boolean(deleteTarget)}
          onOpenChange={(open) => {
            if (!open && !messageActionBusy) setDeleteTarget(null);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this message?</AlertDialogTitle>
              <AlertDialogDescription>
                This removes the text message for everyone in this chat. This action cannot be
                undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={messageActionBusy}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                disabled={messageActionBusy}
                onClick={() => {
                  if (deleteTarget) void confirmDeleteMessage(deleteTarget);
                }}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {messageActionBusy ? "Deleting…" : "Delete message"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <Dialog
          open={membersOpen}
          onOpenChange={(open) => {
            if (!memberActionBusy) setMembersOpen(open);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {contact.kind === "channel" ? "Channel members" : "Group members"}
              </DialogTitle>
              <DialogDescription>
                Only group owners and admins can make changes here.
              </DialogDescription>
            </DialogHeader>
            {membersError && (
              <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                {membersError}
              </p>
            )}
            {memberAvatarError && (
              <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                Some profile photos couldn't be shown: {memberAvatarError}
              </p>
            )}
            {membersNotice && (
              <p role="status" className="rounded-lg bg-primary/10 p-3 text-sm">
                {membersNotice}
              </p>
            )}
            {(currentMember?.role === "owner" || currentMember?.role === "admin") && (
              <form onSubmit={(event) => void inviteMember(event)} className="flex gap-2">
                <label className="sr-only" htmlFor="group-member-email">
                  Member email
                </label>
                <input
                  id="group-member-email"
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(event) => setInviteEmail(event.target.value)}
                  placeholder="Invite by email address"
                  disabled={memberActionBusy}
                  className="min-w-0 flex-1 rounded-lg border bg-background px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  disabled={memberActionBusy || !inviteEmail.trim()}
                  className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
                >
                  {memberActionBusy ? "Working…" : "Invite"}
                </button>
              </form>
            )}
            {membersLoading ? (
              <p role="status" className="py-4 text-sm text-muted-foreground">
                Loading members…
              </p>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto">
                {members.map((member) => {
                  const canRemove =
                    member.userId !== ownerId &&
                    member.role !== "owner" &&
                    (currentMember?.role === "owner" ||
                      (currentMember?.role === "admin" && member.role === "member"));
                  const initials = member.name
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((part) => part[0] ?? "")
                    .join("")
                    .toUpperCase();
                  const avatarUrl = memberAvatarUrls.get(member.userId);
                  return (
                    <div
                      key={member.userId}
                      className="flex items-center gap-3 rounded-xl border p-3"
                    >
                      <button
                        type="button"
                        aria-label={`View ${member.name}'s profile`}
                        onClick={() => openUserProfile(member.userId, member.name)}
                        className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <Avatar
                          initials={initials}
                          online={typing.onlineUsers.includes(member.userId)}
                          {...(avatarUrl ? { src: avatarUrl } : {})}
                        />
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {member.name}
                          {member.userId === ownerId ? " (you)" : ""}
                        </p>
                        <p className="text-xs capitalize text-muted-foreground">
                          {member.role === "owner"
                            ? "Group owner"
                            : member.role === "admin"
                              ? "Group admin"
                              : "Member"}
                          {member.ward ? ` · ${member.ward}` : ""}
                        </p>
                      </div>
                      {currentMember?.role === "owner" &&
                        member.userId !== ownerId &&
                        member.role !== "owner" && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={memberActionBusy}
                              aria-label={`${member.role === "admin" ? "Remove group admin access from" : "Make"} ${member.name}`}
                              onClick={() =>
                                void performMemberAction(
                                  "set_role",
                                  member.userId,
                                  member.role === "admin" ? "member" : "admin",
                                )
                              }
                              className="rounded-lg p-2 text-muted-foreground hover:bg-muted disabled:opacity-50"
                            >
                              <Shield className="size-4" />
                            </button>
                            <button
                              type="button"
                              disabled={memberActionBusy}
                              aria-label={`Make ${member.name} the group owner`}
                              onClick={() =>
                                setPendingMemberAction({
                                  action: "transfer_ownership",
                                  userId: member.userId,
                                  name: member.name,
                                })
                              }
                              className="rounded-lg p-2 text-muted-foreground hover:bg-muted disabled:opacity-50"
                            >
                              <UsersRound className="size-4" />
                            </button>
                          </div>
                        )}
                      {canRemove && (
                        <button
                          type="button"
                          disabled={memberActionBusy}
                          aria-label={`Remove ${member.name}`}
                          onClick={() =>
                            setPendingMemberAction({
                              action: "remove",
                              userId: member.userId,
                              name: member.name,
                            })
                          }
                          className="rounded-lg p-2 text-destructive hover:bg-destructive/10 disabled:opacity-50"
                        >
                          <UserMinus className="size-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
                {!membersLoading && members.length === 0 && (
                  <p className="py-4 text-center text-sm text-muted-foreground">
                    No members found.
                  </p>
                )}
              </div>
            )}
            <div className="border-t pt-3">
              {currentMember?.role === "owner" ? (
                <p className="text-xs text-muted-foreground">
                  Choose a new group owner before leaving.
                </p>
              ) : (
                <button
                  type="button"
                  disabled={memberActionBusy || !currentMember}
                  onClick={() =>
                    setPendingMemberAction({
                      action: "leave",
                      userId: ownerId,
                      name: `this ${contact.kind}`,
                    })
                  }
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-destructive hover:bg-destructive/10 disabled:opacity-50"
                >
                  <LogOut className="size-4" />
                  Leave {contact.kind === "channel" ? "channel" : "group"}
                </button>
              )}
            </div>
          </DialogContent>
        </Dialog>
        <Dialog
          open={profileOpen}
          onOpenChange={(open) => {
            if (!profileBusy) setProfileOpen(open);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {contact.kind === "channel" ? "Channel details" : "Group details"}
              </DialogTitle>
              <DialogDescription>
                {displayContact.members ?? contact.members ?? 0} members · {displayContact.ward}
              </DialogDescription>
            </DialogHeader>
            {profileError && (
              <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                {profileError}
              </p>
            )}
            {membersError && (
              <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                {membersError}
              </p>
            )}
            {membersLoading && (
              <p role="status" className="text-sm text-muted-foreground">
                Loading group settings…
              </p>
            )}
            <form onSubmit={(event) => void saveGroupProfile(event)} className="space-y-4">
              <label className="block space-y-1.5 text-sm font-medium">
                Group name
                <input
                  value={profileTitle}
                  onChange={(event) => setProfileTitle(event.target.value)}
                  maxLength={80}
                  required
                  disabled={
                    membersLoading ||
                    profileBusy ||
                    (currentMember?.role !== "owner" && currentMember?.role !== "admin")
                  }
                  className="w-full rounded-lg border bg-background px-3 py-2 font-normal"
                />
              </label>
              <label className="block space-y-1.5 text-sm font-medium">
                Ward
                <select
                  value={profileWard}
                  onChange={(event) => {
                    const selectedWard = WARDS.find((ward) => ward === event.target.value);
                    if (selectedWard) setProfileWard(selectedWard);
                  }}
                  disabled={
                    membersLoading ||
                    profileBusy ||
                    (currentMember?.role !== "owner" && currentMember?.role !== "admin")
                  }
                  className="w-full rounded-lg border bg-background px-3 py-2 font-normal"
                >
                  {WARDS.map((ward) => (
                    <option key={ward} value={ward}>
                      {ward}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5 text-sm font-medium">
                Description
                <textarea
                  value={profileDescription}
                  onChange={(event) => setProfileDescription(event.target.value)}
                  maxLength={500}
                  rows={4}
                  disabled={
                    membersLoading ||
                    profileBusy ||
                    (currentMember?.role !== "owner" && currentMember?.role !== "admin")
                  }
                  className="w-full resize-y rounded-lg border bg-background px-3 py-2 font-normal"
                />
              </label>
              {(currentMember?.role === "owner" || currentMember?.role === "admin") && (
                <button
                  type="submit"
                  disabled={membersLoading || profileBusy || !profileTitle.trim()}
                  className="w-full rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground disabled:opacity-50"
                >
                  {profileBusy ? "Saving…" : "Save group details"}
                </button>
              )}
            </form>
          </DialogContent>
        </Dialog>
        <Dialog
          open={userProfileOpen}
          onOpenChange={(open) => {
            setUserProfileOpen(open);
            if (!open) {
              setUserProfileTarget(null);
              setUserProfile(null);
            }
          }}
        >
          <DialogContent>
            <DialogHeader className="items-center text-center">
              <Avatar
                size="xl"
                initials={(userProfile?.name ?? userProfileTarget?.name ?? "M")
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((part) => part[0] ?? "")
                  .join("")
                  .toUpperCase()}
                online={Boolean(
                  userProfileTarget && typing.onlineUsers.includes(userProfileTarget.userId),
                )}
                {...(userProfile?.avatarUrl ? { src: userProfile.avatarUrl } : {})}
              />
              <DialogTitle className="pt-2">
                {userProfile?.name ?? userProfileTarget?.name ?? "Member profile"}
              </DialogTitle>
              <DialogDescription>
                {userProfileTarget && typing.onlineUsers.includes(userProfileTarget.userId)
                  ? "Online"
                  : "Community member"}
              </DialogDescription>
            </DialogHeader>
            {userProfileLoading && (
              <p role="status" className="text-center text-sm text-muted-foreground">
                Loading profile…
              </p>
            )}
            {userProfileError && (
              <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                {userProfileError}
              </p>
            )}
            {userProfile && (
              <dl className="space-y-3">
                {userProfile.about && (
                  <div className="rounded-lg bg-muted/50 p-3">
                    <dt className="text-xs font-medium text-muted-foreground">About</dt>
                    <dd className="mt-1 whitespace-pre-wrap text-sm">{userProfile.about}</dd>
                  </div>
                )}
                {userProfile.ward && (
                  <div className="rounded-lg bg-muted/50 p-3">
                    <dt className="text-xs font-medium text-muted-foreground">Neighbourhood</dt>
                    <dd className="mt-1 text-sm">{userProfile.ward}</dd>
                  </div>
                )}
                {userProfile.business && (
                  <div className="rounded-lg bg-muted/50 p-3">
                    <dt className="text-xs font-medium text-muted-foreground">Business</dt>
                    <dd className="mt-1 text-sm">{userProfile.business}</dd>
                  </div>
                )}
                {!userProfile.about && !userProfile.ward && !userProfile.business && (
                  <p className="text-center text-sm text-muted-foreground">
                    No additional profile details are available.
                  </p>
                )}
              </dl>
            )}
          </DialogContent>
        </Dialog>
        <AlertDialog
          open={blockConfirmOpen}
          onOpenChange={(open) => {
            if (!blockBusy) setBlockConfirmOpen(open);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Block {displayContact.name}?</AlertDialogTitle>
              <AlertDialogDescription>
                They won’t be able to message you, and you won’t see each other’s statuses. You can
                unblock this contact later from conversation settings.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={blockBusy}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                disabled={blockBusy}
                onClick={() => void updateBlock(true)}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {blockBusy ? "Blocking…" : "Block contact"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <AlertDialog
          open={Boolean(pendingMemberAction)}
          onOpenChange={(open) => {
            if (!open && !memberActionBusy) setPendingMemberAction(null);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {pendingMemberAction?.action === "transfer_ownership"
                  ? "Make this person the group owner?"
                  : pendingMemberAction?.action === "leave"
                    ? `Leave this ${contact.kind}?`
                    : "Remove this member?"}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {pendingMemberAction?.action === "transfer_ownership"
                  ? `${pendingMemberAction.name} will become the group owner, and you will become a group admin.`
                  : pendingMemberAction?.action === "leave"
                    ? "You will no longer see this group or receive its messages."
                    : `${pendingMemberAction?.name} will lose access to this group's messages.`}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={memberActionBusy}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                disabled={memberActionBusy}
                onClick={() => {
                  if (pendingMemberAction) {
                    void performMemberAction(
                      pendingMemberAction.action,
                      pendingMemberAction.userId,
                    );
                  }
                }}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {memberActionBusy ? "Saving…" : "Confirm"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
