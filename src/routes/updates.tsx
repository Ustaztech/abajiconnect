import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { AppShell, Avatar } from "@/components/abaji/AppShell";
import { StatusVoiceRecorder, type StatusAudioType } from "@/components/abaji/VoiceRecorder";
import { Button } from "@/components/ui/button";
import { useAccount } from "@/lib/account";
import {
  createSharedUpdate,
  deleteSharedUpdate,
  getStatusMediaUrl,
  useWorkspace,
} from "@/lib/community-store";
import type { StatusUpdate } from "@/lib/abaji-data";
import { compressImage } from "@/lib/chat-store";

type StatusMedia = {
  blob: Blob;
  mimeType: "image/jpeg" | "video/mp4" | StatusAudioType;
  previewUrl: string;
};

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
  const [media, setMedia] = useState<StatusMedia | null>(null);
  const [openMediaUrl, setOpenMediaUrl] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [now, setNow] = useState(Date.now());
  const mediaInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!media?.previewUrl.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(media.previewUrl);
  }, [media]);
  const live = workspace.updates.filter(
    (update) => now < (update.expiresAt ?? update.postedAt + 24 * 3600e3),
  );

  const post = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (!ownerId) throw new Error("Sign in to post an update.");
      if (!text.trim() && !media) throw new Error("Write an update or add media before posting.");
      await createSharedUpdate(ownerId, {
        author: signedInAccount?.name ?? "",
        text,
        ...(media ? { mediaBlob: media.blob, mediaType: media.mimeType } : {}),
      });
      setText("");
      setMedia(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not post this update.");
    } finally {
      setBusy(false);
    }
  };

  const chooseMedia = async (file?: File) => {
    if (!file) return;
    setError("");
    if (!file.type.startsWith("image/") && file.type !== "video/mp4") {
      setError("Choose an image or MP4 video.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("Choose media smaller than 10 MB.");
      return;
    }
    try {
      if (file.type === "video/mp4") {
        setMedia({
          blob: file,
          mimeType: "video/mp4",
          previewUrl: URL.createObjectURL(file),
        });
      } else {
        const previewUrl = await compressImage(file);
        const blob = await fetch(previewUrl).then((response) => response.blob());
        setMedia({ blob, mimeType: "image/jpeg", previewUrl });
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not prepare this media.");
    }
  };

  const openUpdate = async (update: StatusUpdate) => {
    setOpen(update);
    setOpenMediaUrl("");
    setError("");
    if (!update.mediaPath) return;
    try {
      setOpenMediaUrl(
        await getStatusMediaUrl(
          update.mediaPath,
          update.expiresAt ?? update.postedAt + 24 * 3600e3,
        ),
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not open this update media.");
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
          maxLength={700}
          disabled={!ownerId}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={ownerId ? "Write an update or add media…" : "Sign in to post updates"}
          rows={3}
          className="w-full resize-y rounded-xl border bg-card p-3"
        />
        <input
          ref={mediaInput}
          type="file"
          accept="image/*,video/mp4"
          className="sr-only"
          aria-label="Choose update photo or video"
          onChange={(event) => {
            void chooseMedia(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        {media && (
          <div className="relative w-fit">
            {media.mimeType === "video/mp4" ? (
              <video
                src={media.previewUrl}
                controls
                preload="metadata"
                aria-label="Update video preview"
                className="max-h-40 rounded-xl"
              />
            ) : media.mimeType.startsWith("audio/") ? (
              <audio src={media.previewUrl} controls aria-label="Voice status preview" />
            ) : (
              <img
                src={media.previewUrl}
                alt="Update photo preview"
                className="max-h-40 rounded-xl"
              />
            )}
            <button
              type="button"
              onClick={() => setMedia(null)}
              aria-label="Remove status media"
              className="absolute right-2 top-2 rounded-full bg-background/90 p-1"
            >
              <X className="size-4" />
            </button>
          </div>
        )}
        <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
          <span className="text-xs text-muted-foreground">{text.length}/700</span>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={!ownerId || busy}
              onClick={() => mediaInput.current?.click()}
              aria-label="Add photo or video to update"
            >
              <ImagePlus className="size-4" />
              Photo/video
            </Button>
            <StatusVoiceRecorder
              disabled={!ownerId || busy}
              onRecordingChange={setRecordingVoice}
              onRecorded={(recording) => {
                setError("");
                setMedia({
                  blob: recording.blob,
                  mimeType: recording.mimeType,
                  previewUrl: recording.previewUrl,
                });
              }}
            />
            <Button
              type="submit"
              disabled={!ownerId || busy || recordingVoice}
              className="rounded-full"
            >
              {busy ? "Posting…" : "Post update"}
            </Button>
          </div>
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
              onClick={() => void openUpdate(update)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted"
            >
              <span className="rounded-full p-0.5 ring-2 ring-primary">
                <Avatar initials={update.initials} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{update.author}</span>
                <span className="block truncate text-sm text-muted-foreground">
                  {update.mediaPath ? `${statusMediaLabel(update.mediaType)} · ` : ""}
                  {update.text}
                </span>
                <span className="text-xs text-muted-foreground">
                  {Math.max(0, Math.floor((now - update.postedAt) / 3600e3))}h ago
                </span>
              </span>
            </button>
          </li>
        ))}
        {live.length === 0 && (
          <li className="px-6 py-10 text-center text-sm text-muted-foreground">
            No updates yet. Write a text, photo, voice, or video update above.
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
          <div className="m-auto flex max-h-[75dvh] w-full max-w-md flex-col items-center gap-5 overflow-y-auto">
            {open.mediaPath &&
              (open.mediaType === "video/mp4" ? (
                <video
                  src={openMediaUrl}
                  controls
                  preload="metadata"
                  aria-label="Video shared in this update"
                  className="max-h-[55dvh] max-w-full rounded-xl"
                />
              ) : open.mediaType?.startsWith("audio/") ? (
                <audio
                  src={openMediaUrl}
                  controls
                  aria-label="Voice recording in this update"
                  className="w-full"
                />
              ) : (
                <img
                  src={openMediaUrl}
                  alt="Photo shared in this update"
                  className="max-h-[55dvh] max-w-full rounded-xl object-contain"
                />
              ))}
            {open.text && (
              <p className="text-center font-display text-3xl font-bold leading-snug">
                {open.text}
              </p>
            )}
          </div>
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

function statusMediaLabel(mediaType: StatusUpdate["mediaType"]) {
  if (mediaType === "video/mp4") return "Video";
  if (mediaType?.startsWith("audio/")) return "Voice";
  return "Photo";
}
