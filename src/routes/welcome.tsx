import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Mail, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  accountOptions,
  requestPasswordReset,
  saveProfile,
  signInWithPassword,
  signUpWithPassword,
  useAccount,
} from "@/lib/account";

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
  const [step, setStep] = useState<"intro" | "credentials">("intro");
  const [mode, setMode] = useState<AuthMode>("sign_up");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [about, setAbout] = useState("Hey there! I'm on Abaji Connect.");
  const [err, setErr] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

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

  if (account === null) {
    return (
      <main className="grid min-h-dvh place-items-center" role="status">
        Loading your account…
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col bg-background px-6 py-6">
      <div className="mb-6 h-10">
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
      </div>
      {account ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void finishProfile();
          }}
          className="flex flex-1 flex-col gap-6"
        >
          <h1 className="text-center font-display text-2xl font-bold text-primary">Profile info</h1>
          <div className="mx-auto grid size-24 place-items-center rounded-full bg-muted text-primary">
            <UserRound className="size-10" />
          </div>
          <label className="text-sm font-medium">
            Name
            <input
              required
              autoComplete="name"
              maxLength={25}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-2 w-full border-b-2 border-primary bg-transparent py-3 text-lg"
            />
          </label>
          <label className="text-sm font-medium">
            About
            <input
              maxLength={139}
              value={about}
              onChange={(event) => setAbout(event.target.value)}
              className="mt-2 w-full border-b bg-transparent py-3"
            />
          </label>
          <p className="break-all text-sm text-muted-foreground">Signed in as {account.email}</p>
          <Button
            type="submit"
            size="lg"
            disabled={busy || !name.trim()}
            className="mt-auto w-full rounded-full"
          >
            {busy ? "Saving…" : "Continue to chats"}
          </Button>
        </form>
      ) : step === "intro" ? (
        <section className="flex flex-1 flex-col items-center justify-center text-center">
          <img
            src="/favicon.svg"
            alt=""
            width={112}
            height={112}
            className="mb-8 size-28 rounded-[28px] shadow-elegant"
          />
          <h1 className="font-display text-3xl font-bold">Welcome to Abaji Connect</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Create an account with an email address and password. No confirmation email is needed.
          </p>
          <Button
            onClick={() => {
              setMode("sign_up");
              setStep("credentials");
            }}
            size="lg"
            className="mt-8 w-full rounded-full"
          >
            Create account
          </Button>
          <Button
            variant="link"
            onClick={() => {
              setMode("sign_in");
              setStep("credentials");
            }}
            className="mt-2"
          >
            I already have an account
          </Button>
          <Link to="/" className="mt-4 text-sm text-primary">
            Back to home
          </Link>
        </section>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void authenticate();
          }}
          className="flex flex-1 flex-col gap-5"
        >
          <h1 className="text-center font-display text-2xl font-bold text-primary">
            {mode === "sign_up" ? "Create your account" : "Sign in"}
          </h1>
          <label className="flex items-center gap-3 border-b-2 border-primary pb-2">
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
              className="min-w-0 flex-1 bg-transparent text-lg outline-hidden"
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
              className="mt-2 w-full rounded-lg border bg-card px-3 py-3"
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
                  className="mt-2 w-full rounded-lg border bg-card px-3 py-3"
                />
              </label>
              <label className="text-sm font-medium">
                About (optional)
                <input
                  maxLength={139}
                  value={about}
                  onChange={(event) => setAbout(event.target.value)}
                  className="mt-2 w-full rounded-lg border bg-card px-3 py-3"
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
          <Button type="submit" size="lg" disabled={busy} className="mt-auto w-full rounded-full">
            {busy ? "Please wait…" : mode === "sign_up" ? "Create account" : "Sign in"}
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
