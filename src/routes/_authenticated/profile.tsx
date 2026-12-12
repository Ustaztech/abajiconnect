import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Camera, LogOut, Moon, Shield, Sun } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AppShell, Avatar } from "@/components/abaji/AppShell";
import { Button } from "@/components/ui/button";
import { WARDS } from "@/lib/abaji-data";
import {
  accountOptions,
  DEFAULT_PRIVACY_SETTINGS,
  getPrivacySettings,
  savePrivacySettings,
  saveProfile,
  type PrivacySettings,
  type PrivacyVisibility,
} from "@/lib/account";
import { uploadAvatar } from "@/lib/avatar-upload";
import { supabase } from "@/integrations/supabase/client";
import { compressImage } from "@/lib/chat-store";
import { useAdminManagementAccess } from "@/lib/admin-visibility";

export const Route = createFileRoute("/_authenticated/profile")({
  loader: ({ context }) => context.queryClient.ensureQueryData(accountOptions),
  head: () => ({
    meta: [
      { title: "Profile — Abaji Connect" },
      { name: "description", content: "Your Abaji Connect profile and account settings." },
      { property: "og:title", content: "Abaji Connect profile" },
      { property: "og:description", content: "Your name, about line and account settings." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Profile,
});

function Profile() {
  const { data: account } = useSuspenseQuery(accountOptions);
  const canManageAdminPanel = useAdminManagementAccess();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const uploadAvatarImage = useServerFn(uploadAvatar);
  const fileInput = useRef<HTMLInputElement>(null);
  const [p, setP] = useState({
    name: account ? account.name : "",
    about: account ? account.about : "",
    ward: account ? account.ward : "",
    business: account ? account.business : "",
  });
  const [avatarUrl, setAvatarUrl] = useState(account ? account.avatarUrl : "");
  const [dark, setDark] = useState(false);
  const [saved, setSaved] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [privacy, setPrivacy] = useState<PrivacySettings>(DEFAULT_PRIVACY_SETTINGS);
  const [privacyLoaded, setPrivacyLoaded] = useState(false);
  const [privacyBusy, setPrivacyBusy] = useState(false);
  const [privacySaved, setPrivacySaved] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);
  useEffect(() => {
    setAvatarUrl(account ? account.avatarUrl : "");
  }, [account]);
  useEffect(() => {
    let active = true;
    if (!account) {
      setPrivacyLoaded(true);
      return () => {
        active = false;
      };
    }
    void getPrivacySettings()
      .then((settings) => {
        if (active) {
          setPrivacy(settings);
          setPrivacyLoaded(true);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setErr(error instanceof Error ? error.message : "Could not load privacy settings.");
          setPrivacyLoaded(true);
        }
      });
    return () => {
      active = false;
    };
  }, [account]);
  const toggle = () => {
    const d = !dark;
    setDark(d);
    document.documentElement.classList.toggle("dark", d);
    localStorage.setItem("abaji.theme", d ? "dark" : "light");
  };
  const initials =
    p.name
      .split(" ")
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "AC";
  const save = async () => {
    setBusy(true);
    setErr("");
    try {
      await saveProfile(p);
      await queryClient.invalidateQueries({ queryKey: accountOptions.queryKey });
      setSaved(true);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Couldn't save your profile.");
    } finally {
      setBusy(false);
    }
  };
  const logout = async () => {
    setBusy(true);
    setErr("");
    try {
      await queryClient.cancelQueries();
      queryClient.clear();
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      localStorage.removeItem("abaji.account");
      localStorage.removeItem("abaji.profile.v1");
      await navigate({ to: "/auth", replace: true });
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Couldn't sign out.");
      setBusy(false);
    }
  };
  const change = (key: keyof typeof p, value: string) => {
    setP((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  };
  const changePrivacy = (key: keyof PrivacySettings, value: PrivacyVisibility) => {
    setPrivacy((previous) => ({ ...previous, [key]: value }));
    setPrivacySaved(false);
  };
  const savePrivacy = async () => {
    setPrivacyBusy(true);
    setErr("");
    try {
      await savePrivacySettings(privacy);
      setPrivacySaved(true);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Couldn't save your privacy settings.");
    } finally {
      setPrivacyBusy(false);
    }
  };
  const onAvatarSelected = async (file?: File) => {
    if (!file) return;
    setErr("");
    if (!file.type.startsWith("image/")) {
      setErr("Choose an image file.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErr("Choose an image smaller than 10 MB.");
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await compressImage(file, 512, 0.75);
      const { url } = await uploadAvatarImage({ data: { dataUrl } });
      setAvatarUrl(url);
      await queryClient.invalidateQueries({ queryKey: accountOptions.queryKey });
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Couldn't upload your profile photo.");
    } finally {
      setUploading(false);
    }
  };
  return (
    <AppShell
      title="Profile & settings"
      action={
        <Button
          variant="ghost"
          size="icon"
          onClick={toggle}
          aria-label={dark ? "Light mode" : "Dark mode"}
        >
          {dark ? <Sun /> : <Moon />}
        </Button>
      }
    >
      <form
        className="mx-auto max-w-2xl space-y-5 px-4 py-5 sm:px-6"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <section className="relative overflow-hidden rounded-3xl border bg-gradient-to-br from-primary/10 via-card to-amber-500/10 p-5 text-center sm:p-7">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-16 size-48 rounded-full bg-primary/10 blur-3xl"
          />
          <div className="relative flex flex-col items-center gap-3">
            <Avatar initials={initials} size="xl" {...(avatarUrl ? { src: avatarUrl } : {})} />
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              className="sr-only"
              aria-label="Choose profile photo"
              onChange={(e) => {
                void onAvatarSelected(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <Button
              type="button"
              variant="ghost"
              size="default"
              disabled={uploading || busy}
              onClick={() => fileInput.current?.click()}
              className="min-h-11 rounded-full"
            >
              <Camera className="size-4" />
              {uploading ? "Uploading…" : "Change profile photo"}
            </Button>
            <p className="max-w-sm text-sm text-muted-foreground">
              Your photo appears on your profile and in Status. Visibility follows your profile
              photo privacy setting.
            </p>
            <p className="mt-1 max-w-full break-all text-sm font-medium text-foreground/80">
              {account ? account.email : ""}
            </p>
          </div>
        </section>
        <section className="space-y-4 rounded-2xl border bg-card p-4 sm:p-5">
          <div>
            <h2 className="font-display text-lg font-semibold">Profile information</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Let neighbours know who you are and what you do.
            </p>
          </div>
          <label className="block space-y-1.5 text-sm font-medium">
            Name
            <input
              required
              maxLength={25}
              value={p.name}
              onChange={(e) => change("name", e.target.value)}
              className="min-h-12 w-full rounded-xl border bg-background px-3 py-3 font-normal outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
          <label className="block space-y-1.5 text-sm font-medium">
            About
            <input
              maxLength={139}
              value={p.about}
              onChange={(e) => change("about", e.target.value)}
              className="min-h-12 w-full rounded-xl border bg-background px-3 py-3 font-normal outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
          <label className="block space-y-1.5 text-sm font-medium">
            Ward / neighbourhood
            <select
              value={p.ward}
              onChange={(e) => change("ward", e.target.value)}
              className="min-h-12 w-full rounded-xl border bg-background px-3 py-3 font-normal outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Choose your ward</option>
              {WARDS.map((w) => (
                <option key={w}>{w}</option>
              ))}
            </select>
          </label>
          <label className="block space-y-1.5 text-sm font-medium">
            Business category (optional)
            <input
              maxLength={60}
              value={p.business}
              onChange={(e) => change("business", e.target.value)}
              className="min-h-12 w-full rounded-xl border bg-background px-3 py-3 font-normal outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
        </section>
        <section
          className="scroll-mt-24 space-y-4 rounded-2xl border bg-card p-4 sm:p-5"
          aria-labelledby="privacy-title"
          id="privacy-settings"
        >
          <div>
            <h2 id="privacy-title" className="font-semibold">
              Privacy and status
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Your profile photo is visible to everyone by default. Choose “Nobody” to hide it.
              Status choices control who can see your updates. “People I’ve chatted with” also
              limits who can start a direct chat.
            </p>
          </div>
          {(
            [
              ["profile_photo_visibility", "Who can see your profile photo?"],
              ["status_visibility", "Who can see your status updates?"],
              ["chat_visibility", "Who can message you directly?"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="block space-y-1.5 text-sm font-medium">
              {label}
              <select
                value={privacy[key]}
                disabled={!privacyLoaded || privacyBusy}
                onChange={(event) => changePrivacy(key, event.target.value as PrivacyVisibility)}
                className="min-h-12 w-full rounded-xl border bg-background px-3 py-3 font-normal outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
              >
                {key === "profile_photo_visibility" ? (
                  <>
                    <option value="everyone">Everyone — visible</option>
                    <option value="nobody">Nobody — hidden</option>
                  </>
                ) : (
                  <>
                    <option value="everyone">Everyone</option>
                    <option value="contacts">People I’ve chatted with</option>
                    <option value="nobody">Nobody</option>
                  </>
                )}
              </select>
            </label>
          ))}
          <Button
            type="button"
            variant="outline"
            disabled={!privacyLoaded || privacyBusy}
            onClick={() => void savePrivacy()}
            className="w-full rounded-full"
          >
            {privacyBusy ? "Saving privacy…" : privacySaved ? "Privacy saved" : "Save privacy"}
          </Button>
        </section>
        <section className="space-y-3 rounded-2xl border bg-card p-4 sm:p-5">
          <div>
            <h2 className="font-display text-lg font-semibold">Account</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Manage your sign-in, appearance and account access.
            </p>
          </div>
          <Button asChild type="button" variant="outline" className="min-h-11 w-full rounded-full">
            <Link to="/reset-password">Reset password</Link>
          </Button>
          {err && (
            <p role="alert" className="text-sm text-destructive">
              {err}
            </p>
          )}
          <Button size="lg" disabled={busy || uploading} className="min-h-12 w-full rounded-full">
            {busy ? "Please wait…" : saved ? "Saved ✓" : "Save profile"}
          </Button>
          {canManageAdminPanel && (
            <Button asChild variant="outline" size="lg" className="min-h-12 w-full rounded-full">
              <Link to="/admin">
                <Shield />
                Admin panel
              </Link>
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={busy || uploading}
            onClick={() => void logout()}
            className="min-h-12 w-full rounded-full"
          >
            <LogOut />
            Sign out
          </Button>
        </section>
      </form>
    </AppShell>
  );
}
