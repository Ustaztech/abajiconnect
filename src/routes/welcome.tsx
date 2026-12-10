import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Camera, Mail, ShieldCheck, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import {
  accountOptions,
  requestPasswordReset,
  saveProfile,
  signInWithPassword,
  signUpWithPassword,
  useAccount,
} from "@/lib/account";
import { uploadAvatar } from "@/lib/avatar-upload";
import { compressImage } from "@/lib/chat-store";
import { sendWelcomeNotification } from "@/lib/welcome-notification";

export const Route = createFileRoute("/welcome")({
  head: () => ({
    meta: [
      { title: "Welcome — Abaji Connect" },
      { name: "description", content: "Join or sign in to Abaji Connect with email and password." },
      { property: "og:title", content: "Join Abaji Connect" },
      { property: "og:description", content: "Sign in to Abaji Connect with email and password." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Welcome,
});

type AuthMode = "sign_up" | "sign_in";

function Welcome() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const account = useAccount();
  const uploadAvatarImage = useServerFn(uploadAvatar);
  const deliverWelcomeEmail = useServerFn(sendWelcomeNotification);
  const photoInput = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<"intro" | "credentials">("intro");
  const [mode, setMode] = useState<AuthMode>("sign_up");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [about, setAbout] = useState("Hey there! I'm on Abaji Connect.");
  const [err, setErr] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [welcomeEmailBusy, setWelcomeEmailBusy] = useState(false);
  const [welcomeEmailSent, setWelcomeEmailSent] = useState(false);
  const [welcomeEmailError, setWelcomeEmailError] = useState("");

  const sendWelcomeEmail = async () => {
    setWelcomeEmailBusy(true);
    setWelcomeEmailError("");
    try {
      await deliverWelcomeEmail({ data: {} });
      setWelcomeEmailSent(true);
    } catch (error) {
      setWelcomeEmailError(
        error instanceof Error ? error.message : "The welcome email could not be sent.",
      );
    } finally {
      setWelcomeEmailBusy(false);
    }
  };

  useEffect(() => {
    if (account && account.name && step === "intro") {
      void navigate({ to: "/chats", replace: true });
    }
  }, [account, navigate, step]);

  const authenticate = async () => {
    setBusy(true);
    setErr("");
    setNotice("");
    try {
      if (mode === "sign_up") {
        await signUpWithPassword(email, password, { name, about });
        await sendWelcomeEmail();
      } else {
        await signInWithPassword(email, password);
      }
      await queryClient.invalidateQueries({ queryKey: accountOptions.queryKey });
      const signedIn = queryClient.getQueryData(accountOptions.queryKey);
      if (mode === "sign_in" && signedIn && typeof signedIn === "object" && signedIn.name) {
        await navigate({ to: "/chats", replace: true });
      }
    } catch (error) {
      setErr(error instanceof Error ? error.message : "We couldn't sign you in. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const sendPasswordReset = async () => {
    setBusy(true);
    setErr("");
    setNotice("");
    try {
      await requestPasswordReset(email);
      setNotice("If an account exists for that email, a password reset link has been sent.");
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Could not request a password reset.");
    } finally {
      setBusy(false);
    }
  };

  const finishProfile = async () => {
    setBusy(true);
    setErr("");
    try {
      await saveProfile({ name, about });
      await queryClient.invalidateQueries({ queryKey: accountOptions.queryKey });
      await navigate({ to: "/chats", replace: true });
    } catch (error) {
      setErr(
        error instanceof Error ? error.message : "Couldn't save your profile. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const selectProfilePhoto = async (file?: File) => {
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
    setUploadingPhoto(true);
    try {
      const dataUrl = await compressImage(file, 512, 0.75);
      const { url } = await uploadAvatarImage({ data: { dataUrl } });
      setAvatarUrl(url);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Couldn't upload your profile photo.");
    } finally {
      setUploadingPhoto(false);
    }
  };

  if (account === null) {
    return (
      <main className="grid min-h-dvh place-items-center" role="status">
        Loading your account…
      </main>
    );
  }

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-2xl flex-col overflow-hidden bg-background px-5 py-5 sm:px-8">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-32 -top-32 size-96 rounded-full bg-accent/20 blur-3xl"
      />
      <header className="relative mx-auto flex w-full max-w-xl items-center justify-between">
        <Link to="/" className="flex items-center gap-3">
          <img src="/favicon.svg" alt="" width={38} height={38} className="size-10 rounded-2xl" />
          <span className="font-display font-bold">Abaji Connect</span>
        </Link>
        {!account && step !== "intro" && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Back"
            onClick={() => {
              setStep("intro");
              setErr("");
            }}
          >
            <ArrowLeft />
          </Button>
        )}
      </header>
      {account ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void finishProfile();
          }}
          className="relative mx-auto flex w-full max-w-md flex-1 flex-col gap-6 pb-3 pt-10"
        >
          <div className="text-center">
            <p className="text-sm font-bold uppercase tracking-[0.16em] text-primary">
              One last step
            </p>
            <h1 className="mt-2 font-display text-3xl font-extrabold">Profile info</h1>
            <p className="mt-2 text-muted-foreground">
              Add your name and, if you like, a profile photo.
            </p>
          </div>
          <input
            ref={photoInput}
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label="Choose profile photo"
            onChange={(event) => {
              void selectProfilePhoto(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <button
            type="button"
            aria-label="Add profile photo"
            disabled={uploadingPhoto}
            onClick={() => photoInput.current?.click()}
            className="group relative mx-auto grid size-36 place-items-center overflow-hidden rounded-full bg-primary/10 text-primary ring-4 ring-accent/50 ring-offset-4 ring-offset-background transition hover:scale-[1.02] disabled:opacity-70"
          >
            {avatarUrl ? (
              <img src={avatarUrl} alt="" className="absolute inset-0 size-full object-cover" />
            ) : (
              <UserRound className="size-14" aria-hidden />
            )}
            <span className="absolute bottom-1 right-1 grid size-10 place-items-center rounded-full border-2 border-background bg-primary text-primary-foreground">
              <Camera className="size-4" aria-hidden />
            </span>
          </button>
          <p className="-mt-2 text-center text-xs text-muted-foreground">
            {uploadingPhoto ? "Uploading photo…" : "Photo is optional"}
          </p>
          <label className="text-sm font-medium">
            Name
            <input
              required
              autoComplete="name"
              maxLength={25}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-2 w-full rounded-2xl border border-input bg-card px-4 py-3.5 text-lg shadow-sm outline-hidden transition focus:border-primary focus:ring-2 focus:ring-primary/15"
            />
          </label>
          <label className="text-sm font-medium">
            About
            <input
              maxLength={139}
              value={about}
              onChange={(event) => setAbout(event.target.value)}
              className="mt-2 w-full rounded-2xl border border-input bg-card px-4 py-3.5 shadow-sm outline-hidden transition focus:border-primary focus:ring-2 focus:ring-primary/15"
            />
          </label>
          <p className="break-all text-sm text-muted-foreground">Signed in as {account.email}</p>
          {welcomeEmailSent && (
            <p role="status" className="rounded-xl bg-primary/10 p-3 text-sm text-primary">
              A welcome note has been sent to your inbox.
            </p>
          )}
          {welcomeEmailError && (
            <div
              role="alert"
              className="rounded-xl bg-warning/30 p-3 text-sm text-warning-foreground"
            >
              <p>{welcomeEmailError}</p>
              <Button
                type="button"
                variant="link"
                disabled={welcomeEmailBusy}
                onClick={() => void sendWelcomeEmail()}
                className="mt-1 h-auto px-0"
              >
                {welcomeEmailBusy ? "Sending…" : "Try sending it again"}
              </Button>
            </div>
          )}
          <Button
            type="submit"
            size="lg"
            disabled={busy || !name.trim()}
            className="mt-auto h-12 w-full rounded-full"
          >
            {busy ? "Saving…" : "Continue"}
            {!busy && <ArrowRight className="ml-1 size-4" aria-hidden />}
          </Button>
        </form>
      ) : step === "intro" ? (
        <section className="relative mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center py-12 text-center">
          <span className="grid size-28 place-items-center rounded-[2rem] bg-primary shadow-elegant ring-8 ring-accent/25">
            <img src="/favicon.svg" alt="" width={72} height={72} className="size-[4.5rem]" />
          </span>
          <p className="mt-9 inline-flex items-center gap-2 rounded-full bg-accent/25 px-4 py-2 text-sm font-semibold text-accent-foreground">
            <ShieldCheck className="size-4" aria-hidden />
            Made for Abaji, FCT
          </p>
          <h1 className="mt-5 font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
            Welcome to your
            <span className="block text-primary">community.</span>
          </h1>
          <p className="mt-4 max-w-md leading-7 text-muted-foreground">
            Create an account to chat, find local services and keep up with the people and places
            around you. Sign in securely with email and password.
          </p>
          <div className="mt-8 grid w-full max-w-sm gap-3">
            <Button
              onClick={() => {
                setMode("sign_up");
                setStep("credentials");
              }}
              size="lg"
              className="h-12 w-full rounded-full"
            >
              Get started
              <ArrowRight className="ml-1 size-4" aria-hidden />
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setMode("sign_in");
                setStep("credentials");
              }}
              size="lg"
              className="h-12 w-full rounded-full"
            >
              I already have an account
            </Button>
          </div>
          <p className="mt-5 text-xs text-muted-foreground">
            No phone number needed. Your email stays private.
          </p>
          <Link to="/" className="mt-6 text-sm font-semibold text-primary">
            Back to home
          </Link>
        </section>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void authenticate();
          }}
          className="relative mx-auto flex w-full max-w-md flex-1 flex-col gap-5 pb-3 pt-10"
        >
          <div className="mb-2 text-center">
            <p className="text-sm font-bold uppercase tracking-[0.16em] text-primary">
              Your Abaji account
            </p>
            <h1 className="mt-2 font-display text-3xl font-extrabold">
              {mode === "sign_up" ? "Create your account" : "Welcome back"}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {mode === "sign_up"
                ? "Join conversations and discover what's happening nearby."
                : "Sign in to pick up where you left off."}
            </p>
          </div>
          <label className="flex items-center gap-3 rounded-2xl border border-input bg-card px-4 py-3.5 shadow-sm focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15">
            <Mail className="size-5 shrink-0 text-muted-foreground" />
            <input
              required
              type="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setErr("");
                setNotice("");
              }}
              placeholder="you@example.com"
              aria-label="Email address"
              className="min-w-0 flex-1 bg-transparent text-base outline-hidden"
            />
          </label>
          <label className="text-sm font-medium">
            Password
            <input
              required
              type="password"
              autoComplete={mode === "sign_up" ? "new-password" : "current-password"}
              minLength={mode === "sign_up" ? 8 : undefined}
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setErr("");
              }}
              className="mt-2 w-full rounded-2xl border border-input bg-card px-4 py-3.5 shadow-sm outline-hidden transition focus:border-primary focus:ring-2 focus:ring-primary/15"
            />
          </label>
          {mode === "sign_up" && (
            <>
              <label className="text-sm font-medium">
                Name
                <input
                  required
                  autoComplete="name"
                  maxLength={25}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className="mt-2 w-full rounded-2xl border border-input bg-card px-4 py-3.5 shadow-sm outline-hidden transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                />
              </label>
              <label className="text-sm font-medium">
                About (optional)
                <input
                  maxLength={139}
                  value={about}
                  onChange={(event) => setAbout(event.target.value)}
                  className="mt-2 w-full rounded-2xl border border-input bg-card px-4 py-3.5 shadow-sm outline-hidden transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                />
              </label>
            </>
          )}
          {err && (
            <p role="alert" className="text-sm text-destructive">
              {err}
            </p>
          )}
          {notice && (
            <p role="status" className="text-sm text-muted-foreground">
              {notice}
            </p>
          )}
          {mode === "sign_in" && (
            <Button
              type="button"
              variant="link"
              disabled={busy}
              onClick={() => void sendPasswordReset()}
              className="self-start px-0"
            >
              Forgot password?
            </Button>
          )}
          <Button
            type="submit"
            size="lg"
            disabled={busy}
            className="mt-auto h-12 w-full rounded-full"
          >
            {busy ? "Please wait…" : mode === "sign_up" ? "Create account" : "Sign in"}
            {!busy && <ArrowRight className="ml-1 size-4" aria-hidden />}
          </Button>
          <Button
            type="button"
            variant="link"
            onClick={() => {
              setMode(mode === "sign_up" ? "sign_in" : "sign_up");
              setErr("");
              setNotice("");
            }}
          >
            {mode === "sign_up"
              ? "Already have an account? Sign in"
              : "New to Abaji Connect? Create account"}
          </Button>
        </form>
      )}
      {err && account && (
        <p role="alert" className="mt-4 text-center text-sm text-destructive">
          {err}
        </p>
      )}
    </main>
  );
}
