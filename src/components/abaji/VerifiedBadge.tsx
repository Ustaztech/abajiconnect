import { BadgeCheck } from "lucide-react";

export function VerifiedBadge({ className = "" }: { className?: string }) {
  return (
    <span
      title="Reviewed by the Abaji Connect team"
      className={`inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-1 text-xs font-semibold text-primary ${className}`}
    >
      <BadgeCheck className="size-3.5" aria-hidden />
      Reviewed
    </span>
  );
}
