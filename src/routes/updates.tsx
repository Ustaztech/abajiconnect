import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  ImagePlus,
  MessageCircle,
  Mic,
  Plus,
  Sparkles,
  Type,
  Video,
  X,
} from "lucide-react";
import { AppShell, Avatar } from "@/components/abaji/AppShell";
import { ReportDialog } from "@/components/abaji/ReportDialog";
import { StatusVoiceRecorder, type StatusAudioType } from "@/components/abaji/VoiceRecorder";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { useAccount } from "@/lib/account";
import { WARDS, type Ward } from "@/lib/abaji-data";
import {
  createSharedUpdate,
  deleteSharedUpdate,
  getVisibleProfileAvatarUrls,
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
const STATUS_COMPOSER_MODES = [
  { mode: "text", label: "Text", Icon: Type },
  { mode: "media", label: "Photo/video", Icon: ImagePlus },
  { mode: "voice", label: "Voice", Icon: Mic },
] as const;

export const Route = createFileRoute("/updates")({
  head: () => ({
    meta: [
      { title: "Status — Abaji Connect" },
      {
        name: "description",
        content: "Share and view community status updates that expire after 24 hours.",
      },
      { property: "og:title", content: "Abaji Status" },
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
  const [openStories, setOpenStories] = useState<StatusUpdate[] | null>(null);
  const [openIndex, setOpenIndex] = useState(0);
  const [statusProgress, setStatusProgress] = useState(0);
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerMode, setComposerMode] = useState<"text" | "media" | "voice">("text");
  const [text, setText] = useState("");
  const [media, setMedia] = useState<StatusMedia | null>(null);
  const [openMediaUrl, setOpenMediaUrl] = useState("");
  const [authorAvatarUrls, setAuthorAvatarUrls] = useState<Map<string, string>>(new Map());
  const [authorAvatarError, setAuthorAvatarError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [now, setNow] = useState(Date.now());
  const mediaInput = useRef<HTMLInputElement>(null);
  const open = openStories?.[openIndex] ?? null;
  const hasOpenStatus = open !== null;
  const openMediaType = open?.mediaType;
  const openAvatarUrl = open?.authorId ? authorAvatarUrls.get(open.authorId) : undefined;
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
        publisherName: names.get(announcement.publisher_id) || "Community team",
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
          reason instanceof Error ? reason.message : "Couldn't load community notices.",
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
                reason instanceof Error ? reason.message : "Couldn't refresh community notices.",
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
            reason instanceof Error ? reason.message : "Couldn't check if you can post notices.",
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
  const statusGroups = [
    ...live
      .reduce((groups, update) => {
        const key = update.authorId || update.author;
        const group = groups.get(key);
        if (group) {
          group.updates.push(update);
        } else {
          groups.set(key, {
            key,
            authorId: update.authorId,
            author: update.author,
            initials: update.initials,
            updates: [update],
          });
        }
        return groups;
      }, new Map<string, { key: string; authorId?: string | undefined; author: string; initials: string; updates: StatusUpdate[] }>())
      .values(),
  ].map((group) => ({
    ...group,
    updates: group.updates.sort((a, b) => a.postedAt - b.postedAt),
  }));
  const ownStatus = statusGroups.find((group) => group.authorId === ownerId);
  const recentStatuses = statusGroups.filter((group) => group.authorId !== ownerId);
  const authorAvatarUserIdsKey = [
    ...new Set([
      ...live.flatMap((update) => (update.authorId ? [update.authorId] : [])),
      ...announcements.map((announcement) => announcement.publisher_id),
    ]),
  ]
    .sort()
    .join(",");

  useEffect(() => {
    let active = true;
    setAuthorAvatarError("");
    if (!authorAvatarUserIdsKey) {
      setAuthorAvatarUrls(new Map());
      return () => {
        active = false;
      };
    }
    void getVisibleProfileAvatarUrls(authorAvatarUserIdsKey.split(","))
      .then((avatars) => {
        if (active) setAuthorAvatarUrls(avatars);
      })
      .catch((reason: unknown) => {
        if (active) {
          setAuthorAvatarError(
            reason instanceof Error ? reason.message : "Could not load profile photos.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [authorAvatarUserIdsKey, ownerId]);

  useEffect(() => {
    let active = true;
    setOpenMediaUrl("");
    if (!open?.mediaPath) return;
    void getStatusMediaUrl(open.mediaPath, open.expiresAt ?? open.postedAt + 24 * 3600e3)
      .then((url) => {
        if (active) setOpenMediaUrl(url);
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(reason instanceof Error ? reason.message : "Could not open this status media.");
        }
      });
    return () => {
      active = false;
    };
  }, [open?.id, open?.mediaPath, open?.expiresAt, open?.postedAt]);

  useEffect(() => {
    setStatusProgress(0);
    if (!hasOpenStatus || openMediaType === "video/mp4" || openMediaType?.startsWith("audio/")) {
      return;
    }

    const startedAt = Date.now();
    const durationMs = 7000;
    const timer = window.setInterval(() => {
      const progress = Math.min(1, (Date.now() - startedAt) / durationMs);
      setStatusProgress(progress);
      if (progress < 1) return;
      window.clearInterval(timer);
      if (openStories && openIndex + 1 < openStories.length) {
        setOpenIndex((current) => current + 1);
      } else {
        setOpenStories(null);
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [hasOpenStatus, openMediaType, openIndex, openStories]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenStories(null);
      if (event.key === "ArrowRight") {
        if (openStories && openIndex + 1 >= openStories.length) setOpenStories(null);
        else setOpenIndex((current) => current + 1);
      }
      if (event.key === "ArrowLeft") setOpenIndex((current) => Math.max(0, current - 1));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, openIndex, openStories]);

  const post = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (!ownerId) throw new Error("Sign in to add a status.");
      if (!text.trim() && !media) throw new Error("Write a status or add media before posting.");
      await createSharedUpdate(ownerId, {
        author: signedInAccount?.name ?? "",
        text,
        ...(media ? { mediaBlob: media.blob, mediaType: media.mimeType } : {}),
      });
      setText("");
      setMedia(null);
      setComposerMode("text");
      setComposerOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not post this status.");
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
        throw new Error(
          "Your account can't post public notices yet. Ask the community team for access.",
        );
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
      setAnnouncementError(reason instanceof Error ? reason.message : "Couldn't post this notice.");
    } finally {
      setAnnouncementBusy(false);
    }
  };

  const chooseMedia = async (file?: File) => {
    if (!file) return;
    setError("");
    if (!file.type.startsWith("image/") && file.type !== "video/mp4") {
      setError("Choose a photo or video.");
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

  const openUpdate = (updates: StatusUpdate[]) => {
    setOpenStories(updates);
    setOpenIndex(0);
    setOpenMediaUrl("");
    setError("");
  };

  return (
    <AppShell title="Status">
      {workspace.error && (
        <p
          role="alert"
          className="mx-4 mt-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
        >
          Status updates couldn't load: {workspace.error}
        </p>
      )}
      <article
        aria-labelledby="latest-app-update-title"
        className="mx-4 mt-4 rounded-2xl border border-primary/20 bg-primary/5 p-4 sm:p-5"
      >
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
            <Sparkles className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wide text-primary">
              Latest from Abaji Connect
            </p>
            <h2 id="latest-app-update-title" className="mt-1 font-display text-lg font-bold">
              More ways to keep the community close
            </h2>
          </div>
        </div>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          Catch up with your people and share more in one place. You can now share private MP4
          videos and PDF documents in chats, along with photos and voice notes.
        </p>
        <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
          <li className="flex items-center gap-2 rounded-xl bg-card/80 p-3">
            <Video className="size-4 shrink-0 text-primary" aria-hidden />
            Share MP4 videos in chats
          </li>
          <li className="flex items-center gap-2 rounded-xl bg-card/80 p-3">
            <FileText className="size-4 shrink-0 text-primary" aria-hidden />
            Send and open PDF documents
          </li>
          <li className="flex items-center gap-2 rounded-xl bg-card/80 p-3">
            <MessageCircle className="size-4 shrink-0 text-primary" aria-hidden />
            Post photos, video, voice and text statuses
          </li>
        </ul>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            to="/"
            hash="install-guide"
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"
          >
            <Download className="size-4" aria-hidden />
            Install the app
          </Link>
          <Link
            to="/chats"
            className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-primary transition hover:bg-primary/10"
          >
            Open chats
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </article>
      <section aria-labelledby="status-updates-title" className="space-y-3 border-b p-4">
        <div>
          <h2 id="status-updates-title" className="font-display text-xl font-bold">
            Status
          </h2>
          <p className="text-sm text-muted-foreground">
            Photos, videos, voice notes and text disappear after 24 hours. Choose who can see your
            updates in privacy settings.
          </p>
          <Link
            to="/profile"
            hash="privacy-settings"
            className="mt-2 inline-flex min-h-11 items-center rounded-full text-sm font-semibold text-primary underline-offset-4 hover:underline"
          >
            Choose who sees my updates
          </Link>
        </div>
        {authorAvatarError && (
          <p role="status" className="text-xs text-muted-foreground">
            Some profile photos couldn't be shown: {authorAvatarError}
          </p>
        )}
        <button
          type="button"
          disabled={!ownerId}
          onClick={() => {
            if (ownStatus) openUpdate(ownStatus.updates);
            else setComposerOpen(true);
          }}
          className="flex min-h-14 w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-muted disabled:opacity-70"
        >
          <span className="relative rounded-full p-0.5 ring-2 ring-primary">
            <Avatar
              initials={
                signedInAccount?.name
                  .split(/\s+/)
                  .map((part) => part[0] ?? "")
                  .join("")
                  .slice(0, 2)
                  .toUpperCase() || "AC"
              }
              {...(signedInAccount?.avatarUrl ? { src: signedInAccount.avatarUrl } : {})}
            />
            <span className="absolute -bottom-0.5 -right-0.5 grid size-6 place-items-center rounded-full border-2 border-background bg-primary text-primary-foreground">
              <Plus className="size-4" aria-hidden />
            </span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">My status</span>
            <span className="block truncate text-sm text-muted-foreground">
              {ownStatus
                ? `${ownStatus.updates.length} update${ownStatus.updates.length === 1 ? "" : "s"} · Tap to view`
                : ownerId
                  ? "Tap to add a status"
                  : "Sign in to add a status"}
            </span>
          </span>
        </button>
        {recentStatuses.length > 0 && (
          <>
            <h3 className="pt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Recent statuses
            </h3>
            <ul className="divide-y">
              {recentStatuses.map((group) => {
                const latest = group.updates[group.updates.length - 1];
                const avatarUrl = group.authorId ? authorAvatarUrls.get(group.authorId) : undefined;
                return (
                  <li key={group.key}>
                    <button
                      type="button"
                      onClick={() => openUpdate(group.updates)}
                      className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left hover:bg-muted"
                    >
                      <span className="rounded-full p-0.5 ring-2 ring-primary">
                        <Avatar
                          initials={group.initials}
                          {...(avatarUrl ? { src: avatarUrl } : {})}
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{group.author}</span>
                        <span className="block truncate text-sm text-muted-foreground">
                          {latest?.mediaPath ? `${statusMediaLabel(latest.mediaType)} · ` : ""}
                          {latest?.text || "Shared a status"}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {Math.max(0, Math.floor((now - (latest?.postedAt ?? now)) / 3600e3))}h ago
                          {group.updates.length > 1 ? ` · ${group.updates.length} updates` : ""}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {live.length === 0 && (
          <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">
            No recent statuses. Share a photo, video, voice note or message to get started.
          </p>
        )}
      </section>
      <section aria-labelledby="community-notices-title" className="space-y-3 p-4">
        <div>
          <h2 id="community-notices-title" className="font-display text-xl font-bold">
            Community notices
          </h2>
          <p className="text-sm text-muted-foreground">
            Important notices shared by selected community members.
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
              ? "You can't post notices yet. Ask the community team to give you access."
              : "Sign in to share a public notice. Only people chosen by the community team can post."}
          </p>
        ) : null}
        <ul className="space-y-2">
          {announcements.map((announcement) => {
            const avatarUrl = authorAvatarUrls.get(announcement.publisher_id);
            const initials = announcement.publisherName
              .split(/\s+/)
              .map((part) => part[0] ?? "")
              .join("")
              .slice(0, 2)
              .toUpperCase();
            return (
              <li key={announcement.id} className="rounded-xl border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <Avatar initials={initials} {...(avatarUrl ? { src: avatarUrl } : {})} />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{announcement.title}</p>
                      <p className="mt-1 whitespace-pre-wrap text-sm">{announcement.body}</p>
                      <p className="mt-2 text-xs text-muted-foreground">
                        {announcement.publisherName}
                        {announcement.ward ? ` · ${announcement.ward}` : ""}
                        {" · "}
                        {new Date(announcement.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <ReportDialog
                    targetKind="community_announcement"
                    targetId={announcement.id}
                    targetLabel={`community notice “${announcement.title}”`}
                  />
                </div>
              </li>
            );
          })}
          {announcements.length === 0 && !announcementError && (
            <li className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">
              No community notices have been published.
            </li>
          )}
        </ul>
      </section>
      <input
        ref={mediaInput}
        type="file"
        accept="image/*,video/mp4"
        className="sr-only"
        aria-label="Choose status photo or video"
        onChange={(event) => {
          void chooseMedia(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <Sheet
        open={composerOpen}
        onOpenChange={(open) => {
          setComposerOpen(open);
          if (!open) setComposerMode("text");
        }}
      >
        <SheetContent
          side="bottom"
          className="mx-auto max-h-[92dvh] w-full max-w-2xl rounded-t-[2rem] border-border px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-5 sm:rounded-2xl"
        >
          <div
            aria-hidden="true"
            className="mx-auto mb-4 h-1.5 w-10 shrink-0 rounded-full bg-muted-foreground/30"
          />
          <SheetHeader className="mb-5 text-left">
            <SheetTitle className="font-display text-xl">Add status</SheetTitle>
            <SheetDescription>
              Share a moment with your community. Statuses disappear after 24 hours.
            </SheetDescription>
          </SheetHeader>
          <div role="group" aria-label="Status type" className="mb-5 grid grid-cols-3 gap-2">
            {STATUS_COMPOSER_MODES.map(({ mode, label, Icon }) => (
              <button
                key={mode}
                type="button"
                aria-pressed={composerMode === mode}
                onClick={() => {
                  setComposerMode(mode);
                  if (mode === "media") mediaInput.current?.click();
                }}
                className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border px-2 text-sm font-medium transition-colors ${
                  composerMode === mode
                    ? "border-primary/30 bg-primary/10 text-primary"
                    : "bg-card text-muted-foreground hover:bg-muted"
                }`}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
          <form onSubmit={post} className="space-y-4">
            <label htmlFor="update-text" className="sr-only">
              Write a status
            </label>
            <textarea
              id="update-text"
              maxLength={700}
              disabled={!ownerId}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={
                ownerId
                  ? composerMode === "text"
                    ? "What would you like to share?"
                    : "Add a caption (optional)"
                  : "Sign in to add a status"
              }
              rows={4}
              className="max-h-48 min-h-28 w-full resize-y rounded-2xl border bg-card p-4 text-base outline-none ring-offset-background placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
            />
            {media && (
              <div className="relative w-fit max-w-full rounded-2xl bg-muted p-2">
                {media.mimeType === "video/mp4" ? (
                  <video
                    src={media.previewUrl}
                    controls
                    preload="metadata"
                    aria-label="Update video preview"
                    className="max-h-48 max-w-full rounded-xl"
                  />
                ) : media.mimeType.startsWith("audio/") ? (
                  <audio src={media.previewUrl} controls aria-label="Voice status preview" />
                ) : (
                  <img
                    src={media.previewUrl}
                    alt="Update photo preview"
                    className="max-h-48 max-w-full rounded-xl object-contain"
                  />
                )}
                <button
                  type="button"
                  onClick={() => setMedia(null)}
                  aria-label="Remove status media"
                  className="absolute right-3 top-3 grid size-11 place-items-center rounded-full bg-background/90 text-foreground shadow-sm"
                >
                  <X className="size-4" />
                </button>
              </div>
            )}
            {composerMode === "voice" && (
              <div className="flex flex-col items-start gap-2 rounded-2xl border bg-card p-3">
                <p className="text-sm font-medium">Record a voice update</p>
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
              </div>
            )}
            {composerMode === "media" && !media && (
              <button
                type="button"
                disabled={!ownerId || busy}
                onClick={() => mediaInput.current?.click()}
                className="flex min-h-20 w-full items-center justify-center gap-2 rounded-2xl border border-dashed bg-card text-sm font-medium text-muted-foreground hover:bg-muted disabled:opacity-50"
              >
                <ImagePlus className="size-5" aria-hidden="true" />
                Choose a photo or video
              </button>
            )}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-xs text-muted-foreground">{text.length}/700</span>
              <div className="flex gap-2 sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 flex-1 rounded-full sm:flex-none"
                  onClick={() => setComposerOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={!ownerId || busy || recordingVoice || (!text.trim() && !media)}
                  className="min-h-11 flex-1 rounded-full sm:flex-none"
                >
                  {busy ? "Posting…" : "Post status"}
                </Button>
              </div>
            </div>
            {!ownerId && (
              <Link to="/welcome" className="text-sm font-medium text-primary underline">
                Sign in to add a status
              </Link>
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </form>
        </SheetContent>
      </Sheet>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Status from ${open.author}`}
          className="fixed inset-0 z-50 flex flex-col bg-slate-950 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-[calc(0.75rem+env(safe-area-inset-top))] text-white sm:p-5"
        >
          <div className="space-y-3">
            <div
              className="flex gap-1"
              aria-label={`Status ${openIndex + 1} of ${openStories?.length ?? 1}`}
            >
              {openStories?.map((story, index) => {
                const width =
                  index < openIndex
                    ? "100%"
                    : index === openIndex
                      ? `${statusProgress * 100}%`
                      : "0%";
                return (
                  <span
                    key={story.id}
                    className="h-1 flex-1 overflow-hidden rounded-full bg-white/35"
                  >
                    <span
                      className="block h-full rounded-full bg-white"
                      style={{ width }}
                      aria-hidden="true"
                    />
                  </span>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar
                  initials={open.initials}
                  {...(openAvatarUrl ? { src: openAvatarUrl } : {})}
                />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{open.author}</span>
                  <span className="block text-xs text-white/70">
                    {new Date(open.postedAt).toLocaleTimeString([], {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </span>
                </span>
              </div>
              {ownerId && open.authorId === ownerId && (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={async () => {
                    setDeleting(true);
                    setError("");
                    try {
                      await deleteSharedUpdate(ownerId, open.id);
                      const remaining = openStories?.filter((story) => story.id !== open.id) ?? [];
                      if (remaining.length) {
                        setOpenStories(remaining);
                        setOpenIndex(Math.min(openIndex, remaining.length - 1));
                      } else {
                        setOpenStories(null);
                      }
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
              <button type="button" onClick={() => setOpenStories(null)} aria-label="Close status">
                <X className="size-6" />
              </button>
            </div>
          </div>
          <div className="relative m-auto flex max-h-[75dvh] w-full max-w-md flex-col items-center gap-5 overflow-y-auto">
            {open.mediaPath && !openMediaUrl && (
              <p role="status" className="text-sm text-white/70">
                Loading status media…
              </p>
            )}
            {open.mediaPath &&
              openMediaUrl &&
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
                  alt="Photo shared in this status"
                  className="max-h-[55dvh] max-w-full rounded-xl object-contain"
                />
              ))}
            {open.text && (
              <p className="rounded-2xl bg-primary px-6 py-10 text-center font-display text-3xl font-bold leading-snug shadow-xl">
                {open.text}
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label="Previous status"
            onClick={() => setOpenIndex((current) => Math.max(0, current - 1))}
            className="absolute inset-y-24 left-0 z-10 flex w-1/4 items-center justify-start pl-2 sm:pl-5"
          >
            <ChevronLeft className="size-6 opacity-70" aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Next status"
            onClick={() => {
              if (openStories && openIndex + 1 >= openStories.length) setOpenStories(null);
              else setOpenIndex((current) => current + 1);
            }}
            className="absolute inset-y-24 right-0 z-10 flex w-1/4 items-center justify-end pr-2 sm:pr-5"
          >
            <ChevronRight className="size-6 opacity-70" aria-hidden />
          </button>
          {error && (
            <p role="alert" className="rounded-lg bg-background/15 p-3 text-sm">
              {error}
            </p>
          )}
          <p className="text-center text-sm opacity-80">Status · disappears after 24 hours</p>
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
