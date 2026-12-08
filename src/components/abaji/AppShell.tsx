import { Link } from "@tanstack/react-router";
import { MessageCircle, CircleDot, Store, BookUser, UserRound, WifiOff } from "lucide-react";
import type { ReactNode } from "react";
import { useOnline } from "@/lib/use-online";

const NAV = [
  { to: "/chats", label: "Chats", icon: MessageCircle },
  { to: "/updates", label: "Updates", icon: CircleDot },
  { to: "/market", label: "Market", icon: Store },
  { to: "/directory", label: "Directory", icon: BookUser },
  { to: "/profile", label: "Profile", icon: UserRound },
] as const;

export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div
      role="status"
      className="flex items-center gap-2 bg-warning px-4 py-2 text-sm font-medium text-warning-foreground"
    >
      <WifiOff className="size-4 shrink-0" aria-hidden /> You're offline. This app saves your
      changes on this device; cross-account sync isn't connected yet.
    </div>
  );
}

export function Avatar({
  initials,
  online,
  size = "md",
  src,
}: {
  initials: string;
  online?: boolean;
  size?: "md" | "lg";
  src?: string;
}) {
  const s = size === "lg" ? "size-16 text-xl" : "size-12 text-base";
  return (
    <div className="relative shrink-0">
      <div
        className={`${s} relative grid place-items-center overflow-hidden rounded-full bg-primary/15 font-semibold text-primary`}
        aria-hidden
      >
        {initials}
        {src && (
          <img
            src={src}
            alt=""
            onError={(event) => event.currentTarget.remove()}
            className="absolute inset-0 size-full object-cover"
          />
        )}
      </div>
      {online && (
        <span
          className="absolute bottom-0 right-0 size-3 rounded-full border-2 border-background bg-online"
          aria-label="Online"
        />
      )}
    </div>
  );
}

export function AppShell({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col bg-background md:border-x">
      <header className="sticky top-0 z-20 bg-header text-header-foreground">
        <div className="flex h-14 items-center justify-between px-4">
          <h1 className="font-display text-xl font-bold tracking-tight">{title}</h1>
          {action}
        </div>
        <OfflineBanner />
      </header>
      <main className="flex-1 pb-20">{children}</main>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-2xl border-t bg-card md:border-x"
      >
        <ul className="grid grid-cols-5">
          {NAV.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <Link
                to={to}
                activeOptions={{ exact: to === "/chats" }}
                className="group flex flex-col items-center gap-1 py-2 text-xs text-muted-foreground data-[status=active]:font-semibold data-[status=active]:text-primary"
              >
                <span className="rounded-full px-4 py-1 group-data-[status=active]:bg-primary/15">
                  <Icon className="size-5" aria-hidden />
                </span>
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
