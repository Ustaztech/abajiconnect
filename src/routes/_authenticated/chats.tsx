import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { BriefcaseBusiness, Megaphone, Plus, Search, Users, UserRound } from "lucide-react";
import { useState } from "react";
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
import { createSharedChat, useWorkspace } from "@/lib/community-store";
import { previewOf, useAllMessages } from "@/lib/chat-store";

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
  const [ward, setWard] = useState<Ward>(WARDS[0]);
  const [error, setError] = useState("");
  const [memberEmails, setMemberEmails] = useState("");
  const [submitting, setSubmitting] = useState(false);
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

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (!ownerId) throw new Error("Your account is still loading. Try again in a moment.");
      const chat = await createSharedChat(ownerId, {
        name,
        ...(kind === "person" ? { email } : {}),
        ...(kind !== "person" ? { memberEmails } : {}),
        ward,
        kind,
      });
      setCreateOpen(false);
      setName("");
      setEmail("");
      setMemberEmails("");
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
          Shared chats could not load: {workspace.error}
        </p>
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
          return (
            <li key={chat.id}>
              <Link
                to="/chat/$id"
                params={{ id: chat.id }}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/70"
              >
                <Avatar initials={chat.initials} />
                <div className="min-w-0">
                  <p className="flex items-center gap-1 truncate font-semibold">
                    <KindIcon className="size-4 shrink-0 text-primary" aria-hidden />
                    <span className="truncate">{chat.name}</span>
                  </p>
                  <p className="truncate text-sm text-muted-foreground">
                    {last ? previewOf(last.body) : `${KIND_LABEL[chat.kind]} · ${chat.ward}`}
                  </p>
                </div>
                <span className="text-xs text-muted-foreground">
                  {last
                    ? new Date(last.at).toLocaleTimeString("en-NG", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : ""}
                </span>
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
              Direct chats require an existing account. For groups and channels, enter members’
              account emails, separated by commas.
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
                maxLength={60}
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
              <label className="block text-sm font-medium">
                Invite members by email
                <input
                  type="text"
                  maxLength={1000}
                  value={memberEmails}
                  onChange={(event) => setMemberEmails(event.target.value)}
                  placeholder="person@example.com, another@example.com"
                  className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
                />
              </label>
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
