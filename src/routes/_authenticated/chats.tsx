import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  BriefcaseBusiness,
  BellOff,
  CheckCheck,
  Megaphone,
  Plus,
  Search,
  Users,
  UserRound,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { AppShell, Avatar } from "@/components/abaji/AppShell";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useAccount } from "@/lib/account";
import { type Contact, type Ward, WARDS } from "@/lib/abaji-data";
import { createSharedChat, getVisibleProfileAvatarUrls, useWorkspace } from "@/lib/community-store";
import { loadUnreadCounts, previewOf, useAllMessages } from "@/lib/chat-store";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/chats")({
  head: () => ({
    meta: [
      { title: "Chats — Abaji Connect" },
      {
        name: "description",
        content: "Chat with neighbours, traders and community groups in Abaji.",
      },
      { property: "og:title", content: "Abaji Connect" },
      { property: "og:description", content: "Chat, trade and stay informed in Abaji." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Chats,
});

const FILTERS = [
  { id: "all", label: "All" },
  { id: "person", label: "People" },
  { id: "group", label: "Groups" },
  { id: "channel", label: "Channels" },
  { id: "business", label: "Businesses" },
] as const;

type ChatFilter = (typeof FILTERS)[number]["id"];
type NewChatKind = Exclude<ChatFilter, "all" | "business">;

const KIND_LABEL: Record<Contact["kind"], string> = {
  person: "Person",
  group: "Group",
  channel: "Channel",
  business: "Business",
};

function iconFor(kind: Contact["kind"]) {
  switch (kind) {
    case "person":
      return UserRound;
    case "group":
      return Users;
    case "channel":
      return Megaphone;
    case "business":
      return BriefcaseBusiness;
  }
}

function Chats() {
  const account = useAccount();
  const signedInAccount = account || null;
  const ownerId = signedInAccount?.id ?? null;
  const workspace = useWorkspace(ownerId);
  const all = useAllMessages(ownerId ?? "");
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<ChatFilter>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [kind, setKind] = useState<NewChatKind>("person");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [description, setDescription] = useState("");
  const [ward, setWard] = useState<Ward>(WARDS[0]);
  const [error, setError] = useState("");
  const [memberEmails, setMemberEmails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [unreadError, setUnreadError] = useState("");
  const [avatarUrls, setAvatarUrls] = useState<Map<string, string>>(new Map());
  const [avatarError, setAvatarError] = useState("");
  const [showWelcomeAnnouncement, setShowWelcomeAnnouncement] = useState(true);
  const query = q.trim().toLocaleLowerCase();
  const rows = workspace.chats
    .filter((chat) => filter === "all" || chat.kind === filter)
    .map((chat) => ({ chat, last: (all[chat.id] ?? []).at(-1) }))
    .filter(
      ({ chat, last }) =>
        !query ||
        [chat.name, chat.ward, chat.kind, last ? previewOf(last.body) : ""].some((value) =>
          value.toLocaleLowerCase().includes(query),
        ),
    )
    .sort((a, b) => (b.last?.at ?? 0) - (a.last?.at ?? 0));
  const avatarUserIdsKey = [
    ...new Set(workspace.chats.flatMap((chat) => (chat.avatarUserId ? [chat.avatarUserId] : []))),
  ]
    .sort()
    .join(",");

  useEffect(() => {
    let active = true;
    setAvatarError("");
    if (!avatarUserIdsKey) {
      setAvatarUrls(new Map());
      return () => {
        active = false;
      };
    }
    void getVisibleProfileAvatarUrls(avatarUserIdsKey.split(","))
      .then((urls) => {
        if (active) setAvatarUrls(urls);
      })
      .catch((reason: unknown) => {
        if (active) {
          setAvatarError(
            reason instanceof Error ? reason.message : "Could not load profile photos.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [avatarUserIdsKey]);

  useEffect(() => {
    if (!ownerId) {
      setUnreadCounts({});
      return;
    }
    let active = true;
    const refresh = () => {
      void loadUnreadCounts(ownerId)
        .then((counts) => {
          if (active) {
            setUnreadCounts(counts);
            setUnreadError("");
          }
        })
        .catch((reason: unknown) => {
          if (active) {
            setUnreadError(
              reason instanceof Error ? reason.message : "Could not load unread message counts.",
            );
          }
        });
    };
    refresh();
    const channel = supabase
      .channel(`unread-counts:${ownerId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, refresh)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "message_receipts",
          filter: `user_id=eq.${ownerId}`,
        },
        refresh,
      )
      .subscribe();
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [ownerId]);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (!ownerId) throw new Error("Your profile is still loading. Please try again.");
      const chat = await createSharedChat(ownerId, {
        name,
        ...(kind === "person" ? { email } : {}),
        ...(kind !== "person" ? { memberEmails, description } : {}),
        ward,
        kind,
      });
      setCreateOpen(false);
      setName("");
      setEmail("");
      setMemberEmails("");
      setDescription("");
      void navigate({ to: "/chat/$id", params: { id: chat.id } });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create this chat.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Chats"
      action={
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Create chat"
          onClick={() => setCreateOpen(true)}
        >
          <Plus />
        </Button>
      }
    >
      {workspace.error && (
        <p
          role="alert"
          className="mx-4 mt-3 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
        >
          Chats couldn't load: {workspace.error}
        </p>
      )}
      {unreadError && (
        <p
          role="status"
          className="mx-4 mt-3 rounded-lg bg-warning/30 p-3 text-sm text-warning-foreground"
        >
          Unread message counts may be out of date.
        </p>
      )}
      {avatarError && (
        <p role="status" className="mx-4 mt-3 rounded-lg bg-warning/30 p-3 text-sm">
          Some profile photos couldn't be shown: {avatarError}
        </p>
      )}
      {showWelcomeAnnouncement && (
        <aside
          aria-label="Welcome to Abaji Connect"
          className="mx-3 mt-3 rounded-2xl border border-accent/50 bg-accent/15 p-4"
        >
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent/40 text-accent-foreground">
              <Megaphone className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Welcome to Abaji Connect</p>
              <p className="mt-1 text-sm leading-5 text-muted-foreground">
                Meet neighbours, find local businesses, and see what’s happening around Abaji.
              </p>
              <Link
                to="/updates"
                className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-primary"
              >
                Read community notices
                <span aria-hidden>→</span>
              </Link>
            </div>
            <button
              type="button"
              aria-label="Close welcome message"
              onClick={() => setShowWelcomeAnnouncement(false)}
              className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-background/70 hover:text-foreground"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        </aside>
      )}
      <div className="space-y-3 p-3">
        <label className="flex items-center gap-2 rounded-full bg-muted px-4 py-2.5 focus-within:ring-2 focus-within:ring-ring">
          <Search className="size-4 text-muted-foreground" aria-hidden />
          <input
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Search people, groups and businesses"
            aria-label="Search chats"
            className="min-w-0 flex-1 bg-transparent outline-hidden"
          />
        </label>
        <div role="tablist" aria-label="Filter chats" className="flex gap-2 overflow-x-auto pb-1">
          {FILTERS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={filter === id}
              onClick={() => setFilter(id)}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-colors ${filter === id ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-primary/10 hover:text-primary"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <ul aria-label="Conversations" className="divide-y divide-border/70">
        {rows.map(({ chat, last }) => {
          const KindIcon = iconFor(chat.kind);
          const unreadCount = unreadCounts[chat.id] ?? 0;
          const avatarUrl = chat.avatarUserId ? avatarUrls.get(chat.avatarUserId) : undefined;
          return (
            <li key={chat.id}>
              <Link
                to="/chat/$id"
                params={{ id: chat.id }}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/70"
              >
                <Avatar initials={chat.initials} {...(avatarUrl ? { src: avatarUrl } : {})} />
                <div className="min-w-0">
                  <p className="flex items-center gap-1 truncate font-semibold">
                    <KindIcon className="size-4 shrink-0 text-primary" aria-hidden />
                    <span className="truncate">{chat.name}</span>
                    {chat.muted && (
                      <BellOff
                        className="size-3.5 shrink-0 text-muted-foreground"
                        aria-label="Muted conversation"
                      />
                    )}
                  </p>
                  <p
                    className={`truncate text-sm ${unreadCount ? "font-semibold text-foreground" : "text-muted-foreground"}`}
                  >
                    {last ? previewOf(last.body) : `${KIND_LABEL[chat.kind]} · ${chat.ward}`}
                  </p>
                </div>
                <div className="flex min-w-12 flex-col items-end gap-1">
                  <span className="text-xs text-muted-foreground">
                    {last
                      ? new Date(last.at).toLocaleTimeString("en-NG", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : ""}
                  </span>
                  {unreadCount ? (
                    <span
                      aria-label={`${unreadCount} unread messages`}
                      className="grid min-h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-bold leading-none text-primary-foreground"
                    >
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  ) : last?.mine ? (
                    <span
                      title={last.status === "read" ? "Read" : "Sent"}
                      aria-label={last.status === "read" ? "Read" : "Sent"}
                    >
                      <CheckCheck
                        className={`size-4 ${last.status === "read" ? "text-primary" : "text-muted-foreground"}`}
                      />
                    </span>
                  ) : null}
                </div>
              </Link>
            </li>
          );
        })}
        {rows.length === 0 && (
          <li className="px-6 py-12 text-center">
            <p className="font-medium">
              {workspace.chats.length ? "No conversations found" : "Start a conversation"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {workspace.chats.length
                ? "Try another search or choose a different filter."
                : "Start a direct conversation or create a group or channel."}
            </p>
            {!workspace.chats.length && (
              <Button className="mt-4 rounded-full" onClick={() => setCreateOpen(true)}>
                <Plus className="size-4" /> Create a chat
              </Button>
            )}
          </li>
        )}
      </ul>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create a chat</DialogTitle>
            <DialogDescription>
              Direct chats require an existing account. Groups let all members chat; channels are
              announcements where only owners and admins can post.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <label className="block text-sm font-medium">
              Chat type
              <select
                value={kind}
                onChange={(event) => setKind(event.target.value as NewChatKind)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              >
                <option value="person">Person</option>
                <option value="group">Group</option>
                <option value="channel">Channel</option>
              </select>
            </label>
            <label className="block text-sm font-medium">
              {kind === "person"
                ? "Person’s name (for your reference)"
                : `${KIND_LABEL[kind]} name`}
              <input
                required
                maxLength={80}
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              />
            </label>
            {kind === "person" && (
              <label className="block text-sm font-medium">
                Email address
                <input
                  type="email"
                  required
                  maxLength={254}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
                />
              </label>
            )}
            {kind !== "person" && (
              <>
                <label className="block text-sm font-medium">
                  Description
                  <textarea
                    maxLength={500}
                    rows={3}
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    placeholder={
                      kind === "channel"
                        ? "What updates will members find here?"
                        : "What is this group for?"
                    }
                    className="mt-1 w-full resize-y rounded-lg border bg-card px-3 py-3"
                  />
                </label>
                <label className="block text-sm font-medium">
                  Invite members by email (optional, up to 50)
                  <input
                    type="text"
                    maxLength={1000}
                    value={memberEmails}
                    onChange={(event) => setMemberEmails(event.target.value)}
                    placeholder="person@example.com, another@example.com"
                    className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
                  />
                </label>
              </>
            )}
            <label className="block text-sm font-medium">
              Ward
              <select
                value={ward}
                onChange={(event) => setWard(event.target.value as Ward)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              >
                {WARDS.map((entry) => (
                  <option key={entry} value={entry}>
                    {entry}
                  </option>
                ))}
              </select>
            </label>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={submitting} className="w-full rounded-full">
              {submitting ? "Creating…" : "Create chat"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
