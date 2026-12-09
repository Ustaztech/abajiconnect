import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { AppShell, Avatar } from "@/components/abaji/AppShell";
import { Button } from "@/components/ui/button";
import { useAccount } from "@/lib/account";
import { createSharedUpdate, deleteSharedUpdate, useWorkspace } from "@/lib/community-store";
import type { StatusUpdate } from "@/lib/abaji-data";

export const Route = createFileRoute("/updates")({
  head: () => ({
    meta: [
      { title: "Updates — Abaji Connect" },
      {
        name: "description",
        content: "Create short community updates that expire after 24 hours.",
      },
      { property: "og:title", content: "Abaji Updates" },
      { property: "og:description", content: "Local community updates." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Updates,
});

function Updates() {
  const account = useAccount();
  const signedInAccount = account || null;
  const ownerId = signedInAccount?.id ?? null;
  const workspace = useWorkspace(ownerId);
  const [open, setOpen] = useState<StatusUpdate | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const live = workspace.updates.filter((update) => now - update.postedAt < 24 * 3600e3);

  const post = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (!ownerId) throw new Error("Sign in to post an update.");
      await createSharedUpdate(ownerId, { author: signedInAccount?.name ?? "", text });
      setText("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not post this update.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell title="Updates">
      {workspace.error && (
        <p
          role="alert"
          className="mx-4 mt-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
        >
          Shared updates could not load: {workspace.error}
        </p>
      )}
      <form onSubmit={post} className="space-y-3 p-4">
        <label htmlFor="update-text" className="sr-only">
          Write an update
        </label>
        <textarea
          id="update-text"
          required
          maxLength={700}
          disabled={!ownerId}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={ownerId ? "Write an update for your community…" : "Sign in to post updates"}
          rows={3}
          className="w-full resize-y rounded-xl border bg-card p-3"
        />
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">{text.length}/700</span>
          <Button type="submit" disabled={!ownerId || busy} className="rounded-full">
            {busy ? "Posting…" : "Post update"}
          </Button>
        </div>
        {!ownerId && (
          <Link to="/welcome" className="text-sm font-medium text-primary underline">
            Sign in to post an update
          </Link>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </form>
      <ul className="divide-y py-2">
        {live.map((update) => (
          <li key={update.id}>
            <button
              type="button"
              onClick={() => setOpen(update)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted"
            >
              <span className="rounded-full p-0.5 ring-2 ring-primary">
                <Avatar initials={update.initials} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{update.author}</span>
                <span className="block truncate text-sm text-muted-foreground">{update.text}</span>
                <span className="text-xs text-muted-foreground">
                  {Math.max(0, Math.floor((now - update.postedAt) / 3600e3))}h ago
                </span>
              </span>
            </button>
          </li>
        ))}
        {live.length === 0 && (
          <li className="px-6 py-10 text-center text-sm text-muted-foreground">
            No updates yet. Write one above to create a local status.
          </li>
        )}
      </ul>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Update from ${open.author}`}
          className="fixed inset-0 z-50 flex flex-col bg-primary p-5 text-primary-foreground"
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold">{open.author}</span>
            <div className="flex items-center gap-3">
              {ownerId && open.authorId === ownerId && (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={async () => {
                    setDeleting(true);
                    setError("");
                    try {
                      await deleteSharedUpdate(ownerId, open.id);
                      setOpen(null);
                    } catch (reason) {
                      setError(
                        reason instanceof Error ? reason.message : "Could not delete this update.",
                      );
                    } finally {
                      setDeleting(false);
                    }
                  }}
                  className="rounded-full px-3 py-1 text-sm underline disabled:opacity-50"
                >
                  {deleting ? "Deleting…" : "Delete"}
                </button>
              )}
              <button type="button" onClick={() => setOpen(null)} aria-label="Close update">
                <X className="size-6" />
              </button>
            </div>
          </div>
          <p className="m-auto max-w-md text-center font-display text-3xl font-bold leading-snug">
            {open.text}
          </p>
          {error && (
            <p role="alert" className="rounded-lg bg-background/15 p-3 text-sm">
              {error}
            </p>
          )}
          <p className="text-center text-sm opacity-80">Visible for 24 hours</p>
        </div>
      )}
    </AppShell>
  );
}
