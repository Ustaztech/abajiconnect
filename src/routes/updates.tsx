import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { AppShell, Avatar } from "@/components/abaji/AppShell";
import { ReportDialog } from "@/components/abaji/ReportDialog";
import { StatusVoiceRecorder, type StatusAudioType } from "@/components/abaji/VoiceRecorder";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { useAccount } from "@/lib/account";
import { WARDS, type Ward } from "@/lib/abaji-data";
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
type CommunityAnnouncement = Tables<"community_announcements"> & { publisherName: string };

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
  const [announcements, setAnnouncements] = useState<CommunityAnnouncement[]>([]);
  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementBody, setAnnouncementBody] = useState("");
  const [announcementWard, setAnnouncementWard] = useState<Ward>(WARDS[0]);
  const [announcementError, setAnnouncementError] = useState("");
  const [announcementBusy, setAnnouncementBusy] = useState(false);
  const [canPostAnnouncement, setCanPostAnnouncement] = useState(false);
  const [checkingPosterRole, setCheckingPosterRole] = useState(Boolean(ownerId));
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
  const loadAnnouncements = useCallback(async () => {
    const { data, error: announcementsError } = await supabase
      .from("community_announcements")
      .select("*")
      .order("created_at", { ascending: false });
    if (announcementsError) throw announcementsError;
    const publisherIds = [...new Set(data.map((announcement) => announcement.publisher_id))];
    const { data: profiles, error: profilesError } = publisherIds.length
      ? await supabase.from("profiles").select("id,name").in("id", publisherIds)
      : { data: [], error: null };
    if (profilesError) throw profilesError;
    const names = new Map(profiles.map((profile) => [profile.id, profile.name]));
    setAnnouncements(
      data.map((announcement) => ({
        ...announcement,
        publisherName: names.get(announcement.publisher_id) || "Community poster",
      })),
    );
    setAnnouncementError("");
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!media?.previewUrl.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(media.previewUrl);
  }, [media]);
  useEffect(() => {
    let active = true;
    void loadAnnouncements().catch((reason: unknown) => {
      if (active) {
        setAnnouncementError(
          reason instanceof Error ? reason.message : "Could not load community announcements.",
        );
      }
    });
    const channel = supabase
      .channel("community-announcements")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "community_announcements" },
        () => {
          void loadAnnouncements().catch((reason: unknown) => {
            if (active) {
              setAnnouncementError(
                reason instanceof Error
                  ? reason.message
                  : "Could not refresh community announcements.",
              );
            }
          });
        },
      )
      .subscribe();
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [loadAnnouncements]);
  useEffect(() => {
    let active = true;
    if (!ownerId) {
      setCanPostAnnouncement(false);
      setCheckingPosterRole(false);
      return;
    }
    setCheckingPosterRole(true);
    void Promise.all(
      (["poster", "admin", "moderator"] as const).map((role) =>
        supabase.rpc("has_role", { _user_id: ownerId, _role: role }),
      ),
    )
      .then((results) => {
        const roleError = results.find((result) => result.error)?.error;
        if (roleError) throw roleError;
        if (active) setCanPostAnnouncement(results.some((result) => result.data));
      })
      .catch((reason: unknown) => {
        if (active) {
          setAnnouncementError(
            reason instanceof Error ? reason.message : "Could not verify poster permissions.",
          );
        }
      })
      .finally(() => {
        if (active) setCheckingPosterRole(false);
      });
    return () => {
      active = false;
    };
  }, [ownerId]);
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

  const postAnnouncement = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAnnouncementError("");
    setAnnouncementBusy(true);
    try {
      if (!ownerId || !canPostAnnouncement) {
        throw new Error("Only approved community posters can publish announcements.");
      }
      const { error: insertError } = await supabase.from("community_announcements").insert({
        publisher_id: ownerId,
        title: announcementTitle.trim(),
        body: announcementBody.trim(),
        ward: announcementWard,
      });
      if (insertError) throw insertError;
      setAnnouncementTitle("");
      setAnnouncementBody("");
      await loadAnnouncements();
    } catch (reason) {
      setAnnouncementError(
        reason instanceof Error ? reason.message : "Could not publish this announcement.",
      );
    } finally {
      setAnnouncementBusy(false);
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
      <section aria-labelledby="community-notices-title" className="space-y-3 p-4">
        <div>
          <h2 id="community-notices-title" className="font-display text-xl font-bold">
            Community notices
          </h2>
          <p className="text-sm text-muted-foreground">
            Public announcements from accounts approved by an administrator.
          </p>
        </div>
        {announcementError && (
          <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
            Community notices: {announcementError}
          </p>
        )}
        {canPostAnnouncement ? (
          <form onSubmit={(event) => void postAnnouncement(event)} className="space-y-3">
            <label className="block text-sm font-medium">
              Notice title
              <input
                required
                maxLength={120}
                value={announcementTitle}
                onChange={(event) => setAnnouncementTitle(event.target.value)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              />
            </label>
            <label className="block text-sm font-medium">
              Ward
              <select
                value={announcementWard}
                onChange={(event) => setAnnouncementWard(event.target.value as Ward)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              >
                {WARDS.map((ward) => (
                  <option key={ward} value={ward}>
                    {ward}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium">
              Notice
              <textarea
                required
                maxLength={3000}
                rows={4}
                value={announcementBody}
                onChange={(event) => setAnnouncementBody(event.target.value)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
              />
            </label>
            <Button type="submit" disabled={announcementBusy} className="rounded-full">
              {announcementBusy ? "Publishing…" : "Publish public notice"}
            </Button>
          </form>
        ) : !checkingPosterRole ? (
          <p className="text-xs text-muted-foreground">
            {ownerId
              ? "Your account is not an approved poster. Ask an administrator to review your request."
              : "Sign in to post an update. Public notices are limited to approved posters."}
          </p>
        ) : null}
        <ul className="space-y-2">
          {announcements.map((announcement) => (
            <li key={announcement.id} className="rounded-xl border bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{announcement.title}</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm">{announcement.body}</p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {announcement.publisherName}
                    {announcement.ward ? ` · ${announcement.ward}` : ""}
                    {" · "}
                    {new Date(announcement.created_at).toLocaleDateString()}
                  </p>
                </div>
                <ReportDialog
                  targetKind="community_announcement"
                  targetId={announcement.id}
                  targetLabel={`community notice “${announcement.title}”`}
                />
              </div>
            </li>
          ))}
          {announcements.length === 0 && !announcementError && (
            <li className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">
              No community notices have been published.
            </li>
          )}
        </ul>
      </section>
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
