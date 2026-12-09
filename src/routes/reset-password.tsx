import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { accountOptions, updateAccountPassword } from "@/lib/account";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Reset password — Abaji Connect" },
      { name: "description", content: "Choose a new Abaji Connect password." },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return;
      if (sessionError) {
        setError(sessionError.message);
        setHasSession(false);
        return;
      }
      setHasSession(Boolean(data.session));
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (active && (event === "PASSWORD_RECOVERY" || session)) setHasSession(true);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (password !== confirmation) {
      setError("The passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await updateAccountPassword(password);
      setSaved(true);
      await queryClient.invalidateQueries({ queryKey: accountOptions.queryKey });
      await navigate({ to: "/profile", replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update your password.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col bg-background px-6 py-6">
      <Link to="/welcome" className="mb-8 text-sm font-medium text-primary underline">
        Back to sign in
      </Link>
      <h1 className="font-display text-2xl font-bold">Choose a new password</h1>
      {hasSession === null ? (
        <p role="status" className="mt-4 text-sm text-muted-foreground">
          Checking your reset link…
        </p>
      ) : hasSession ? (
        <form onSubmit={(event) => void submit(event)} className="mt-6 space-y-4">
          <label className="block text-sm font-medium">
            New password
            <input
              required
              minLength={8}
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
            />
          </label>
          <label className="block text-sm font-medium">
            Confirm new password
            <input
              required
              minLength={8}
              type="password"
              autoComplete="new-password"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {saved && <p role="status">Password updated.</p>}
          <Button type="submit" disabled={busy} className="w-full rounded-full">
            {busy ? "Updating…" : "Update password"}
          </Button>
        </form>
      ) : (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-muted-foreground">
            This reset link is invalid or expired. Request a new one from the sign-in page.
          </p>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button asChild className="w-full rounded-full">
            <Link to="/welcome">Return to sign in</Link>
          </Button>
        </div>
      )}
    </main>
  );
}
