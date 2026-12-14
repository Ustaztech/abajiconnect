import { Flag } from "lucide-react";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useAccount } from "@/lib/account";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

type ReportKind = Tables<"moderation_reports">["target_kind"];

export function ReportDialog({
  targetKind,
  targetId,
  targetLabel,
}: {
  targetKind: ReportKind;
  targetId: string;
  targetLabel: string;
}) {
  const account = useAccount();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!account) {
      setError("Sign in to submit a report.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const { error: insertError } = await supabase.from("moderation_reports").insert({
        reporter_id: account.id,
        target_kind: targetKind,
        target_id: targetId,
        reason: reason.trim(),
      });
      if (insertError?.code === "23505") {
        throw new Error("You've already reported this item. The community team will review it.");
      }
      if (insertError) throw insertError;
      setSent(true);
      setReason("");
    } catch (reasonError) {
      setError(
        reasonError instanceof Error ? reasonError.message : "Could not submit this report.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) {
          setError("");
          setSent(false);
        }
      }}
    >
      <DialogTrigger asChild>
        {account ? (
          <Button type="button" variant="ghost" size="sm" aria-label={`Report ${targetLabel}`}>
            <Flag className="size-4" aria-hidden />
            Report
          </Button>
        ) : (
          <Button asChild type="button" variant="ghost" size="sm">
            <Link to="/welcome" aria-label={`Sign in to report ${targetLabel}`}>
              <Flag className="size-4" aria-hidden />
              Report
            </Link>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Report {targetLabel}</DialogTitle>
          <DialogDescription>
            The community team will review your report. Include enough detail to help us understand
            what happened.
          </DialogDescription>
        </DialogHeader>
        {sent ? (
          <div className="space-y-4">
            <p role="status" className="text-sm">
              Your report has been sent for review.
            </p>
            <Button type="button" className="w-full rounded-full" onClick={() => setOpen(false)}>
              Close
            </Button>
          </div>
        ) : (
          <form onSubmit={(event) => void submit(event)} className="space-y-4">
            <label className="block text-sm font-medium">
              Reason
              <textarea
                required
                minLength={5}
                maxLength={1000}
                rows={4}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                className="mt-1 w-full rounded-lg border bg-card px-3 py-3"
                placeholder="Describe what should be reviewed…"
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy} className="w-full rounded-full">
              {busy ? "Sending…" : "Send report"}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
